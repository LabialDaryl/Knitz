'use strict';

const { ipcRenderer, webFrame } = require('electron');
const {
  extractPartialToolJsonFields,
  isFileInputAcceptCompatible
} = require('./stream-parsing');
const {
  isGooglePopupRetryPromptText,
  evaluateSsoStepAttempt
} = require('./sso-helper');
const {
  classifyFetchConnectivityError
} = require('./connectivity-helper');
const {
  getSelectors,
  providerForHostname,
  isChatPagePath,
  isConversationPath,
  createSelectorHealthTracker,
  isFeatureVerified,
  getLimitTextPattern,
  usesPageAuth,
  decidePageAuthState,
  SIGN_IN_BUTTON_TEXT
} = require('./providers/selectors');

function parseArg(prefix) {
  const found = (process.argv || []).find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : '';
}

const ACCOUNT_ID = parseArg('--ai-hub-account-id=');
const PROVIDER_ID = parseArg('--ai-hub-provider-id=');
const INITIAL_EMAIL = parseArg('--ai-hub-account-email=');
const INITIAL_HAS_GOOGLE = parseArg('--ai-hub-has-google-sso=') === '1';
const INITIAL_AUTOCONNECT = parseArg('--ai-hub-autoconnect-sso=') !== '0';

let accountConfig = {
  email: INITIAL_EMAIL || '',
  autoFillLoginEmail: true,
  hasGoogleSso: INITIAL_HAS_GOOGLE,
  isProviderAuthed: false,
  autoConnectSso: INITIAL_AUTOCONNECT
};

let contextSyncMeta = {
  contextId: 'ephemeral_active',
  contextName: 'Current Active Session',
  contextType: 'ephemeral',
  revision: 0,
  syncedRevision: 0,
  needsHandoff: false,
  interceptInPageNewChat: false
};

let directAgentMeta = {
  enabled: false,
  seeded: false,
  viewKey: '',
  workspaceName: null
};
let lastObservedChatHref = '';

let autoFilledOnThisUrl = '';
let lastReportedEmail = '';
let lastLimitReportKey = '';
let lastLimitReportAt = 0;
let lastUsagePercent = null;

// Prevent double-wrapping during auto-resubmit after JIT handoff injection
let handoffBypassUntil = 0;
let handoffInProgress = false;

// Track DOM-level streaming fallback (critical for XHR streams like Gemini and rendered artifacts)
let lastDomUserText = '';
let lastDomAssistantHash = '';
let domStreamingText = '';
let domSettleTimer = null;
let sseActiveUntil = 0;

ipcRenderer.on('ai-view:config', (_event, cfg) => {
  if (cfg && typeof cfg === 'object') {
    accountConfig = { ...accountConfig, ...cfg };
    tryAutoFillLoginEmail();
    tryAutoConnectGoogleSso();
  }
});

ipcRenderer.on('ai-view:context-sync', (_event, meta) => {
  if (meta && typeof meta === 'object') {
    contextSyncMeta = { ...contextSyncMeta, ...meta };
  }
});

ipcRenderer.on('ai-view:agent-direct-config', (_event, cfg) => {
  if (cfg && typeof cfg === 'object') {
    directAgentMeta = { ...directAgentMeta, ...cfg };
  }
});

