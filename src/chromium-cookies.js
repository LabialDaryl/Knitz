'use strict';

/**
 * Reads AI login cookies from a Chromium-family browser profile folder that this app
 * created (Chrome, Edge, Brave, Vivaldi). The browser is launched completely normally,
 * with no remote control, so Google and Cloudflare treat it like any other browser.
 *
 * Cookies are stored encrypted:
 *  - Windows: AES-256-GCM, key protected with DPAPI for the current Windows user.
 *  - macOS:   AES-128-CBC, key derived from the browser's Keychain entry.
 *  - Linux:   AES-128-CBC, key "peanuts" when launched with --password-store=basic.
 * Chrome's newer "app-bound" (v20) cookies cannot be read by other apps; we report that.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const initSqlJs = require('sql.js');

const AI_COOKIE_DOMAINS = ['claude.ai', 'anthropic.com', 'chatgpt.com', 'openai.com', 'google.com'];
const WINDOWS_EPOCH_OFFSET_SEC = 11644473600;

const MAC_KEYCHAIN_SERVICE = {
  chrome: 'Chrome Safe Storage',
  edge: 'Microsoft Edge Safe Storage',
  brave: 'Brave Safe Storage',
  vivaldi: 'Vivaldi Safe Storage',
  chromium: 'Chromium Safe Storage'
};

let sqlPromise = null;
function getSql() {
  if (!sqlPromise) {
    const wasmBinary = fs.readFileSync(require.resolve('sql.js/dist/sql-wasm.wasm'));
    sqlPromise = initSqlJs({ wasmBinary });
  }
  return sqlPromise;
}

function isAiCookieDomain(domain) {
  const d = String(domain || '').replace(/^\./, '').toLowerCase();
  return AI_COOKIE_DOMAINS.some((root) => d === root || d.endsWith(`.${root}`));
}

/** Extra launch flags so the key is predictable where the OS allows it */
function chromiumPlatformFlags(platform = process.platform) {
  if (platform === 'linux') return ['--password-store=basic'];
  return [];
}

const keyCache = new Map();

function getWindowsKey(userDataDir) {
  const localState = JSON.parse(fs.readFileSync(path.join(userDataDir, 'Local State'), 'utf8'));
  const encKey = Buffer.from(localState.os_crypt.encrypted_key, 'base64');
  if (encKey.slice(0, 5).toString() !== 'DPAPI') throw new Error('Unknown key format');
  const b64 = encKey.slice(5).toString('base64');
  // The key travels in an environment variable, never inside the script text
  const script = 'Add-Type -AssemblyName System.Security;' +
    '[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($env:AIHUB_DPAPI_BLOB),$null,\'CurrentUser\'))';
  const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    encoding: 'utf8',
    windowsHide: true,
    env: { ...process.env, AIHUB_DPAPI_BLOB: b64 }
  });
  return { kind: 'gcm', key: Buffer.from(out.trim(), 'base64') };
}

function getMacKey(browserId) {
  const service = MAC_KEYCHAIN_SERVICE[browserId] || MAC_KEYCHAIN_SERVICE.chrome;
  const password = execFileSync('security', ['find-generic-password', '-w', '-s', service], { encoding: 'utf8' }).trim();
  return { kind: 'cbc', key: crypto.pbkdf2Sync(password, 'saltysalt', 1003, 16, 'sha1') };
}

function getLinuxKey() {
  return { kind: 'cbc', key: crypto.pbkdf2Sync('peanuts', 'saltysalt', 1, 16, 'sha1') };
}

function getKey(userDataDir, browserId) {
  if (keyCache.has(userDataDir)) return keyCache.get(userDataDir);
  let k;
  if (process.platform === 'win32') k = getWindowsKey(userDataDir);
  else if (process.platform === 'darwin') k = getMacKey(browserId);
  else k = getLinuxKey();
  keyCache.set(userDataDir, k);
  return k;
}

