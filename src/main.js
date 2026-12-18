'use strict';

const {
  app,
  BrowserWindow,
  WebContentsView,
  ipcMain,
  net,
  session,
  shell,
  dialog,
  safeStorage
} = require('electron');
const fs = require('fs');
const path = require('path');

const {
  PROVIDERS,
  PROVIDER_IDS,
  AccountStore,
  isSignedIn
} = require('./store');
const {
  detectInstalledBrowsers,
  resolveSignInBrowser
} = require('./browsers');
const {
  findDefaultReleaseFirefoxProfile,
  extractProfileCookiesAndEmail,
  hasAuthenticatedProviderCookies,
  listFirefoxProfiles,
  importCookiesIntoElectronSession,
  isGptAuthCookieName
} = require('./firefox-importer');
const {
  BrowserAuthManager,
  buildProviderAppUrl,
  shouldHandOffGoogleAuthToFirefox
} = require('./browser-auth');
const {
  ContextEngine
} = require('./context-engine');
const {
  isLayoutReadyForActiveView,
  resolveFocusTarget,
  matchAppShortcut
} = require('./view-focus');
const {
  AgentController
} = require('./agent/agent-controller');
const {
  POPUP_CLOSE_IPC_GRACE_MS,
  classifyOAuthPopupNavigation,
  shouldReloadProviderViewAfterOAuth
} = require('./sso-helper');
const {
  classifyNetworkFailure,
  buildLoadFailureHtml
} = require('./connectivity-helper');
const {
  createGuardedIpc,
  sanitizeEmail,
  sanitizeLayoutMetrics
} = require('./ipc-guard');
const { isSameOrInside } = require('./agent/workspace-tools');
const { matchProviderMessageRequest } = require('./providers/requests');
const { usesPageAuth } = require('./providers/selectors');
const {
  resolvePreloadPath,
  applyProviderPermissionPolicy,
  applyShellPermissionPolicy,
  isAllowedAiViewNavigation,
  isSafeExternalUrl
} = require('./web-security');

const IS_TEST_SMOKE = process.argv.includes('--smoke-test');
const CLI_DATA_DIR_ARG = process.argv.find((a) => a.startsWith('--data-dir='));
const DATA_DIR = CLI_DATA_DIR_ARG
  ? CLI_DATA_DIR_ARG.slice('--data-dir='.length)
  : (process.env.AI_HUB_DATA_DIR || path.join(app.getPath('appData'), 'ai-account-hub'));

fs.mkdirSync(DATA_DIR, { recursive: true });
app.setPath('userData', path.join(DATA_DIR, 'chromium-data'));

// Use clean standard Chromium token without custom app wrapper strings
const cleanUserAgent = app.userAgentFallback
  .replace(/\s+Electron\/[\d.]+/gi, '')
  .replace(/\s+[a-z0-9_-]+\/[\d.]+\s+(?=Chrome\/)/gi, ' ');
app.userAgentFallback = cleanUserAgent;

const MAX_WARM_VIEWS = 8;

let store = null;
let contextEngine = null;
let agentController = null;
let mainWindow = null;
let browserAuth = null;
let restoreFullscreenAfterAuth = false;
const pendingAgentSendAcks = new Map();
const pendingHandoffSendAcks = new Map();
const readyWebContentsIds = new Set();
const autoContinueInFlightKeys = new Set();
let isAppQuitting = false;
// Resolved at startup: the bundled, sandboxed AI-view preload (see src/web-security.js)
let aiPreload = null;
let isMainWindowClosing = false;

// Map<"providerId::accountId", { view: WebContentsView, providerId, accountId, lastTouched: number }>
const viewPool = new Map();
// webContents.id -> { accountId, providerId } for every AI view and sign-in popup. Used by the IPC
// guard so only these pages may use ai-view:* channels, and only for their own account.
const aiViewBindings = new Map();
const SHELL_PAGE_PATH = path.join(__dirname, 'ui', 'index.html');

function bindAiWebContents(webContents, accountId, providerId) {
  if (!webContents || webContents.isDestroyed()) return;
  const id = webContents.id;
  aiViewBindings.set(id, { accountId, providerId });
  webContents.once('destroyed', () => {
    aiViewBindings.delete(id);
  });
}

// AI views and sign-in popups may only navigate to https pages (no file://, no custom protocols)
function attachAiViewNavigationGuard(webContents) {
  const guard = (event, url) => {
    if (!isAllowedAiViewNavigation(url)) {
      event.preventDefault();
      console.warn(`[security] blocked AI view navigation to ${String(url).slice(0, 80)}`);
    }
  };
  webContents.on('will-navigate', guard);
  webContents.on('will-redirect', guard);
  webContents.on('preload-error', (_e, preloadPath, error) => {
    console.error(`[preload-error] ${path.basename(preloadPath)}: ${error && error.stack ? error.stack : error}`);
  });
}
const configuredPartitions = new Set();
// "providerId::accountId" -> { healthy, missing, at } from the preload's page layout check
const pageHealthByView = new Map();
const PAGE_HEALTH_FEATURES = new Set(['composer', 'userMessage']);

function getPageHealthSnapshot() {
  return [...pageHealthByView.entries()].map(([viewKey, h]) => ({ viewKey, ...h }));
}

function broadcastPageHealth() {
  broadcast('hub:page-health', getPageHealthSnapshot());
}
let activeViewKey = null;

// Connectivity & load-failure tracking per WebContentsView / OAuth popup
let rendererOnline = true;
const viewConnectivityErrors = new Map();
const retryUrlByWebContentsId = new Map();
let popupConnectivityError = null;

let layoutMetrics = {
  x: 328,
  y: 52,
  width: 1000,
  height: 720,
  overlayOpen: false
};

let lastFirefoxProfilesCache = [];
const lastAutoAuthHandoffByAccount = new Map();
const liveVerifiedAuthByAccount = new Map();

let ssoBatchRunner = {
  active: false,
  steps: [], // [{ accountId, providerId }]
  index: 0,
  pausedReason: null,
  stepTimer: null
};

function broadcastSsoBatchState() {
  if (!ssoBatchRunner.active) {
    broadcast('hub:sso-batch-state', { active: false });
    return;
  }
  const step = ssoBatchRunner.steps[ssoBatchRunner.index] || null;
  const acct = step && store ? store.getAccountById(step.accountId) : null;
  broadcast('hub:sso-batch-state', {
    active: true,
    stepNumber: Math.min(ssoBatchRunner.steps.length, ssoBatchRunner.index + 1),
    totalSteps: ssoBatchRunner.steps.length,
    accountId: step ? step.accountId : null,
    accountLabel: acct ? acct.label : '',
    providerId: step ? step.providerId : null,
    providerName: step ? PROVIDERS[step.providerId].name : '',
    pausedReason: ssoBatchRunner.pausedReason || null
  });
}

function stopSsoBatchRunner(toastMessage = null) {
  if (ssoBatchRunner.stepTimer) {
    clearTimeout(ssoBatchRunner.stepTimer);
    ssoBatchRunner.stepTimer = null;
  }
  ssoBatchRunner = {
    active: false,
    steps: [],
    index: 0,
    pausedReason: null,
    stepTimer: null
  };
  broadcastSsoBatchState();
  if (toastMessage) sendToast(toastMessage, 'info');
}

function runCurrentSsoBatchStep() {
  if (!ssoBatchRunner.active) return;
  if (ssoBatchRunner.stepTimer) {
    clearTimeout(ssoBatchRunner.stepTimer);
    ssoBatchRunner.stepTimer = null;
  }

  // Skip any steps that already became authenticated
  while (ssoBatchRunner.index < ssoBatchRunner.steps.length) {
    const candidate = ssoBatchRunner.steps[ssoBatchRunner.index];
    const acct = store.getAccountById(candidate.accountId);
    if (!acct || (acct.authStatus && acct.authStatus[candidate.providerId])) {
      ssoBatchRunner.index++;
      continue;
    }
    break;
  }

  if (ssoBatchRunner.index >= ssoBatchRunner.steps.length) {
    stopSsoBatchRunner('Completed Google SSO sign-in across Claude and ChatGPT');
    return;
  }

  ssoBatchRunner.pausedReason = null;
  const step = ssoBatchRunner.steps[ssoBatchRunner.index];
  store.setActiveProvider(step.providerId);
  store.setActiveAccount(step.accountId, step.providerId);
  showActiveProviderAccount({ initialUrl: PROVIDERS[step.providerId].loginUrl });
  broadcastSnapshot();

  if (!getEffectiveOnline()) {
    ssoBatchRunner.pausedReason = 'No internet connection — connect to Wi-Fi or VPN, then click Retry';
    broadcastSsoBatchState();
    broadcastConnectivityState();
    return;
  }

  broadcastSsoBatchState();

  // If automatic SSO hasn't completed within 16s (e.g. first-time account registration form), surface manual pause hint
  ssoBatchRunner.stepTimer = setTimeout(() => {
    if (!ssoBatchRunner.active) return;
    const cur = ssoBatchRunner.steps[ssoBatchRunner.index];
    if (cur && cur.accountId === step.accountId && cur.providerId === step.providerId && !ssoBatchRunner.pausedReason) {
      if (!getEffectiveOnline()) {
        ssoBatchRunner.pausedReason = 'No internet connection — connect to Wi-Fi or VPN, then click Retry';
      } else {
        ssoBatchRunner.pausedReason = 'Waiting for on-screen confirmation or first-time profile setup';
      }
      broadcastSsoBatchState();
    }
  }, 16_000);
}

function getProviderUrlForAccount(providerId, account = null) {
  const acct = account || (store ? store.getActiveAccount(providerId) : null);
  return buildProviderAppUrl(providerId, PROVIDERS[providerId].url, acct);
}