ipcRenderer.on('ai-view:inject-and-send', async (_event, payload) => {
  const requestId = payload && payload.requestId;
  if (!payload || !payload.combinedPrompt) {
    if (requestId) ipcRenderer.send('ai-view:inject-and-send-ack', { requestId, ok: false, error: 'Empty handoff prompt' });
    return;
  }
  const { hostname, pathname } = window.location;
  if (isLoginHost(hostname, pathname)) {
    if (requestId) ipcRenderer.send('ai-view:inject-and-send-ack', { requestId, ok: false, isLoginPage: true, error: 'Account requires sign-in' });
    return;
  }
  const editor = await waitForComposerElement(payload.timeoutMs || 9500);
  if (!editor) {
    if (requestId) ipcRenderer.send('ai-view:inject-and-send-ack', { requestId, ok: false, error: 'Chat composer not ready yet' });
    return;
  }
  const beforeTurns = queryConversationDomTurns();
  const beforeImageUrls = collectVisibleGeneratedImageUrls();
  if (payload.markDirectAgentSeeded || directAgentMeta.enabled) {
    directAgentMeta.seeded = true;
  }
  const ok = await applyHandoffToComposerAndSubmit({
    combinedPrompt: payload.combinedPrompt,
    attachments: payload.attachments || [],
    badgeLabel: payload.badgeLabel || 'AI Hub: resuming interrupted task'
  });
  if (ok && directAgentMeta.enabled) {
    const watchId = `direct_resume_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    startActiveAgentTurnWatcher({
      requestId: watchId,
      expectImage: false,
      isDirectAgent: true,
      beforeAssistantText: beforeTurns.lastAssistantText || '',
      beforeImageUrls
    });
  }
  if (requestId) {
    ipcRenderer.send('ai-view:inject-and-send-ack', { requestId, ok: Boolean(ok) });
  }
});

let activeAgentWatch = null;

function isProviderStillGenerating() {
  if (!document || !document.body) return false;
  for (const sel of getSelectors('stopButton', window.location.hostname)) {
    const el = document.querySelector(sel);
    if (el && isElementVisible(el)) return true;
  }
  return false;
}

function hasCompleteAgentToolPayload(text) {
  const s = String(text || '').trim();
  if (!s) return false;
  const fenceRe = /```[a-z0-9_-]*[ \t]*\r?\n([\s\S]*?)```/gi;
  let m;
  while ((m = fenceRe.exec(s)) !== null) {
    const body = String(m[1] || '').trim();
    if (body.startsWith('{') && body.includes('"tool_calls"')) {
      try {
        const obj = JSON.parse(body);
        if (obj && Array.isArray(obj.tool_calls) && obj.tool_calls.length > 0) return true;
      } catch (_) {}
    }
  }
  const idx = s.search(/\{\s*"tool_calls"\s*:/);
  if (idx >= 0) {
    let depth = 0;
    let inStr = false;
    let esc = false;
    for (let i = idx; i < s.length; i++) {
      const ch = s[i];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
      } else if (ch === '"') {
        inStr = true;
      } else if (ch === '{') {
        depth++;
      } else if (ch === '}') {
        depth--;
        if (depth === 0) {
          try {
            const obj = JSON.parse(s.slice(idx, i + 1));
            if (obj && Array.isArray(obj.tool_calls) && obj.tool_calls.length > 0) return true;
          } catch (_) {}
          break;
        }
      }
    }
  }
  return false;
}

function looksLikeIncompleteToolStream(text) {
  const s = String(text || '');
  if (!s) return false;
  if (/```agent_tool/i.test(s) || /\{\s*"tool_calls"\s*:/.test(s)) {
    return !hasCompleteAgentToolPayload(s);
  }
  return false;
}

function pickBestTurnText(sseText, domText) {
  const a = String(sseText || '').trim();
  const b = String(domText || '').trim();
  if (!a) return b;
  if (!b) return a;
  const aComplete = hasCompleteAgentToolPayload(a);
  const bComplete = hasCompleteAgentToolPayload(b);
  if (aComplete && !bComplete) return a;
  if (bComplete && !aComplete) return b;
  return b.length > a.length ? b : a;
}

function getLatestAssistantContainer() {
  if (!document || !document.body) return null;
  for (const sel of getSelectors('assistantContainer', window.location.hostname)) {
    const nodes = document.querySelectorAll(sel);
    if (nodes.length > 0) return nodes[nodes.length - 1];
  }
  return null;
}

function collectVisibleGeneratedImageUrls() {
  const urls = new Set();
  if (!document || !document.body) return urls;
  for (const img of document.querySelectorAll('img')) {
    const src = img.currentSrc || img.src || '';
    if (!src) continue;
    const w = img.naturalWidth || img.width || 0;
    const h = img.naturalHeight || img.height || 0;
    if (w >= 160 && h >= 160) urls.add(src);
  }
  return urls;
}

async function captureImageAsDataUrl(img) {
  const src = img.currentSrc || img.src || '';
  if (!src) return null;
  if (src.startsWith('data:image/')) return src;

  try {
    const res = await window.fetch(src, { credentials: 'include' });
    if (res.ok) {
      const blob = await res.blob();
      if (blob && blob.size > 0 && blob.size <= 15 * 1024 * 1024) {
        const dataUrl = await new Promise((resolve) => {
          const fr = new FileReader();
          fr.onload = () => resolve(String(fr.result || ''));
          fr.onerror = () => resolve(null);
          fr.readAsDataURL(blob);
        });
        if (dataUrl && dataUrl.startsWith('data:image/')) return dataUrl;
      }
    }
  } catch (_) {}

  try {
    if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return canvas.toDataURL('image/png');
    }
  } catch (_) {}

  return null;
}

async function extractNewAssistantImages(beforeUrls) {
  if (!document || !document.body) return [];
  const container = getLatestAssistantContainer() || document.body;
  const imgs = [...container.querySelectorAll('img'), ...document.querySelectorAll('img')];
  const seen = new Set();
  const out = [];

  for (const img of imgs) {
    const src = img.currentSrc || img.src || '';
    if (!src || seen.has(src)) continue;
    if (beforeUrls && beforeUrls.has(src)) continue;
    const alt = String(img.alt || '').toLowerCase();
    if (/avatar|profile\s*pic|user\s*icon|logo/i.test(alt)) continue;
    const w = img.naturalWidth || 0;
    const h = img.naturalHeight || 0;
    if (!img.complete || w < 192 || h < 192) continue;

    seen.add(src);
    const dataUrl = await captureImageAsDataUrl(img);
    out.push({
      src,
      dataUrl,
      width: w,
      height: h,
      alt: img.alt || ''
    });
    if (out.length >= 4) break;
  }
  return out;
}

function startActiveAgentTurnWatcher({ requestId, expectImage = false, isDirectAgent = false, beforeAssistantText = '', beforeImageUrls = new Set() }) {
  if (activeAgentWatch && activeAgentWatch.stop) {
    activeAgentWatch.stop();
  }

  let finished = false;
  let sseText = '';
  let sseInFlight = false;
  let sseCompleted = false;
  let sseCompletedAt = 0;
  let lastSseAt = 0;
  let sawActivity = false;
  let stableSince = 0;
  let lastSeenText = '';
  const startedAt = Date.now();

  const finishTurn = async ({ text, rateLimited = false, reason = null } = {}) => {
    if (finished) return;
    finished = true;
    clearInterval(pollId);
    if (activeAgentWatch && activeAgentWatch.requestId === requestId) {
      activeAgentWatch = null;
    }
    const domTurns = queryConversationDomTurns();
    const domText = domTurns.lastAssistantText && domTurns.lastAssistantText !== beforeAssistantText
      ? domTurns.lastAssistantText
      : '';
    const candidateSse = pickBestTurnText(text || '', sseText);
    const finalText = pickBestTurnText(candidateSse, domText);
    const images = await extractNewAssistantImages(beforeImageUrls);
    const artifacts = scrapeRenderedArtifactsFromDom();
    ipcRenderer.send('ai-view:agent-turn-done', {
      requestId,
      isDirectAgent: Boolean(isDirectAgent),
      accountId: ACCOUNT_ID,
      providerId: PROVIDER_ID,
      text: finalText,
      images,
      artifacts,
      rateLimited: Boolean(rateLimited),
      reason: reason || null
    });
  };

  const pollId = setInterval(async () => {
    if (finished) return;
    const now = Date.now();
    const elapsed = now - startedAt;
    const generating = isProviderStillGenerating();
    if (generating) sawActivity = true;

    const domTurns = queryConversationDomTurns();
    const domText = domTurns.lastAssistantText && domTurns.lastAssistantText !== beforeAssistantText
      ? domTurns.lastAssistantText
      : '';
    const bestText = pickBestTurnText(sseText, domText);

    if (bestText && bestText !== lastSeenText) {
      lastSeenText = bestText;
      sawActivity = true;
      stableSince = now;
      ipcRenderer.send('ai-view:agent-turn-progress', {
        requestId,
        accountId: ACCOUNT_ID,
        providerId: PROVIDER_ID,
        text: bestText
      });
    }

    let hasNewImage = false;
    if (expectImage || !generating) {
      const curImgs = collectVisibleGeneratedImageUrls();
      for (const u of curImgs) {
        if (!beforeImageUrls.has(u)) {
          hasNewImage = true;
          sawActivity = true;
          break;
        }
      }
    }

    if (sseCompleted && !generating) {
      // Wait briefly for React/DOM to paint final tokens before scraping DOM + images
      if (now - sseCompletedAt < 450) return;
      if (expectImage && !hasNewImage && elapsed < 45_000) {
        if (!stableSince) stableSince = now;
        if (now - stableSince < 7000) return;
      }
      await finishTurn({ text: bestText });
      return;
    }

    // Never cut off an active SSE stream just because of a brief 2-second model pause
    if (sseInFlight && now - lastSseAt < 18_000) {
      return;
    }

    if (!generating && sawActivity && (bestText || hasNewImage)) {
      if (!stableSince) stableSince = now;
      let settleNeed = 2800;
      if (expectImage && !hasNewImage) settleNeed = 7500;
      else if (looksLikeIncompleteToolStream(bestText)) settleNeed = 6500;
      if (now - stableSince >= settleNeed) {
        await finishTurn({ text: bestText });
      }
    }
  }, 550);

  activeAgentWatch = {
    requestId,
    onSseStart: () => {
      sseInFlight = true;
      sawActivity = true;
      lastSseAt = Date.now();
      stableSince = Date.now();
    },
    onSseProgress: (txt) => {
      sseInFlight = true;
      lastSseAt = Date.now();
      if (txt && txt.length >= sseText.length) {
        sseText = txt;
        sawActivity = true;
        stableSince = Date.now();
        ipcRenderer.send('ai-view:agent-turn-progress', {
          requestId,
          accountId: ACCOUNT_ID,
          providerId: PROVIDER_ID,
          text: sseText
        });
      }
    },
    onSseComplete: (txt) => {
      if (txt && txt.length >= sseText.length) sseText = txt;
      sseInFlight = false;
      sawActivity = true;
      sseCompleted = true;
      sseCompletedAt = Date.now();
      stableSince = Date.now();
    },
    onSseNonFatalEnd: (txt) => {
      if (txt && txt.length >= sseText.length) sseText = txt;
      sseInFlight = false;
      sawActivity = true;
      stableSince = Date.now();
    },
    onRateLimit: (reason) => {
      sseInFlight = false;
      finishTurn({ text: sseText, rateLimited: true, reason });
    },
    stop: () => {
      finished = true;
      sseInFlight = false;
      clearInterval(pollId);
    }
  };
}

ipcRenderer.on('ai-view:agent-send', async (_event, payload) => {
  const requestId = payload && payload.requestId;
  if (!payload || !payload.prompt) {
    if (requestId) ipcRenderer.send('ai-view:agent-send-ack', { requestId, ok: false, error: 'Empty agent prompt.' });
    return;
  }
  const editor = await waitForComposerElement(payload.timeoutMs || 8500);
  if (!editor) {
    if (requestId) {
      ipcRenderer.send('ai-view:agent-send-ack', {
        requestId,
        ok: false,
        error: 'Could not find a chat input box on the active AI page. Sign in and open a chat first.'
      });
    }
    return;
  }
  const beforeTurns = queryConversationDomTurns();
  const beforeImageUrls = collectVisibleGeneratedImageUrls();
  if (payload.markSeeded) {
    directAgentMeta.seeded = true;
  }
  try {
    const ok = await applyHandoffToComposerAndSubmit({
      combinedPrompt: payload.prompt,
      attachments: Array.isArray(payload.attachments) ? payload.attachments : [],
      badgeLabel: payload.badgeLabel || 'AI Hub Agent: sending step'
    });
    if (ok && requestId) {
      startActiveAgentTurnWatcher({
        requestId,
        expectImage: Boolean(payload.expectImage),
        isDirectAgent: Boolean(payload.isDirectAgent),
        beforeAssistantText: beforeTurns.lastAssistantText || '',
        beforeImageUrls
      });
    }
    if (requestId) {
      ipcRenderer.send('ai-view:agent-send-ack', {
        requestId,
        ok: Boolean(ok),
        error: ok ? null : 'Could not submit prompt to active AI page.'
      });
    }
  } catch (err) {
    if (requestId) {
      ipcRenderer.send('ai-view:agent-send-ack', {
        requestId,
        ok: false,
        error: err && err.message ? err.message : 'Agent send failed.'
      });
    }
  }
});

ipcRenderer.on('ai-view:agent-cancel', () => {
  if (activeAgentWatch && activeAgentWatch.stop) {
    activeAgentWatch.stop();
    activeAgentWatch = null;
  }
});

function setNativeInputValue(input, value) {
  const proto =
    input.tagName === 'TEXTAREA'
      ? (window.HTMLTextAreaElement && window.HTMLTextAreaElement.prototype)
      : (window.HTMLInputElement && window.HTMLInputElement.prototype);
  const descriptor = proto ? Object.getOwnPropertyDescriptor(proto, 'value') : null;
  if (descriptor && descriptor.set) {
    descriptor.set.call(input, value);
  } else {
    input.value = value;
  }
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function showSubtleBadge(message, durationMs = 2800) {
  try {
    if (!document || !document.body) return;
    const existing = document.getElementById('__ai_hub_status_badge');
    if (existing) existing.remove();

    const badge = document.createElement('div');
    badge.id = '__ai_hub_status_badge';
    badge.textContent = message;
    Object.assign(badge.style, {
      position: 'fixed',
      bottom: '16px',
      right: '16px',
      zIndex: '2147483647',
      background: '#18181b',
      color: '#e4e4e7',
      border: '1px solid #3f3f46',
      borderRadius: '8px',
      padding: '7px 12px',
      fontSize: '12px',
      fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
      boxShadow: '0 8px 24px rgba(0,0,0,0.42)',
      pointerEvents: 'none',
      opacity: '0.96',
      transition: 'opacity 0.25s ease'
    });
    document.body.appendChild(badge);
    setTimeout(() => {
      badge.style.opacity = '0';
      setTimeout(() => badge.remove(), 300);
    }, durationMs);
  } catch (_) {}
}

function isLoginHost(hostname, pathname) {
  if (hostname === 'accounts.google.com') return true;
  if (hostname === 'auth.openai.com' || hostname === 'auth0.openai.com') return true;
  if (hostname.endsWith('claude.ai') && pathname.startsWith('/login')) return true;
  if (hostname.endsWith('chatgpt.com') && pathname.includes('/auth')) return true;
  if (hostname === 'chat.deepseek.com' && /^\/(sign_in|sign_up)/.test(pathname)) return true;
  if (hostname === 'chat.qwen.ai' && pathname.startsWith('/auth')) return true;
  if (hostname === 'accounts.x.ai') return true;
  return false;
}

function highlightMatchingGoogleChooserAccount(targetEmail) {
  if (!targetEmail || !document || !document.body) return false;
  const low = targetEmail.trim().toLowerCase();
  const candidates = document.querySelectorAll('[data-identifier], [data-email]');
  for (const el of candidates) {
    const val = String(el.getAttribute('data-identifier') || el.getAttribute('data-email') || '').trim().toLowerCase();
    if (val === low) {
      const row = el.closest('li, [role="link"], [role="button"]') || el;
      if (!row.dataset.aiHubHighlighted) {
        row.dataset.aiHubHighlighted = '1';
        row.style.outline = '2px solid #10b981';
        row.style.outlineOffset = '-2px';
        row.style.borderRadius = '8px';
        row.style.background = 'rgba(16, 185, 129, 0.08)';
        try {
          row.scrollIntoView({ block: 'center', behavior: 'smooth' });
        } catch (_) {}
        showSubtleBadge(`AI Hub: click ${targetEmail} to connect this account`, 4500);
      }
      return true;
    }
  }
  return false;
}

function tryAutoFillLoginEmail() {
  if (!accountConfig.autoFillLoginEmail || !accountConfig.email) return;
  if (!document || !document.body) return;

  const { hostname, pathname, href } = window.location;
  if (!isLoginHost(hostname, pathname)) return;

  if (hostname === 'accounts.google.com') {
    highlightMatchingGoogleChooserAccount(accountConfig.email);
  }

  if (autoFilledOnThisUrl === href) return;

  for (const sel of getSelectors('loginEmailInput', hostname)) {
    const input = document.querySelector(sel);
    if (!input) continue;
    const rect = input.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    if (input.value && input.value.trim().length > 0) {
      autoFilledOnThisUrl = href;
      return;
    }
    setNativeInputValue(input, accountConfig.email);
    autoFilledOnThisUrl = href;
    showSubtleBadge(`AI Hub: pre-filled ${accountConfig.email}`);
    return;
  }
}

function tryDetectSignedInEmail() {
  if (!document || !document.body) return;
  const emailPattern = /\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/;
  const { hostname } = window.location;

  if (hostname.endsWith('google.com')) {
    const candidates = document.querySelectorAll('a[aria-label*="@"], button[aria-label*="@"], [data-email]');
    for (const el of candidates) {
      const raw = el.getAttribute('data-email') || el.getAttribute('aria-label') || '';
      const m = raw.match(emailPattern);
      if (m) return reportEmail(m[1]);
    }
  }

  const genericEls = document.querySelectorAll('[data-email], [data-testid*="email"], [aria-label*="@"]');
  for (const el of genericEls) {
    const raw = el.getAttribute('data-email') || el.getAttribute('aria-label') || el.textContent || '';
    const m = raw.match(emailPattern);
    if (m) return reportEmail(m[1]);
  }
}

function reportEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean || clean === lastReportedEmail) return;
  if (clean.endsWith('@anthropic.com') || clean.endsWith('@openai.com') || clean.endsWith('@example.com')) {
    return;
  }
  lastReportedEmail = clean;
  ipcRenderer.send('ai-view:detected-email', {
    accountId: ACCOUNT_ID,
    providerId: PROVIDER_ID,
    email: clean
  });
}

function reportDetectedRateLimit(snippet) {
  const cleanSnippet = String(snippet || 'Rate limit reached').trim();
  const now = Date.now();
  if (activeAgentWatch) {
    activeAgentWatch.onRateLimit(cleanSnippet);
  }
  if (cleanSnippet !== lastLimitReportKey || now - lastLimitReportAt > 60_000) {
    lastLimitReportKey = cleanSnippet;
    lastLimitReportAt = now;
    // Flush latest visible DOM partial output & assets before notifying rate-limit cutoff
    captureDomConversationProgress({ forceFlushPartial: true });
    const editor = findComposerElement();
    const rawComposerText = editor ? readComposerText(editor) : '';
    ipcRenderer.send('ai-view:limit-detected', {
      accountId: ACCOUNT_ID,
      providerId: PROVIDER_ID,
      bannerText: cleanSnippet,
      pendingComposerText: rawComposerText
    });
  }
}

function scanForUsageAndRateLimits() {
  if (!document || !document.body) return;
  const { hostname } = window.location;
  const textSample = (document.body.innerText || '').slice(0, 25000);
  if (!textSample) return;

  const usagePctMatch =
    textSample.match(/\b(\d{1,3})%\s+(?:of\s+your\s+(?:session|weekly|daily|5-hour|message)?\s*limit|used)\b/i) ||
    textSample.match(/\bsession\s+limit[^\n]{0,40}?(\d{1,3})%/i);

  if (usagePctMatch) {
    const pct = parseInt(usagePctMatch[1], 10);
    if (pct >= 0 && pct <= 100 && pct !== lastUsagePercent) {
      lastUsagePercent = pct;
      ipcRenderer.send('ai-view:remote-usage', {
        accountId: ACCOUNT_ID,
        providerId: PROVIDER_ID,
        percent: pct,
        label: `${pct}% used`
      });
    }
  }

  // Each site's "out of messages" wording lives in src/providers/selectors.js
  const limitPattern = getLimitTextPattern(hostname);
  const limitMatches = limitPattern ? textSample.match(limitPattern) : null;

  if (limitMatches) {
    reportDetectedRateLimit(limitMatches[0].trim());
  }
}

/* ============================================================================
   1. MAIN-WORLD FETCH / SSE TAP (Captures prompts, streaming tool calls, scripts,
      artifacts, and rate-limit cutoffs mid-stream!)
   ============================================================================ */

