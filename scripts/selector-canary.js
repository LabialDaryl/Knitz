'use strict';

/**
 * Selector canary: opens the AI sites' public (signed-out) pages in a hidden Electron window and
 * checks that the selectors in src/providers/selectors.js still find what they should.
 *
 * Signed-out pages only cover part of the app (the prompt box on ChatGPT, the sign-in email
 * fields), but they change together with the signed-in UI often enough to give early warning.
 *
 * Run:  npx electron scripts/selector-canary.js [--json=report.json]
 *       (on Linux CI: xvfb-run npx electron --no-sandbox scripts/selector-canary.js)
 *
 * Exit codes: 0 = every check passed or was inconclusive (CAPTCHA, network), 1 = a selector
 * stopped matching, 2 = the canary itself crashed.
 */

const fs = require('fs');
const path = require('path');
const { app, BrowserWindow } = require('electron');
const { getSelectors } = require('../src/providers/selectors');

const CHECKS = [
  { id: 'gpt-composer', url: 'https://chatgpt.com/', feature: 'composer', host: 'chatgpt.com' },
  { id: 'claude-login-email', url: 'https://claude.ai/login', feature: 'loginEmailInput', host: 'claude.ai' },
  { id: 'google-login-email', url: 'https://accounts.google.com/ServiceLogin', feature: 'loginEmailInput', host: 'accounts.google.com' }
];

const SETTLE_MS = 9000;
const LOAD_TIMEOUT_MS = 45000;

// Runs inside the page: which selectors match, and is this an anti-bot page?
function pageProbeSource(selectors, challengeSelectors) {
  return `(() => {
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none';
    };
    const matched = [];
    for (const sel of ${JSON.stringify(selectors)}) {
      try {
        const el = document.querySelector(sel);
        if (el && visible(el)) matched.push(sel);
      } catch (_) {}
    }
    const title = (document.title || '').toLowerCase();
    let challenge = /just a moment|attention required|security check|verify you are human/.test(title);
    for (const sel of ${JSON.stringify(challengeSelectors)}) {
      try { if (document.querySelector(sel)) challenge = true; } catch (_) {}
    }
    return { matched, challenge, title: document.title, url: location.href };
  })()`;
}

async function runCheck(check) {
  const win = new BrowserWindow({
    show: false,
    width: 1280,
    height: 900,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, partition: `canary-${check.id}` }
  });
  try {
    await Promise.race([
      win.loadURL(check.url),
      new Promise((_, reject) => setTimeout(() => reject(new Error('load timeout')), LOAD_TIMEOUT_MS))
    ]);
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    const probe = await win.webContents.executeJavaScript(
      pageProbeSource(getSelectors(check.feature, check.host), getSelectors('humanChallenge', check.host))
    );
    let status = 'pass';
    if (probe.matched.length === 0) status = probe.challenge ? 'inconclusive' : 'fail';
    return { ...check, status, matched: probe.matched, landedOn: probe.url, title: probe.title, challenge: probe.challenge };
  } catch (err) {
    return { ...check, status: 'inconclusive', error: err.message };
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

function formatReport(results) {
  const lines = ['| Check | Result | Details |', '|---|---|---|'];
  for (const r of results) {
    const details = r.error
      ? `could not load: ${r.error}`
      : r.status === 'pass'
        ? `matched \`${r.matched[0]}\``
        : r.challenge
          ? 'anti-bot page shown, try again later'
          : `no selector for \`${r.feature}\` matched on ${r.landedOn}`;
    lines.push(`| ${r.id} | ${r.status} | ${details.replace(/\|/g, '\\|')} |`);
  }
  return lines.join('\n');
}

// Each check closes its window; keep running until all checks are done
app.on('window-all-closed', () => {});

function finish(code) {
  // Let stdout drain before exiting, or Windows pipes can lose the report
  process.stdout.write('', () => app.exit(code));
}

app.whenReady().then(async () => {
  try {
    const results = [];
    for (const check of CHECKS) {
      results.push(await runCheck(check));
    }
    const report = formatReport(results);
    console.log(report);

    const jsonArg = process.argv.find((a) => a.startsWith('--json='));
    if (jsonArg) {
      fs.writeFileSync(path.resolve(jsonArg.slice('--json='.length)), JSON.stringify({ results, report }, null, 2));
    }
    finish(results.some((r) => r.status === 'fail') ? 1 : 0);
  } catch (err) {
    console.error(err);
    finish(2);
  }
});