function buildDarkAuthWaitingDataUrl(providerName, accountLabel) {
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;height:100%;background:#111214;color:#f2f3f5;font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center}
    .box{max-width:420px;padding:24px 28px;border-radius:10px;background:#1b1c20;border:1px solid rgba(255,255,255,0.08);text-align:center}
    h3{margin:0 0 8px;font-size:15px;font-weight:600}
    p{margin:0;font-size:13px;color:#a1a5b0;line-height:1.5}
  </style></head><body><div class="box">
    <h3>Completing ${providerName} Sign-In in Firefox</h3>
    <p>Sign into Google for <strong>${accountLabel}</strong> in the opened Firefox window, then click <strong>Sync &amp; Return</strong> in the banner above.</p>
  </div></body></html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

function broadcast(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function syncViewContextMeta(webContents, providerId, accountId) {
  if (!contextEngine || !webContents || webContents.isDestroyed() || !providerId || !accountId) return;
  const ctx = contextEngine.getActiveContext();
  const viewKey = `${providerId}::${accountId}`;
  const syncedRevision = (ctx.syncedViews && ctx.syncedViews[viewKey]) || 0;
  const needsHandoff = ctx.revision > 0 && syncedRevision < ctx.revision;
  const interceptInPageNewChat =
    contextEngine.state.activeMode === 'ephemeral' && contextEngine.hasUnsavedEphemeralData();

  webContents.send('ai-view:context-sync', {
    contextId: ctx.id,
    contextName: ctx.name,
    contextType: ctx.type,
    revision: ctx.revision,
    syncedRevision,
    needsHandoff,
    interceptInPageNewChat
  });
}

function syncAllViewsContextMeta() {
  for (const entry of viewPool.values()) {
    syncViewContextMeta(entry.view.webContents, entry.providerId, entry.accountId);
  }
}

function broadcastSnapshot() {
  if (!store) return;
  syncAllViewsContextMeta();
  broadcast('hub:snapshot', store.getSnapshot());
}

function sendToast(message, type = 'info') {
  broadcast('hub:toast', { message, type, timestamp: Date.now() });
}

function isSystemOnline() {
  try {
    if (net && typeof net.isOnline === 'function') {
      return net.isOnline();
    }
  } catch (_) {}
  return true;
}

function getEffectiveOnline() {
  return isSystemOnline() && rendererOnline;
}

function getConnectivitySnapshot() {
  return {
    online: getEffectiveOnline(),
    activeViewError: (activeViewKey && viewConnectivityErrors.get(activeViewKey)) || null,
    popupError: popupConnectivityError
  };
}

function broadcastConnectivityState() {
  broadcast('hub:connectivity-state', getConnectivitySnapshot());
}

function pauseSsoBatchForConnectivity(accountId, providerId, reason) {
  if (!ssoBatchRunner.active) return;
  const curStep = ssoBatchRunner.steps[ssoBatchRunner.index];
  if (!curStep || curStep.accountId !== accountId || curStep.providerId !== providerId) return;
  if (ssoBatchRunner.stepTimer) {
    clearTimeout(ssoBatchRunner.stepTimer);
    ssoBatchRunner.stepTimer = null;
  }
  ssoBatchRunner.pausedReason = reason;
  broadcastSsoBatchState();
}

function shouldDelegateGoogleUrlForAccount(rawUrl, accountId) {
  const liveAcct = store ? store.getAccountById(accountId) : null;
  const hasGoogleCookies = Boolean(liveAcct && liveAcct.authStatus && liveAcct.authStatus.google);
  return shouldHandOffGoogleAuthToFirefox(rawUrl, { hasGoogleCookies });
}

function triggerAutoFirefoxHandoff({ accountId, providerId, viewWebContents = null }) {
  const now = Date.now();
  const prevAt = lastAutoAuthHandoffByAccount.get(accountId) || 0;
  if (viewWebContents && !viewWebContents.isDestroyed()) {
    const curUrl = viewWebContents.getURL();
    if (!curUrl || curUrl === 'about:blank') {
      const liveAcct = store ? store.getAccountById(accountId) : null;
      viewWebContents.loadURL(
        buildDarkAuthWaitingDataUrl(PROVIDERS[providerId].name, liveAcct ? liveAcct.label : 'Account')
      );
    }
  }
  if (now - prevAt < 6500) {
    return;
  }
  lastAutoAuthHandoffByAccount.set(accountId, now);
  startBrowserSignIn({
    accountId,
    targetProvider: providerId,
    mode: 'single'
  });
}

function isOAuthOrAppPopupUrl(rawUrl) {
  if (!rawUrl || rawUrl === 'about:blank') return true;
  try {
    const u = new URL(rawUrl);
    const h = u.hostname.toLowerCase();
    const allowedDomains = [
      'accounts.google.com',
      'claude.ai',
      'anthropic.com',
      'chatgpt.com',
      'openai.com',
      'auth.openai.com',
      'auth0.openai.com',
      'login.microsoftonline.com',
      'login.live.com',
      'appleid.apple.com',
      'github.com',
      // DeepSeek, Qwen and Grok sign-in, including Grok's X / xAI accounts
      'deepseek.com',
      'qwen.ai',
      'grok.com',
      'x.ai',
      'x.com',
      'twitter.com'
    ];
    return allowedDomains.some((d) => h === d || h.endsWith(`.${d}`));
  } catch (_) {
    return false;
  }
}

function detectMessageOrRateLimitFromRequest(details) {
  // Patterns per AI live in src/providers/requests.js
  const providerId = matchProviderMessageRequest(details.method, details.url);
  if (!providerId) return null;
  return {
    providerId,
    isRateLimited: details.statusCode === 429,
    isSuccess: details.statusCode >= 200 && details.statusCode < 300
  };
}

async function refreshAccountAuthStatus(accountId) {
  if (!store) return null;
  const acct = store.getAccountById(accountId);
  if (!acct) return null;

  try {
    const sess = session.fromPartition(acct.partition);
    const cookies = await sess.cookies.get({});

    let google = false;
    let claude = false;
    let gpt = false;

    for (const c of cookies) {
      const domain = (c.domain || '').toLowerCase();
      if (domain.endsWith('google.com') && (c.name === 'SID' || c.name === '__Secure-1PSID' || c.name === '__Secure-3PSID')) {
        google = true;
      }
      if (domain.endsWith('claude.ai') && (c.name === 'sessionKey' || c.name === 'lastActiveOrg')) {
        claude = true;
      }
      if ((domain.endsWith('chatgpt.com') || domain.endsWith('openai.com')) && isGptAuthCookieName(c.name)) {
        gpt = true;
      }
    }

    const liveVerified = liveVerifiedAuthByAccount.get(accountId) || {};
    const prev = acct.authStatus || {};
    const next = {
      google,
      gemini: google || Boolean(liveVerified.gemini),
      claude: claude || Boolean(liveVerified.claude),
      gpt: gpt || Boolean(liveVerified.gpt)
    };

    const changed =
      prev.google !== next.google ||
      prev.gemini !== next.gemini ||
      prev.claude !== next.claude ||
      prev.gpt !== next.gpt;

    if (changed) {
      store.updateAccount(accountId, { authStatus: next });
      store.clearCooldownsForSignedOutAccounts();
      for (const entry of viewPool.values()) {
        if (entry.accountId === accountId) {
          sendAccountConfigToView(entry.view.webContents, store.getAccountById(accountId), entry.providerId);
        }
      }
      broadcast('hub:auth-changed', {
        accountId,
        previous: prev,
        current: next
      });
      broadcastSnapshot();

      if (ssoBatchRunner.active) {
        const curStep = ssoBatchRunner.steps[ssoBatchRunner.index];
        if (curStep && curStep.accountId === accountId && next[curStep.providerId]) {
          ssoBatchRunner.index++;
          setTimeout(() => {
            if (ssoBatchRunner.active) runCurrentSsoBatchStep();
          }, 850);
        }
      }
    }
    return { prev, next, changed };
  } catch (err) {
    console.warn('Auth check error:', err.message);
    return { prev: acct.authStatus, next: acct.authStatus, changed: false };
  }
}

async function startBrowserSignIn({ accountId, targetProvider = null, mode = 'all', customFirefoxProfile = undefined, browserId = null }) {
  const pid = targetProvider || store.getActiveProvider();
  const acct = store.getAccountById(accountId) || store.getActiveAccount(pid);
  if (!acct || !browserAuth) return null;

  const savedPref = store.state.preferences.signInBrowser || 'auto';
  const choice = resolveSignInBrowser(browserId || savedPref);
  const browser = choice.browser;
  if (!browser) {
    sendToast('Google sign-in needs a web browser like Chrome, Edge or Firefox, and none was found. You can still sign in to Claude and ChatGPT with your email.', 'warning');
    return null;
  }
  if (choice.preferredMissing) {
    // The saved browser was uninstalled: stop asking for it and use one that exists
    if (!browserId || browserId === savedPref) {
      store.updatePreferences({ signInBrowser: 'auto' });
    }
    sendToast(`${choice.preferredName || 'The browser you picked'} isn't on this computer anymore, so ${browser.name} is used instead.`, 'info');
  }

  const chosenProfile = browser.engine === 'firefox'
    ? (customFirefoxProfile !== undefined
      ? customFirefoxProfile
      : (acct.firefoxProfile || findDefaultReleaseFirefoxProfile() || null))
    : null;

  // Exit fullscreen temporarily so the Firefox window opens visibly above the hub
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (!browserAuth.isRunning()) {
      restoreFullscreenAfterAuth = mainWindow.isFullScreen();
    }
    if (mainWindow.isFullScreen()) {
      mainWindow.setFullScreen(false);
      mainWindow.maximize();
    }
  }

  if (!getEffectiveOnline()) {
    sendToast('No internet connection detected — browser sign-in may fail until your connection returns.', 'warning');
    broadcastConnectivityState();
  }

  try {
    const status = await browserAuth.launchSignIn({
      account: acct,
      targetProvider: pid,
      mode,
      customFirefoxProfile: chosenProfile,
      browser
    });
    sendToast(browser.engine === 'chromium'
      ? `${browser.name} opened. Sign in there, then close that window.`
      : `${browser.name} opened. Sign in there, and you'll be signed in here too.`, 'info');
    return status;
  } catch (err) {
    console.warn('Sign-in browser failed to start:', err);
    if (err && err.code === 'BROWSER_MISSING') {
      detectInstalledBrowsers({ force: true });
      sendToast(`${err.message} Pick another browser in Settings and try again.`, 'warning');
    } else {
      sendToast(`${browser.name} couldn't be opened. Close it if it's stuck, or pick another browser in Settings.`, 'warning');
    }
    restoreFullscreenIfNeeded();
    return null;
  }
}

function restoreFullscreenIfNeeded() {
  if (restoreFullscreenAfterAuth && mainWindow && !mainWindow.isDestroyed() && !(browserAuth && browserAuth.isRunning())) {
    restoreFullscreenAfterAuth = false;
    mainWindow.setFullScreen(true);
  }
}

/**
 * After an in-app "Continue with Google" popup closes, make sure the page behind it really signs in.
 * The popup can finish and set the login cookie while the opener page never hears back (the
 * hand-over between the two windows is not always delivered inside Electron). In that case the
 * login is already in this account's session, so reloading the provider page picks it up.
 * If no login arrived at all, fall back to the external sign-in browser, which is known to work.
 */
async function reconcileAfterOAuthPopup({ accountId, providerId, view, completedTrip, popupFailure = null }) {
  if (providerId === 'gemini') {
    refreshAccountAuthStatus(accountId);
    return;
  }
  if (popupFailure && !completedTrip) {
    sendToast(`${popupFailure.title}: ${popupFailure.message}`, 'warning');
    return;
  }
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const delays = [500, 1500, 3000, 4500];
  for (const wait of delays) {
    await sleep(wait);
    const acct = store ? store.getAccountById(accountId) : null;
    if (!acct) return;
    await refreshAccountAuthStatus(accountId);
    const live = store.getAccountById(accountId);
    if (live && live.authStatus && live.authStatus[providerId]) {
      const wc = view && view.webContents;
      if (wc && !wc.isDestroyed() && shouldReloadProviderViewAfterOAuth(providerId, wc.getURL())) {
        wc.loadURL(getProviderUrlForAccount(providerId, live));
      }
      return;
    }
  }

  const acct = store ? store.getAccountById(accountId) : null;
  if (!acct) return;
  console.warn(`[sso-popup:${providerId}] popup closed but no ${providerId} login cookie arrived (completedTrip=${completedTrip})`);
  if (popupFailure || !getEffectiveOnline()) {
    const msg = popupFailure
      ? `${popupFailure.title}. ${popupFailure.message}`
      : 'No internet connection — Google sign-in could not complete.';
    sendToast(msg, 'warning');
    pauseSsoBatchForConnectivity(accountId, providerId, msg);
    return;
  }
  // Only step in when the popup went all the way through; a popup the user just closed stays closed
  if (completedTrip && !(browserAuth && browserAuth.isRunning())) {
    sendToast(`${PROVIDERS[providerId].name} didn't accept the in-app Google sign-in. Finishing it in your browser instead.`, 'warning');
    triggerAutoFirefoxHandoff({ accountId, providerId });
  }
}

function reloadAuthenticatedViewsForAccount(accountId, { newlyAuthedProviders = [], forceActive = false } = {}) {
  const liveAcct = store ? store.getAccountById(accountId) : null;
  for (const entry of viewPool.values()) {
    if (entry.accountId !== accountId) continue;
    const shouldReload =
      newlyAuthedProviders.includes(entry.providerId) ||
      (forceActive && activeViewKey === `${entry.providerId}::${entry.accountId}`);
    if (shouldReload && !entry.view.webContents.isDestroyed()) {
      entry.view.webContents.loadURL(getProviderUrlForAccount(entry.providerId, liveAcct));
    }
  }
}

function ensurePartitionConfigured(account) {
  if (configuredPartitions.has(account.partition)) return;
  configuredPartitions.add(account.partition);

  const sess = session.fromPartition(account.partition);
  sess.setUserAgent(cleanUserAgent);
  applyProviderPermissionPolicy(sess);

  sess.webRequest.onCompleted((details) => {
    const hit = detectMessageOrRateLimitFromRequest(details);
    if (!hit) return;

    if (hit.isRateLimited) {
      handleDetectedRateLimit({
        accountId: account.id,
        providerId: hit.providerId,
        bannerText: 'HTTP 429 rate limit response received'
      });
    } else if (hit.isSuccess) {
      store.recordMessageSent(account.id, hit.providerId);
      broadcastSnapshot();
    }
  });

  let cookieTimer = null;
  sess.cookies.on('changed', (_event, cookie) => {
    const d = (cookie && cookie.domain) || '';
    if (!d.includes('google.com') && !d.includes('claude.ai') && !d.includes('chatgpt.com') && !d.includes('openai.com')) {
      return;
    }
    if (cookieTimer) clearTimeout(cookieTimer);
    cookieTimer = setTimeout(() => {
      refreshAccountAuthStatus(account.id);
    }, 600);
  });
}

function attachShortcutHandler(webContents) {
  webContents.on('before-input-event', (event, input) => {
    const action = matchAppShortcut(input);
    if (!action) return;

    event.preventDefault();
    if (action === 'toggle-fullscreen') {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.setFullScreen(!mainWindow.isFullScreen());
      }
    } else if (action === 'previous-account') {
      switchToPreviousAccount();
    } else if (action === 'next-account') {
      performSmartSwitch({ markCurrentLimitHit: false });
    } else if (action === 'limit-switch') {
      performSmartSwitch({ markCurrentLimitHit: true, reason: 'Marked via Alt+L shortcut' });
    } else if (action.startsWith('provider-') && PROVIDER_IDS.includes(action.slice('provider-'.length))) {
      switchProviderAndShow(action.slice('provider-'.length));
    } else if (action === 'toggle-sidebar') {
      const nextCollapsed = !store.state.preferences.sidebarCollapsed;
      store.updatePreferences({ sidebarCollapsed: nextCollapsed });
      broadcastSnapshot();
    }
  });
}

function sendAccountConfigToView(webContents, account, providerId = null) {
  if (!webContents || webContents.isDestroyed() || !account) return;
  const liveAcct = (store && store.getAccountById(account.id)) || account;
  webContents.send('ai-view:config', {
    accountId: liveAcct.id,
    email: liveAcct.email || '',
    autoFillLoginEmail: Boolean(store.state.preferences.autoFillLoginEmail),
    hasGoogleSso: Boolean(liveAcct.authStatus && liveAcct.authStatus.google),
    isProviderAuthed: Boolean(providerId && liveAcct.authStatus && liveAcct.authStatus[providerId]),
    autoConnectSso: Boolean(store.state.preferences.autoConnectSso !== false)
  });
  if (providerId) {
    syncViewContextMeta(webContents, providerId, liveAcct.id);
    syncDirectAgentConfigToView(webContents, providerId, liveAcct.id);
  }
}

function syncDirectAgentConfigToView(webContents, providerId, accountId) {
  if (!webContents || webContents.isDestroyed() || !agentController || !providerId || !accountId) return;
  const viewKey = `${providerId}::${accountId}`;
  webContents.send('ai-view:agent-direct-config', {
    enabled: agentController.isDirectAgentArmed(),
    seeded: agentController.isViewSeeded(viewKey),
    viewKey,
    workspaceName: agentController.config.workspaceDir ? path.basename(agentController.config.workspaceDir) : null
  });
}

function syncAllDirectAgentConfigs() {
  if (!agentController) return;
  for (const entry of viewPool.values()) {
    if (entry.view && !entry.view.webContents.isDestroyed()) {
      syncDirectAgentConfigToView(entry.view.webContents, entry.providerId, entry.accountId);
    }
  }
}

function recordWebContentsConnectivityError({
  viewKey = null,
  accountId = null,
  providerId,
  isPopup = false,
  popupState = null,
  failure,
  retryUrl
}) {
  const payload = {
    viewKey,
    accountId,
    providerId,
    providerName: PROVIDERS[providerId] ? PROVIDERS[providerId].name : 'AI',
    isPopup,
    kind: failure.kind,
    title: failure.title,
    message: failure.message,
    codeLabel: failure.codeLabel || '',
    host: failure.host || '',
    retryUrl: retryUrl || '',
    timestamp: Date.now()
  };

  if (isPopup) {
    popupConnectivityError = payload;
    if (popupState) popupState.lastLoadError = payload;
  } else if (viewKey) {
    viewConnectivityErrors.set(viewKey, payload);
  }

  if (accountId && providerId) {
    pauseSsoBatchForConnectivity(
      accountId,
      providerId,
      `${failure.title}${failure.codeLabel ? ` (${failure.codeLabel})` : ''}`
    );
  }
  broadcastConnectivityState();
  return payload;
}

function clearWebContentsConnectivityError({ viewKey = null, isPopup = false, popupState = null } = {}) {
  let changed = false;
  if (isPopup) {
    if (popupConnectivityError) {
      popupConnectivityError = null;
      changed = true;
    }
    if (popupState) popupState.lastLoadError = null;
  } else if (viewKey && viewConnectivityErrors.has(viewKey)) {
    viewConnectivityErrors.delete(viewKey);
    changed = true;
  }
  if (changed) {
    broadcastConnectivityState();
  }
}

/** Show a descriptive connectivity / crash page instead of a black screen when a site fails to load */
function attachLoadFailurePage(webContents, providerId, { viewKey = null, accountId = null, isPopup = false, popupState = null, initialUrl = '' } = {}) {
  const PROVISIONAL_TIMEOUT_MS = 22000;
  const STOP_LOAD_TIMEOUT_MS = 35000;
  let provisionalTimer = null;
  let stopLoadTimer = null;
  let lastHttpUrl = /^https?:/i.test(initialUrl || '') ? initialUrl : '';
  if (lastHttpUrl) {
    retryUrlByWebContentsId.set(webContents.id, lastHttpUrl);
  }

  const clearTimers = () => {
    clearTimeout(provisionalTimer);
    provisionalTimer = null;
    clearTimeout(stopLoadTimer);
    stopLoadTimer = null;
  };

  const showFailure = (rawUrl, failureOpts = {}) => {
    clearTimers();
    if (webContents.isDestroyed()) return;
    const targetUrl = /^https?:/i.test(rawUrl || '') ? rawUrl : lastHttpUrl;
    if (!targetUrl && !failureOpts.isCrash) return;
    if (targetUrl) {
      lastHttpUrl = targetUrl;
      retryUrlByWebContentsId.set(webContents.id, targetUrl);
    }

    const providerName = PROVIDERS[providerId] ? PROVIDERS[providerId].name : 'AI';
    const failure = classifyNetworkFailure({
      providerName,
      url: targetUrl,
      online: getEffectiveOnline(),
      isPopup,
      ...failureOpts
    });
    if (failure.ignored) return;

    const payload = recordWebContentsConnectivityError({
      viewKey,
      accountId,
      providerId,
      isPopup,
      popupState,
      failure,
      retryUrl: targetUrl
    });

    if (!isPopup && activeViewKey === viewKey) {
      broadcast('hub:view-loading', {
        loading: false,
        url: targetUrl,
        error: payload
      });
    }

    const html = buildLoadFailureHtml({
      providerName,
      retryUrl: targetUrl,
      failure
    });
    webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html)).catch(() => {});
  };

  webContents.on('did-start-navigation', (details, legacyUrl, legacyInPlace, legacyMainFrame) => {
    const url = details.url || legacyUrl;
    const isMainFrame = details.isMainFrame ?? legacyMainFrame;
    const isSameDocument = details.isSameDocument ?? legacyInPlace;
    if (!isMainFrame || isSameDocument) return;
    clearTimers();
    if (!/^https?:/i.test(url)) return;
    lastHttpUrl = url;
    retryUrlByWebContentsId.set(webContents.id, url);

    provisionalTimer = setTimeout(() => {
      if (webContents.isDestroyed()) return;
      webContents.stop();
      showFailure(url, { isTimeout: true, errorDescription: 'ERR_TIMED_OUT' });
    }, PROVISIONAL_TIMEOUT_MS);

    stopLoadTimer = setTimeout(() => {
      if (webContents.isDestroyed() || !webContents.isLoading()) return;
      webContents.stop();
      showFailure(url, { isTimeout: true, errorDescription: 'ERR_CONNECTION_TIMED_OUT' });
    }, STOP_LOAD_TIMEOUT_MS);
  });

  webContents.on('did-navigate', (_e, navUrl) => {
    clearTimeout(provisionalTimer);
    provisionalTimer = null;
    if (/^https?:/i.test(navUrl || '')) {
      lastHttpUrl = navUrl;
      retryUrlByWebContentsId.set(webContents.id, navUrl);
      clearWebContentsConnectivityError({ viewKey, isPopup, popupState });
    } else {
      clearTimeout(stopLoadTimer);
      stopLoadTimer = null;
    }
  });

  webContents.on('did-stop-loading', () => {
    clearTimers();
    const curUrl = !webContents.isDestroyed() ? webContents.getURL() : '';
    if (/^https?:/i.test(curUrl || '')) {
      clearWebContentsConnectivityError({ viewKey, isPopup, popupState });
    }
  });

  webContents.on('destroyed', () => {
    clearTimers();
    retryUrlByWebContentsId.delete(webContents.id);
    if (isPopup) {
      clearWebContentsConnectivityError({ isPopup: true });
    }
  });

  webContents.on('did-fail-load', (_e, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    showFailure(validatedURL, { errorCode, errorDescription });
  });

  webContents.on('render-process-gone', (_e, details) => {
    if (details && details.reason === 'clean-exit') return;
    showFailure(lastHttpUrl, {
      isCrash: true,
      errorDescription: details && details.reason ? details.reason : 'crashed'
    });
  });
}