const MAIN_WORLD_FETCH_TAP_SCRIPT = `
(() => {
  if (window.__aiHubFetchTapInstalled) return;
  window.__aiHubFetchTapInstalled = true;

  const origFetch = window.fetch;
  if (typeof origFetch !== 'function') return;

  function emit(type, payload) {
    try {
      window.dispatchEvent(new CustomEvent('__ai_hub_stream_event', {
        detail: { type, ...payload }
      }));
    } catch (_) {}
  }

  function matchCompletionEndpoint(url, method) {
    if (String(method || 'GET').toUpperCase() !== 'POST') return null;
    if (/claude\\.ai\\/api\\/organizations\\/[^/]+\\/chat_conversations\\/[^/]+\\/(?:completion|retry_completion)/i.test(url)) {
      return 'claude';
    }
    if (/chatgpt\\.com\\/backend-(?:api|anon)\\/(?:f\\/)?conversation(?:\\?|$)/i.test(url)) {
      return 'gpt';
    }
    if (/gemini\\.google\\.com\\/_\\/BardChatUi\\/data\\/assistant\\.lamda\\.BardFrontendService\\/StreamGenerate/i.test(url)) {
      return 'gemini';
    }
    return null;
  }

  function extractOutgoingUserPrompt(provider, rawBody) {
    if (!rawBody || typeof rawBody !== 'string') return '';
    try {
      if (provider === 'claude') {
        const parsed = JSON.parse(rawBody);
        return typeof parsed.prompt === 'string' ? parsed.prompt : '';
      }
      if (provider === 'gpt') {
        const parsed = JSON.parse(rawBody);
        if (Array.isArray(parsed.messages)) {
          const userMsg = [...parsed.messages].reverse().find((m) => m?.author?.role === 'user');
          const parts = userMsg?.content?.parts;
          if (Array.isArray(parts)) {
            return parts.filter((p) => typeof p === 'string').join('\\n');
          }
        }
      }
    } catch (_) {}
    return '';
  }

  async function tapClaudeSseStream(reader) {
    emit('sse-start', { provider: 'claude' });
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';
    const toolBlocks = new Map(); // index -> { id, name, rawJson, output }
    let interruptedReason = null;
    let interruptedIsRateLimit = false;
    let sawStop = false;
    let lastProgressAt = 0;

    const pushProgress = (force = false) => {
      const now = Date.now();
      if (!force && now - lastProgressAt < 500) return;
      lastProgressAt = now;
      emit('sse-progress', {
        provider: 'claude',
        text: fullText,
        rawToolBlocks: [...toolBlocks.values()]
      });
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\\r?\\n/);
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;
          let evt;
          try {
            evt = JSON.parse(jsonStr);
          } catch (_) {
            continue;
          }

          if (evt.type === 'content_block_start' && evt.content_block) {
            const cb = evt.content_block;
            if (cb.type === 'tool_use') {
              toolBlocks.set(evt.index, {
                id: cb.id || String(evt.index),
                name: cb.name || 'tool_use',
                rawJson: cb.input && Object.keys(cb.input).length > 0 ? JSON.stringify(cb.input) : '',
                output: ''
              });
            } else if (cb.type === 'tool_result' && cb.tool_use_id) {
              for (const tb of toolBlocks.values()) {
                if (tb.id === cb.tool_use_id) {
                  tb.output = typeof cb.content === 'string' ? cb.content : JSON.stringify(cb.content || '');
                }
              }
            }
          } else if (evt.type === 'content_block_delta' && evt.delta) {
            if (evt.delta.type === 'text_delta' && evt.delta.text) {
              fullText += evt.delta.text;
              pushProgress(false);
            } else if (evt.delta.type === 'input_json_delta' && evt.delta.partial_json) {
              const tb = toolBlocks.get(evt.index);
              if (tb) {
                tb.rawJson += evt.delta.partial_json;
                pushProgress(false);
              }
            }
          } else if (evt.type === 'message_stop') {
            sawStop = true;
          } else if (evt.type === 'error' || evt.error) {
            const errType = evt.error?.type || '';
            const errMsg = evt.error?.message || errType || 'Stream error';
            interruptedReason = errMsg;
            if (errType === 'rate_limit_error' || /429|rate\\s*limit|usage\\s*limit|message\\s*limit|limit\\s+reached|too\\s*many|quota/i.test(errMsg)) {
              interruptedIsRateLimit = true;
            }
          }
        }
      }
    } catch (err) {
      interruptedReason = err?.message || 'Stream connection interrupted';
    }

    if (interruptedReason || (!sawStop && (fullText.length > 0 || toolBlocks.size > 0))) {
      emit('sse-interrupted', {
        provider: 'claude',
        reason: interruptedReason || 'Stream cut off before completion',
        isRateLimit: interruptedIsRateLimit,
        text: fullText,
        rawToolBlocks: [...toolBlocks.values()]
      });
    } else {
      emit('sse-complete', {
        provider: 'claude',
        text: fullText,
        rawToolBlocks: [...toolBlocks.values()]
      });
    }
  }

  async function tapGptSseStream(reader) {
    emit('sse-start', { provider: 'gpt' });
    const decoder = new TextDecoder();
    let buffer = '';
    let latestText = '';
    const toolMap = new Map(); // msgId -> { id, name, script, output }
    let sawDone = false;
    let interruptedReason = null;
    let lastProgressAt = 0;
    let lastPatchPath = '/message/content/parts/0';
    let lastPatchOp = 'append';

    const isContentTextPath = (p) => {
      const s = String(p || '');
      return !s || s.includes('/message/content/parts') || s.includes('/message/content/text');
    };

    const pushProgress = () => {
      const now = Date.now();
      if (now - lastProgressAt < 450) return;
      lastProgressAt = now;
      emit('sse-progress', {
        provider: 'gpt',
        text: latestText,
        gptTools: [...toolMap.values()]
      });
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\\r?\\n/);
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload) continue;
          if (payload === '[DONE]') {
            sawDone = true;
            continue;
          }
          let evt;
          try {
            evt = JSON.parse(payload);
          } catch (_) {
            continue;
          }

          if (evt.error) {
            interruptedReason = typeof evt.error === 'string' ? evt.error : (evt.error.message || 'Rate limit error');
            continue;
          }

          if (evt.type === 'message_stream_complete') {
            sawDone = true;
            continue;
          }

          // Track active delta-encoding v1 path/op (bare { v: "..." } repeats the previous path & op)
          if (typeof evt.p === 'string') lastPatchPath = evt.p;
          if (typeof evt.o === 'string') lastPatchOp = evt.o;

          if (typeof evt.v === 'string') {
            const targetPath = typeof evt.p === 'string' ? evt.p : lastPatchPath;
            const targetOp = typeof evt.o === 'string' ? evt.o : lastPatchOp;
            if (targetPath === '/message/status' && evt.v === 'finished_successfully') {
              sawDone = true;
              continue;
            }
            if (isContentTextPath(targetPath)) {
              if (!targetOp || targetOp === 'append') {
                latestText += evt.v;
                pushProgress();
                continue;
              }
              if (targetOp === 'replace' || targetOp === 'add') {
                latestText = evt.v;
                pushProgress();
                continue;
              }
            }
          }
          if (Array.isArray(evt.v)) {
            let patched = false;
            for (const patch of evt.v) {
              if (!patch || typeof patch !== 'object') continue;
              const pp = String(patch.p || '');
              if (pp) lastPatchPath = pp;
              if (typeof patch.o === 'string') lastPatchOp = patch.o;
              if (pp === '/message/status' && patch.v === 'finished_successfully') {
                sawDone = true;
                continue;
              }
              if (typeof patch.v === 'string' && isContentTextPath(pp)) {
                if (patch.o === 'append') {
                  latestText += patch.v;
                  patched = true;
                } else if (patch.o === 'replace' || patch.o === 'add') {
                  latestText = patch.v;
                  patched = true;
                }
              }
            }
            if (patched) {
              pushProgress();
              continue;
            }
          }

          const msg = evt.message || (evt.v && evt.v.message) || null;
          if (msg && msg.author) {
            const role = msg.author.role;
            const recipient = msg.recipient || 'all';
            const contentType = msg.content?.content_type || '';
            const textBody =
              typeof msg.content?.text === 'string'
                ? msg.content.text
                : (Array.isArray(msg.content?.parts) ? msg.content.parts.filter((p) => typeof p === 'string').join('\\n') : '');

            if (msg.status === 'finished_successfully') {
              sawDone = true;
            }

            if (role === 'assistant' && (recipient !== 'all' || contentType === 'code')) {
              const id = msg.id || recipient;
              const prev = toolMap.get(id) || { id, name: recipient !== 'all' ? recipient : 'python', script: '', output: '' };
              if (textBody.length >= prev.script.length) prev.script = textBody;
              toolMap.set(id, prev);
              pushProgress();
            } else if (role === 'tool' && textBody) {
              const lastTool = [...toolMap.values()].pop();
              if (lastTool) {
                lastTool.output = textBody;
              } else {
                toolMap.set(msg.id || 'tool_out', { id: msg.id || 'tool_out', name: msg.author.name || 'tool', script: '', output: textBody });
              }
              pushProgress();
            } else if (role === 'assistant' && textBody) {
              if (textBody.length >= latestText.length) {
                latestText = textBody;
                pushProgress();
              }
            }
          }
        }
      }
    } catch (err) {
      interruptedReason = err?.message || 'Stream interrupted';
    }

    if (interruptedReason) {
      const isRateLimit = /429|rate\\s*limit|too\\s*many|usage\\s*cap|limit\\s*of\\s*messages|quota/i.test(interruptedReason);
      emit('sse-interrupted', {
        provider: 'gpt',
        reason: interruptedReason,
        isRateLimit,
        text: latestText,
        gptTools: [...toolMap.values()]
      });
    } else if (!sawDone && (latestText.length > 0 || toolMap.size > 0)) {
      emit('sse-interrupted', {
        provider: 'gpt',
        reason: 'Stream cut off before completion',
        isRateLimit: false,
        text: latestText,
        gptTools: [...toolMap.values()]
      });
    } else if (sawDone || latestText || toolMap.size > 0) {
      emit('sse-complete', {
        provider: 'gpt',
        text: latestText,
        gptTools: [...toolMap.values()]
      });
    }
  }

  window.fetch = async function(...args) {
    const reqInfo = args[0];
    const reqInit = args[1] || {};
    const url = typeof reqInfo === 'string' ? reqInfo : (reqInfo?.url || '');
    const method = reqInit.method || (typeof reqInfo === 'object' && reqInfo?.method) || 'GET';
    const provider = matchCompletionEndpoint(url, method);

    if (provider && typeof reqInit.body === 'string') {
      const prompt = extractOutgoingUserPrompt(provider, reqInit.body);
      if (prompt) {
        emit('outgoing-prompt', { provider, prompt });
      }
    }

    const res = await origFetch.apply(this, args);

    if (!provider) return res;

    if (!res.ok) {
      if (res.status === 429) {
        emit('sse-interrupted', {
          provider,
          reason: 'HTTP 429 rate limit response',
          isRateLimit: true,
          text: '',
          rawToolBlocks: [],
          gptTools: []
        });
      }
      return res;
    }

    if ((provider === 'claude' || provider === 'gpt') && res.body && typeof res.body.tee === 'function') {
      try {
        const [forPage, forHub] = res.body.tee();
        const reader = forHub.getReader();
        if (provider === 'claude') {
          tapClaudeSseStream(reader);
        } else {
          tapGptSseStream(reader);
        }
        return new Response(forPage, {
          status: res.status,
          statusText: res.statusText,
          headers: res.headers
        });
      } catch (_) {
        return res;
      }
    }

    return res;
  };
})();
`;

function normalizeCapturedToolCalls(detail) {
  const results = [];

  if (Array.isArray(detail.rawToolBlocks)) {
    for (const tb of detail.rawToolBlocks) {
      const parsed = extractPartialToolJsonFields(tb.rawJson || '', tb.name || 'tool_use');
      if (parsed && (parsed.inputScript || tb.output)) {
        results.push({
          id: tb.id || null,
          toolName: parsed.toolName,
          title: parsed.title,
          language: parsed.language,
          inputScript: parsed.inputScript,
          output: tb.output || '',
          status: parsed.isTruncatedJson ? 'interrupted' : undefined
        });
      }
    }
  }

  if (Array.isArray(detail.gptTools)) {
    for (const gt of detail.gptTools) {
      if (gt.script || gt.output) {
        const isCanvas = /canmore|canvas|textdoc/i.test(gt.name || '');
        const trimmedScript = String(gt.script || '').trim();
        const parsedJson = (isCanvas || trimmedScript.startsWith('{'))
          ? extractPartialToolJsonFields(trimmedScript, gt.name || 'canmore')
          : null;
        results.push({
          id: gt.id || null,
          toolName: gt.name || 'python',
          title: (parsedJson && parsedJson.title) || (isCanvas ? 'canvas_document' : ''),
          language: (parsedJson && parsedJson.language) || (isCanvas ? 'markdown' : 'python'),
          inputScript: (parsedJson && parsedJson.inputScript) ? parsedJson.inputScript : (gt.script || ''),
          output: gt.output || '',
          status: (parsedJson && parsedJson.isTruncatedJson) ? 'interrupted' : undefined
        });
      }
    }
  }

  return results;
}