function decryptValue(buf, keyInfo, dbVersion, host) {
  const prefix = buf.slice(0, 3).toString();
  if (prefix === 'v20') {
    const err = new Error('app-bound');
    err.code = 'APP_BOUND';
    throw err;
  }
  if (prefix !== 'v10' && prefix !== 'v11') return null;

  let plain;
  if (keyInfo.kind === 'gcm') {
    const nonce = buf.slice(3, 15);
    const tag = buf.slice(buf.length - 16);
    const decipher = crypto.createDecipheriv('aes-256-gcm', keyInfo.key, nonce);
    decipher.setAuthTag(tag);
    plain = Buffer.concat([decipher.update(buf.slice(15, buf.length - 16)), decipher.final()]);
  } else {
    const decipher = crypto.createDecipheriv('aes-128-cbc', keyInfo.key, Buffer.alloc(16, 0x20));
    plain = Buffer.concat([decipher.update(buf.slice(3)), decipher.final()]);
  }
  // Since DB version 24 the value starts with a SHA-256 of the cookie's host
  if (dbVersion >= 24 && plain.length >= 32) {
    const hostHash = crypto.createHash('sha256').update(host).digest();
    if (plain.slice(0, 32).equals(hostHash)) plain = plain.slice(32);
  }
  return plain.toString('utf8');
}

function findCookiesFile(userDataDir) {
  for (const rel of [['Default', 'Network', 'Cookies'], ['Default', 'Cookies']]) {
    const p = path.join(userDataDir, ...rel);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

/**
 * Returns { cookies, locked, appBound }.
 * cookies use the same row shape as firefox-importer (host, name, value, path, expiry, ...)
 * locked: the browser is still running and holds the file (try again after it closes).
 */
async function readChromiumCookies(userDataDir, { browserId = 'chrome' } = {}) {
  const file = findCookiesFile(userDataDir);
  if (!file) return { cookies: [], locked: false, appBound: false };

  let bytes;
  try {
    bytes = fs.readFileSync(file);
  } catch (err) {
    if (err && ['EBUSY', 'EACCES', 'EPERM'].includes(err.code)) {
      return { cookies: [], locked: true, appBound: false };
    }
    throw err;
  }

  const SQL = await getSql();
  const db = new SQL.Database(bytes);
  let rows = [];
  let dbVersion = 0;
  try {
    const meta = db.exec("SELECT value FROM meta WHERE key = 'version'");
    dbVersion = meta.length ? parseInt(meta[0].values[0][0], 10) || 0 : 0;
    const res = db.exec('SELECT host_key, name, value, encrypted_value, path, expires_utc, is_secure, is_httponly, samesite, has_expires FROM cookies');
    rows = res.length ? res[0].values : [];
  } finally {
    db.close();
  }

  const aiRows = rows.filter((r) => isAiCookieDomain(r[0]));
  if (aiRows.length === 0) return { cookies: [], locked: false, appBound: false };

  const keyInfo = getKey(userDataDir, browserId);
  const cookies = [];
  let appBound = false;

  for (const [host, name, plainValue, encValue, cookiePath, expiresUtc, isSecure, isHttpOnly, sameSite, hasExpires] of aiRows) {
    let value = plainValue || '';
    const enc = encValue ? Buffer.from(encValue) : null;
    if (!value && enc && enc.length > 0) {
      try {
        value = decryptValue(enc, keyInfo, dbVersion, host);
      } catch (err) {
        if (err.code === 'APP_BOUND') appBound = true;
        continue;
      }
      if (value == null) continue;
    }

    let expiry = 0;
    if (hasExpires && Number(expiresUtc) > 0) {
      expiry = Math.floor(Number(expiresUtc) / 1e6 - WINDOWS_EPOCH_OFFSET_SEC);
    }
    let mozSameSite = 256;
    if (sameSite === 0) mozSameSite = 0;
    else if (sameSite === 1) mozSameSite = 1;
    else if (sameSite === 2) mozSameSite = 2;

    cookies.push({
      name,
      value,
      host,
      path: cookiePath || '/',
      expiry,
      isSecure: isSecure ? 1 : 0,
      isHttpOnly: isHttpOnly ? 1 : 0,
      sameSite: mozSameSite,
      originAttributes: ''
    });
  }

  return { cookies, locked: false, appBound: appBound && cookies.length === 0 };
}

module.exports = {
  readChromiumCookies,
  chromiumPlatformFlags,
  isAiCookieDomain
};