function getOrCreateView(providerId, account, initialUrl = null) {
  const key = `${providerId}::${account.id}`;
  if (viewPool.has(key)) {
    const entry = viewPool.get(key);
    entry.lastTouched = Date.now();
    if (initialUrl) {
      if (entry.popupState) {
        entry.popupState.lastPopupCreatedAt = 0;
      }
      entry.view.webContents.loadURL(initialUrl);
    }
    sendAccountConfigToView(entry.view.webContents, account, providerId);
    return entry;
  }

  ensurePartitionConfigured(account);

  if (viewPool.size >= MAX_WARM_VIEWS) {
    let oldestKey = null;
    let oldestTs = Infinity;
    for (const [k, entry] of viewPool.entries()) {
      if (k === activeViewKey) continue;
      if (entry.lastTouched < oldestTs) {
        oldestTs = entry.lastTouched;
        oldestKey = k;
      }
    }
    if (oldestKey) {
      destroyViewByKey(oldestKey);
    }
  }

  const liveInitialAcct = store.getAccountById(account.id) || account;
  const buildPreloadArgs = (acctSnap) => [
    `--ai-hub-account-id=${acctSnap.id}`,
    `--ai-hub-provider-id=${providerId}`,
    `--ai-hub-account-email=${acctSnap.email || ''}`,
    `--ai-hub-has-google-sso=${acctSnap.authStatus && acctSnap.authStatus.google ? '1' : '0'}`,
    `--ai-hub-autoconnect-sso=${store.state.preferences.autoConnectSso !== false ? '1' : '0'}`
  ];

  const view = new WebContentsView({
    webPreferences: {
      partition: account.partition,
      preload: aiPreload.preload,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: aiPreload.sandbox,
      spellcheck: true,
      additionalArguments: buildPreloadArgs(liveInitialAcct)
    }
  });

  const targetUrl = initialUrl || getProviderUrlForAccount(providerId, account);

  // Dark background so a page that is still loading never flashes white
  try {
    view.setBackgroundColor('#16171a');
  } catch (_) {}
  view.webContents.setUserAgent(cleanUserAgent);
  bindAiWebContents(view.webContents, account.id, providerId);
  attachAiViewNavigationGuard(view.webContents);
  attachShortcutHandler(view.webContents);

  const popupState = {
    openPopups: new Set(),
    lastPopupCreatedAt: 0,
    lastLoadError: null
  };

  attachLoadFailurePage(view.webContents, providerId, {
    viewKey: key,
    accountId: account.id,
    initialUrl: targetUrl
  });

  // Only hand off to Firefox when Google requires an unauthenticated password login or rejects an embedded flow
  const interceptGoogleAuth = (event, url) => {
    if (shouldDelegateGoogleUrlForAccount(url, account.id)) {
      event.preventDefault();
      triggerAutoFirefoxHandoff({
        accountId: account.id,
        providerId,
        viewWebContents: view.webContents
      });
    }
  };
  view.webContents.on('will-navigate', interceptGoogleAuth);
  view.webContents.on('will-redirect', interceptGoogleAuth);

  // Allow 1-click Google OAuth Account Chooser popups inside Electron when Google cookies are already synced
  view.webContents.setWindowOpenHandler(({ url }) => {
    if (shouldDelegateGoogleUrlForAccount(url, account.id)) {
      popupState.lastPopupCreatedAt = Date.now();
      triggerAutoFirefoxHandoff({
        accountId: account.id,
        providerId
      });
      return { action: 'deny' };
    }

    if (isOAuthOrAppPopupUrl(url)) {
      const liveAcct = store.getAccountById(account.id) || account;
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 540,
          height: 700,
          parent: mainWindow,
          modal: false,
          autoHideMenuBar: true,
          backgroundColor: '#111214',
          title: `Sign in: ${liveAcct.label}`,
          webPreferences: {
            partition: account.partition,
            preload: aiPreload.preload,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: aiPreload.sandbox,
            additionalArguments: buildPreloadArgs(liveAcct)
          }
        }
      };
    }

    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Watch child OAuth popups (e.g. if Google rejects an expired session inside the popup)
  view.webContents.on('did-create-window', (popupWin) => {
    popupState.openPopups.add(popupWin);
    popupState.lastPopupCreatedAt = Date.now();
    popupState.lastLoadError = null;
    popupWin.webContents.setUserAgent(cleanUserAgent);
    bindAiWebContents(popupWin.webContents, account.id, providerId);
    attachAiViewNavigationGuard(popupWin.webContents);
    attachLoadFailurePage(popupWin.webContents, providerId, {
      viewKey: key,
      accountId: account.id,
      isPopup: true,
      popupState
    });
    if (!popupWin.isDestroyed()) {
      popupWin.focus();
    }
    let allowPopupClose = false;
    let closeGraceTimer = null;

    const interceptPopupGoogle = (event, url) => {
      if (shouldDelegateGoogleUrlForAccount(url, account.id)) {
        event.preventDefault();
        allowPopupClose = true;
        if (!popupWin.isDestroyed()) popupWin.close();
        triggerAutoFirefoxHandoff({
          accountId: account.id,
          providerId
        });
      }
    };
    popupWin.webContents.on('will-navigate', interceptPopupGoogle);
    popupWin.webContents.on('will-redirect', interceptPopupGoogle);
    popupWin.webContents.on('dom-ready', () => {
      sendAccountConfigToView(popupWin.webContents, account, providerId);
    });
    popupWin.webContents.on('did-finish-load', () => {
      sendAccountConfigToView(popupWin.webContents, account, providerId);
      refreshAccountAuthStatus(account.id);
    });

    // Electron 33 can tear down a cross-site child BrowserWindow on window.close() before a
    // preceding window.opener.postMessage() finishes routing to the WebContentsView opener
    // (notably Google's /gsi/transform popup). Hide immediately for UX, then flush close.
    popupWin.on('close', (event) => {
      if (
        allowPopupClose ||
        isAppQuitting ||
        isMainWindowClosing ||
        !mainWindow ||
        mainWindow.isDestroyed() ||
        view.webContents.isDestroyed()
      ) {
        return;
      }
      event.preventDefault();
      if (!popupWin.isDestroyed()) {
        popupWin.hide();
      }
      if (!closeGraceTimer) {
        closeGraceTimer = setTimeout(() => {
          closeGraceTimer = null;
          allowPopupClose = true;
          if (!popupWin.isDestroyed()) {
            popupWin.close();
          }
        }, POPUP_CLOSE_IPC_GRACE_MS);
      }
    });

    // Remember how far the popup got, so a popup that finished its trip but left the page signed out
    // can be told apart from one the user simply closed
    let tripState = { visitedGoogle: false, completedTrip: false };
    popupWin.webContents.on('did-navigate', (_e, navUrl) => {
      tripState = classifyOAuthPopupNavigation(navUrl, tripState);
      if (tripState.host) {
        console.log(`[sso-popup:${providerId}] ${tripState.host}${tripState.pathname}`);
      }
    });
    popupWin.on('closed', () => {
      if (closeGraceTimer) {
        clearTimeout(closeGraceTimer);
        closeGraceTimer = null;
      }
      popupState.openPopups.delete(popupWin);
      const popupFailure = popupState.lastLoadError || null;
      popupState.lastLoadError = null;
      reconcileAfterOAuthPopup({
        accountId: account.id,
        providerId,
        view,
        completedTrip: tripState.completedTrip,
        popupFailure
      });
    });
  });

  view.webContents.on('did-start-loading', () => {
    readyWebContentsIds.delete(view.webContents.id);
    if (activeViewKey === key) {
      broadcast('hub:view-loading', { loading: true, url: view.webContents.getURL() });
    }
  });

  view.webContents.on('did-navigate', () => {
    ensureActiveSurfaceFocused();
  });

  view.webContents.on('dom-ready', () => {
    ensureActiveSurfaceFocused();
  });

  view.webContents.on('did-stop-loading', () => {
    ensureActiveSurfaceFocused();
    sendAccountConfigToView(view.webContents, account, providerId);
    syncViewContextMeta(view.webContents, providerId, account.id);
    refreshAccountAuthStatus(account.id);
    if (activeViewKey === key) {
      broadcast('hub:view-loading', {
        loading: false,
        url: view.webContents.getURL(),
        canGoBack: view.webContents.navigationHistory
          ? view.webContents.navigationHistory.canGoBack()
          : view.webContents.canGoBack(),
        canGoForward: view.webContents.navigationHistory
          ? view.webContents.navigationHistory.canGoForward()
          : view.webContents.canGoForward()
      });
    }
  });

  view.webContents.on('destroyed', () => {
    readyWebContentsIds.delete(view.webContents.id);
  });

  mainWindow.contentView.addChildView(view);
  view.setVisible(false);

  view.webContents.loadURL(targetUrl);

  const entry = {
    view,
    providerId,
    accountId: account.id,
    lastTouched: Date.now(),
    popupState
  };
  viewPool.set(key, entry);
  return entry;
}

function destroyViewByKey(key) {
  const entry = viewPool.get(key);
  if (!entry) return;
  const wasFocused = !entry.view.webContents.isDestroyed() && entry.view.webContents.isFocused();
  if (entry.popupState) {
    for (const popupWin of entry.popupState.openPopups) {
      try {
        if (popupWin && !popupWin.isDestroyed()) popupWin.destroy();
      } catch (_) {}
    }
    entry.popupState.openPopups.clear();
  }
  viewPool.delete(key);
  if (pageHealthByView.delete(key)) broadcastPageHealth();
  viewConnectivityErrors.delete(key);
  if (activeViewKey === key) {
    activeViewKey = null;
    broadcastConnectivityState();
  }
  try {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.contentView.removeChildView(entry.view);
    }
    if (!entry.view.webContents.isDestroyed()) {
      entry.view.webContents.close();
    }
  } catch (_) {}
  if (wasFocused) {
    ensureActiveSurfaceFocused();
  }
}

function destroyAllViewsForAccount(accountId) {
  for (const [key, entry] of [...viewPool.entries()]) {
    if (entry.accountId === accountId) {
      destroyViewByKey(key);
    }
  }
}

function ensureActiveSurfaceFocused({ preferActiveView = false } = {}) {
  if (!mainWindow || mainWindow.isDestroyed() || IS_TEST_SMOKE) return;
  const shellWc = mainWindow.webContents;
  if (!shellWc || shellWc.isDestroyed()) return;

  const activeEntry = activeViewKey && viewPool.has(activeViewKey) ? viewPool.get(activeViewKey) : null;
  const activeWc = activeEntry && activeEntry.view && !activeEntry.view.webContents.isDestroyed()
    ? activeEntry.view.webContents
    : null;

  const target = resolveFocusTarget({
    windowFocused: mainWindow.isFocused(),
    activeViewVisible: Boolean(activeEntry && isLayoutReadyForActiveView(layoutMetrics)),
    hasActiveView: Boolean(activeWc),
    shellFocused: shellWc.isFocused(),
    activeViewFocused: Boolean(activeWc && activeWc.isFocused()),
    preferActiveView
  });

  if (target === 'active-view' && activeWc) {
    activeWc.focus();
  } else if (target === 'shell') {
    shellWc.focus();
  }
}

function applyActiveViewBounds() {
  if (!activeViewKey || !viewPool.has(activeViewKey)) return;
  const { view } = viewPool.get(activeViewKey);
  if (!isLayoutReadyForActiveView(layoutMetrics)) {
    const wasViewFocused = !view.webContents.isDestroyed() && view.webContents.isFocused();
    view.setVisible(false);
    if (wasViewFocused) {
      ensureActiveSurfaceFocused();
    }
    return;
  }
  view.setBounds({
    x: Math.round(layoutMetrics.x),
    y: Math.round(layoutMetrics.y),
    width: Math.max(100, Math.round(layoutMetrics.width)),
    height: Math.max(100, Math.round(layoutMetrics.height))
  });
  view.setVisible(true);
}

function showActiveProviderAccount({ initialUrl = null } = {}) {
  if (!mainWindow || mainWindow.isDestroyed() || IS_TEST_SMOKE) return;
  const providerId = store.getActiveProvider();
  const account = store.getActiveAccount(providerId);
  if (!account) return;

  const nextKey = `${providerId}::${account.id}`;
  const prevKey = activeViewKey;
  const prevEntry = prevKey && viewPool.has(prevKey) ? viewPool.get(prevKey) : null;
  const prevViewWasFocused = Boolean(
    prevEntry &&
    prevKey !== nextKey &&
    !prevEntry.view.webContents.isDestroyed() &&
    prevEntry.view.webContents.isFocused()
  );

  const entry = getOrCreateView(providerId, account, initialUrl);
  activeViewKey = nextKey;
  syncViewContextMeta(entry.view.webContents, providerId, account.id);
  // Show the new page first, then hide the old one, so there is no blank flash in between
  applyActiveViewBounds();
  if (prevKey && prevKey !== nextKey && viewPool.has(prevKey)) {
    viewPool.get(prevKey).view.setVisible(false);
  }
  ensureActiveSurfaceFocused({ preferActiveView: prevViewWasFocused });
  setImmediate(() => {
    ensureActiveSurfaceFocused();
  });

  broadcast('hub:view-loading', {
    loading: entry.view.webContents.isLoading(),
    url: entry.view.webContents.getURL() || initialUrl || getProviderUrlForAccount(providerId, account),
    error: viewConnectivityErrors.get(nextKey) || null
  });
  broadcastConnectivityState();

  schedulePrewarm();
}