window.addEventListener('__ai_hub_stream_event', (event) => {
  const detail = event && event.detail;
  if (!detail || !detail.type) return;

  if (detail.type === 'outgoing-prompt' && detail.prompt) {
    ipcRenderer.send('ai-view:user-turn', {
      accountId: ACCOUNT_ID,
      providerId: PROVIDER_ID,
      text: detail.prompt
    });
    return;
  }

  if (detail.type === 'sse-start') {
    if (activeAgentWatch) activeAgentWatch.onSseStart();
    return;
  }

  sseActiveUntil = Date.now() + 5000;
  const toolCalls = normalizeCapturedToolCalls(detail);

  if (detail.type === 'sse-progress') {
    if (activeAgentWatch) activeAgentWatch.onSseProgress(detail.text || '');
    ipcRenderer.send('ai-view:stream-progress', {
      accountId: ACCOUNT_ID,
      providerId: PROVIDER_ID,
      partialText: detail.text || '',
      toolCalls
    });
  } else if (detail.type === 'sse-complete') {
    const domArtifacts = scrapeRenderedArtifactsFromDom();
    captureGeneratedAssetsFromDom();
    setTimeout(() => { captureGeneratedAssetsFromDom(); }, 450);
    const domText = queryConversationDomTurns().lastAssistantText || '';
    const finalText = pickBestTurnText(detail.text || '', domText);
    lastDomAssistantHash = domText || finalText;
    domStreamingText = lastDomAssistantHash;
    if (domSettleTimer) {
      clearTimeout(domSettleTimer);
      domSettleTimer = null;
    }
    if (activeAgentWatch) activeAgentWatch.onSseComplete(finalText);
    ipcRenderer.send('ai-view:assistant-turn', {
      accountId: ACCOUNT_ID,
      providerId: PROVIDER_ID,
      text: finalText,
      toolCalls,
      artifacts: domArtifacts,
      status: 'complete'
    });
  } else if (detail.type === 'sse-interrupted') {
    const domArtifacts = scrapeRenderedArtifactsFromDom();
    captureGeneratedAssetsFromDom();
    const isRateLimit = detail.isRateLimit === true || (
      detail.isRateLimit !== false &&
      /429|rate\s*limit|usage\s*limit|usage\s*cap|message\s*limit|too\s*many|quota|limit\s*reached/i.test(detail.reason || '')
    );
    if (activeAgentWatch && !isRateLimit) {
      activeAgentWatch.onSseNonFatalEnd(detail.text || '');
    }
    ipcRenderer.send('ai-view:assistant-turn', {
      accountId: ACCOUNT_ID,
      providerId: PROVIDER_ID,
      text: detail.text || '',
      toolCalls: toolCalls.map((tc) => ({ ...tc, status: 'interrupted' })),
      artifacts: domArtifacts,
      status: 'interrupted',
      interruptReason: detail.reason || 'Rate limit cutoff mid-stream'
    });
    if (isRateLimit) {
      reportDetectedRateLimit(detail.reason || 'Rate limit cutoff mid-stream');
    }
  }
});

/* ============================================================================
   2. UNIVERSAL DOM SCRAPER FOR MESSAGES, ARTIFACTS, CODE BLOCKS & FILE UPLOADS
   ============================================================================ */

function scrapeRenderedArtifactsFromDom() {
  if (!document || !document.body) return [];
  const artifacts = [];
  const seenCode = new Set();

  // 1. Extract explicit code blocks rendered inside assistant turns
  const codeEls = document.querySelectorAll('pre code');
  const recentCodeEls = [...codeEls].slice(-10);

  for (const codeEl of recentCodeEls) {
    const code = (codeEl.textContent || '').trimEnd();
    if (!code || code.length < 20 || seenCode.has(code)) continue;
    const lines = code.split(/\r?\n/);

    const cls = codeEl.className || '';
    const langMatch = cls.match(/language-([a-z0-9_+-]+)/i);
    let language = langMatch ? langMatch[1].toLowerCase() : '';

    // Check header bar inside <pre> or right above <pre> for language or filename label
    const pre = codeEl.closest('pre');
    const container = pre && pre.parentElement;
    const headerCandidates = [];
    if (pre) {
      const innerHeader = pre.querySelector('div, span');
      if (innerHeader && !innerHeader.contains(codeEl)) {
        headerCandidates.push(innerHeader.textContent || '');
      }
      if (pre.previousElementSibling) headerCandidates.push(pre.previousElementSibling.textContent || '');
    }
    if (container && container.previousElementSibling) {
      headerCandidates.push(container.previousElementSibling.textContent || '');
    }
    const headerLabel = headerCandidates.map((s) => s.trim()).filter(Boolean).join(' ').slice(0, 120);

    if (!language && headerLabel) {
      const firstWord = headerLabel.split(/\s+/)[0].toLowerCase();
      if (/^(?:html|css|javascript|js|typescript|ts|python|py|bash|sh|json|sql|yaml|rust|go|svg)$/.test(firstWord)) {
        language = firstWord;
      }
    }

    const fileMatch = headerLabel.match(/([A-Za-z0-9_./-]+\.[A-Za-z0-9]{1,6})\b/);
    if (!fileMatch && (lines.length < 4 || code.length < 40)) continue;
    if (fileMatch && lines.length < 2) continue;
    seenCode.add(code);
    artifacts.push({
      language: language || 'txt',
      filename: fileMatch ? fileMatch[1] : '',
      title: fileMatch ? fileMatch[1] : '',
      content: code
    });
  }

  // 2. Extract Claude side-panel Artifacts / ChatGPT Canvas CodeMirror editors, <pre><code>, or HTML iframe preview
  const panelEditors = document.querySelectorAll(
    '[data-testid*="artifact"] .cm-content, [class*="artifact" i] .cm-content, [class*="canvas" i] .cm-content, ' +
    '[data-testid*="artifact"] pre code, [class*="artifact" i] pre code, [class*="canvas" i] pre code'
  );
  for (const cmEl of [...panelEditors].slice(-5)) {
    const code = (cmEl.innerText || cmEl.textContent || '').trimEnd();
    if (!code || code.length < 40 || seenCode.has(code)) continue;
    seenCode.add(code);
    const panelRoot = cmEl.closest('[data-testid*="artifact"], [class*="artifact" i], [class*="canvas" i]');
    const titleEl = panelRoot && panelRoot.querySelector('[data-testid*="title" i], h1, h2, h3, header');
    const titleTxt = titleEl ? (titleEl.textContent || '').trim().slice(0, 80) : '';
    const fileMatch = titleTxt.match(/([A-Za-z0-9_./-]+\.[A-Za-z0-9]{1,6})\b/);
    artifacts.push({
      language: '',
      filename: fileMatch ? fileMatch[1] : '',
      title: titleTxt || 'artifact',
      content: code
    });
  }

  const panelIframes = document.querySelectorAll('[data-testid*="artifact"] iframe[srcdoc], [class*="artifact" i] iframe[srcdoc]');
  for (const ifr of [...panelIframes].slice(-2)) {
    const htmlCode = (ifr.getAttribute('srcdoc') || '').trimEnd();
    if (!htmlCode || htmlCode.length < 40 || seenCode.has(htmlCode)) continue;
    seenCode.add(htmlCode);
    const panelRoot = ifr.closest('[data-testid*="artifact"], [class*="artifact" i]');
    const titleEl = panelRoot && panelRoot.querySelector('[data-testid*="title" i], h1, h2, h3, header');
    const titleTxt = titleEl ? (titleEl.textContent || '').trim().slice(0, 80) : '';
    const fileMatch = titleTxt.match(/([A-Za-z0-9_./-]+\.[A-Za-z0-9]{1,6})\b/);
    artifacts.push({
      language: 'html',
      filename: fileMatch ? fileMatch[1] : '',
      title: titleTxt || 'artifact.html',
      content: htmlCode
    });
  }

  return artifacts;
}

const capturedGeneratedAssetKeys = new Set();

function captureGeneratedAssetsFromDom() {
  if (!document || !document.body) return;
  const container = getLatestAssistantContainer();

  // 1. Generated images in the latest assistant turn or artifact panel
  const imgRoots = [];
  if (container) imgRoots.push(container);
  for (const panel of document.querySelectorAll('[data-testid*="artifact"], [class*="artifact" i]')) {
    imgRoots.push(panel);
  }
  const seenImgs = new Set();
  let imgIdx = 0;
  for (const root of imgRoots) {
    for (const img of root.querySelectorAll('img')) {
      if (seenImgs.has(img)) continue;
      seenImgs.add(img);
      const src = img.currentSrc || img.src || '';
      if (!src || capturedGeneratedAssetKeys.has(`img::${src}`)) continue;
      const w = img.naturalWidth || img.width || 0;
      const h = img.naturalHeight || img.height || 0;
      if (w < 160 || h < 160) continue;
      if (/avatar|profile|logo|icon/i.test(`${img.className || ''} ${img.alt || ''}`)) continue;
      capturedGeneratedAssetKeys.add(`img::${src}`);
      imgIdx++;
      const altSlug = String(img.alt || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28);
      const filename = `${altSlug || 'generated-image'}-${imgIdx}.png`;
      captureImageAsDataUrl(img).then((dataUrl) => {
        if (!dataUrl) return;
        ipcRenderer.send('ai-view:asset-captured', {
          accountId: ACCOUNT_ID,
          providerId: PROVIDER_ID,
          filename,
          mimeType: 'image/png',
          base64Data: dataUrl,
          kind: 'generated'
        });
      }).catch(() => {});
    }
  }

  // 2. Downloadable generated files (blob URLs, <a download>, or provider file endpoints) across chat & artifact panels
  const links = document.querySelectorAll('a[download], a[href^="blob:"], a[href*="/files/"], a[href*="estuary/content"]');
  for (const link of links) {
    if (link.closest('nav, aside, [role="navigation"]')) continue;
    const href = link.href || '';
    if (!href || capturedGeneratedAssetKeys.has(`link::${href}`)) continue;
    const rawName = (link.getAttribute('download') || link.textContent || '').trim();
    if (!rawName || rawName.length > 120) continue;
    capturedGeneratedAssetKeys.add(`link::${href}`);

    window.fetch(href, { credentials: 'include' })
      .then(async (res) => {
        if (!res.ok) return;
        const blob = await res.blob();
        if (!blob || blob.size === 0 || blob.size > 8 * 1024 * 1024) return;
        const mimeType = blob.type || 'application/octet-stream';
        const isText = /^(?:text\/|application\/(?:json|javascript|xml|sql))/i.test(mimeType) ||
          /\.(?:txt|md|html|css|js|ts|py|json|csv|sql|yml|yaml|sh|xml|svg)$/i.test(rawName);
        if (isText) {
          const textContent = await blob.text();
          ipcRenderer.send('ai-view:asset-captured', {
            accountId: ACCOUNT_ID,
            providerId: PROVIDER_ID,
            filename: rawName,
            mimeType,
            textContent,
            kind: 'generated'
          });
        } else {
          const base64Data = await new Promise((resolve) => {
            const fr = new FileReader();
            fr.onload = () => resolve(String(fr.result || ''));
            fr.onerror = () => resolve(null);
            fr.readAsDataURL(blob);
          });
          if (base64Data) {
            ipcRenderer.send('ai-view:asset-captured', {
              accountId: ACCOUNT_ID,
              providerId: PROVIDER_ID,
              filename: rawName,
              mimeType,
              base64Data,
              kind: 'generated'
            });
          }
        }
      })
      .catch(() => {});
  }
}

