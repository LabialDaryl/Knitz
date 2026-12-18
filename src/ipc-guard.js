// @ts-check
'use strict';

/**
 * Sender checks for every IPC channel the main process listens on.
 *
 * The app has two kinds of renderer:
 *   - the shell UI (src/ui/index.html, loaded from file://), which is trusted app code, and
 *   - AI views and their sign-in popups, which run third-party websites (claude.ai, chatgpt.com,
 *     gemini.google.com, accounts.google.com, ...) with preload-ai.js attached.
 *
 * Without these checks, any page that managed to reach ipcRenderer could call privileged channels
 * such as agent:send or hub:remove-account. The rules are:
 *   - hub:* and agent:* channels are shell-only.
 *   - ai-view:* channels are only accepted from a known AI view/popup, over https, and any
 *     accountId in the payload must match the account that view was created for.
 *   - Channels listed in SHARED_CHANNELS are harmless status pings that both sides may send.
 */

const { fileURLToPath } = require('url');

const SHARED_CHANNELS = new Set(['hub:network-status-changed']);

function channelScope(channel) {
  if (SHARED_CHANNELS.has(channel)) return 'shared';
  if (channel.startsWith('ai-view:')) return 'ai-view';
  if (channel.startsWith('hub:') || channel.startsWith('agent:')) return 'shell';
  return 'unknown';
}

function safeFrameUrl(event) {
  try {
    const frame = event && event.senderFrame;
    return frame && typeof frame.url === 'string' ? frame.url : '';
  } catch (_) {
    // Accessing senderFrame on a frame that navigated away or was destroyed can throw
    return '';
  }
}

/**
 * True when `url` is the shell page file (ignoring ?query and #hash). Compared as file paths so
 * drive-letter case and percent-encoding differences on Windows do not matter.
 */
function isShellPageUrl(url, shellFilePath, platform = process.platform) {
  if (!url || !shellFilePath || !url.startsWith('file:')) return false;
  let filePath;
  try {
    filePath = fileURLToPath(url, { windows: platform === 'win32' });
  } catch (_) {
    return false;
  }
  const norm = (p) => {
    const unified = String(p).replace(/\\/g, '/').replace(/\/+$/, '');
    return platform === 'win32' ? unified.toLowerCase() : unified;
  };
  return norm(filePath) === norm(shellFilePath);
}

/**
 * AI views run https sites, plus the data: error page the main process loads when a site cannot
 * be reached (Chromium does not let a page navigate itself to a data: URL, so only we can load it).
 */
function isAiPageUrl(url) {
  return url.startsWith('https://') || url.startsWith('data:text/html');
}

/**
 * Decide whether `event` may use `channel`.
 * @param {string} channel
 * @param {import('electron').IpcMainEvent | import('electron').IpcMainInvokeEvent} event
 * @param {unknown} payload
 * @param {{
 *   getShellWebContentsId: () => number | null,
 *   shellFilePath: string,
 *   getAiViewBinding: (webContentsId: number) => ({ accountId: string, providerId: string } | null)
 * }} ctx
 * @returns {{ ok: boolean, reason?: string }} `reason` is set when `ok` is false
 */
function authorizeIpcSender(channel, event, payload, ctx) {
  const sender = event && event.sender;
  if (!sender || typeof sender.id !== 'number') return { ok: false, reason: 'no sender' };
  const scope = channelScope(channel);
  const url = safeFrameUrl(event);

  const shellOk = () =>
    sender.id === ctx.getShellWebContentsId() && isShellPageUrl(url, ctx.shellFilePath);

  const aiBinding = () => ctx.getAiViewBinding(sender.id);
  const aiOk = () => Boolean(aiBinding()) && isAiPageUrl(url);

  if (scope === 'shell') {
    return shellOk() ? { ok: true } : { ok: false, reason: 'shell-only channel' };
  }

  if (scope === 'shared') {
    return shellOk() || aiOk() ? { ok: true } : { ok: false, reason: 'unknown sender' };
  }

  if (scope === 'ai-view') {
    const binding = aiBinding();
    if (!binding) return { ok: false, reason: 'not an AI view' };
    if (!isAiPageUrl(url)) return { ok: false, reason: 'insecure origin' };
    if (payload && typeof payload === 'object' && 'accountId' in payload) {
      const claimed = payload.accountId;
      if (claimed != null && claimed !== '' && claimed !== binding.accountId) {
        return { ok: false, reason: 'account mismatch' };
      }
    }
    return { ok: true };
  }

  return { ok: false, reason: 'unknown channel' };
}

/**
 * Wrap ipcMain so every handler registered through it is checked first.
 * Rejected invoke() calls throw (the renderer sees a rejected promise); rejected send() calls are
 * dropped. Each distinct rejection is logged once to keep the console readable.
 */
function createGuardedIpc(ipcMain, ctx, { log = console.warn } = {}) {
  const logged = new Set();
  const report = (channel, reason) => {
    const key = `${channel}|${reason}`;
    if (logged.has(key)) return;
    logged.add(key);
    log(`[ipc-guard] blocked ${channel}: ${reason}`);
  };

  return {
    handle(channel, listener) {
      ipcMain.handle(channel, (event, ...args) => {
        const verdict = authorizeIpcSender(channel, event, args[0], ctx);
        if (!verdict.ok) {
          report(channel, verdict.reason);
          throw new Error('IPC call not allowed from this page');
        }
        return listener(event, ...args);
      });
    },
    on(channel, listener) {
      ipcMain.on(channel, (event, ...args) => {
        const verdict = authorizeIpcSender(channel, event, args[0], ctx);
        if (!verdict.ok) {
          report(channel, verdict.reason);
          return;
        }
        listener(event, ...args);
      });
    }
  };
}

const MAX_EMAIL_LENGTH = 254;
const EMAIL_RE = /^[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[^\s@<>()"',;:]{2,}$/;

/** Returns a trimmed email, or '' when the value is not a plausible address. */
function sanitizeEmail(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_EMAIL_LENGTH || !EMAIL_RE.test(trimmed)) return '';
  return trimmed;
}

/** Keep only finite numeric layout fields and the overlay flag. */
function sanitizeLayoutMetrics(metrics) {
  const out = {};
  if (!metrics || typeof metrics !== 'object') return out;
  for (const key of ['x', 'y', 'width', 'height']) {
    const n = Number(metrics[key]);
    if (Number.isFinite(n)) out[key] = Math.max(0, Math.min(100_000, Math.round(n)));
  }
  if (typeof metrics.overlayOpen === 'boolean') out.overlayOpen = metrics.overlayOpen;
  return out;
}

module.exports = {
  SHARED_CHANNELS,
  channelScope,
  isShellPageUrl,
  isAiPageUrl,
  authorizeIpcSender,
  createGuardedIpc,
  sanitizeEmail,
  sanitizeLayoutMetrics
};