/**
 * Quietly load the account that "Switch account" would pick next, in the background,
 * so the switch itself is instant.
 */
let prewarmTimer = null;
function schedulePrewarm() {
  if (prewarmTimer) clearTimeout(prewarmTimer);
  prewarmTimer = setTimeout(prewarmNextAccount, 3500);
}

function prewarmNextAccount() {
  prewarmTimer = null;
  if (!mainWindow || mainWindow.isDestroyed() || IS_TEST_SMOKE) return;
  const pid = store.getActiveProvider();
  const current = store.getActiveAccount(pid);
  const next = store.findNextAvailableAccount(pid, { currentAccountId: current ? current.id : null });
  if (!next.account || (current && next.account.id === current.id)) return;
  if (!isSignedIn(next.account, pid)) return;
  const key = `${pid}::${next.account.id}`;
  if (viewPool.has(key) || viewPool.size >= MAX_WARM_VIEWS - 1) return;
  getOrCreateView(pid, next.account);
}

function switchProviderAndShow(providerId) {
  if (!store.setActiveProvider(providerId)) return;
  showActiveProviderAccount();
  broadcastSnapshot();
}

function performSmartSwitch({ providerId = null, markCurrentLimitHit = false, resetText = null, reason = 'Limit reached' } = {}) {
  const pid = providerId || store.getActiveProvider();
  const prevAccount = store.getActiveAccount(pid);
  const providerName = PROVIDERS[pid].name;

  // An account that isn't signed in can't have run out of messages
  if (markCurrentLimitHit && prevAccount && !isSignedIn(prevAccount, pid)) {
    sendToast(`${prevAccount.label} isn't signed in to ${providerName} yet, so it can't be out of messages. Sign in first.`, 'warning');
    return { tier: 'not_signed_in', account: null, snapshot: store.getSnapshot() };
  }

  if (markCurrentLimitHit && prevAccount && contextEngine) {
    contextEngine.markInFlightInterrupted({
      providerId: pid,
      accountId: prevAccount.id,
      reason: resetText || reason || 'Limit reached'
    });
  }
  const result = store.switchToNextAvailable(pid, {
    markCurrentLimitHit,
    resetText,
    reason
  });

  if (result.account && (!prevAccount || result.account.id !== prevAccount.id)) {
    if (markCurrentLimitHit && prevAccount && contextEngine) {
      contextEngine.beginPendingHandoff({
        sourceProviderId: pid,
        sourceAccountId: prevAccount.id,
        targetProviderId: pid,
        targetAccountId: result.account.id,
        reason: resetText || reason || 'Limit reached'
      });
    }
    showActiveProviderAccount();
    broadcastSnapshot();
    sendToast(`Now using ${result.account.label} on ${providerName}`, 'success');
  } else if (result.tier === 'already_on_only_available' || result.tier === 'empty') {
    broadcastSnapshot();
    sendToast(`No other ${providerName} account to switch to. Add another account first.`, 'warning');
  } else if (result.tier === 'all_cooldown') {
    broadcastSnapshot();
    const mins = Math.max(1, Math.ceil((result.resetsInMs || 0) / 60000));
    const wait = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins} min`;
    const who = result.soonestAccount ? result.soonestAccount.label : 'Your next account';
    sendToast(`All your ${providerName} accounts are out of messages. ${who} can be used again in about ${wait}.`, 'warning');
  }

  return {
    ...result,
    snapshot: store.getSnapshot()
  };
}

/** Step back to the previous signed-in account in the list (wraps around) */
function switchToPreviousAccount() {
  const pid = store.getActiveProvider();
  const accounts = store.getAccounts().filter((a) => a.enabledProviders[pid] !== false);
  const signedIn = accounts.filter((a) => isSignedIn(a, pid));
  const pool = signedIn.length > 1 ? signedIn : accounts;
  if (pool.length < 2) {
    sendToast(`No other ${PROVIDERS[pid].name} account to switch to. Add another account first.`, 'warning');
    return;
  }
  const current = store.getActiveAccount(pid);
  const idx = pool.findIndex((a) => current && a.id === current.id);
  const prev = pool[(idx <= 0 ? pool.length : idx) - 1];
  store.setActiveAccount(prev.id, pid);
  showActiveProviderAccount();
  broadcastSnapshot();
  sendToast(`Now using ${prev.label} on ${PROVIDERS[pid].name}`, 'success');
}

async function waitForViewReady(entry, timeoutMs = 15_000) {
  if (!entry || !entry.view || entry.view.webContents.isDestroyed()) return false;
  const wc = entry.view.webContents;
  if (!wc.isLoading() && readyWebContentsIds.has(wc.id)) {
    return true;
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearInterval(poll);
      wc.removeListener('did-stop-loading', onStop);
      resolve(ok);
    };
    const onStop = () => {
      setTimeout(() => finish(!wc.isDestroyed()), 450);
    };
    const poll = setInterval(() => {
      if (wc.isDestroyed()) {
        finish(false);
        return;
      }
      if (!wc.isLoading() && readyWebContentsIds.has(wc.id)) {
        setTimeout(() => finish(!wc.isDestroyed()), 200);
      }
    }, 150);
    const timer = setTimeout(() => finish(!wc.isDestroyed()), timeoutMs);
    wc.once('did-stop-loading', onStop);
  });
}

async function injectAndContinueOnView({
  providerId,
  accountId,
  userPrompt = '',
  resumeInterrupted = true,
  badgeLabel = 'AI Hub: continuing from previous account',
  settleDelayMs = 0
} = {}) {
  if (!contextEngine || !providerId || !accountId) {
    return { ok: false, error: 'Missing context or target account' };
  }
  const viewKey = `${providerId}::${accountId}`;
  if (autoContinueInFlightKeys.has(viewKey)) {
    return { ok: false, error: 'Handoff already in progress' };
  }
  autoContinueInFlightKeys.add(viewKey);

  try {
    if (settleDelayMs > 0) {
      await new Promise((r) => setTimeout(r, settleDelayMs));
    }

    const acct = store.getAccountById(accountId);
    if (!acct) return { ok: false, error: 'Account not found' };
    const entry = viewPool.get(viewKey) || getOrCreateView(providerId, acct);
    if (!entry || !entry.view || entry.view.webContents.isDestroyed()) {
      return { ok: false, error: 'Target view unavailable' };
    }

    const ready = await waitForViewReady(entry, 15_000);
    if (!ready || entry.view.webContents.isDestroyed()) {
      return { ok: false, error: 'Target view failed to load in time' };
    }

    const curUrl = entry.view.webContents.getURL() || '';
    if (/accounts\.google\.com|claude\.ai\/login|chatgpt\.com\/auth|auth\.openai\.com/i.test(curUrl)) {
      return { ok: false, isLoginPage: true, error: 'Next account needs sign-in first' };
    }

    const activeCtxBefore = contextEngine.getActiveContext();
    contextEngine.beginPendingHandoff({
      sourceProviderId: activeCtxBefore?.pendingHandoff?.sourceProviderId || activeCtxBefore?.lastInterruptedTurn?.providerId || providerId,
      sourceAccountId: activeCtxBefore?.pendingHandoff?.sourceAccountId || activeCtxBefore?.lastInterruptedTurn?.accountId || accountId,
      targetProviderId: providerId,
      targetAccountId: accountId,
      reason: activeCtxBefore?.pendingHandoff?.reason || activeCtxBefore?.lastInterruptedTurn?.reason || badgeLabel
    });

    const compiled = contextEngine.compileHandoffForView({
      providerId,
      accountId,
      userPrompt,
      resumeInterrupted
    });
    if (!compiled || !compiled.combinedPrompt) {
      return { ok: false, error: 'No context to continue' };
    }

    let finalPrompt = compiled.combinedPrompt;
    const isDirectArmed = Boolean(agentController && agentController.isDirectAgentArmed());
    if (isDirectArmed && !agentController.isViewSeeded(viewKey)) {
      const directSeedPrompt = userPrompt || activeCtxBefore?.lastInterruptedTurn?.userPrompt || '';
      const header = agentController.buildDirectHandoffHeader(directSeedPrompt);
      if (header) {
        finalPrompt = `${header}\n\n---\n${compiled.combinedPrompt}`;
      }
    }

    const requestId = `handoff_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const ack = await new Promise((resolve) => {
      const timer = setTimeout(() => {
        pendingHandoffSendAcks.delete(requestId);
        resolve({ ok: false, error: 'Timed out waiting for chat composer on next account' });
      }, 13_000);
      pendingHandoffSendAcks.set(requestId, (payload) => {
        clearTimeout(timer);
        resolve(payload || { ok: false });
      });
      entry.view.webContents.send('ai-view:inject-and-send', {
        requestId,
        combinedPrompt: finalPrompt,
        attachments: compiled.attachments || [],
        badgeLabel,
        markDirectAgentSeeded: isDirectArmed,
        timeoutMs: 10_000
      });
    });

    if (ack && ack.ok) {
      contextEngine.markHandoffSubmitted({ providerId, accountId });
      if (isDirectArmed) {
        agentController.markViewSeeded(viewKey);
      }
      broadcastSnapshot();
      return { ok: true, stats: compiled.stats, snapshot: store.getSnapshot() };
    }

    broadcastSnapshot();
    return {
      ok: false,
      isLoginPage: Boolean(ack && ack.isLoginPage),
      error: (ack && ack.error) || 'Could not submit continuation prompt'
    };
  } finally {
    autoContinueInFlightKeys.delete(viewKey);
  }
}

function handleDetectedRateLimit({ accountId, providerId, bannerText, pendingComposerText = '' }) {
  const acct = store.getAccountById(accountId);
  if (!acct || !PROVIDER_IDS.includes(providerId)) return;
  // Ignore "limit" signals from accounts that aren't signed in (e.g. login pages)
  if (!isSignedIn(acct, providerId)) return;

  const viewKey = `${providerId}::${accountId}`;
  const agentHandlingTurn = Boolean(agentController && agentController.isHandlingTurnForView(viewKey));

  if (contextEngine) {
    contextEngine.markInFlightInterrupted({
      accountId,
      providerId,
      reason: bannerText || 'Rate limit detected',
      pendingUserPrompt: pendingComposerText || ''
    });
    contextEngine.beginPendingHandoff({
      sourceProviderId: providerId,
      sourceAccountId: accountId,
      reason: bannerText || 'Rate limit detected'
    });
  }

  if (agentHandlingTurn) {
    if (store.state.preferences.autoSwitchOnLimitDetected) {
      store.markCooldown(accountId, providerId, {
        resetText: bannerText,
        reason: bannerText || 'Auto-detected rate limit'
      });
    }
    agentController.handleWebViewRateLimit({
      viewKey,
      reason: bannerText || 'Rate limit detected'
    });
    return;
  }

  if (store.state.preferences.autoSwitchOnLimitDetected) {
    store.markCooldown(accountId, providerId, {
      resetText: bannerText,
      reason: bannerText || 'Auto-detected rate limit'
    });
    if (store.getActiveProvider() === providerId && store.getActiveAccount(providerId)?.id === accountId) {
      const switchRes = performSmartSwitch({ providerId, markCurrentLimitHit: false });
      const nextAcct = switchRes && switchRes.account;
      if (nextAcct && nextAcct.id !== accountId && contextEngine) {
        const ctx = contextEngine.getActiveContext();
        const shouldAutoContinue = Boolean(ctx && ctx.lastInterruptedTurn);
        if (shouldAutoContinue) {
          injectAndContinueOnView({
            providerId,
            accountId: nextAcct.id,
            resumeInterrupted: true,
            badgeLabel: `AI Hub: continuing from ${acct.label}`,
            settleDelayMs: 450
          }).then((res) => {
            if (res && res.ok) {
              sendToast(`Continuing conversation on ${nextAcct.label} with shared context`, 'success');
            } else if (res && res.isLoginPage) {
              sendToast(`Sign in to ${nextAcct.label}, then click "Continue here" to resume`, 'warning');
            }
          }).catch(() => {});
        } else if (contextEngine.hasContextData(ctx)) {
          sendToast(`Switched to ${nextAcct.label} — shared context & files ready for your next message`, 'info');
        }
      }
    } else {
      broadcastSnapshot();
    }
  } else {
    broadcast('hub:limit-alert', {
      accountId,
      accountLabel: acct.label,
      providerId,
      providerName: PROVIDERS[providerId].name,
      bannerText
    });
  }
}

function initBrowserAuthManager() {
  browserAuth = new BrowserAuthManager({
    dataDir: DATA_DIR,
    getElectronSession: (partition) => {
      const acct = store.getAccounts().find((a) => a.partition === partition);
      if (acct) ensurePartitionConfigured(acct);
      return session.fromPartition(partition);
    },
    onSync: async ({ accountId, detectedEmail, isFinal }) => {
      if (detectedEmail) {
        const acct = store.getAccountById(accountId);
        if (acct && acct.email !== detectedEmail) {
          store.updateAccount(accountId, { email: detectedEmail });
        }
      }

      const authRes = await refreshAccountAuthStatus(accountId);
      const newlyAuthed = [];
      if (authRes && authRes.changed) {
        for (const pid of PROVIDER_IDS) {
          if (!authRes.prev[pid] && authRes.next[pid]) {
            newlyAuthed.push(pid);
          }
        }
      }

      reloadAuthenticatedViewsForAccount(accountId, {
        newlyAuthedProviders: newlyAuthed,
        forceActive: isFinal
      });
      broadcastSnapshot();
    },
    onStateChange: (status) => {
      broadcast('hub:browser-auth-state', status);
      if (!status.active && mainWindow && !mainWindow.isDestroyed()) {
        if (restoreFullscreenAfterAuth) {
          restoreFullscreenAfterAuth = false;
          mainWindow.setFullScreen(true);
        }
        mainWindow.focus();
      }
    }
  });
}

async function confirmFirefoxGoogleImport(accountCount) {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  const { response } = await dialog.showMessageBox(mainWindow, {
    type: 'question',
    buttons: ['Copy Google sign-in', 'Skip'],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
    title: 'Use your Firefox Google sign-in?',
    message: 'Copy your Google sign-in from Firefox?',
    detail: `Firefox is signed in to Google. AI Account Hub can copy the google.com sign-in cookies from your default Firefox profile into ${accountCount === 1 ? '1 account' : `${accountCount} accounts`} that are not signed in to Google yet. Only google.com cookies are copied, and nothing is sent anywhere.`
  });
  return response === 0;
}