function queryConversationDomTurns() {
  if (!document || !document.body) return { lastUserText: '', lastAssistantText: '' };
  const { hostname } = window.location;
  const userSelectors = getSelectors('userMessage', hostname);
  const assistantSelectors = getSelectors('assistantMessage', hostname);

  let lastUserText = '';
  for (const sel of userSelectors) {
    const nodes = document.querySelectorAll(sel);
    if (nodes.length > 0) {
      lastUserText = (nodes[nodes.length - 1].innerText || '').trim();
      if (lastUserText) break;
    }
  }

  let lastAssistantEl = null;
  for (const sel of assistantSelectors) {
    const nodes = document.querySelectorAll(sel);
    if (nodes.length > 0) {
      lastAssistantEl = nodes[nodes.length - 1];
      break;
    }
  }

  let lastAssistantText = '';
  if (lastAssistantEl) {
    // Reconstruct markdown fences around <pre><code> blocks so code blocks stay structured!
    lastAssistantText = serializeAssistantNodeWithCodeFences(lastAssistantEl);
  }

  return { lastUserText, lastAssistantText };
}

function serializeAssistantNodeWithCodeFences(rootEl) {
  if (!rootEl) return '';
  const clone = rootEl.cloneNode(true);
  const pres = clone.querySelectorAll('pre');
  for (const pre of pres) {
    const codeEl = pre.querySelector('code');
    const codeText = (codeEl ? codeEl.textContent : pre.textContent || '').trimEnd();
    const cls = codeEl ? (codeEl.className || '') : '';
    const langMatch = cls.match(/language-([a-z0-9_+-]+)/i);
    let lang = langMatch ? langMatch[1].toLowerCase() : '';
    if (!lang && codeEl) {
      // ChatGPT renders the language label (e.g. "agent_tool") in a header bar inside <pre> before <code>
      const headerNode = pre.querySelector('div, span');
      if (headerNode && !headerNode.contains(codeEl)) {
        const firstTok = (headerNode.textContent || '').trim().split(/\s+/)[0].toLowerCase();
        if (/^(?:agent_tool|json|html|css|js|javascript|ts|typescript|python|py|bash|sh|sql|yaml|svg)$/.test(firstTok)) {
          lang = firstTok;
        }
      }
    }
    const fenced = `\n\`\`\`${lang}\n${codeText}\n\`\`\`\n`;
    pre.replaceWith(document.createTextNode(fenced));
  }
  // Strip screen-reader prefixes, action buttons, toolbars, and timestamps before reading text
  for (const junk of clone.querySelectorAll('.sr-only, button, [role="toolbar"], time, svg, [data-testid*="action"], [data-testid*="feedback"]')) {
    junk.remove();
  }
  return (clone.innerText || clone.textContent || '')
    .replace(/^(?:Claude responded:|ChatGPT said:)\s*/i, '')
    .trim();
}

function captureDomConversationProgress({ forceFlushPartial = false } = {}) {
  captureGeneratedAssetsFromDom();

  // Skip redundant DOM turn commits while SSE stream tap is actively driving updates
  if (!forceFlushPartial && Date.now() < sseActiveUntil) return;

  const { lastUserText, lastAssistantText } = queryConversationDomTurns();

  if (lastUserText && lastUserText !== lastDomUserText) {
    lastDomUserText = lastUserText;
    ipcRenderer.send('ai-view:user-turn', {
      accountId: ACCOUNT_ID,
      providerId: PROVIDER_ID,
      text: lastUserText
    });
  }

  if (!lastAssistantText) return;

  if (forceFlushPartial && lastAssistantText !== lastDomAssistantHash) {
    const artifacts = scrapeRenderedArtifactsFromDom();
    ipcRenderer.send('ai-view:stream-progress', {
      accountId: ACCOUNT_ID,
      providerId: PROVIDER_ID,
      partialText: lastAssistantText,
      artifacts
    });
    return;
  }

  if (lastAssistantText !== domStreamingText) {
    domStreamingText = lastAssistantText;
    const artifacts = scrapeRenderedArtifactsFromDom();
    ipcRenderer.send('ai-view:stream-progress', {
      accountId: ACCOUNT_ID,
      providerId: PROVIDER_ID,
      partialText: domStreamingText,
      artifacts
    });

    if (domSettleTimer) clearTimeout(domSettleTimer);
    domSettleTimer = setTimeout(() => {
      if (Date.now() < sseActiveUntil) return;
      if (domStreamingText && domStreamingText !== lastDomAssistantHash) {
        lastDomAssistantHash = domStreamingText;
        const settledArtifacts = scrapeRenderedArtifactsFromDom();
        ipcRenderer.send('ai-view:assistant-turn', {
          accountId: ACCOUNT_ID,
          providerId: PROVIDER_ID,
          text: domStreamingText,
          artifacts: settledArtifacts,
          status: 'complete'
        });
      }
    }, 2200);
  }
}

function captureFileListAsAssets(fileList, kind = 'uploaded') {
  if (!fileList || fileList.length === 0) return;
  const editor = findComposerElement();
  const promptHint = editor ? readComposerText(editor) : '';
  for (const file of fileList) {
    if (!file || !file.name || file.size > 8 * 1024 * 1024) continue;
    const isText =
      /^(?:text\/|application\/(?:json|javascript|xml|sql|x-sh|x-python))/i.test(file.type || '') ||
      /\.(?:txt|md|html|css|js|ts|jsx|tsx|py|json|csv|sql|yml|yaml|sh|xml|svg)$/i.test(file.name);

    const reader = new FileReader();
    if (isText) {
      reader.onload = () => {
        ipcRenderer.send('ai-view:asset-captured', {
          accountId: ACCOUNT_ID,
          providerId: PROVIDER_ID,
          filename: file.name,
          mimeType: file.type || 'text/plain',
          textContent: String(reader.result || ''),
          promptText: promptHint,
          kind
        });
      };
      reader.readAsText(file);
    } else {
      reader.onload = () => {
        ipcRenderer.send('ai-view:asset-captured', {
          accountId: ACCOUNT_ID,
          providerId: PROVIDER_ID,
          filename: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64Data: String(reader.result || ''),
          promptText: promptHint,
          kind
        });
      };
      reader.readAsDataURL(file);
    }
  }
}

/* ============================================================================
   3. JUST-IN-TIME SMART HANDOFF & IN-PAGE NEW-CHAT INTERCEPTOR
   ============================================================================ */

function findComposerElement() {
  if (!document) return null;
  for (const sel of getSelectors('composer', window.location.hostname)) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width > 40 && rect.height > 12) return el;
  }
  return null;
}

function findSendButton() {
  if (!document) return null;
  for (const sel of getSelectors('sendButton', window.location.hostname)) {
    const btn = document.querySelector(sel);
    if (btn && !btn.disabled && isElementVisible(btn)) return btn;
  }
  return null;
}

function readComposerText(el) {
  if (!el) return '';
  if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
    return (el.value || '').trim();
  }
  return (el.innerText || el.textContent || '').trim();
}

function writeComposerText(el, newText) {
  if (!el) return false;
  el.focus();

  if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
    setNativeInputValue(el, newText);
    return true;
  }

  // Select all contents inside ProseMirror / Quill / contenteditable and replace via native editing command or paste
  const selection = window.getSelection();
  if (selection) {
    const range = document.createRange();
    range.selectNodeContents(el);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  let applied = false;
  try {
    const dt = new DataTransfer();
    dt.setData('text/plain', newText);
    const pasteEvt = new ClipboardEvent('paste', {
      clipboardData: dt,
      bubbles: true,
      cancelable: true
    });
    el.dispatchEvent(pasteEvt);
    if (pasteEvt.defaultPrevented) {
      applied = true;
    }
  } catch (_) {}

  if (!applied) {
    try {
      applied = document.execCommand('insertText', false, newText);
    } catch (_) {}
  }

  if (!applied) {
    el.textContent = newText;
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: newText }));
  }

  return true;
}

async function waitForComposerElement(timeoutMs = 4000) {
  const existing = findComposerElement();
  if (existing) return existing;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 150));
    const el = findComposerElement();
    if (el) return el;
  }
  return null;
}

function getComposerScopeContainer(editor) {
  if (!editor) return document.body;
  const form = editor.closest('form');
  if (form) return form;
  let cur = editor;
  for (let i = 0; i < 4 && cur && cur.parentElement && cur.parentElement !== document.body; i++) {
    cur = cur.parentElement;
    if (cur.querySelector('button')) {
      const r = cur.getBoundingClientRect();
      if (r.height > 40 && r.height < window.innerHeight * 0.65) {
        return cur;
      }
    }
  }
  return editor.parentElement || document.body;
}

function countComposerAttachmentIndicators(editor) {
  const scope = getComposerScopeContainer(editor);
  if (!scope) return 0;
  const matches = scope.querySelectorAll([
    '[data-testid*="attachment" i]',
    '[data-testid*="file-tile" i]',
    '[data-testid*="uploaded-file" i]',
    'button[aria-label*="remove file" i]',
    'button[aria-label*="remove attachment" i]',
    'button[aria-label*="delete file" i]',
    '[class*="attachment" i]',
    '[class*="file-chip" i]',
    '[class*="file-card" i]',
    'img[src^="blob:"]',
    'img[src^="data:image/"]'
  ].join(', '));
  let visibleCount = 0;
  for (const el of matches) {
    if (el === editor || editor.contains(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 8 && r.height > 8) visibleCount++;
  }
  return visibleCount;
}

function hasActiveUploadInComposer(editor) {
  const scope = getComposerScopeContainer(editor);
  if (!scope) return false;
  const spinners = scope.querySelectorAll('[role="progressbar"], [aria-busy="true"], [data-testid*="uploading" i]');
  for (const el of spinners) {
    const r = el.getBoundingClientRect();
    if (r.width > 4 && r.height > 4) return true;
  }
  return false;
}

function buildAttachmentDataTransfer(attachments = []) {
  const dt = new DataTransfer();
  const files = [];
  for (const att of attachments) {
    let bytes = null;
    if (att.base64Data) {
      const stripped = String(att.base64Data).replace(/^data:[^;]+;base64,/, '');
      const binStr = atob(stripped);
      const arr = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) arr[i] = binStr.charCodeAt(i);
      bytes = arr;
    } else if (typeof att.content === 'string' && att.content.length > 0) {
      bytes = new TextEncoder().encode(att.content);
    }
    if (!bytes) continue;
    const file = new File([bytes], att.filename || 'context.txt', {
      type: att.mimeType || 'text/plain'
    });
    dt.items.add(file);
    files.push(file);
  }
  return { dt, files };
}

function findCompatibleFileInputs(files = []) {
  const allInputs = [...document.querySelectorAll('input[type="file"]')];
  return allInputs
    .filter((input) => !input.disabled && isFileInputAcceptCompatible(input.getAttribute('accept'), files))
    .sort((a, b) => {
      // Prefer unrestricted inputs (empty accept or */*) over narrow ones
      const aAcc = (a.getAttribute('accept') || '').trim();
      const bAcc = (b.getAttribute('accept') || '').trim();
      const aUnrestricted = !aAcc || aAcc === '*/*' ? 0 : 1;
      const bUnrestricted = !bAcc || bAcc === '*/*' ? 0 : 1;
      return aUnrestricted - bUnrestricted;
    });
}

