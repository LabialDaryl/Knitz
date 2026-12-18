// @ts-check
'use strict';

/**
 * Hardening for the Chromium side of the app: which preload runs, what the AI websites may ask
 * the browser for (microphone, location, ...), and where pages may navigate.
 */

const fs = require('fs');
const path = require('path');

const BUNDLED_PRELOAD_DIR = path.join(__dirname, 'generated');

/**
 * The AI-view preload is bundled (scripts/build-preload.js) into a single file so it can run with
 * `sandbox: true`: sandboxed preloads cannot require local files. In a source checkout where the
 * bundle has not been built yet, fall back to the unbundled file with the sandbox off, and say so.
 * A packaged app always ships the bundle (electron-builder runs the build in beforePack).
 *
 * @returns {{ preload: string, sandbox: boolean }}
 */
function resolvePreloadPath(name, { isPackaged = false, log = console.warn, bundleDir = BUNDLED_PRELOAD_DIR, srcDir = __dirname } = {}) {
  const bundled = path.join(bundleDir, name);
  if (fs.existsSync(bundled)) {
    return { preload: bundled, sandbox: true };
  }
  if (isPackaged) {
    throw new Error(`Missing bundled preload ${name}. Run "npm run build:preload" before packaging.`);
  }
  log(`[security] ${name} bundle not found: running AI views WITHOUT the Chromium sandbox. Run "npm run build:preload" (npm start does this for you).`);
  return { preload: path.join(srcDir, name), sandbox: false };
}

// Sites that legitimately run inside AI views and their sign-in popups
const PROVIDER_HOST_SUFFIXES = [
  'claude.ai',
  'anthropic.com',
  'chatgpt.com',
  'openai.com',
  'oaistatic.com',
  'oaiusercontent.com',
  'google.com',
  'gstatic.com',
  'googleusercontent.com',
  'deepseek.com',
  'qwen.ai',
  'grok.com',
  'x.ai'
];

function parseUrl(url) {
  try {
    return new URL(String(url || ''));
  } catch (_) {
    return null;
  }
}

function isProviderUrl(url) {
  const u = parseUrl(url);
  if (!u || u.protocol !== 'https:') return false;
  const host = u.hostname.toLowerCase();
  return PROVIDER_HOST_SUFFIXES.some((s) => host === s || host.endsWith(`.${s}`));
}

// Granted to the AI websites: copy/paste buttons, notifications, full screen, file pickers,
// and the cookie access Google sign-in needs.
const PROVIDER_ALLOWED_PERMISSIONS = new Set([
  'clipboard-read',
  'clipboard-sanitized-write',
  'notifications',
  'fullscreen',
  'pointerLock',
  'fileSystem',
  'storage-access',
  'top-level-storage-access'
]);

/**
 * Decide one permission for an AI view. Everything not listed is denied, e.g. location, camera,
 * screen capture, MIDI, window management and opening external programs.
 * The microphone is allowed for the AI sites only, for voice input; the camera is not.
 *
 * @param {string} permission
 * @param {string} requestingUrl
 * @param {{ mediaTypes?: string[], mediaType?: string }} details
 */
function decideProviderPermission(permission, requestingUrl, details = {}) {
  if (!isProviderUrl(requestingUrl)) return false;
  if (permission === 'media') {
    const types = Array.isArray(details.mediaTypes)
      ? details.mediaTypes
      : (details.mediaType ? [details.mediaType] : []);
    return types.length > 0 && types.every((t) => t === 'audio');
  }
  return PROVIDER_ALLOWED_PERMISSIONS.has(permission);
}

const SHELL_ALLOWED_PERMISSIONS = new Set(['clipboard-sanitized-write', 'fullscreen']);

function decideShellPermission(permission) {
  return SHELL_ALLOWED_PERMISSIONS.has(permission);
}

function requestingUrlOf(webContents, details) {
  if (details && details.requestingUrl) return details.requestingUrl;
  try {
    return webContents && !webContents.isDestroyed() ? webContents.getURL() : '';
  } catch (_) {
    return '';
  }
}

function applyProviderPermissionPolicy(sess) {
  sess.setPermissionRequestHandler((webContents, permission, callback, details) => {
    callback(decideProviderPermission(permission, requestingUrlOf(webContents, details), details));
  });
  sess.setPermissionCheckHandler((_webContents, permission, requestingOrigin, details) => {
    const url = (details && (details.requestingUrl || details.securityOrigin)) || requestingOrigin;
    return decideProviderPermission(permission, url, details);
  });
}

function applyShellPermissionPolicy(sess) {
  sess.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(decideShellPermission(permission));
  });
  sess.setPermissionCheckHandler((_webContents, permission) => decideShellPermission(permission));
}

/**
 * AI views and popups may only navigate to https pages. This blocks file:// and other local
 * schemes, plain http, and custom protocol handlers that would launch other programs.
 */
function isAllowedAiViewNavigation(url) {
  const u = parseUrl(url);
  return Boolean(u) && u.protocol === 'https:';
}

/** Only web links may be handed to the system browser. */
function isSafeExternalUrl(url) {
  const u = parseUrl(url);
  return Boolean(u) && (u.protocol === 'https:' || u.protocol === 'http:');
}

module.exports = {
  PROVIDER_HOST_SUFFIXES,
  resolvePreloadPath,
  isProviderUrl,
  decideProviderPermission,
  decideShellPermission,
  applyProviderPermissionPolicy,
  applyShellPermissionPolicy,
  isAllowedAiViewNavigation,
  isSafeExternalUrl
};