function registerIpcHandlers() {
  // Every channel below goes through the sender guard: hub:* and agent:* only from the shell UI,
  // ai-view:* only from a known AI view, for its own account. See src/ipc-guard.js.
  const ipc = createGuardedIpc(ipcMain, {
    getShellWebContentsId: () => (mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents.id : null),
    shellFilePath: SHELL_PAGE_PATH,
    getAiViewBinding: (webContentsId) => aiViewBindings.get(webContentsId) || null
  });

  ipc.handle('hub:get-snapshot', () => store.getSnapshot());

  ipc.handle('hub:get-page-health', () => getPageHealthSnapshot());

  ipc.handle('hub:select-provider', (_e, providerId) => {
    switchProviderAndShow(providerId);
    return store.getSnapshot();
  });

  ipc.handle('hub:select-account', (_e, { accountId, providerId }) => {
    const pid = providerId || store.getActiveProvider();
    store.setActiveAccount(accountId, pid);
    if (pid === store.getActiveProvider()) {
      showActiveProviderAccount();
    }
    broadcastSnapshot();
    return store.getSnapshot();
  });

  ipc.handle('hub:switch-next-available', (_e, options = {}) => {
    return performSmartSwitch(options);
  });

  ipc.handle('hub:mark-cooldown', (_e, { accountId, providerId, durationHours, resetText, reason }) => {
    const pid = providerId || store.getActiveProvider();
    const aid = accountId || store.getActiveAccount(pid)?.id;
    const acct = aid ? store.getAccountById(aid) : null;
    if (acct && isSignedIn(acct, pid)) {
      store.markCooldown(aid, pid, { durationHours, resetText, reason: reason || 'Marked on cooldown' });
      broadcastSnapshot();
    }
    return store.getSnapshot();
  });

  ipc.handle('hub:clear-cooldown', (_e, { accountId, providerId, resetWindowUsage = false }) => {
    const pid = providerId || store.getActiveProvider();
    if (accountId) {
      store.clearCooldown(accountId, pid, { resetWindowUsage });
      broadcastSnapshot();
    }
    return store.getSnapshot();
  });

  ipc.handle('hub:add-account', async (_e, { label, email, source = 'manual', openGoogleSso = false, browserId = null, reuseUntouchedFirst = false } = {}) => {
    let account = null;
    let created = false;
    // A brand-new install starts with an empty "Account 1": use it instead of adding "Account 2"
    const first = store.state.accounts.length === 1 ? store.state.accounts[0] : null;
    if (reuseUntouchedFirst && first && store._isUntouchedDefaultPlaceholder(first)) {
      account = first;
      if (label && label.trim()) store.updateAccount(first.id, { label });
      store.setActiveAccount(first.id, store.getActiveProvider());
    } else {
      ({ account, created } = store.addAccount({ label, email, source, activate: true }));
    }
    showActiveProviderAccount();
    broadcastSnapshot();
    if (openGoogleSso) {
      await startBrowserSignIn({
        accountId: account.id,
        targetProvider: store.getActiveProvider(),
        mode: 'all',
        browserId
      });
    }
    return { account, created, snapshot: store.getSnapshot() };
  });

  ipc.handle('hub:add-bulk-accounts', (_e, rawText) => {
    const { added, skippedCount } = store.addBulkAccounts(rawText, { source: 'bulk' });
    if (added.length > 0) {
      store.setActiveAccount(added[0].id, store.getActiveProvider());
      showActiveProviderAccount();
    }
    broadcastSnapshot();
    return { addedCount: added.length, skippedCount, added, snapshot: store.getSnapshot() };
  });

  ipc.handle('hub:update-account', (_e, { accountId, patch }) => {
    const acct = store.updateAccount(accountId, patch);
    if (acct) {
      for (const entry of viewPool.values()) {
        if (entry.accountId === accountId) {
          sendAccountConfigToView(entry.view.webContents, acct);
        }
      }
      showActiveProviderAccount();
      broadcastSnapshot();
    }
    return store.getSnapshot();
  });

  ipc.handle('hub:remove-account', async (_e, accountId) => {
    const acct = store.getAccountById(accountId);
    if (!acct) return store.getSnapshot();
    if (browserAuth && browserAuth.getActiveStatus().accountId === accountId) {
      await browserAuth.finishActiveSignIn({ closeBrowser: true });
    }
    destroyAllViewsForAccount(accountId);
    try {
      const sess = session.fromPartition(acct.partition);
      await sess.clearStorageData();
    } catch (_) {}
    if (browserAuth) {
      browserAuth.removeAccountProfile(accountId);
    }
    store.removeAccount(accountId);
    showActiveProviderAccount();
    broadcastSnapshot();
    return store.getSnapshot();
  });

  ipc.handle('hub:open-google-signin', async (_e, payload) => {
    const accountId = typeof payload === 'string' ? payload : payload?.accountId;
    const mode = (typeof payload === 'object' && payload?.mode) ? payload.mode : 'all';
    const browserId = (typeof payload === 'object' && payload?.browserId) ? payload.browserId : null;
    const pid = store.getActiveProvider();
    const targetId = accountId || store.getActiveAccount(pid)?.id;
    if (targetId) {
      store.setActiveAccount(targetId, pid);
      showActiveProviderAccount();
      broadcastSnapshot();
      await startBrowserSignIn({
        accountId: targetId,
        targetProvider: pid,
        mode,
        browserId
      });
    }
    return store.getSnapshot();
  });

  // Email sign-in happens right inside the app: just open the AI's own login page
  ipc.handle('hub:open-login-page', (_e, { accountId } = {}) => {
    const pid = store.getActiveProvider();
    const acct = store.getAccountById(accountId) || store.getActiveAccount(pid);
    if (!acct) return store.getSnapshot();
    store.setActiveAccount(acct.id, pid);
    showActiveProviderAccount({ initialUrl: PROVIDERS[pid].loginUrl });
    broadcastSnapshot();
    return store.getSnapshot();
  });

  ipc.handle('hub:list-browsers', () => {
    const browsers = detectInstalledBrowsers({ force: true }).map((b) => ({
      id: b.id,
      name: b.name,
      engine: b.engine,
      isSystemDefault: b.isSystemDefault
    }));
    const preference = store.state.preferences.signInBrowser || 'auto';
    const choice = resolveSignInBrowser(preference);
    return {
      browsers,
      preference,
      selectedId: choice.browser ? choice.browser.id : null,
      preferredMissing: choice.preferredMissing,
      preferredName: choice.preferredName,
      systemDefault: choice.systemDefault
    };
  });

  ipc.handle('hub:new-chat', () => {
    // In a saved project, keep the project. Otherwise start with a clean memory.
    if (contextEngine && contextEngine.state.activeMode !== 'project') {
      contextEngine.activateEphemeralSession({ resetEphemeral: true });
    }
    if (activeViewKey && viewPool.has(activeViewKey)) {
      if (agentController) agentController.clearSeededView(activeViewKey);
      const { view, providerId, accountId } = viewPool.get(activeViewKey);
      if (contextEngine && contextEngine.state.activeMode === 'project') {
        contextEngine.resetViewSync(providerId, accountId);
      }
      view.webContents.loadURL(getProviderUrlForAccount(providerId, store.getAccountById(accountId)));
    }
    broadcastSnapshot();
    return store.getSnapshot();
  });

  ipc.handle('hub:finish-browser-signin', async () => {
    if (browserAuth) {
      await browserAuth.finishActiveSignIn({ closeBrowser: true });
    }
    return store.getSnapshot();
  });

  ipc.handle('hub:get-browser-auth-status', () => {
    return browserAuth ? browserAuth.getActiveStatus() : { active: false };
  });

  ipc.handle('hub:list-firefox-profiles', async () => {
    lastFirefoxProfilesCache = await listFirefoxProfiles();
    return lastFirefoxProfilesCache.map((p) => ({
      key: p.key,
      iniName: p.iniName,
      folderName: p.folderName,
      dir: p.dir,
      isDefault: p.isDefault,
      isRunning: p.isRunning,
      email: p.email || '',
      label: p.label,
      auth: p.auth,
      cookieCount: p.cookieCount,
      containers: (p.containers || []).map((c) => ({
        key: c.key,
        ctxId: c.ctxId,
        name: c.name,
        label: c.label,
        auth: c.auth,
        cookieCount: c.cookieCount
      }))
    }));
  });

  ipc.handle('hub:use-firefox-profile', async (_e, { accountId, profileKey, action = 'open', targetProvider = null, mode = 'all' } = {}) => {
    const pid = targetProvider || store.getActiveProvider();
    const acct = store.getAccountById(accountId) || store.getActiveAccount(pid);
    if (!acct) return { ok: false, snapshot: store.getSnapshot() };

    store.setActiveAccount(acct.id, pid);

    if (profileKey === '__isolated_blank__') {
      store.updateAccount(acct.id, { firefoxProfile: null });
      showActiveProviderAccount();
      broadcastSnapshot();
      await startBrowserSignIn({
        accountId: acct.id,
        targetProvider: pid,
        mode,
        customFirefoxProfile: null
      });
      return { ok: true, action: 'opened-blank', snapshot: store.getSnapshot() };
    }

    if (lastFirefoxProfilesCache.length === 0) {
      lastFirefoxProfilesCache = await listFirefoxProfiles();
    }

    // Check top-level profiles first, then Multi-Account Containers
    let chosenProf = lastFirefoxProfilesCache.find((p) => p.key === profileKey);
    let chosenContainer = null;
    if (!chosenProf) {
      for (const p of lastFirefoxProfilesCache) {
        const c = (p.containers || []).find((ct) => ct.key === profileKey);
        if (c) {
          chosenProf = p;
          chosenContainer = c;
          break;
        }
      }
    }

    if (!chosenProf) {
      return { ok: false, snapshot: store.getSnapshot() };
    }

    const firefoxProfileRef = {
      name: chosenProf.iniName,
      dir: chosenProf.dir
    };

    const labelPatch = {};
    if (/^Account\s+\d+$/i.test(acct.label)) {
      labelPatch.label = chosenContainer
        ? chosenContainer.label
        : (chosenProf.email || chosenProf.iniName);
    }
    if (chosenProf.email && !acct.email && !chosenContainer) {
      labelPatch.email = chosenProf.email;
    }

    store.updateAccount(acct.id, {
      ...labelPatch,
      firefoxProfile: firefoxProfileRef
    });

    if (action === 'sync') {
      ensurePartitionConfigured(acct);
      const sess = session.fromPartition(acct.partition);
      const cookiesToImport = chosenContainer ? chosenContainer.cookies : chosenProf.cookies;
      const importedCount = await importCookiesIntoElectronSession(sess, cookiesToImport);
      await refreshAccountAuthStatus(acct.id);
      reloadAuthenticatedViewsForAccount(acct.id, {
        newlyAuthedProviders: PROVIDER_IDS,
        forceActive: true
      });
      showActiveProviderAccount();
      broadcastSnapshot();
      return {
        ok: true,
        action: 'synced',
        importedCount,
        profileName: chosenContainer ? chosenContainer.label : chosenProf.iniName,
        snapshot: store.getSnapshot()
      };
    }

    showActiveProviderAccount();
    broadcastSnapshot();
    await startBrowserSignIn({
      accountId: acct.id,
      targetProvider: pid,
      mode,
      customFirefoxProfile: firefoxProfileRef
    });

    return {
      ok: true,
      action: 'opened',
      profileName: chosenProf.iniName,
      snapshot: store.getSnapshot()
    };
  });

  ipc.handle('hub:import-firefox-profiles', async (_e, selectedKeys = null) => {
    if (lastFirefoxProfilesCache.length === 0) {
      lastFirefoxProfilesCache = await listFirefoxProfiles();
    }

    const flatEntries = [];
    for (const p of lastFirefoxProfilesCache) {
      flatEntries.push({
        key: p.key,
        label: p.email || p.iniName,
        email: p.email || '',
        firefoxProfile: { name: p.iniName, dir: p.dir },
        cookies: p.cookies
      });
      for (const c of p.containers || []) {
        flatEntries.push({
          key: c.key,
          label: c.label,
          email: '',
          firefoxProfile: { name: p.iniName, dir: p.dir },
          cookies: c.cookies
        });
      }
    }

    const chosen = Array.isArray(selectedKeys)
      ? flatEntries.filter((item) => selectedKeys.includes(item.key))
      : flatEntries;

    if (chosen.length > 0 && store.state.accounts.length === 1 && store._isUntouchedDefaultPlaceholder(store.state.accounts[0])) {
      const placeholder = store.state.accounts[0];
      destroyAllViewsForAccount(placeholder.id);
      store.state.accounts = [];
    }

    const importedAccounts = [];
    for (const item of chosen) {
      const { account } = store.addAccount({
        label: item.label,
        email: item.email || '',
        source: 'firefox',
        firefoxProfile: item.firefoxProfile,
        activate: importedAccounts.length === 0
      });
      ensurePartitionConfigured(account);
      if (item.cookies && item.cookies.length > 0) {
        const sess = session.fromPartition(account.partition);
        await importCookiesIntoElectronSession(sess, item.cookies);
        await refreshAccountAuthStatus(account.id);
      }
      importedAccounts.push(account);
    }

    showActiveProviderAccount();
    broadcastSnapshot();
    return {
      importedCount: importedAccounts.length,
      snapshot: store.getSnapshot()
    };
  });

  ipc.handle('hub:update-preferences', (_e, patch) => {
    store.updatePreferences(patch);
    for (const entry of viewPool.values()) {
      const acct = store.getAccountById(entry.accountId);
      if (acct) sendAccountConfigToView(entry.view.webContents, acct);
    }
    broadcastSnapshot();
    return store.getSnapshot();
  });

  ipc.handle('hub:update-provider-settings', (_e, { providerId, patch }) => {
    store.updateProviderSettings(providerId, patch);
    broadcastSnapshot();
    return store.getSnapshot();
  });

  ipc.handle('hub:navigate-view', (_e, action) => {
    if (!activeViewKey || !viewPool.has(activeViewKey)) return;
    const { view, providerId, accountId } = viewPool.get(activeViewKey);
    const wc = view.webContents;
    if (action === 'back') {
      if (wc.navigationHistory ? wc.navigationHistory.canGoBack() : wc.canGoBack()) wc.goBack();
    } else if (action === 'forward') {
      if (wc.navigationHistory ? wc.navigationHistory.canGoForward() : wc.canGoForward()) wc.goForward();
    } else if (action === 'reload') {
      const curUrl = wc.getURL() || '';
      if (!curUrl || curUrl.startsWith('data:') || curUrl === 'about:blank') {
        const retryUrl = retryUrlByWebContentsId.get(wc.id) || getProviderUrlForAccount(providerId, store.getAccountById(accountId));
        wc.loadURL(retryUrl);
      } else {
        wc.reload();
      }
    } else if (action === 'home' || action === 'new-chat') {
      wc.loadURL(getProviderUrlForAccount(providerId, store.getAccountById(accountId)));
    } else if (action === 'google-sso') {
      startBrowserSignIn({ accountId, targetProvider: providerId, mode: 'all' });
    }
  });

  ipc.handle('hub:get-connectivity-state', () => {
    return getConnectivitySnapshot();
  });

  ipc.handle('hub:retry-active-view', () => {
    if (ssoBatchRunner.active && ssoBatchRunner.pausedReason) {
      runCurrentSsoBatchStep();
      return { ok: true, retriedSso: true };
    }
    if (!activeViewKey || !viewPool.has(activeViewKey)) return { ok: false };
    const { view, providerId, accountId } = viewPool.get(activeViewKey);
    const wc = view.webContents;
    if (wc.isDestroyed()) return { ok: false };
    viewConnectivityErrors.delete(activeViewKey);
    broadcastConnectivityState();
    const curUrl = wc.getURL() || '';
    if (!curUrl || curUrl.startsWith('data:') || curUrl === 'about:blank') {
      const retryUrl = retryUrlByWebContentsId.get(wc.id) || getProviderUrlForAccount(providerId, store.getAccountById(accountId));
      wc.loadURL(retryUrl);
    } else {
      wc.reload();
    }
    return { ok: true };
  });

  ipc.handle('hub:dismiss-connectivity-error', () => {
    if (activeViewKey) viewConnectivityErrors.delete(activeViewKey);
    popupConnectivityError = null;
    broadcastConnectivityState();
    return getConnectivitySnapshot();
  });

  ipc.on('hub:network-status-changed', (_e, { online } = {}) => {
    if (typeof online !== 'boolean') return;
    const prev = getEffectiveOnline();
    rendererOnline = online;
    const next = getEffectiveOnline();
    if (prev !== next) {
      broadcastConnectivityState();
      if (next && ssoBatchRunner.active && ssoBatchRunner.pausedReason && /offline|internet|connection/i.test(ssoBatchRunner.pausedReason)) {
        runCurrentSsoBatchStep();
      }
    }
  });

  ipc.on('ai-view:connectivity-issue', (event, { accountId, providerId, kind, title, message, codeLabel, url, isBlankRender } = {}) => {
    const wc = event.sender;
    if (!wc || wc.isDestroyed()) return;
    let matchedKey = null;
    let isPopup = false;
    for (const [k, entry] of viewPool.entries()) {
      if (entry.view && entry.view.webContents === wc) {
        matchedKey = k;
        break;
      }
      if (entry.popupState) {
        for (const p of entry.popupState.openPopups) {
          if (!p.isDestroyed() && p.webContents === wc) {
            matchedKey = k;
            isPopup = true;
            break;
          }
        }
      }
      if (matchedKey) break;
    }

    const pid = providerId || (matchedKey ? matchedKey.split('::')[0] : store.getActiveProvider());
    const aid = accountId || (matchedKey ? matchedKey.split('::')[1] : null);
    const providerName = PROVIDERS[pid] ? PROVIDERS[pid].name : 'AI';
    const failure = isBlankRender
      ? classifyNetworkFailure({ providerName, url, isBlankRender: true, online: getEffectiveOnline(), isPopup })
      : {
          kind: kind || 'network',
          title: title || `Connectivity issue on ${providerName}`,
          message: message || 'Check your internet connection or VPN and try again.',
          codeLabel: codeLabel || '',
          host: ''
        };

    recordWebContentsConnectivityError({
      viewKey: matchedKey,
      accountId: aid,
      providerId: pid,
      isPopup,
      failure,
      retryUrl: retryUrlByWebContentsId.get(wc.id) || url || ''
    });
  });

  ipc.handle('hub:set-layout-metrics', (_e, metrics) => {
    if (metrics && typeof metrics === 'object') {
      layoutMetrics = { ...layoutMetrics, ...sanitizeLayoutMetrics(metrics) };
      applyActiveViewBounds();
    }
    return true;
  });

  ipc.handle('hub:window-control', (_e, action) => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (action === 'toggle-fullscreen') {
      const next = !mainWindow.isFullScreen();
      mainWindow.setFullScreen(next);
      return next;
    }
    if (action === 'minimize') {
      mainWindow.minimize();
      return true;
    }
    if (action === 'close') {
      mainWindow.close();
      return true;
    }
    // 'state' (or anything else) just reports the current state
    return mainWindow.isFullScreen();
  });

  ipc.on('ai-view:ready', (event, { accountId, providerId }) => {
    readyWebContentsIds.add(event.sender.id);
    const pid = providerId || store.getActiveProvider();
    const acct = store.getAccountById(accountId);
    if (acct) {
      sendAccountConfigToView(event.sender, acct, pid);
    }
    syncViewContextMeta(event.sender, pid, accountId);
  });

  ipc.on('ai-view:inject-and-send-ack', (_e, payload) => {
    const id = payload && payload.requestId;
    if (!id || !pendingHandoffSendAcks.has(id)) return;
    const resolve = pendingHandoffSendAcks.get(id);
    pendingHandoffSendAcks.delete(id);
    resolve(payload);
  });

  // DeepSeek, Qwen and Grok: the page itself tells us whether the account is signed in
  ipc.on('ai-view:provider-auth-state', (_e, { accountId, providerId, signedIn } = {}) => {
    if (!accountId || !usesPageAuth(providerId) || typeof signedIn !== 'boolean') return;
    const acct = store.getAccountById(accountId);
    if (!acct) return;
    const prev = acct.authStatus || {};
    if (Boolean(prev[providerId]) === signedIn) return;
    const current = { ...prev, [providerId]: signedIn };
    store.updateAccount(accountId, { authStatus: { [providerId]: signedIn } });
    if (!signedIn) store.clearCooldownsForSignedOutAccounts();
    for (const entry of viewPool.values()) {
      if (entry.accountId === accountId) {
        sendAccountConfigToView(entry.view.webContents, store.getAccountById(accountId), entry.providerId);
      }
    }
    broadcast('hub:auth-changed', { accountId, previous: prev, current });
    broadcastSnapshot();
  });

  ipc.on('ai-view:provider-authenticated', async (_e, { accountId, providerId, email: rawEmail } = {}) => {
    const email = sanitizeEmail(rawEmail);
    if (!accountId || !PROVIDER_IDS.includes(providerId)) return;
    const acct = store.getAccountById(accountId);
    if (!acct) return;

    const prevLive = liveVerifiedAuthByAccount.get(accountId) || {};
    liveVerifiedAuthByAccount.set(accountId, { ...prevLive, [providerId]: true });

    if (email && !acct.email) {
      store.updateAccount(accountId, { email });
    }
    await refreshAccountAuthStatus(accountId);
  });

  ipc.on('ai-view:user-turn', (_e, { accountId, providerId, text }) => {
    if (!contextEngine || !accountId || !PROVIDER_IDS.includes(providerId)) return;
    const recorded = contextEngine.recordUserTurn({ providerId, accountId, text });
    if (recorded) {
      broadcastSnapshot();
    }
  });

  ipc.on('ai-view:stream-progress', (_e, { accountId, providerId, partialText, toolCalls, artifacts }) => {
    if (!contextEngine || !accountId || !PROVIDER_IDS.includes(providerId)) return;
    contextEngine.updateInFlightStream({
      providerId,
      accountId,
      partialText,
      toolCalls,
      artifacts
    });
  });

  ipc.on('ai-view:assistant-turn', (_e, { accountId, providerId, text, toolCalls, artifacts, status, interruptReason }) => {
    if (agentController && accountId && providerId && status !== 'interrupted') {
      agentController.handleDirectChatAssistantTurn({
        providerName: (PROVIDERS[providerId] && PROVIDERS[providerId].name) || providerId,
        text: text || '',
        artifacts: artifacts || []
      });
    }
    if (!contextEngine || !accountId || !PROVIDER_IDS.includes(providerId)) return;
    const recorded = contextEngine.recordAssistantTurn({
      providerId,
      accountId,
      text,
      toolCalls,
      artifacts,
      status: status || 'complete',
      interruptReason: interruptReason || null
    });
    if (recorded) {
      broadcastSnapshot();
    }
  });

  ipc.on('ai-view:agent-send-ack', (_e, payload) => {
    const id = payload && payload.requestId;
    if (!id || !pendingAgentSendAcks.has(id)) return;
    const resolve = pendingAgentSendAcks.get(id);
    pendingAgentSendAcks.delete(id);
    resolve(payload);
  });

  ipc.on('ai-view:agent-turn-progress', (_e, payload) => {
    if (agentController && payload && payload.requestId) {
      agentController.handleWebViewAgentProgress(payload);
    }
  });

  ipc.on('ai-view:agent-turn-done', (_e, payload) => {
    if (!agentController || !payload) return;
    if (payload.isDirectAgent) {
      const viewKey = payload.providerId && payload.accountId ? `${payload.providerId}::${payload.accountId}` : activeViewKey;
      agentController.handleDirectAgentResponse({
        ...payload,
        viewKey,
        providerName: (PROVIDERS[payload.providerId] && PROVIDERS[payload.providerId].name) || payload.providerId || 'AI'
      });
      return;
    }
    if (payload.requestId) {
      agentController.handleWebViewAgentDone(payload);
    }
  });

  ipc.handle('ai-view:prepare-direct-agent-prompt', (_e, { accountId, providerId, userPrompt }) => {
    if (!agentController || !accountId || !providerId) return { armed: false, needsWrap: false };
    return agentController.prepareDirectPrompt({
      viewKey: `${providerId}::${accountId}`,
      userPrompt
    });
  });

  ipc.on('ai-view:direct-user-sent', (_e, { accountId, providerId, userPrompt }) => {
    if (!agentController || !accountId || !providerId) return;
    agentController.markDirectUserSent({
      viewKey: `${providerId}::${accountId}`,
      userPrompt
    });
  });

  ipc.on('ai-view:asset-captured', (_e, payload) => {
    if (!contextEngine || !payload || !payload.filename) return;
    contextEngine.recordAsset(payload);
    broadcastSnapshot();
  });

  // The user clicked "New chat" inside the AI page: start a clean memory, no questions asked
  ipc.on('ai-view:new-chat-requested', (_e, payload) => {
    if (agentController && payload && payload.providerId && payload.accountId) {
      agentController.clearSeededView(`${payload.providerId}::${payload.accountId}`);
    }
    if (contextEngine) {
      if (contextEngine.state.activeMode !== 'project') {
        contextEngine.activateEphemeralSession({ resetEphemeral: true });
        broadcastSnapshot();
      } else if (payload && payload.providerId && payload.accountId) {
        contextEngine.resetViewSync(payload.providerId, payload.accountId);
        broadcastSnapshot();
      }
    }
  });

  ipc.handle('ai-view:compile-handoff', (_e, { accountId, providerId, userPrompt }) => {
    if (!contextEngine) return { needed: false, combinedPrompt: userPrompt, attachments: [] };
    const pid = providerId || store.getActiveProvider();
    const aid = accountId || store.getActiveAccount(pid)?.id;
    const compiled = contextEngine.compileHandoffForView({
      providerId: pid,
      accountId: aid,
      userPrompt
    });
    if (compiled && compiled.needed && pid && aid) {
      const activeCtx = contextEngine.getActiveContext();
      if (activeCtx && activeCtx.type === 'project' && (activeCtx.lastInterruptedTurn || activeCtx.pendingHandoff)) {
        contextEngine.markHandoffSubmitted({ providerId: pid, accountId: aid });
      } else {
        contextEngine.markViewSynced(pid, aid);
      }
      broadcastSnapshot();
    }
    return compiled;
  });

  ipc.handle('hub:create-project', (_e, { name, objective = '', color = null, adoptCurrentEphemeral = false, startNewChat = false } = {}) => {
    const project = contextEngine.createProject({
      name,
      objective,
      color,
      adoptCurrentEphemeral,
      activate: true
    });
    if (startNewChat && activeViewKey && viewPool.has(activeViewKey)) {
      const { view, providerId, accountId } = viewPool.get(activeViewKey);
      view.webContents.loadURL(getProviderUrlForAccount(providerId, store.getAccountById(accountId)));
    }
    broadcastSnapshot();
    return { project, snapshot: store.getSnapshot() };
  });

  ipc.handle('hub:select-project', (_e, { projectId, startNewChat = false } = {}) => {
    const project = contextEngine.selectProject(projectId);
    if (startNewChat && activeViewKey && viewPool.has(activeViewKey)) {
      const { view, providerId, accountId } = viewPool.get(activeViewKey);
      view.webContents.loadURL(getProviderUrlForAccount(providerId, store.getAccountById(accountId)));
    }
    broadcastSnapshot();
    return { project, snapshot: store.getSnapshot() };
  });

  ipc.handle('hub:start-ephemeral-session', (_e, { resetEphemeral = false, startNewChat = true } = {}) => {
    contextEngine.activateEphemeralSession({ resetEphemeral });
    if (startNewChat && activeViewKey && viewPool.has(activeViewKey)) {
      const { view, providerId, accountId } = viewPool.get(activeViewKey);
      view.webContents.loadURL(getProviderUrlForAccount(providerId, store.getAccountById(accountId)));
    }
    broadcastSnapshot();
    return { snapshot: store.getSnapshot() };
  });

  ipc.handle('hub:update-project', (_e, { projectId, patch }) => {
    const updated = contextEngine.updateProject(projectId, patch);
    broadcastSnapshot();
    return { project: updated, snapshot: store.getSnapshot() };
  });

  ipc.handle('hub:delete-project', (_e, projectId) => {
    const deleted = contextEngine.deleteProject(projectId);
    broadcastSnapshot();
    return { deleted, snapshot: store.getSnapshot() };
  });

  ipc.handle('hub:remove-context-artifact', (_e, { contextId, artifactKey }) => {
    contextEngine.removeArtifact(contextId, artifactKey);
    broadcastSnapshot();
    return store.getSnapshot();
  });

  ipc.handle('hub:preview-context-handoff', (_e, { userPrompt = '', providerId = null, accountId = null } = {}) => {
    const pid = providerId || store.getActiveProvider();
    const aid = accountId || store.getActiveAccount(pid)?.id || '';
    return contextEngine.compileHandoffForView({
      providerId: pid,
      accountId: aid,
      userPrompt
    });
  });

  ipc.handle('hub:resume-interrupted-turn', async () => {
    if (!contextEngine) {
      return { ok: false, error: 'Nothing to continue right now', snapshot: store.getSnapshot() };
    }
    const ctx = contextEngine.getActiveContext();
    const interrupted = ctx && ctx.lastInterruptedTurn;
    const pending = ctx && ctx.pendingHandoff;
    if (!ctx || (!interrupted && !pending)) {
      return { ok: false, error: 'Nothing to continue right now', snapshot: store.getSnapshot() };
    }

    let providerId = store.getActiveProvider();
    let acct = store.getActiveAccount(providerId);
    const sourcePid = (pending && pending.sourceProviderId) || (interrupted && interrupted.providerId) || null;
    const sourceAcctId = (pending && pending.sourceAccountId) || (interrupted && interrupted.accountId) || null;
    const currentStatus = acct ? store.computeProviderStatus(acct, providerId) : null;
    const isOnCooldown = Boolean(currentStatus && currentStatus.status === 'cooldown');
    const isSameInterruptedAccount = Boolean(acct && sourcePid === providerId && sourceAcctId === acct.id);

    if (isSameInterruptedAccount || isOnCooldown) {
      // Check if we can switch to a ready account on this provider first
      const preferredTarget =
        pending &&
        pending.targetProviderId === providerId &&
        pending.targetAccountId &&
        (!acct || pending.targetAccountId !== acct.id)
          ? store.getAccountById(pending.targetAccountId)
          : null;
      const preferredReady = Boolean(
        preferredTarget &&
        isSignedIn(preferredTarget, providerId) &&
        store.computeProviderStatus(preferredTarget, providerId).status !== 'cooldown'
      );
      const nextCandidate = preferredReady
        ? { account: preferredTarget, tier: 'ready' }
        : store.findNextAvailableAccount(providerId, { currentAccountId: acct ? acct.id : null });

      if (nextCandidate && nextCandidate.account && (!acct || nextCandidate.account.id !== acct.id) && nextCandidate.tier !== 'all_cooldown') {
        if (isSameInterruptedAccount && !isOnCooldown && acct && isSignedIn(acct, providerId)) {
          store.markCooldown(acct.id, providerId, {
            resetText: pending?.reason || interrupted?.reason,
            reason: pending?.reason || interrupted?.reason || 'Out of messages'
          });
        }
        store.setActiveAccount(nextCandidate.account.id, providerId);
        showActiveProviderAccount();
        broadcastSnapshot();
        acct = nextCandidate.account;
      } else if (isOnCooldown) {
        return {
          ok: false,
          allCooldown: true,
          error: `All ${PROVIDERS[providerId].name} accounts are still resting. Switch to another AI or wait for cooldown to end.`,
          snapshot: store.getSnapshot()
        };
      }
    }

    if (!acct) {
      return { ok: false, error: 'Open a chat first, then try again', snapshot: store.getSnapshot() };
    }
    if (!activeViewKey || !viewPool.has(activeViewKey) || activeViewKey !== `${providerId}::${acct.id}`) {
      showActiveProviderAccount();
    }

    const res = await injectAndContinueOnView({
      providerId,
      accountId: acct.id,
      resumeInterrupted: true,
      badgeLabel: 'AI Hub: resuming interrupted turn with context'
    });
    return {
      ok: Boolean(res && res.ok),
      isLoginPage: Boolean(res && res.isLoginPage),
      error: res ? res.error : null,
      stats: res ? res.stats : null,
      snapshot: store.getSnapshot()
    };
  });

  ipc.handle('hub:dismiss-interrupted-turn', () => {
    if (contextEngine) {
      contextEngine.clearInterruptedBanner();
      broadcastSnapshot();
    }
    return store.getSnapshot();
  });

  ipc.handle('hub:export-project-bundle', (_e, contextId) => {
    if (!contextEngine) return null;
    const ctx = contextId === 'ephemeral_active'
      ? contextEngine.state.ephemeralSession
      : (contextEngine.getProjectById(contextId) || contextEngine.getActiveContext());
    if (!ctx) return null;
    const compiledPreview = contextEngine.compileHandoffForView({
      providerId: 'export',
      accountId: 'preview',
      userPrompt: ''
    });
    return {
      name: ctx.name,
      markdownBrief: compiledPreview.handoffText || '',
      rawContext: ctx
    };
  });

  ipc.on('ai-view:detected-email', (_e, { accountId, email: rawEmail } = {}) => {
    const email = sanitizeEmail(rawEmail);
    if (!accountId || !email) return;
    const acct = store.getAccountById(accountId);
    if (!acct) return;
    if (acct.email !== email) {
      store.updateAccount(accountId, { email });
      broadcastSnapshot();
    }
  });

  // The AI page no longer matches our selectors (see src/providers/selectors.js)
  ipc.on('ai-view:selector-health', (_e, { accountId, providerId, healthy, missing } = {}) => {
    if (!accountId || !PROVIDER_IDS.includes(providerId) || typeof healthy !== 'boolean') return;
    const viewKey = `${providerId}::${accountId}`;
    if (healthy) {
      if (pageHealthByView.delete(viewKey)) broadcastPageHealth();
      return;
    }
    const cleanMissing = (Array.isArray(missing) ? missing : []).filter((f) => PAGE_HEALTH_FEATURES.has(f));
    if (cleanMissing.length === 0) return;
    pageHealthByView.set(viewKey, { healthy: false, missing: cleanMissing, at: Date.now() });
    console.warn(`[page-health] ${PROVIDERS[providerId].name}: cannot find ${cleanMissing.join(', ')} on the page`);
    broadcastPageHealth();
  });

  ipc.on('ai-view:remote-usage', (_e, { accountId, providerId, percent, label } = {}) => {
    if (!accountId || !PROVIDER_IDS.includes(providerId)) return;
    const pct = percent == null || percent === '' ? NaN : Number(percent);
    store.updateRemoteUsage(accountId, providerId, {
      percent: Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) : null,
      label: typeof label === 'string' ? label.slice(0, 160) : undefined
    });
    broadcastSnapshot();
  });

  ipc.on('ai-view:limit-detected', (_e, payload) => {
    handleDetectedRateLimit(payload);
  });

  ipc.on('ai-view:sso-gate-detected', (_e, { accountId, providerId, reason }) => {
    if (!ssoBatchRunner.active) return;
    const curStep = ssoBatchRunner.steps[ssoBatchRunner.index];
    if (curStep && curStep.accountId === accountId && curStep.providerId === providerId) {
      ssoBatchRunner.pausedReason = reason || 'Complete the verification step on screen to continue';
      broadcastSsoBatchState();
    }
  });

  // Synthesize a trusted mouse click inside the active WebContentsView or child OAuth popup
  // so Chromium grants transient user activation for OAuth `window.open()` popups.
  ipc.handle(
    'ai-view:trusted-click',
    async (event, { x, y, canHitPoint = false, isRetry = false, previousClickAt = 0 } = {}) => {
      const wc = event.sender;
      if (!wc || wc.isDestroyed()) return { sent: false };

      let matchedKey = null;
      let matchedEntry = null;
      for (const [k, entry] of viewPool.entries()) {
        if (entry.view && entry.view.webContents === wc) {
          matchedKey = k;
          matchedEntry = entry;
          break;
        }
      }

      if (matchedEntry) {
        if (
          matchedKey !== activeViewKey ||
          layoutMetrics.overlayOpen ||
          layoutMetrics.width <= 10 ||
          layoutMetrics.height <= 10
        ) {
          return { sent: false, skippedHidden: true };
        }
        const ps = matchedEntry.popupState;
        if (ps) {
          if (ps.openPopups.size > 0) {
            return { sent: false, popupAlreadyOpen: true };
          }
          if (isRetry && previousClickAt > 0 && ps.lastPopupCreatedAt >= previousClickAt) {
            return { sent: false, popupAlreadyHandled: true };
          }
        }
      } else {
        const hostWin = BrowserWindow.fromWebContents(wc);
        if (!hostWin || hostWin.isDestroyed() || !hostWin.isVisible()) {
          return { sent: false, skippedHidden: true };
        }
      }

      if (!canHitPoint || !Number.isFinite(x) || !Number.isFinite(y)) {
        return { sent: false, useFallbackGesture: true };
      }

      const px = Math.max(1, Math.round(x));
      const py = Math.max(1, Math.round(y));
      try {
        wc.focus();
        wc.sendInputEvent({ type: 'mouseMove', x: px, y: py });
        wc.sendInputEvent({ type: 'mouseDown', x: px, y: py, button: 'left', clickCount: 1 });
        wc.sendInputEvent({ type: 'mouseUp', x: px, y: py, button: 'left', clickCount: 1 });
        await new Promise((resolve) => setTimeout(resolve, 45));
        const popupOpened = Boolean(
          matchedEntry && matchedEntry.popupState && matchedEntry.popupState.openPopups.size > 0
        );
        return { sent: true, popupOpened };
      } catch (_) {
        return { sent: false, useFallbackGesture: true };
      }
    }
  );

  ipc.handle('hub:start-sso-batch', async () => {
    // First, if default-release Firefox profile has Google cookies, seed any un-synced accounts automatically
    const defaultProf = findDefaultReleaseFirefoxProfile();
    if (defaultProf && defaultProf.dir) {
      try {
        const { cookies } = await extractProfileCookiesAndEmail(defaultProf.dir);
        const ffAuth = hasAuthenticatedProviderCookies(cookies);
        const googleOnlyCookies = cookies.filter((c) => String(c.host || '').toLowerCase().endsWith('google.com'));
        const unsyncedAccounts = store.getAccounts().filter((a) => !a.authStatus.google);
        // Copying the user's Google sign-in out of Firefox is never done silently
        const consented = ffAuth.google && googleOnlyCookies.length > 0 && unsyncedAccounts.length > 0
          && await confirmFirefoxGoogleImport(unsyncedAccounts.length);
        if (consented) {
          for (const acct of unsyncedAccounts) {
            if (googleOnlyCookies.length > 0) {
              ensurePartitionConfigured(acct);
              const sess = session.fromPartition(acct.partition);
              await importCookiesIntoElectronSession(sess, googleOnlyCookies);
              await refreshAccountAuthStatus(acct.id);
            }
          }
        }
      } catch (_) {}
    }

    const steps = [];
    for (const acct of store.getAccounts()) {
      if (!acct.authStatus || !acct.authStatus.google) continue;
      for (const pid of ['claude', 'gpt']) {
        if (acct.enabledProviders && acct.enabledProviders[pid] === false) continue;
        if (!acct.authStatus[pid]) {
          steps.push({ accountId: acct.id, providerId: pid });
        }
      }
    }

    if (steps.length === 0) {
      const anyGoogle = store.getAccounts().some((a) => a.authStatus && a.authStatus.google);
      sendToast(
        anyGoogle
          ? 'All Google-synced accounts are already signed into Claude and ChatGPT'
          : 'Sign into Google in Firefox first so accounts have Google SSO cookies',
        anyGoogle ? 'success' : 'warning'
      );
      return { started: false, totalSteps: 0, snapshot: store.getSnapshot() };
    }

    if (!getEffectiveOnline()) {
      sendToast('No internet connection detected. Connect to Wi-Fi or VPN before starting Auto-Connect.', 'warning');
      broadcastConnectivityState();
    }

    ssoBatchRunner = {
      active: true,
      steps,
      index: 0,
      pausedReason: null,
      stepTimer: null
    };
    runCurrentSsoBatchStep();
    return { started: true, totalSteps: steps.length, snapshot: store.getSnapshot() };
  });

  ipc.handle('hub:retry-sso-batch-step', () => {
    if (!ssoBatchRunner.active) return { active: false };
    runCurrentSsoBatchStep();
    return { active: ssoBatchRunner.active };
  });

  ipc.handle('hub:skip-sso-batch-step', () => {
    if (!ssoBatchRunner.active) return { active: false };
    ssoBatchRunner.index++;
    runCurrentSsoBatchStep();
    return { active: ssoBatchRunner.active };
  });

  ipc.handle('hub:stop-sso-batch', () => {
    stopSsoBatchRunner('Stopped SSO auto-connect queue');
    return { active: false };
  });

  /* ---------- Agent (Beta) Workspace IPC ---------- */

  ipc.handle('agent:get-state', () => {
    return agentController ? agentController.getState() : null;
  });

  ipc.handle('agent:pick-directory', async () => {
    if (!mainWindow || mainWindow.isDestroyed() || !agentController) return { canceled: true };
    const prevOverlay = layoutMetrics.overlayOpen;
    layoutMetrics.overlayOpen = true;
    applyActiveViewBounds();
    try {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Select project folder',
        defaultPath: agentController.config.workspaceDir || undefined,
        properties: ['openDirectory']
      });
      if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
        return { canceled: true, state: agentController.getState() };
      }
      const picked = agentController.selectDirectory(result.filePaths[0]);
      return { canceled: false, ...picked };
    } finally {
      layoutMetrics.overlayOpen = prevOverlay;
      applyActiveViewBounds();
    }
  });

  // The renderer may only switch to a folder the user already picked through the native dialog
  ipc.handle('agent:select-directory', (_e, dirPath) => {
    if (!agentController) return { ok: false };
    const recent = (agentController.config.recentDirs || []).map((d) => path.resolve(d));
    const wanted = typeof dirPath === 'string' ? path.resolve(dirPath) : '';
    const known = recent.some((d) => (process.platform === 'win32' ? d.toLowerCase() === wanted.toLowerCase() : d === wanted));
    if (!known) return { ok: false, error: 'Pick the folder with Browse first.' };
    return agentController.selectDirectory(wanted);
  });

  ipc.handle('agent:remove-recent-dir', (_e, dirPath) => {
    return agentController ? agentController.removeRecentDirectory(dirPath) : null;
  });

  ipc.handle('agent:refresh-workspace', () => {
    return agentController ? agentController.refreshWorkspace() : null;
  });

  ipc.handle('agent:open-in-explorer', async (_e, targetPath) => {
    if (!agentController) return false;
    const root = agentController.config.workspaceDir;
    if (!root) return false;
    // Only folders inside the current project; shell.openPath would otherwise launch any file
    const dir = typeof targetPath === 'string' && targetPath ? path.resolve(root, targetPath) : root;
    if (!isSameOrInside(dir, root)) return false;
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return false;
    await shell.openPath(dir);
    return true;
  });

  ipc.handle('agent:update-config', (_e, patch) => {
    return agentController ? agentController.updateConfig(patch) : null;
  });

  ipc.handle('agent:list-models', async (_e, override) => {
    if (!agentController) return { ok: false, error: 'Agent not initialized.' };
    try {
      return await agentController.listApiModels(override);
    } catch (err) {
      return { ok: false, error: err.message || 'Could not fetch models.' };
    }
  });

  ipc.handle('agent:send', (_e, text) => {
    return agentController ? agentController.sendPrompt(text) : { ok: false, error: 'Agent not initialized.' };
  });

  ipc.handle('agent:respond-plan', (_e, { planId, approved }) => {
    return agentController ? agentController.respondToPlan(planId, approved) : { ok: false };
  });

  ipc.handle('agent:respond-command', (_e, { cmdId, approved, confirmedHighRisk = false } = {}) => {
    return agentController
      ? agentController.respondToCommand(cmdId, approved, { confirmedHighRisk: confirmedHighRisk === true })
      : { ok: false };
  });

  ipc.handle('agent:apply-direct-draft', () => {
    return agentController ? agentController.openDirectDraftForApproval() : { ok: false };
  });

  ipc.handle('agent:dismiss-direct-draft', () => {
    return agentController ? agentController.dismissDirectDraft() : null;
  });

  ipc.handle('agent:dismiss-activity-cards', () => {
    return agentController ? agentController.dismissActivityCards() : null;
  });

  ipc.handle('agent:fresh-chat', () => {
    return agentController ? agentController.startFreshChat() : { ok: false };
  });

  ipc.handle('agent:stop', () => {
    return agentController ? agentController.stopRun() : null;
  });

  ipc.handle('agent:reset', () => {
    return agentController ? agentController.resetChat() : null;
  });

  ipc.handle('agent:undo', (_e, txId) => {
    return agentController ? agentController.undoTransaction(txId) : { ok: false };
  });
}