async function attachBatchToComposer(editor, attachments = []) {
  if (!Array.isArray(attachments) || attachments.length === 0) {
    return { attachedCount: 0, verified: false, attachedFilenames: new Set() };
  }

  let dt;
  let files;
  try {
    ({ dt, files } = buildAttachmentDataTransfer(attachments));
  } catch (_) {
    return { attachedCount: 0, verified: false, attachedFilenames: new Set() };
  }
  if (!files || files.length === 0) {
    return { attachedCount: 0, verified: false, attachedFilenames: new Set() };
  }

  const scope = getComposerScopeContainer(editor);
  const beforeIndicators = countComposerAttachmentIndicators(editor);
  const hadUploadSpinner = hasActiveUploadInComposer(editor);
  const fileNamesLower = files.map((f) => String(f.name || '').toLowerCase()).filter(Boolean);
  const waitForMount = async (maxMs = 450) => {
    const deadline = Date.now() + maxMs;
    while (Date.now() < deadline) {
      if (countComposerAttachmentIndicators(editor) > beforeIndicators) {
        return true;
      }
      if (!hadUploadSpinner && hasActiveUploadInComposer(editor)) {
        return true;
      }
      if (scope) {
        const scopeText = (scope.textContent || '').toLowerCase();
        if (fileNamesLower.some((fn) => fn.length >= 3 && scopeText.includes(fn))) {
          return true;
        }
      }
      await new Promise((r) => setTimeout(r, 110));
    }
    return false;
  };

  let mounted = false;

  // Strategy 1: Compatible <input type="file">
  const compatibleInputs = findCompatibleFileInputs(files);
  for (const fileInput of compatibleInputs) {
    try {
      fileInput.files = dt.files;
      fileInput.dispatchEvent(new Event('input', { bubbles: true }));
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      if (await waitForMount(520)) {
        mounted = true;
        break;
      }
    } catch (_) {}
  }

  // Strategy 2: Paste DataTransfer directly onto the composer
  if (!mounted && editor) {
    try {
      editor.focus();
      const pasteEvt = new ClipboardEvent('paste', {
        clipboardData: dt,
        bubbles: true,
        cancelable: true
      });
      editor.dispatchEvent(pasteEvt);
      if (await waitForMount(450)) {
        mounted = true;
      }
    } catch (_) {}
  }

  // Strategy 3: Drag-and-drop DataTransfer onto the composer or form dropzone
  if (!mounted && editor) {
    const dropTarget = editor.closest('form') || editor;
    for (const target of [editor, dropTarget]) {
      if (!target) continue;
      try {
        for (const evtName of ['dragenter', 'dragover', 'drop']) {
          target.dispatchEvent(new DragEvent(evtName, {
            dataTransfer: dt,
            bubbles: true,
            cancelable: true
          }));
        }
        if (await waitForMount(450)) {
          mounted = true;
          break;
        }
      } catch (_) {}
    }
  }

  if (!mounted) {
    return { attachedCount: 0, verified: false, attachedFilenames: new Set() };
  }

  // Wait for upload progress indicators to finish before submitting
  const uploadDeadline = Date.now() + 3500;
  while (Date.now() < uploadDeadline && hasActiveUploadInComposer(editor)) {
    await new Promise((r) => setTimeout(r, 180));
  }

  return {
    attachedCount: files.length,
    verified: true,
    attachedFilenames: new Set(fileNamesLower)
  };
}

async function attachFilesToComposer(editor, attachments = []) {
  if (!Array.isArray(attachments) || attachments.length === 0) {
    return { attachedCount: 0, verified: false, attachedFilenames: new Set() };
  }

  const fullAttempt = await attachBatchToComposer(editor, attachments);
  if (fullAttempt.verified) return fullAttempt;

  // If mixed/inline-redundant batch failed (e.g. image-only input or attachment count cap),
  // retry with non-inline attachments, then priority newly created/partial attachments, then binary/images.
  const nonInline = attachments.filter((a) => !a.alreadyInline);
  if (nonInline.length > 0 && nonInline.length < attachments.length) {
    const nonInlineAttempt = await attachBatchToComposer(editor, nonInline);
    if (nonInlineAttempt.verified) return nonInlineAttempt;
  }

  const highPriority = attachments.filter((a) => a.priority === 'high' || a.kind === 'generated' || a.isPartial);
  if (highPriority.length > 0 && highPriority.length < attachments.length) {
    const priorityAttempt = await attachBatchToComposer(editor, highPriority);
    if (priorityAttempt.verified) return priorityAttempt;
  }

  const binaryOrImages = attachments.filter((a) => a.base64Data && (
    /^image\//i.test(a.mimeType || '') || !(typeof a.content === 'string' && a.content.length > 0)
  ));
  if (binaryOrImages.length > 0 && binaryOrImages.length < attachments.length) {
    const binAttempt = await attachBatchToComposer(editor, binaryOrImages);
    if (binAttempt.verified) return binAttempt;
  }

  // Last-resort: attach top-priority newly created/partial items individually so at least critical ones mount
  const individualPool = highPriority.length > 0 ? highPriority : nonInline;
  if (individualPool.length > 1) {
    const mountedNames = new Set();
    let mountedCount = 0;
    for (const att of individualPool.slice(0, 4)) {
      const single = await attachBatchToComposer(editor, [att]);
      if (single.verified) {
        mountedCount += single.attachedCount;
        for (const fn of single.attachedFilenames) mountedNames.add(fn);
      }
    }
    if (mountedCount > 0) {
      return { attachedCount: mountedCount, verified: true, attachedFilenames: mountedNames };
    }
  }

  return { attachedCount: 0, verified: false, attachedFilenames: new Set() };
}

async function waitForSendReadyAfterUpload(timeoutMs = 10_000) {
  // Give the provider UI ~950ms to start async upload/chip rendering, then poll until Send is enabled
  await new Promise((r) => setTimeout(r, 950));
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const sendBtn = findSendButton();
    const uploadingIndicator = document.querySelector('[aria-label*="uploading" i], [data-testid*="upload-progress" i], .animate-spin');
    if (sendBtn && !sendBtn.disabled && !uploadingIndicator) {
      return sendBtn;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return findSendButton();
}

async function applyHandoffToComposerAndSubmit({ combinedPrompt, attachments = [], badgeLabel = '' }) {
  const editor = await waitForComposerElement(6500);
  if (!editor) return false;

  handoffInProgress = true;
  try {
    const attachResult = await attachFilesToComposer(editor, attachments);

    // Include any non-inline text files that were NOT verified as mounted in the UI
    // directly in the prompt so generated files from the previous account are never lost!
    let finalText = combinedPrompt;
    if (attachments.length > 0) {
      const mountedNames = attachResult.attachedFilenames || new Set();
      const fallbackTextFiles = attachments
        .filter((a) => {
          if (a.alreadyInline) return false;
          if (typeof a.content !== 'string' || a.content.length === 0) return false;
          return !attachResult.verified || !mountedNames.has(String(a.filename || '').toLowerCase());
        })
        .map((a) => `\n\n### Attached File: ${a.filename}\n\`\`\`\n${a.content}\n\`\`\``)
        .join('');
      if (fallbackTextFiles) {
        finalText = `${fallbackTextFiles}\n\n${combinedPrompt}`;
      }
    }

    writeComposerText(editor, finalText);
    if (badgeLabel) {
      const attachNote = attachResult.verified ? ` · ${attachResult.attachedCount} file${attachResult.attachedCount === 1 ? '' : 's'} attached` : '';
      showSubtleBadge(`${badgeLabel}${attachNote}`, 3400);
    }

    handoffBypassUntil = Date.now() + (attachResult.verified ? 12_000 : 4500);
    const sendBtn = attachResult.verified
      ? await waitForSendReadyAfterUpload(10_000)
      : await (async () => {
          await new Promise((r) => setTimeout(r, 140));
          let btn = findSendButton();
          if (!btn) {
            const btnDeadline = Date.now() + 1500;
            while (Date.now() < btnDeadline && !btn) {
              await new Promise((r) => setTimeout(r, 150));
              btn = findSendButton();
            }
          }
          return btn;
        })();

    if (sendBtn && !sendBtn.disabled) {
      sendBtn.click();
    } else {
      editor.focus();
      editor.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Enter',
        code: 'Enter',
        keyCode: 13,
        which: 13,
        bubbles: true,
        cancelable: true
      }));
    }
    return true;
  } finally {
    setTimeout(() => {
      handoffInProgress = false;
    }, 300);
  }
}

async function interceptPromptSendForDirectAgent(event) {
  if (!directAgentMeta.enabled) return false;
  if (handoffInProgress || Date.now() < handoffBypassUntil) return false;

  const editor = findComposerElement();
  if (!editor) return false;

  const userPrompt = readComposerText(editor);
  if (!userPrompt) return false;

  const beforeTurns = queryConversationDomTurns();
  const beforeImageUrls = collectVisibleGeneratedImageUrls();
  const reqId = `direct_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  // If this chat is already seeded with local tools AND no shared context handoff is pending, send raw!
  if (directAgentMeta.seeded && !contextSyncMeta.needsHandoff) {
    ipcRenderer.send('ai-view:direct-user-sent', {
      accountId: ACCOUNT_ID,
      providerId: PROVIDER_ID,
      userPrompt
    });
    startActiveAgentTurnWatcher({
      requestId: reqId,
      expectImage: false,
      isDirectAgent: true,
      beforeAssistantText: beforeTurns.lastAssistantText || '',
      beforeImageUrls
    });
    return true;
  }

  // First turn in an unseeded chat OR pending shared-context handoff: wrap cleanly with context + tool protocol
  event.preventDefault();
  event.stopImmediatePropagation();

  handoffInProgress = true;
  try {
    let compiled = null;
    if (contextSyncMeta.needsHandoff) {
      compiled = await ipcRenderer.invoke('ai-view:compile-handoff', {
        accountId: ACCOUNT_ID,
        providerId: PROVIDER_ID,
        userPrompt
      });
      contextSyncMeta.needsHandoff = false;
      contextSyncMeta.syncedRevision = contextSyncMeta.revision;
    }

    const prep = !directAgentMeta.seeded
      ? await ipcRenderer.invoke('ai-view:prepare-direct-agent-prompt', {
          accountId: ACCOUNT_ID,
          providerId: PROVIDER_ID,
          userPrompt
        })
      : { armed: true, needsWrap: false };

    if ((!prep || !prep.armed) && (!compiled || !compiled.needed)) {
      handoffBypassUntil = Date.now() + 2500;
      const sendBtn = findSendButton();
      if (sendBtn) sendBtn.click();
      return true;
    }

    let finalCombined = userPrompt;
    let attachments = [];
    if (compiled && compiled.needed && compiled.combinedPrompt) {
      attachments = compiled.attachments || [];
      if (prep && prep.needsWrap && prep.combinedPrompt) {
        const marker = '\n\n---\nUser request:\n';
        const markerIdx = prep.combinedPrompt.indexOf(marker);
        const headerPart = markerIdx !== -1 ? prep.combinedPrompt.slice(0, markerIdx) : prep.combinedPrompt;
        finalCombined = `${headerPart}\n\n---\n${compiled.combinedPrompt}`;
      } else {
        finalCombined = compiled.combinedPrompt;
      }
    } else if (prep && prep.needsWrap && prep.combinedPrompt) {
      finalCombined = prep.combinedPrompt;
    }

    directAgentMeta.seeded = true;
    const badge = compiled && compiled.needed
      ? `AI Hub: synced ${contextSyncMeta.contextName}`
      : (directAgentMeta.workspaceName
        ? `AI Hub Agent: linked to ${directAgentMeta.workspaceName}`
        : 'AI Hub Agent: local tools active');
    const ok = await applyHandoffToComposerAndSubmit({
      combinedPrompt: finalCombined,
      attachments,
      badgeLabel: badge
    });
    if (ok) {
      startActiveAgentTurnWatcher({
        requestId: reqId,
        expectImage: false,
        isDirectAgent: true,
        beforeAssistantText: beforeTurns.lastAssistantText || '',
        beforeImageUrls
      });
    } else if (compiled && compiled.needed) {
      contextSyncMeta.needsHandoff = true;
    }
  } catch (_) {
    handoffBypassUntil = Date.now() + 2500;
  } finally {
    handoffInProgress = false;
  }
  return true;
}

async function interceptPromptSendForSmartHandoff(event) {
  if (!contextSyncMeta.needsHandoff) return;
  if (handoffInProgress || Date.now() < handoffBypassUntil) return;

  const editor = findComposerElement();
  if (!editor) return;

  const userPrompt = readComposerText(editor);
  if (!userPrompt) return;

  // Pause immediate raw send while compiling smart handoff delta
  event.preventDefault();
  event.stopImmediatePropagation();

  handoffInProgress = true;
  try {
    const compiled = await ipcRenderer.invoke('ai-view:compile-handoff', {
      accountId: ACCOUNT_ID,
      providerId: PROVIDER_ID,
      userPrompt
    });

    contextSyncMeta.needsHandoff = false;
    contextSyncMeta.syncedRevision = contextSyncMeta.revision;

    if (!compiled || !compiled.needed || !compiled.combinedPrompt) {
      handoffBypassUntil = Date.now() + 3000;
      const sendBtn = findSendButton();
      if (sendBtn) sendBtn.click();
      return;
    }

    const savedNote = compiled.stats && compiled.stats.savedPercent > 0
      ? ` (${compiled.stats.savedPercent}% tokens saved)`
      : '';
    const submitted = await applyHandoffToComposerAndSubmit({
      combinedPrompt: compiled.combinedPrompt,
      attachments: compiled.attachments || [],
      badgeLabel: `AI Hub: synced ${contextSyncMeta.contextName}${savedNote}`
    });
    if (!submitted) {
      contextSyncMeta.needsHandoff = true;
    }
  } catch (_) {
    handoffBypassUntil = Date.now() + 3000;
  } finally {
    handoffInProgress = false;
  }
}

function isInPageNewChatTrigger(target) {
  if (!target || typeof target.closest !== 'function') return false;
  const clickable = target.closest('a, button, [role="button"]');
  if (!clickable) return false;

  const href = (clickable.getAttribute('href') || '').trim();
  const testId = (clickable.getAttribute('data-testid') || '').toLowerCase();
  const aria = (clickable.getAttribute('aria-label') || '').toLowerCase();
  const txt = (clickable.textContent || '').trim().toLowerCase();

  if (testId.includes('new-chat') || testId.includes('create-new-chat')) return true;
  if (aria === 'new chat' || aria.startsWith('new chat')) return true;
  if (txt === 'new chat' || txt === 'start new chat') return true;
  if (href === '/new' && window.location.hostname.endsWith('claude.ai') && window.location.pathname !== '/new') {
    return true;
  }
  return false;
}

function installInteractionListeners() {
  // 1. Capture file uploads, drops, and pasted files
  document.addEventListener('change', (e) => {
    if (e.target && e.target.tagName === 'INPUT' && e.target.type === 'file') {
      captureFileListAsAssets(e.target.files, 'uploaded');
    }
  }, true);

  document.addEventListener('drop', (e) => {
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      captureFileListAsAssets(e.dataTransfer.files, 'uploaded');
    }
  }, true);

  document.addEventListener('paste', (e) => {
    if (e.clipboardData && e.clipboardData.files && e.clipboardData.files.length > 0) {
      captureFileListAsAssets(e.clipboardData.files, 'uploaded');
    }
  }, true);

  // 2. Intercept Enter in composer for Direct-Chat Agent or Just-In-Time smart context handoff
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) {
      return;
    }
    const editor = findComposerElement();
    if (!editor) return;
    if (editor === e.target || editor.contains(e.target)) {
      if (directAgentMeta.enabled && !handoffInProgress && Date.now() >= handoffBypassUntil) {
        interceptPromptSendForDirectAgent(e);
        return;
      }
      interceptPromptSendForSmartHandoff(e);
    }
  }, true);

  // 3. Intercept Send button clicks AND in-page "New chat" clicks
  document.addEventListener('click', (e) => {
    if ((contextSyncMeta.interceptInPageNewChat || directAgentMeta.enabled) && isInPageNewChatTrigger(e.target)) {
      directAgentMeta.seeded = false;
      // Let the page open its new chat normally; just tell the hub to start a clean memory
      ipcRenderer.send('ai-view:new-chat-requested', {
        accountId: ACCOUNT_ID,
        providerId: PROVIDER_ID
      });
      return;
    }

    if (handoffInProgress || Date.now() < handoffBypassUntil) {
      return;
    }
    const sendBtn = findSendButton();
    if (sendBtn && (sendBtn === e.target || sendBtn.contains(e.target))) {
      if (directAgentMeta.enabled) {
        interceptPromptSendForDirectAgent(e);
        return;
      }
      if (contextSyncMeta.needsHandoff) {
        interceptPromptSendForSmartHandoff(e);
      }
    }
  }, true);
}

const ssoClickedSteps = new Map();
let ssoClickInFlight = false;
let lastReportedGateUrl = '';
let lastReportedPopupGateKey = '';

function isElementVisible(el) {
  if (!el || el.disabled) return false;
  if (
    typeof el.getAttribute === 'function' &&
    (el.getAttribute('aria-disabled') === 'true' ||
      el.getAttribute('aria-busy') === 'true' ||
      el.getAttribute('data-loading') === 'true')
  ) {
    return false;
  }
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 8 && rect.height > 8;
}

/**
 * Detect any anti-bot, CAPTCHA, or human-verification challenge on the page.
 * If present, automation halts immediately so the user can complete it directly in the visible UI.
 */
function hasHumanVerificationGate() {
  if (!document) return false;
  const title = (document.title || '').toLowerCase();
  if (/just a moment|attention required|security check|verify you are human/i.test(title)) {
    return true;
  }
  for (const sel of getSelectors('humanChallenge', window.location.hostname)) {
    const el = document.querySelector(sel);
    if (el && isElementVisible(el)) return true;
  }
  return false;
}

function findClickableByText(selector, regex) {
  const nodes = document.querySelectorAll(selector);
  for (const node of nodes) {
    if (!isElementVisible(node)) continue;
    const txt = (node.innerText || node.textContent || '').replace(/\s+/g, ' ').trim();
    if (regex.test(txt)) return node;
  }
  return null;
}

function hasGooglePopupRetryPrompt() {
  if (!document || !document.body) return false;
  return isGooglePopupRetryPromptText(document.body.innerText || '');
}

async function performTrustedElementClick(element, { isRetry = false, previousClickAt = 0 } = {}) {
  if (!element || !document || !document.body) return { clicked: false, skipped: true };
  if (window.innerWidth < 20 || window.innerHeight < 20) {
    return { clicked: false, skipped: true };
  }

  let rect = element.getBoundingClientRect();
  if (
    rect.top < 0 ||
    rect.left < 0 ||
    rect.bottom > window.innerHeight ||
    rect.right > window.innerWidth
  ) {
    try {
      element.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    } catch (_) {
      element.scrollIntoView(false);
    }
    rect = element.getBoundingClientRect();
  }

  if (rect.width <= 4 || rect.height <= 4) {
    return { clicked: false, skipped: true };
  }

  const cx = Math.round(rect.left + rect.width / 2);
  const cy = Math.round(rect.top + rect.height / 2);
  const inViewport =
    cx >= 1 &&
    cy >= 1 &&
    cx < window.innerWidth &&
    cy < window.innerHeight;

  let canHitPoint = false;
  if (inViewport && typeof document.elementFromPoint === 'function') {
    const hit = document.elementFromPoint(cx, cy);
    canHitPoint = Boolean(
      hit && (hit === element || element.contains(hit) || hit.contains(element))
    );
  }

  let domClickObserved = false;
  const onCaptureClick = () => {
    domClickObserved = true;
  };
  element.addEventListener('click', onCaptureClick, { capture: true, once: true });

  try {
    const res = await ipcRenderer.invoke('ai-view:trusted-click', {
      x: cx,
      y: cy,
      canHitPoint,
      isRetry,
      previousClickAt
    });

    if (res && (res.skippedHidden || res.popupAlreadyOpen)) {
      return { clicked: false, skipped: true };
    }
    if (res && res.popupAlreadyHandled) {
      return { clicked: false, exhausted: true };
    }

    if (!domClickObserved && !(res && res.popupOpened)) {
      await new Promise((resolve) => setTimeout(resolve, 40));
    }

    if (!domClickObserved && !(res && res.popupOpened)) {
      const token = `aihub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      element.setAttribute('data-ai-hub-click-target', token);
      try {
        await webFrame.executeJavaScript(
          `(() => {
            const el = document.querySelector('[data-ai-hub-click-target="${token}"]');
            if (el && typeof el.click === 'function') el.click();
          })()`,
          true
        );
      } finally {
        element.removeAttribute('data-ai-hub-click-target');
      }
    }

    return { clicked: true };
  } catch (_) {
    return { clicked: false, skipped: true };
  } finally {
    element.removeEventListener('click', onCaptureClick, true);
  }
}

function maybeReportExhaustedPopupRetry(stepKey, retryPromptVisible) {
  if (!retryPromptVisible) return;
  const state = ssoClickedSteps.get(stepKey);
  if (!state) return;
  if ((state.retriedForPrompt || state.exhausted) && Date.now() - state.lastClickedAt >= 3500) {
    if (lastReportedPopupGateKey !== stepKey) {
      lastReportedPopupGateKey = stepKey;
      ipcRenderer.send('ai-view:sso-gate-detected', {
        accountId: ACCOUNT_ID,
        providerId: PROVIDER_ID,
        reason: 'Google sign-in popup did not open — click Continue with Google on screen'
      });
    }
  }
}

function clickStepOnce(stepId, element, badgeText = '', options = {}) {
  if (!element || ssoClickInFlight) return false;
  const key = `${stepId}::${window.location.origin}${window.location.pathname}`;
  const now = Date.now();
  const prev = ssoClickedSteps.get(key);
  const allowPopupRetry = Boolean(options.allowPopupRetry);
  const retryPromptVisible = Boolean(options.retryPromptVisible);

  const decision = evaluateSsoStepAttempt(prev, {
    now,
    allowPopupRetry,
    retryPromptVisible
  });

  if (!decision.shouldClick) {
    maybeReportExhaustedPopupRetry(key, retryPromptVisible);
    return false;
  }

  const snapshotBefore = prev ? { ...prev } : null;
  ssoClickedSteps.set(key, {
    count: (prev ? prev.count : 0) + 1,
    lastClickedAt: now,
    retriedForPrompt: Boolean((prev && prev.retriedForPrompt) || decision.markPromptRetried),
    exhausted: false
  });
  ssoClickInFlight = true;

  performTrustedElementClick(element, {
    isRetry: decision.isRetry,
    previousClickAt: prev ? prev.lastClickedAt : 0
  })
    .then((result) => {
      if (result.skipped) {
        if (snapshotBefore) {
          ssoClickedSteps.set(key, snapshotBefore);
        } else {
          ssoClickedSteps.delete(key);
        }
        return;
      }
      if (result.exhausted) {
        ssoClickedSteps.set(key, {
          ...(snapshotBefore || {
            count: 1,
            lastClickedAt: now,
            retriedForPrompt: true
          }),
          exhausted: true
        });
        return;
      }
      if (result.clicked && badgeText) {
        showSubtleBadge(badgeText, 3200);
      }
    })
    .finally(() => {
      ssoClickInFlight = false;
    });

  return true;
}

let lastLiveAuthProbeAt = 0;
let liveAuthConfirmed = false;
let gptConfirmedLoggedOut = false;
let lastConnectivityIssueReportAt = 0;

function reportPreloadConnectivityIssue(payload = {}) {
  const now = Date.now();
  if (now - lastConnectivityIssueReportAt < 4000) return;
  lastConnectivityIssueReportAt = now;
  ipcRenderer.send('ai-view:connectivity-issue', {
    accountId: ACCOUNT_ID,
    providerId: PROVIDER_ID,
    url: window.location.href,
    ...payload
  });
}

async function verifyLiveProviderSession() {
  if (liveAuthConfirmed || accountConfig.isProviderAuthed) return;
  const now = Date.now();
  if (now - lastLiveAuthProbeAt < 2400) return;
  lastLiveAuthProbeAt = now;

  const { hostname, pathname } = window.location;
  try {
    if (hostname.endsWith('chatgpt.com')) {
      const res = await window.fetch('/api/auth/session', {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' }
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.user && (data.user.id || data.user.email)) {
          liveAuthConfirmed = true;
          accountConfig.isProviderAuthed = true;
          gptConfirmedLoggedOut = false;
          ipcRenderer.send('ai-view:provider-authenticated', {
            accountId: ACCOUNT_ID,
            providerId: 'gpt',
            email: data.user.email || ''
          });
          return;
        }
        gptConfirmedLoggedOut = true;
        tryAutoConnectGoogleSso();
      }
      return;
    }

    if (hostname.endsWith('claude.ai') && !pathname.startsWith('/login')) {
      const res = await window.fetch('/api/organizations', {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' }
      });
      if (res.ok) {
        const orgs = await res.json();
        if (Array.isArray(orgs) && orgs.length > 0) {
          liveAuthConfirmed = true;
          accountConfig.isProviderAuthed = true;
          ipcRenderer.send('ai-view:provider-authenticated', {
            accountId: ACCOUNT_ID,
            providerId: 'claude',
            email: ''
          });
        }
      }
    }
  } catch (err) {
    const info = classifyFetchConnectivityError(err, { online: navigator.onLine });
    if (info.isConnectivity) {
      reportPreloadConnectivityIssue({
        kind: info.kind,
        message: info.reason,
        codeLabel: navigator.onLine === false ? 'Offline' : 'Fetch failed'
      });
    }
  }
}