function createMainWindow() {
  isMainWindowClosing = false;
  mainWindow = new BrowserWindow({
    title: 'AI Account Hub',
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    fullscreen: !IS_TEST_SMOKE,
    autoHideMenuBar: true,
    backgroundColor: '#111113',
    icon: path.join(__dirname, '..', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload-shell.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.setMenuBarVisibility(false);
  // The shell UI never navigates away from index.html, and never opens app windows of its own:
  // web links go to the system browser.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    event.preventDefault();
    if (isSafeExternalUrl(url)) shell.openExternal(url);
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('preload-error', (_e, preloadPath, error) => {
    console.error(`[preload-error] ${path.basename(preloadPath)}: ${error && error.stack ? error.stack : error}`);
  });
  attachShortcutHandler(mainWindow.webContents);

  mainWindow.loadFile(path.join(__dirname, 'ui', 'index.html'));

  mainWindow.webContents.on('did-finish-load', async () => {
    broadcastSnapshot();
    broadcastConnectivityState();
    showActiveProviderAccount();

    for (const acct of store.getAccounts()) {
      await refreshAccountAuthStatus(acct.id);
    }
    // Clean up any old "out of messages" timers on accounts that were never signed in
    if (store.clearCooldownsForSignedOutAccounts()) {
      broadcastSnapshot();
    }
  });

  // Keep the full-screen button in step with the real window (F11, Esc, sign-in all change it).
  // Windows doesn't always fire the full-screen events, but the window always resizes.
  let lastSentFullscreen = null;
  const sendWindowState = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const fullscreen = mainWindow.isFullScreen();
    if (fullscreen === lastSentFullscreen) return;
    lastSentFullscreen = fullscreen;
    mainWindow.webContents.send('hub:window-state', { fullscreen });
  };

  mainWindow.on('focus', () => {
    setImmediate(() => {
      ensureActiveSurfaceFocused();
    });
  });
  mainWindow.on('close', () => {
    isMainWindowClosing = true;
    if (contextEngine) {
      contextEngine.flushPendingHandoffsOnClose();
    }
    for (const entry of viewPool.values()) {
      if (!entry.popupState) continue;
      for (const popupWin of entry.popupState.openPopups) {
        try {
          if (popupWin && !popupWin.isDestroyed()) popupWin.destroy();
        } catch (_) {}
      }
    }
  });
  mainWindow.on('resize', () => {
    applyActiveViewBounds();
    sendWindowState();
  });
  mainWindow.on('enter-full-screen', () => {
    sendWindowState();
    setImmediate(() => {
      ensureActiveSurfaceFocused();
    });
  });
  mainWindow.on('leave-full-screen', () => {
    sendWindowState();
    setImmediate(() => {
      ensureActiveSurfaceFocused();
    });
  });
  mainWindow.webContents.on('did-finish-load', () => {
    lastSentFullscreen = null;
    sendWindowState();
  });
}

function pickReadyAccountForProvider(providerId) {
  if (!store || !PROVIDER_IDS.includes(providerId)) return null;
  const now = Date.now();
  const active = store.getActiveAccount(providerId);
  if (active && isSignedIn(active, providerId)) {
    const st = store.computeProviderStatus(active, providerId, now);
    if (st.status !== 'cooldown') return active;
  }
  const found = store.findNextAvailableAccount(providerId, { currentAccountId: active ? active.id : null, now });
  if (found && found.account && isSignedIn(found.account, providerId)) {
    const st = store.computeProviderStatus(found.account, providerId, now);
    if (st.status !== 'cooldown') return found.account;
  }
  return null;
}

function initAgentController() {
  agentController = new AgentController({
    dataDir: DATA_DIR,
    safeStorage,
    trashItem: (p) => shell.trashItem(p),
    getRoster: () => {
      if (!store) return {};
      const snap = store.getSnapshot();
      const out = {};
      for (const pid of PROVIDER_IDS) {
        const s = snap.providerSummaries[pid];
        if (!s) continue;
        out[pid] = {
          id: pid,
          name: s.name,
          readyCount: s.readyCount || 0,
          restingCount: s.restingCount || 0,
          signedInCount: s.signedInCount || 0
        };
      }
      return out;
    },
    getActiveWebViewLabel: () => {
      if (!store) return 'Active Web AI';
      const pid = store.getActiveProvider();
      const acct = store.getActiveAccount(pid);
      const provName = PROVIDERS[pid] ? PROVIDERS[pid].name : 'AI';
      return acct ? `${provName} (${acct.label})` : provName;
    },
    selectProviderAccountForAgent: ({ providerId = null, accountId = null, ensureReady = false, startNewChat = false, getCurrentOnly = false } = {}) => {
      if (!store) return null;
      const curPid = store.getActiveProvider();
      const curAcct = store.getActiveAccount(curPid);
      if (getCurrentOnly) {
        return { providerId: curPid, accountId: curAcct ? curAcct.id : null };
      }

      const targetPid = providerId && PROVIDER_IDS.includes(providerId) ? providerId : curPid;
      let targetAcct = accountId ? store.getAccountById(accountId) : null;
      if (!targetAcct && ensureReady) {
        targetAcct = pickReadyAccountForProvider(targetPid);
      }
      if (!targetAcct) targetAcct = store.getActiveAccount(targetPid);
      if (!targetAcct) return { switched: false };

      const changed = targetPid !== curPid || !curAcct || targetAcct.id !== curAcct.id;
      store.setActiveProvider(targetPid);
      store.setActiveAccount(targetAcct.id, targetPid);
      const initialUrl = startNewChat ? getProviderUrlForAccount(targetPid, targetAcct) : null;
      showActiveProviderAccount({ initialUrl });
      broadcastSnapshot();
      return {
        switched: changed || startNewChat,
        providerId: targetPid,
        accountId: targetAcct.id,
        accountLabel: targetAcct.label
      };
    },
    sendTurnToWebView: async ({ requestId, providerId = null, startNewChat = false, expectImage = false, attachments = [], buildPrompt }) => {
      const pid = providerId && PROVIDER_IDS.includes(providerId) ? providerId : store.getActiveProvider();
      const acct = pickReadyAccountForProvider(pid) || store.getActiveAccount(pid);
      if (!acct) return { ok: false, error: 'No account available.' };
      if (!isSignedIn(acct, pid)) {
        return { ok: false, error: `${acct.label} is not signed in to ${PROVIDERS[pid].name}. Sign in first, or switch to API mode.` };
      }

      const curPid = store.getActiveProvider();
      const curAcct = store.getActiveAccount(curPid);
      const needsSwitch = pid !== curPid || !curAcct || curAcct.id !== acct.id;

      if (needsSwitch || startNewChat) {
        store.setActiveProvider(pid);
        store.setActiveAccount(acct.id, pid);
        showActiveProviderAccount({
          initialUrl: startNewChat ? getProviderUrlForAccount(pid, acct) : null
        });
        broadcastSnapshot();
      }

      const entry = getOrCreateView(pid, acct);
      const viewKey = `${pid}::${acct.id}`;

      // Wait briefly if view just started loading or navigating to /new
      if (startNewChat || entry.view.webContents.isLoading()) {
        await new Promise((resolve) => {
          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            clearTimeout(t);
            resolve();
          };
          const t = setTimeout(finish, 5000);
          entry.view.webContents.once('did-stop-loading', () => setTimeout(finish, 600));
        });
      }

      const prompt = buildPrompt(viewKey);

      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          pendingAgentSendAcks.delete(requestId);
          resolve({ ok: false, error: `${PROVIDERS[pid].name} did not respond to prompt injection. Check the AI tab on the left.` });
        }, 9000);
        pendingAgentSendAcks.set(requestId, (ack) => {
          clearTimeout(timer);
          resolve({
            ok: Boolean(ack.ok),
            error: ack.error || null,
            viewKey,
            partition: acct.partition,
            providerId: pid,
            providerName: PROVIDERS[pid].name,
            accountLabel: acct.label
          });
        });
        entry.view.webContents.send('ai-view:agent-send', {
          requestId,
          prompt,
          attachments,
          expectImage,
          badgeLabel: expectImage ? `AI Hub Agent: generating image in ${PROVIDERS[pid].name}` : `AI Hub Agent: step in ${PROVIDERS[pid].name}`
        });
      });
    },
    onDirectConfigChanged: () => {
      syncAllDirectAgentConfigs();
    },
    startFreshActiveChat: async () => {
      if (contextEngine && contextEngine.state.activeMode !== 'project') {
        contextEngine.activateEphemeralSession({ resetEphemeral: true });
      }
      if (activeViewKey && viewPool.has(activeViewKey)) {
        const { view, providerId, accountId } = viewPool.get(activeViewKey);
        const acct = store.getAccountById(accountId);
        if (view && !view.webContents.isDestroyed() && acct) {
          view.webContents.loadURL(getProviderUrlForAccount(providerId, acct));
        }
      }
      broadcastSnapshot();
    },
    injectDirectFollowUp: async ({ viewKey = null, providerId = null, accountId = null, prompt, attachments = [], markSeeded = false, badgeLabel = 'AI Hub Agent: continuing' }) => {
      let targetEntry = viewKey && viewPool.has(viewKey) ? viewPool.get(viewKey) : null;
      if (!targetEntry && providerId && accountId) {
        const key = `${providerId}::${accountId}`;
        if (viewPool.has(key)) targetEntry = viewPool.get(key);
      }
      if (!targetEntry && activeViewKey && viewPool.has(activeViewKey)) {
        targetEntry = viewPool.get(activeViewKey);
      }
      if (!targetEntry || !targetEntry.view || targetEntry.view.webContents.isDestroyed()) {
        return { ok: false, error: 'Active AI chat tab is unavailable.' };
      }
      await waitForViewReady(targetEntry, 12_000);
      if (targetEntry.view.webContents.isDestroyed()) {
        return { ok: false, error: 'Active AI chat tab closed.' };
      }
      const targetPid = targetEntry.providerId;
      const targetKey = `${targetEntry.providerId}::${targetEntry.accountId}`;
      const requestId = `agdir_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          pendingAgentSendAcks.delete(requestId);
          resolve({ ok: false, error: 'Timed out returning tool result to AI chat.' });
        }, 12_000);
        pendingAgentSendAcks.set(requestId, (ack) => {
          clearTimeout(timer);
          resolve({
            ok: Boolean(ack.ok),
            error: ack.error || null,
            viewKey: targetKey,
            providerId: targetPid,
            providerName: (PROVIDERS[targetPid] && PROVIDERS[targetPid].name) || targetPid
          });
        });
        targetEntry.view.webContents.send('ai-view:agent-send', {
          requestId,
          prompt,
          attachments,
          attachments,
          markSeeded,
          isDirectAgent: true,
          expectImage: false,
          timeoutMs: 9500,
          badgeLabel
        });
      });
    },
    cancelWebViewWatchers: () => {
      for (const entry of viewPool.values()) {
        if (entry.view && !entry.view.webContents.isDestroyed()) {
          entry.view.webContents.send('ai-view:agent-cancel');
        }
      }
    },
    downloadImageFromPartition: async (partition, url) => {
      if (!partition || !url || !/^https?:\/\//i.test(url)) return null;
      try {
        const sess = session.fromPartition(partition);
        const res = await sess.fetch(url);
        if (!res.ok) return null;
        const mimeType = String(res.headers.get('content-type') || 'image/png').split(';')[0].trim();
        const arrBuf = await res.arrayBuffer();
        return { buffer: Buffer.from(arrBuf), mimeType };
      } catch (_) {
        return null;
      }
    },
    compileContextHandoff: ({ providerId, accountId, userPrompt = '', resumeInterrupted = true } = {}) => {
      if (!contextEngine || !providerId || !accountId) return null;
      return contextEngine.compileHandoffForView({
        providerId,
        accountId,
        userPrompt,
        resumeInterrupted
      });
    },
    markContextSynced: ({ providerId, accountId } = {}) => {
      if (!contextEngine || !providerId || !accountId) return;
      contextEngine.markHandoffSubmitted({ providerId, accountId });
      broadcastSnapshot();
    },
    rotateActiveWebViewOnLimit: async (reason, { failedProviderId = null, failedAccountId = null } = {}) => {
      const curPid = store.getActiveProvider();
      const curAcct = store.getActiveAccount(curPid);
      // If handleDetectedRateLimit already switched away from the failed account to a ready account, use it!
      if (
        failedProviderId &&
        failedAccountId &&
        (curPid !== failedProviderId || (curAcct && curAcct.id !== failedAccountId))
      ) {
        const curStatus = curAcct ? store.computeProviderStatus(curAcct, curPid) : null;
        if (curAcct && isSignedIn(curAcct, curPid) && curStatus && curStatus.status !== 'cooldown') {
          if (contextEngine) {
            contextEngine.beginPendingHandoff({
              sourceProviderId: failedProviderId,
              sourceAccountId: failedAccountId,
              targetProviderId: curPid,
              targetAccountId: curAcct.id,
              reason: reason || 'Rate limit reached'
            });
          }
          const entry = viewPool.get(`${curPid}::${curAcct.id}`) || getOrCreateView(curPid, curAcct);
          await waitForViewReady(entry, 12_000);
          return { switched: true, providerId: curPid, accountId: curAcct.id };
        }
      }

      const res = performSmartSwitch({ providerId: failedProviderId || curPid, markCurrentLimitHit: true, reason });
      const switchedPid = failedProviderId || curPid;
      const sameProviderSwitched = Boolean(
        res && res.account && res.tier !== 'already_on_only_available' && res.tier !== 'all_cooldown' && res.tier !== 'not_signed_in'
      );
      if (sameProviderSwitched) {
        if (contextEngine) {
          contextEngine.beginPendingHandoff({
            sourceProviderId: failedProviderId || curPid,
            sourceAccountId: failedAccountId || (curAcct && curAcct.id) || null,
            targetProviderId: switchedPid,
            targetAccountId: res.account.id,
            reason: reason || 'Rate limit reached'
          });
        }
        const entry = viewPool.get(`${switchedPid}::${res.account.id}`) || getOrCreateView(switchedPid, res.account);
        await waitForViewReady(entry, 12_000);
        return { switched: true, providerId: switchedPid, accountId: res.account.id };
      }
      // All accounts on this provider are resting: try failing over to another ready provider!
      for (const fallbackPid of PROVIDER_IDS) {
        if (fallbackPid === switchedPid) continue;
        const readyAcct = pickReadyAccountForProvider(fallbackPid);
        if (readyAcct) {
          store.setActiveProvider(fallbackPid);
          store.setActiveAccount(readyAcct.id, fallbackPid);
          if (contextEngine) {
            contextEngine.beginPendingHandoff({
              sourceProviderId: failedProviderId || curPid,
              sourceAccountId: failedAccountId || (curAcct && curAcct.id) || null,
              targetProviderId: fallbackPid,
              targetAccountId: readyAcct.id,
              reason: reason || 'Rate limit reached'
            });
          }
          showActiveProviderAccount();
          broadcastSnapshot();
          sendToast(`All ${PROVIDERS[switchedPid].name} accounts are resting — continuing Agent on ${PROVIDERS[fallbackPid].name} (${readyAcct.label})`, 'info');
          const entry = viewPool.get(`${fallbackPid}::${readyAcct.id}`) || getOrCreateView(fallbackPid, readyAcct);
          await waitForViewReady(entry, 12_000);
          return { switched: true, providerId: fallbackPid, accountId: readyAcct.id };
        }
      }
      return { switched: false };
    },
    onStateChange: (state) => {
      broadcast('agent:state', state);
    },
    onAssistantDelta: (delta) => {
      broadcast('agent:delta', delta);
    }
  });
}

// No page in this app embeds <webview>; refuse it so a compromised page cannot create one
app.on('web-contents-created', (_event, contents) => {
  contents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });
});

app.whenReady().then(() => {
  aiPreload = resolvePreloadPath('preload-ai.js', { isPackaged: app.isPackaged });
  applyShellPermissionPolicy(session.defaultSession);
  contextEngine = new ContextEngine(path.join(DATA_DIR, 'context'));
  store = new AccountStore(path.join(DATA_DIR, 'state.json'), contextEngine);
  initBrowserAuthManager();
  initAgentController();
  registerIpcHandlers();
  createMainWindow();

  const ticker = setInterval(() => {
    broadcastSnapshot();
  }, 30_000);
  ticker.unref();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('before-quit', () => {
  isAppQuitting = true;
  if (contextEngine) {
    contextEngine.flushPendingHandoffsOnClose();
  }
  if (agentController && agentController.busy) {
    agentController.stopRun();
  }
  if (browserAuth && browserAuth.isRunning()) {
    browserAuth.finishActiveSignIn({ closeBrowser: true });
  }
});

app.on('window-all-closed', () => {
  app.quit();
});