function tryAutoConnectGoogleSso() {
  if (!accountConfig.autoConnectSso) return;
  if (!document || !document.body) return;

  if (navigator.onLine === false) {
    const offlineKey = `offline::${window.location.href}`;
    if (lastReportedGateUrl !== offlineKey) {
      lastReportedGateUrl = offlineKey;
      ipcRenderer.send('ai-view:sso-gate-detected', {
        accountId: ACCOUNT_ID,
        providerId: PROVIDER_ID,
        reason: 'No internet connection — connect to Wi-Fi or VPN, then click Retry'
      });
      reportPreloadConnectivityIssue({
        kind: 'offline',
        title: 'No internet connection',
        message: 'Sign-in automation is paused because your device is offline.',
        codeLabel: 'Offline'
      });
    }
    return;
  }

  if (hasHumanVerificationGate()) {
    if (lastReportedGateUrl !== window.location.href) {
      lastReportedGateUrl = window.location.href;
      ipcRenderer.send('ai-view:sso-gate-detected', {
        accountId: ACCOUNT_ID,
        providerId: PROVIDER_ID,
        reason: 'Complete the verification check on screen to continue sign-in'
      });
    }
    return;
  }

  const { hostname, pathname, search } = window.location;

  // 1. Inside Google's OAuth Account Chooser / Consent popup
  if (hostname === 'accounts.google.com') {
    const isOAuthFlow =
      pathname.includes('/oauth') ||
      pathname.includes('/accountchooser') ||
      pathname.includes('/consent') ||
      pathname.includes('/confirmidentifier') ||
      search.includes('client_id=');
    if (!isOAuthFlow) return;

    // Never auto-click if Google is asking for a password or 2FA input
    const pwdInput = document.querySelector('input[type="password"]');
    if (pwdInput && isElementVisible(pwdInput)) return;

    // Step 1A: Relying-party OAuth confirmation ("Continue" / "Continue as <Name>" / "Allow")
    // Must check BEFORE [data-email] chips because Google's confirmation screen also displays a [data-email] header pill!
    const continueBtn = findClickableByText(
      'button, [role="button"]',
      /^(?:continue(?:\s+as\b.*)?|allow)$/i
    );
    if (continueBtn) {
      clickStepOnce('google-oauth-continue', continueBtn, 'AI Hub: confirming Google OAuth...');
      return;
    }

    // Step 1B: Account Chooser list rows
    const chooserRows = [...document.querySelectorAll('li [data-identifier], [role="link"][data-identifier], [role="button"][data-identifier], div[data-identifier], [data-email]')]
      .filter((el) => Boolean(el.closest('li, [role="link"], [role="button"]')));

    if (chooserRows.length > 0) {
      const targetLow = (accountConfig.email || '').trim().toLowerCase();
      let matchEl = null;

      if (targetLow) {
        matchEl = chooserRows.find((el) => {
          const val = String(el.getAttribute('data-identifier') || el.getAttribute('data-email') || '').trim().toLowerCase();
          return val === targetLow;
        });
      } else if (chooserRows.length === 1) {
        matchEl = chooserRows[0];
      }

      if (matchEl) {
        const clickableRow = matchEl.closest('li, [role="link"], [role="button"]') || matchEl;
        const rowText = (clickableRow.innerText || '').toLowerCase();
        if (!rowText.includes('signed out') && !rowText.includes('session expired')) {
          clickStepOnce(
            `google-chooser-${targetLow || 'single'}`,
            clickableRow,
            `AI Hub: selecting ${targetLow || 'Google account'}...`
          );
          return;
        }
      } else if (targetLow && lastReportedGateUrl !== window.location.href) {
        lastReportedGateUrl = window.location.href;
        ipcRenderer.send('ai-view:sso-gate-detected', {
          accountId: ACCOUNT_ID,
          providerId: PROVIDER_ID,
          reason: `${accountConfig.email} is not signed into Google in this session — choose an account in the popup`
        });
      }
    }
    return;
  }

  // Only auto-initiate "Continue with Google" on Claude / ChatGPT when Google SSO cookies are ready and provider isn't authed yet
  if (!accountConfig.hasGoogleSso || accountConfig.isProviderAuthed || liveAuthConfirmed) return;

  // 2. Claude login page
  if (hostname.endsWith('claude.ai')) {
    const googleBtn =
      document.querySelector('button[data-testid*="google" i], [data-provider="google"]') ||
      findClickableByText('button, a, [role="button"]', /continue with google|sign in with google/i);
    if (googleBtn && isElementVisible(googleBtn)) {
      const retryPromptVisible = hasGooglePopupRetryPrompt();
      clickStepOnce(
        'claude-google-sso',
        googleBtn,
        retryPromptVisible
          ? 'AI Hub: retrying Continue with Google...'
          : 'AI Hub: connecting Claude via Google SSO...',
        {
          allowPopupRetry: true,
          retryPromptVisible
        }
      );
    }
    return;
  }

  // 3. ChatGPT / OpenAI Auth pages (including chatgpt.com/ guest view after /auth/login redirects to /)
  if (hostname.endsWith('chatgpt.com') || hostname === 'auth.openai.com' || hostname === 'auth0.openai.com') {
    const googleBtn =
      document.querySelector('button[data-provider="google"], form[action*="google" i] button[type="submit"]') ||
      findClickableByText('button, a, [role="button"]', /continue with google|sign in with google/i);
    if (googleBtn && isElementVisible(googleBtn)) {
      const retryPromptVisible = hasGooglePopupRetryPrompt();
      clickStepOnce(
        'gpt-google-sso',
        googleBtn,
        retryPromptVisible
          ? 'AI Hub: retrying Continue with Google...'
          : 'AI Hub: connecting ChatGPT via Google SSO...',
        {
          allowPopupRetry: true,
          retryPromptVisible
        }
      );
      return;
    }

    if (hostname.endsWith('chatgpt.com') && (pathname.includes('/auth') || gptConfirmedLoggedOut)) {
      const loginBtn =
        document.querySelector('button[data-testid="login-button"], [data-testid*="login" i]') ||
        findClickableByText('button, a, [role="button"]', /^(?:log\s*in|sign\s*in)$/i);
      if (loginBtn && isElementVisible(loginBtn)) {
        clickStepOnce('gpt-open-login', loginBtn, 'AI Hub: opening ChatGPT Google sign-in...');
      }
    }
  }
}

/* Page layout health: tells the app when this AI's page no longer matches the selectors in
   src/providers/selectors.js (usually after a redesign), so the user sees why handoff or the
   agent stopped working instead of a silent failure. Only checked on signed-in chat pages. */
const selectorHealth = createSelectorHealthTracker({ failAfter: 4 });

function hasAnySelectorMatch(feature) {
  return getSelectors(feature, window.location.hostname).some((sel) => {
    try {
      return Boolean(document.querySelector(sel));
    } catch (_) {
      return false;
    }
  });
}

function checkPageSelectorHealth() {
  if (!document || !document.body) return;
  const { hostname, pathname } = window.location;
  const provider = providerForHostname(hostname);
  const applicable =
    provider === PROVIDER_ID &&
    document.readyState === 'complete' &&
    document.visibilityState === 'visible' &&
    (liveAuthConfirmed || accountConfig.isProviderAuthed) &&
    isChatPagePath(provider, pathname) &&
    !hasHumanVerificationGate();
  if (!applicable) return;

  const verdict = selectorHealth.update({
    composer: Boolean(findComposerElement()),
    userMessage: isConversationPath(provider, pathname) && isFeatureVerified(provider, 'userMessage')
      ? hasAnySelectorMatch('userMessage')
      : null
  });
  if (verdict.changed) {
    ipcRenderer.send('ai-view:selector-health', {
      accountId: ACCOUNT_ID,
      providerId: PROVIDER_ID,
      healthy: verdict.healthy,
      missing: verdict.missing
    });
  }
}

/* Sign-in state for AIs whose session cookie we don't know yet (DeepSeek, Qwen, Grok): read it
   from the page. Two matching checks in a row are needed before reporting a change. */
let pageAuthCandidate = null;
let pageAuthCandidateCount = 0;
let pageAuthReported = null;

function checkPageAuthState() {
  if (!usesPageAuth(PROVIDER_ID) || !document || !document.body) return;
  const { hostname, pathname } = window.location;
  if (providerForHostname(hostname) !== PROVIDER_ID || document.readyState !== 'complete') return;
  if (hasHumanVerificationGate()) return;

  const state = decidePageAuthState({
    providerId: PROVIDER_ID,
    pathname,
    hasComposer: Boolean(findComposerElement()),
    hasSignInButton: Boolean(findClickableByText('button, a, [role="button"]', SIGN_IN_BUTTON_TEXT))
  });
  if (state === 'unknown') return;

  if (state === pageAuthCandidate) {
    pageAuthCandidateCount += 1;
  } else {
    pageAuthCandidate = state;
    pageAuthCandidateCount = 1;
  }
  if (pageAuthCandidateCount < 2 || state === pageAuthReported) return;

  pageAuthReported = state;
  const signedIn = state === 'signed-in';
  liveAuthConfirmed = signedIn;
  accountConfig.isProviderAuthed = signedIn;
  ipcRenderer.send('ai-view:provider-auth-state', {
    accountId: ACCOUNT_ID,
    providerId: PROVIDER_ID,
    signedIn
  });
}

function runPeriodicChecks() {
  // If user navigated to a brand-new blank chat, clear direct-agent seeded flag so next turn seeds cleanly
  const curHref = window.location.href || '';
  if (curHref !== lastObservedChatHref) {
    const prevHref = lastObservedChatHref;
    lastObservedChatHref = curHref;
    const { pathname } = window.location;
    const isBlankRoute = pathname === '/' || pathname === '/new' || pathname === '/app';
    if (prevHref && isBlankRoute && !handoffInProgress && !queryConversationDomTurns().lastAssistantText) {
      lastDomUserText = '';
      lastDomAssistantHash = '';
      domStreamingText = '';
      if (directAgentMeta.seeded && !activeAgentWatch) {
        directAgentMeta.seeded = false;
        ipcRenderer.send('ai-view:new-chat-requested', {
          accountId: ACCOUNT_ID,
          providerId: PROVIDER_ID
        });
      }
    }
  }
  verifyLiveProviderSession();
  tryAutoFillLoginEmail();
  tryAutoConnectGoogleSso();
  tryDetectSignedInEmail();
  scanForUsageAndRateLimits();
  captureDomConversationProgress({ forceFlushPartial: false });
  try {
    checkPageAuthState();
  } catch (_) {}
  try {
    checkPageSelectorHealth();
  } catch (_) {}
}

try {
  webFrame.executeJavaScript(MAIN_WORLD_FETCH_TAP_SCRIPT).catch(() => {});
} catch (_) {}

function hasVisibleRenderedPageContent() {
  if (!document || !document.body) return false;
  if ((document.body.innerText || '').trim().length > 0) return true;
  const mediaOrInputs = document.body.querySelectorAll('input, textarea, button, select, img, canvas, iframe');
  for (const el of mediaOrInputs) {
    const r = el.getBoundingClientRect();
    if (r.width >= 20 && r.height >= 20) return true;
  }
  return false;
}

window.addEventListener('offline', () => {
  ipcRenderer.send('hub:network-status-changed', { online: false });
  reportPreloadConnectivityIssue({
    kind: 'offline',
    title: 'No internet connection',
    message: 'Your computer went offline. Reconnect to Wi-Fi, Ethernet, or VPN and try again.',
    codeLabel: 'Offline'
  });
});

window.addEventListener('online', () => {
  ipcRenderer.send('hub:network-status-changed', { online: true });
});

window.addEventListener('DOMContentLoaded', () => {
  try {
    webFrame.executeJavaScript(MAIN_WORLD_FETCH_TAP_SCRIPT).catch(() => {});
  } catch (_) {}
  installInteractionListeners();
  ipcRenderer.send('ai-view:ready', { accountId: ACCOUNT_ID, providerId: PROVIDER_ID });
  setTimeout(runPeriodicChecks, 500);
  setTimeout(runPeriodicChecks, 1800);
  setInterval(runPeriodicChecks, 2800);

  // Guard against blank/black SPA shells where initial HTML arrived but JS bundles failed or stalled
  if (/^https?:$/i.test(window.location.protocol)) {
    setTimeout(() => {
      if (!hasVisibleRenderedPageContent()) {
        reportPreloadConnectivityIssue({
          isBlankRender: true,
          url: window.location.href
        });
      }
    }, 12000);
  }
});
