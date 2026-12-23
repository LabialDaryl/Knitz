'use strict';

const {
  app,
  BrowserWindow,
  WebContentsView,
  ipcMain,
  Menu,
  net,
  session,
  shell,
  dialog,
  clipboard,
  nativeImage,
  safeStorage
} = require('electron');
const fs = require('fs');
const path = require('path');

function createAttachmentPreview(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || !/^image\/(?:png|jpe?g|gif|webp|bmp)$/i.test(String(mimeType || ''))) return null;
  try {
    const image = nativeImage.createFromBuffer(buffer);
    if (image.isEmpty()) return null;
    const { width, height } = image.getSize();
    if (!width || !height) return null;
    const maxBytes = 512 * 1024;
    let scale = Math.min(1, 960 / width, 720 / height);
    for (let attempt = 0; attempt < 4; attempt++) {
      const resized = image.resize({
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
        quality: 'good'
      });
      const pngUrl = resized.toDataURL();
      if (pngUrl.length <= maxBytes) return pngUrl;
      const jpegBuf = resized.toJPEG(attempt === 0 ? 84 : 74);
      const jpegUrl = `data:image/jpeg;base64,${jpegBuf.toString('base64')}`;
      if (jpegUrl.length <= maxBytes) return jpegUrl;
      scale *= 0.72;
    }
    return null;
  } catch (err) {
    console.warn(`[Agent] Could not create an attachment preview: ${err.message}`);
    return null;
  }
}

const {
  PROVIDERS,
  PROVIDER_IDS,
  AccountStore,
  isSignedIn
} = require('./store');
const { normalizeWritingStyleConfig } = require('./writing-style');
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
  ContextEngine,
  classifyProjectViewUrl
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
const { inferMimeTypeFromFilename } = require('./stream-parsing');
const { matchProviderMessageRequest } = require('./providers/requests');
const {
  checkSourceUpdate,
  updateSourceCheckout,
  normalizeReleaseNotes,
  sanitizeReleaseName,
  fetchLatestGithubRelease,
  classifyUpdateImpact
} = require('./update-service');
const { usesPageAuth, hasPageVerdict, isConversationPath, providerForHostname } = require('./providers/selectors');
const { SelectorManifestService } = require('./providers/selector-manifest');
const {
  resolvePreloadPath,
  applyProviderPermissionPolicy,
  applyShellPermissionPolicy,
  isAllowedAiViewNavigation,
  isSafeExternalUrl,
  isSafeSupportMailtoUrl
} = require('./web-security');
const { buildUserErrorReport } = require('./unified-chat/dom-report');
const { ArtifactStore } = require('./unified-chat/artifact-store');
const { InterruptionWindowManager } = require('./unified-chat/interruption-window');
const { UnifiedChatController } = require('./unified-chat/unified-controller');

const IS_TEST_SMOKE = process.argv.includes('--smoke-test');
const CLI_DATA_DIR_ARG = process.argv.find((a) => a.startsWith('--data-dir='));
const DATA_DIR = CLI_DATA_DIR_ARG
  ? CLI_DATA_DIR_ARG.slice('--data-dir='.length)
  : (process.env.KNITZ_DATA_DIR || path.join(app.getPath('appData'), 'knitz'));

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
let selectorManifestService = null;
let artifactStore = null;
let interruptionManager = null;
let unifiedController = null;
let artifactPreviewView = null;
let artifactPreviewSessionConfigured = false;
let artifactPreviewBounds = { x: 0, y: 0, width: 0, height: 0, visible: false };
let artifactPreviewDesiredOpen = false;
let mainWindow = null;
let browserAuth = null;
let restoreFullscreenAfterAuth = false;
const pendingAgentSendAcks = new Map();
const pendingUnifiedSendAcks = new Map();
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
const GITHUB_RELEASES_URL = 'https://github.com/hubforge-labs/Knitz/releases/latest';

function isPortableBuild() {
  return process.platform === 'win32'
    && Boolean(process.env.PORTABLE_EXECUTABLE_DIR || process.env.PORTABLE_EXECUTABLE_FILE);
}

function supportsPackagedUpdates() {
  if (process.platform === 'win32') {
    return !isPortableBuild();
  }
  return process.platform === 'linux' && Boolean(process.env.APPIMAGE);
}

let appUpdateStatus = {
  available: false,
  state: 'hidden',
  mode: app.isPackaged ? (supportsPackagedUpdates() ? 'packaged' : 'manual') : 'source',
  currentVersion: app.getVersion(),
  version: null,
  releaseName: '',
  releaseDate: '',
  releaseNotes: '',
  releaseUrl: GITHUB_RELEASES_URL,
  downloadUrl: GITHUB_RELEASES_URL,
  canInstallInPlace: !app.isPackaged || supportsPackagedUpdates(),
  percent: 0,
  skipped: false,
  promptKey: null,
  message: ''
};
let packagedUpdater = null;
let packagedUpdateInfo = null;
let appUpdateCheckInFlight = false;

function getSkippedUpdateVersion() {
  return (store && store.state && store.state.preferences && store.state.preferences.skippedUpdateVersion) || '';
}

function isUpdateKeySkipped(key) {
  return Boolean(key && getSkippedUpdateVersion() === String(key));
}

function bindAiWebContents(webContents, accountId, providerId) {
  if (!webContents || webContents.isDestroyed()) return;
  const id = webContents.id;
  aiViewBindings.set(id, { accountId, providerId });
  webContents.once('destroyed', () => {
    aiViewBindings.delete(id);
  });
}

function publishAppUpdateStatus(status) {
  const curVer = app.getVersion();
  const next = { ...appUpdateStatus, currentVersion: curVer, ...status };
  const impact = next.available ? classifyUpdateImpact(curVer, next.version) : 'none';
  next.updateImpact = impact;
  next.isSilentPatch = Boolean(next.available && impact === 'patch');
  appUpdateStatus = next;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('knitz:app-update-status', appUpdateStatus);
  }
}

async function enrichReleaseNotesFromGithub(expectedVersion) {
  try {
    const gh = await fetchLatestGithubRelease({
      currentVersion: app.getVersion(),
      platform: process.platform,
      isPortable: isPortableBuild(),
      isAppImage: Boolean(process.env.APPIMAGE)
    });
    if (!gh.ok || !gh.releaseNotes) return;
    if (expectedVersion && gh.version && gh.version !== expectedVersion) return;
    if (!appUpdateStatus.releaseNotes) {
      publishAppUpdateStatus({
        releaseNotes: gh.releaseNotes,
        releaseName: appUpdateStatus.releaseName || sanitizeReleaseName(gh.releaseName, gh.version) || '',
        releaseDate: appUpdateStatus.releaseDate || gh.releaseDate || '',
        releaseUrl: gh.releaseUrl || appUpdateStatus.releaseUrl
      });
    }
  } catch (_) { /* best-effort release notes enrichment */ }
}

function getPackagedUpdater() {
  if (packagedUpdater) return packagedUpdater;
  const { autoUpdater } = require('electron-updater');
  packagedUpdater = autoUpdater;
  packagedUpdater.autoDownload = true;
  packagedUpdater.autoInstallOnAppQuit = true;
  packagedUpdater.allowPrerelease = false;
  packagedUpdater.fullChangelog = true;
  packagedUpdater.on('update-available', (info) => {
    packagedUpdateInfo = info;
    const version = info && info.version ? String(info.version).replace(/^v/i, '') : null;
    const notes = normalizeReleaseNotes(info && info.releaseNotes);
    const releaseUrl = version
      ? `https://github.com/hubforge-labs/Knitz/releases/tag/v${version}`
      : GITHUB_RELEASES_URL;
    const skipped = isUpdateKeySkipped(version);
    packagedUpdater.autoInstallOnAppQuit = !skipped;
    publishAppUpdateStatus({
      available: true,
      mode: 'packaged',
      canInstallInPlace: true,
      state: 'downloading',
      percent: 0,
      version,
      releaseName: sanitizeReleaseName(info && info.releaseName, version || ''),
      releaseDate: (info && typeof info.releaseDate === 'string' && info.releaseDate) || '',
      releaseNotes: notes,
      releaseUrl,
      downloadUrl: releaseUrl,
      promptKey: version,
      skipped,
      message: ''
    });
    if (!notes && version) {
      enrichReleaseNotesFromGithub(version);
    }
  });
  packagedUpdater.on('update-not-available', () => {
    packagedUpdateInfo = null;
    publishAppUpdateStatus({ available: false, mode: 'packaged', state: 'hidden', percent: 0, message: '' });
  });
  packagedUpdater.on('download-progress', (progress) => {
    publishAppUpdateStatus({
      available: true,
      mode: 'packaged',
      state: 'downloading',
      percent: Math.max(0, Math.min(100, Math.round(Number(progress && progress.percent) || 0)))
    });
  });
  packagedUpdater.on('update-downloaded', (info) => {
    packagedUpdateInfo = info || packagedUpdateInfo;
    const version = (info && info.version ? String(info.version).replace(/^v/i, '') : null) || appUpdateStatus.version;
    const notes = normalizeReleaseNotes(info && info.releaseNotes) || appUpdateStatus.releaseNotes || '';
    const releaseUrl = version
      ? `https://github.com/hubforge-labs/Knitz/releases/tag/v${version}`
      : appUpdateStatus.releaseUrl || GITHUB_RELEASES_URL;
    const skipped = isUpdateKeySkipped(version);
    packagedUpdater.autoInstallOnAppQuit = !skipped;
    publishAppUpdateStatus({
      available: true,
      mode: 'packaged',
      canInstallInPlace: true,
      state: 'downloaded',
      percent: 100,
      version,
      releaseName: sanitizeReleaseName(info && info.releaseName, version || '') || appUpdateStatus.releaseName || '',
      releaseDate: (info && typeof info.releaseDate === 'string' && info.releaseDate) || appUpdateStatus.releaseDate || '',
      releaseNotes: notes,
      releaseUrl,
      downloadUrl: releaseUrl,
      promptKey: version,
      skipped,
      message: ''
    });
    if (!notes && version) {
      enrichReleaseNotesFromGithub(version);
    }
  });
  packagedUpdater.on('error', (err) => {
    console.warn('[updates] Packaged update failed:', err && err.message ? err.message : err);
    publishAppUpdateStatus({
      available: Boolean(packagedUpdateInfo),
      mode: 'packaged',
      state: packagedUpdateInfo ? 'error' : 'hidden',
      message: err && err.message ? err.message : 'Update check failed.'
    });
  });
  return packagedUpdater;
}

async function checkForAppUpdates({ manual = false } = {}) {
  if (appUpdateCheckInFlight) return { ...appUpdateStatus, checkInFlight: true };
  if (manual && store && getSkippedUpdateVersion()) {
    store.updatePreferences({ skippedUpdateVersion: '' });
    if (packagedUpdater) packagedUpdater.autoInstallOnAppQuit = true;
    if (appUpdateStatus.skipped) publishAppUpdateStatus({ skipped: false });
    broadcastSnapshot();
  }
  if (manual && app.isPackaged && supportsPackagedUpdates() && appUpdateStatus.state === 'downloaded' && appUpdateStatus.available) {
    publishAppUpdateStatus({ skipped: false });
    return { ...appUpdateStatus };
  }
  appUpdateCheckInFlight = true;
  try {
    if (!app.isPackaged) {
      const result = await checkSourceUpdate(app.getAppPath(), { includeDetails: true });
      if (!result.ok) {
        publishAppUpdateStatus({ available: false, mode: 'source', state: 'hidden' });
        return { ...appUpdateStatus, checkError: result.error };
      }
      const promptKey = result.available ? (result.targetCommit || 'source-main') : null;
      const skipped = !manual && isUpdateKeySkipped(promptKey);
      publishAppUpdateStatus({
        available: Boolean(result.available),
        mode: 'source',
        canInstallInPlace: true,
        state: result.available ? 'available' : 'hidden',
        version: result.available && result.targetVersion ? result.targetVersion : null,
        releaseName: '',
        releaseDate: '',
        releaseNotes: result.releaseNotes || '',
        releaseUrl: '',
        downloadUrl: GITHUB_RELEASES_URL,
        promptKey,
        skipped,
        message: ''
      });
      return { ...appUpdateStatus };
    }
    if (!supportsPackagedUpdates()) {
      const gh = await fetchLatestGithubRelease({
        currentVersion: app.getVersion(),
        platform: process.platform,
        isPortable: isPortableBuild(),
        isAppImage: Boolean(process.env.APPIMAGE)
      });
      if (!gh.ok) {
        publishAppUpdateStatus({ available: false, mode: 'manual', canInstallInPlace: false, state: 'hidden' });
        return { ...appUpdateStatus, checkError: gh.error };
      }
      const skipped = !manual && isUpdateKeySkipped(gh.version);
      publishAppUpdateStatus({
        available: Boolean(gh.available),
        mode: 'manual',
        canInstallInPlace: false,
        state: gh.available ? 'manual' : 'hidden',
        percent: gh.available ? 100 : 0,
        version: gh.available ? gh.version : null,
        releaseName: sanitizeReleaseName(gh.releaseName, gh.version || ''),
        releaseDate: gh.releaseDate || '',
        releaseNotes: gh.releaseNotes || '',
        downloadUrl: gh.downloadUrl || GITHUB_RELEASES_URL,
        releaseUrl: gh.releaseUrl || GITHUB_RELEASES_URL,
        promptKey: gh.available ? gh.version : null,
        skipped,
        message: ''
      });
      return { ...appUpdateStatus };
    }
    await getPackagedUpdater().checkForUpdates();
    return { ...appUpdateStatus };
  } catch (err) {
    const errMsg = err && err.message ? err.message : String(err);
    console.warn('[updates] Could not check for app updates:', errMsg);
    if (!appUpdateStatus.available) {
      publishAppUpdateStatus({ available: false, state: 'hidden' });
    }
    return { ...appUpdateStatus, checkError: errMsg };
  } finally {
    appUpdateCheckInFlight = false;
  }
}

function skipAppUpdateVersion(key) {
  const targetKey = String(key || appUpdateStatus.promptKey || appUpdateStatus.version || '').trim();
  if (store) {
    store.updatePreferences({ skippedUpdateVersion: targetKey });
    broadcastSnapshot();
  }
  if (packagedUpdater && targetKey && targetKey === appUpdateStatus.promptKey) {
    packagedUpdater.autoInstallOnAppQuit = false;
  }
  publishAppUpdateStatus({ skipped: Boolean(targetKey) });
  return { ok: true, skippedVersion: targetKey, status: { ...appUpdateStatus } };
}

async function runAppUpdate() {
  if (!app.isPackaged) {
    publishAppUpdateStatus({ available: true, mode: 'source', state: 'updating' });
    const result = await updateSourceCheckout(app.getAppPath());
    if (!result.ok) {
      publishAppUpdateStatus({ available: true, mode: 'source', state: 'available' });
      return result;
    }
    if (!result.updated) {
      publishAppUpdateStatus({ available: false, mode: 'source', state: 'hidden' });
      return { ok: true, updated: false };
    }
    publishAppUpdateStatus({ available: true, mode: 'source', state: 'restarting', commit: result.commit });
    setTimeout(() => {
      app.relaunch();
      app.exit(0);
    }, 700);
    return { ok: true, updated: true, restarting: true };
  }

  if (!supportsPackagedUpdates()) {
    const targetUrl = appUpdateStatus.downloadUrl || appUpdateStatus.releaseUrl || GITHUB_RELEASES_URL;
    if (!isSafeExternalUrl(targetUrl)) {
      return { ok: false, error: 'Blocked unsafe update URL.' };
    }
    try {
      await shell.openExternal(targetUrl);
      return { ok: true, openedExternal: true, url: targetUrl };
    } catch (err) {
      return {
        ok: false,
        error: `Could not open browser for download (${err && err.message ? err.message : 'unknown error'}). Visit ${GITHUB_RELEASES_URL}.`
      };
    }
  }

  const updater = getPackagedUpdater();
  updater.autoInstallOnAppQuit = true;
  if (appUpdateStatus.state === 'downloaded') {
    publishAppUpdateStatus({ state: 'installing' });
    updater.quitAndInstall(false, true);
    return { ok: true, installing: true };
  }
  if (appUpdateStatus.state === 'downloading' || appUpdateStatus.state === 'checking') {
    return { ok: true, state: appUpdateStatus.state };
  }
  if (packagedUpdateInfo) {
    publishAppUpdateStatus({ available: true, mode: 'packaged', state: 'downloading', percent: 0, message: '' });
    await updater.downloadUpdate();
    return { ok: true, downloading: true };
  }

  publishAppUpdateStatus({ available: false, mode: 'packaged', state: 'checking' });
  await updater.checkForUpdates();
  return { ok: true, checking: true };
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
  broadcast('knitz:page-health', getPageHealthSnapshot());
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
    broadcast('knitz:sso-batch-state', { active: false });
    return;
  }
  const step = ssoBatchRunner.steps[ssoBatchRunner.index] || null;
  const acct = step && store ? store.getAccountById(step.accountId) : null;
  broadcast('knitz:sso-batch-state', {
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

function isMemoryIsolationEnabled() {
  return !store || store.state.preferences.disableAiMemory !== false;
}

function getWritingStyleConfig() {
  return normalizeWritingStyleConfig(store && store.state ? store.state.preferences : null);
}

function getProviderUrlForAccount(providerId, account = null) {
  const acct = account || (store ? store.getActiveAccount(providerId) : null);
  return buildProviderAppUrl(providerId, PROVIDERS[providerId].url, acct, {
    disableAiMemory: isMemoryIsolationEnabled()
  });
}

function resolveProjectSavedUrl(providerId, account, contextId = null) {
  if (!contextEngine || !providerId || !account) return null;
  const ctx = contextId ? contextEngine.getProjectById(contextId) : contextEngine.getActiveContext();
  if (!ctx || ctx.type !== 'project') return null;
  const saved = contextEngine.getProjectViewUrl(providerId, account.id, ctx.id);
  if (!saved) return null;
  if (providerId === 'gemini' && account.email && String(account.email).includes('@')) {
    try {
      const u = new URL(saved);
      if (!u.searchParams.has('authuser') && !/^\/u\/\d+\//.test(u.pathname)) {
        u.searchParams.set('authuser', String(account.email).trim());
        return u.toString();
      }
    } catch (_) {}
  }
  return saved;
}

function isSameConversationUrl(urlA, urlB) {
  if (!urlA || !urlB) return false;
  if (urlA === urlB) return true;
  try {
    const a = new URL(urlA);
    const b = new URL(urlB);
    return a.origin === b.origin && a.pathname === b.pathname;
  } catch (_) {
    return false;
  }
}

function syncStoreToProjectLastView(project = null) {
  if (!contextEngine || !store) return false;
  const ctx = project || contextEngine.getActiveContext();
  if (!ctx || ctx.type !== 'project' || !ctx.lastView) return false;
  const { providerId, accountId } = ctx.lastView;
  if (!PROVIDER_IDS.includes(providerId)) return false;
  const acct = store.getAccountById(accountId);
  if (!acct || acct.enabledProviders[providerId] === false) return false;
  let changed = false;
  if (store.getActiveProvider() !== providerId) {
    store.setActiveProvider(providerId);
    changed = true;
  }
  const curAcct = store.getActiveAccount(providerId);
  if (!curAcct || curAcct.id !== acct.id) {
    store.setActiveAccount(acct.id, providerId);
    changed = true;
  }
  return changed;
}

function recordActiveProjectStateFromViews({ includeAllPoolViews = false } = {}) {
  if (!contextEngine || !store || contextEngine.state.activeMode !== 'project') return;
  const pid = store.getActiveProvider();
  const acct = store.getActiveAccount(pid);
  if (pid && acct) {
    contextEngine.setProjectLastView(pid, acct.id);
  }
  const entries = includeAllPoolViews
    ? [...viewPool.entries()]
    : (activeViewKey && viewPool.has(activeViewKey) ? [[activeViewKey, viewPool.get(activeViewKey)]] : []);
  for (const [k, entry] of entries) {
    if (!entry || !entry.view || entry.view.webContents.isDestroyed()) continue;
    const curUrl = entry.view.webContents.getURL() || '';
    const isActive = k === activeViewKey;
    contextEngine.setProjectViewUrl(entry.providerId, entry.accountId, curUrl, {
      clearOnBlankChat: isActive && !entry.view.webContents.isLoading()
    });
  }
}

function buildDarkAuthWaitingDataUrl(providerName, accountLabel) {
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;height:100%;background:#111214;color:#f2f3f5;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text',system-ui,sans-serif;display:flex;align-items:center;justify-content:center}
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

function isProjectActive() {
  return Boolean(contextEngine && contextEngine.state.activeMode === 'project' && contextEngine.state.activeProjectId);
}

function syncViewContextMeta(webContents, providerId, accountId) {
  if (!contextEngine || !webContents || webContents.isDestroyed() || !providerId || !accountId) return;
  const projectActive = isProjectActive();
  const ctx = contextEngine.getActiveContext();
  const viewKey = `${providerId}::${accountId}`;
  const hasBeenSynced = Boolean(ctx.syncedViews && Object.prototype.hasOwnProperty.call(ctx.syncedViews, viewKey));
  const syncedRevision = hasBeenSynced ? (ctx.syncedViews[viewKey] || 0) : 0;
  const hasSeedMeta = Boolean(
    ctx.customHandoffText ||
    (ctx.type === 'project' &&
      (String(ctx.objective || '').trim() ||
        (Array.isArray(ctx.pinnedConstraints) && ctx.pinnedConstraints.length > 0)))
  );
  const needsHandoff = projectActive && (
    (ctx.revision > 0 && (!hasBeenSynced || syncedRevision < ctx.revision)) ||
    (ctx.revision === 0 && hasSeedMeta && !hasBeenSynced)
  );
  const interceptInPageNewChat = false;

  webContents.send('ai-view:context-sync', {
    contextId: ctx.id,
    contextName: ctx.name,
    contextType: ctx.type,
    revision: projectActive ? ctx.revision : 0,
    syncedRevision: projectActive ? syncedRevision : 0,
    needsHandoff,
    interceptInPageNewChat
  });
}

function syncAllViewsContextMeta() {
  for (const entry of viewPool.values()) {
    syncViewContextMeta(entry.view.webContents, entry.providerId, entry.accountId);
  }
}

const syncedProviderHistoryByKey = new Map();

function buildSyncedHistoryByProvider() {
  const out = {};
  if (!store) return out;
  for (const pid of PROVIDER_IDS) {
    const activeAcct = store.getActiveAccount(pid);
    const activeKey = activeAcct ? `${pid}::${activeAcct.id}` : '';
    if (activeKey && syncedProviderHistoryByKey.has(activeKey)) {
      out[pid] = syncedProviderHistoryByKey.get(activeKey);
      continue;
    }
    for (const [key, list] of syncedProviderHistoryByKey.entries()) {
      if (key.startsWith(`${pid}::`) && Array.isArray(list) && list.length > 0) {
        out[pid] = list;
        break;
      }
    }
  }
  return out;
}

function getEnrichedSnapshot() {
  const snap = store.getSnapshot();
  return {
    ...snap,
    syncedHistoryByProvider: buildSyncedHistoryByProvider()
  };
}

function broadcastSnapshot() {
  if (!store) return;
  syncAllViewsContextMeta();
  broadcast('knitz:snapshot', getEnrichedSnapshot());
}

function sendToast(message, type = 'info') {
  broadcast('knitz:toast', { message, type, timestamp: Date.now() });
}

function broadcastHandoffState(state) {
  const payload = state && state.active
    ? {
        active: true,
        title: state.title || 'Continuing conversation...',
        detail: state.detail || '',
        providerId: state.providerId || null,
        accountId: state.accountId || null,
        hideWebView: Boolean(state.hideWebView)
      }
    : {
        active: false,
        title: '',
        detail: '',
        providerId: null,
        accountId: null,
        hideWebView: false
      };
  broadcast('knitz:handoff-state', payload);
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
  broadcast('knitz:connectivity-state', getConnectivitySnapshot());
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
      // Only sessionKey is a login; lastActiveOrg outlives sign-out and failed sign-ins
      if (domain.endsWith('claude.ai') && c.name === 'sessionKey') {
        claude = true;
      }
      if ((domain.endsWith('chatgpt.com') || domain.endsWith('openai.com')) && isGptAuthCookieName(c.name)) {
        gpt = true;
      }
    }

    const liveVerified = liveVerifiedAuthByAccount.get(accountId) || {};
    const prev = acct.authStatus || {};
    // A fresh Google sign-in makes an earlier "Gemini page is signed out" verdict stale
    if (google && !prev.google && liveVerified.gemini === false) {
      delete liveVerified.gemini;
    }
    const next = {
      google,
      // The Gemini page's verdict wins over the Google cookie; the cookie only counts until the
      // page has been checked
      gemini: liveVerified.gemini === undefined ? google : Boolean(google && liveVerified.gemini),
      // A page that shows its login screen wins over a leftover or expired cookie
      claude: liveVerified.claude === false ? false : claude || Boolean(liveVerified.claude),
      gpt: liveVerified.gpt === false ? false : gpt || Boolean(liveVerified.gpt)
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
      broadcast('knitz:auth-changed', {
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

async function startBrowserSignIn({ accountId, targetProvider = null, mode = 'all', customFirefoxProfile = undefined, allowUserProfileImport = false, browserId = null }) {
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

  // Default to an isolated blank Knitz profile instead of silently reading the user's real Firefox profile.
  const chosenProfile = browser.engine === 'firefox'
    ? (customFirefoxProfile !== undefined
      ? customFirefoxProfile
      : (acct.firefoxProfile || null))
    : null;

  // Exit fullscreen temporarily so the Firefox window opens visibly above Knitz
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
      allowUserProfileImport: Boolean(allowUserProfileImport),
      confirmUserProfileImport: ({ profileName }) => confirmFirefoxProfileSignIn(profileName, acct.label),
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
        wc.loadURL(resolveProjectSavedUrl(providerId, live) || getProviderUrlForAccount(providerId, live));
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
      entry.view.webContents.loadURL(
        resolveProjectSavedUrl(entry.providerId, liveAcct) || getProviderUrlForAccount(entry.providerId, liveAcct)
      );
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

  sess.on('will-download', (_event, item, webContents) => {
    if (!item || !webContents || webContents.isDestroyed()) return;
    let matchedEntry = null;
    for (const entry of viewPool.values()) {
      if (entry && entry.view && !entry.view.webContents.isDestroyed() && entry.view.webContents.id === webContents.id) {
        matchedEntry = entry;
        break;
      }
    }
    // Skip auth popups and non-AI-view downloads
    if (!matchedEntry) return;

    const MAX_DOWNLOAD_CAPTURE_BYTES = 10 * 1024 * 1024;
    item.once('done', (_doneEvent, state) => {
      if (state !== 'completed' || !isProjectActive()) return;
      const totalBytes = item.getTotalBytes() || item.getReceivedBytes() || 0;
      if (totalBytes > MAX_DOWNLOAD_CAPTURE_BYTES) return;
      const filePath = item.getSavePath();
      if (!filePath) return;
      try {
        const stat = fs.statSync(filePath);
        if (!stat.isFile() || stat.size === 0 || stat.size > MAX_DOWNLOAD_CAPTURE_BYTES) return;
        const rawBuf = fs.readFileSync(filePath);
        const filename = item.getFilename() || path.basename(filePath);
        const rawMime = String(item.getMimeType() || '').trim();
        const mimeType = (!rawMime || rawMime === 'application/octet-stream')
          ? inferMimeTypeFromFilename(filename, 'application/octet-stream')
          : rawMime;
        const isTextLike =
          /^(?:text\/|application\/(?:json|javascript|xml|sql|x-sh|x-python))/i.test(mimeType) ||
          /\.(?:txt|md|html|css|js|ts|jsx|tsx|py|json|csv|sql|yml|yaml|sh|xml|svg)$/i.test(filename);
        contextEngine.recordAsset({
          filename,
          mimeType,
          ...(isTextLike ? { textContent: rawBuf.toString('utf8') } : { base64Data: rawBuf.toString('base64') }),
          kind: 'generated',
          providerId: matchedEntry.providerId,
          accountId: matchedEntry.accountId
        });
        broadcastSnapshot();
      } catch (_) {}
    });
  });

  let cookieTimer = null;
  sess.cookies.on('changed', (_event, cookie, cause, removed) => {
    const d = (cookie && cookie.domain) || '';
    if (!d.includes('google.com') && !d.includes('claude.ai') && !d.includes('chatgpt.com') && !d.includes('openai.com')) {
      return;
    }
    // A login cookie really deleted (signed out, expired), not just refreshed: forget that the
    // page once confirmed the login, or the account would stay "signed in" until the app restarts
    // A new login cookie written: an earlier "the page showed its login screen" verdict is stale
    if (!removed) {
      const name = (cookie && cookie.name) || '';
      const gained =
        d.includes('claude.ai') && name === 'sessionKey' ? 'claude'
          : (d.includes('chatgpt.com') || d.includes('openai.com')) && isGptAuthCookieName(name) ? 'gpt'
            : null;
      const live = gained ? liveVerifiedAuthByAccount.get(account.id) : null;
      if (live && live[gained] === false && cause !== 'overwrite') {
        const { [gained]: _stale, ...rest } = live;
        liveVerifiedAuthByAccount.set(account.id, rest);
      }
    }
    if (removed && cause !== 'overwrite') {
      const name = (cookie && cookie.name) || '';
      const lost =
        d.includes('claude.ai') && name === 'sessionKey' ? 'claude'
          : (d.includes('chatgpt.com') || d.includes('openai.com')) && isGptAuthCookieName(name) ? 'gpt'
            : d.includes('google.com') && (name === 'SID' || name === '__Secure-1PSID' || name === '__Secure-3PSID') ? 'gemini'
              : null;
      const live = lost ? liveVerifiedAuthByAccount.get(account.id) : null;
      if (live && live[lost]) {
        liveVerifiedAuthByAccount.set(account.id, { ...live, [lost]: false });
      }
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
      switchToNextAccount();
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

function sendAccountConfigToView(webContents, account, providerId = null, extra = {}) {
  if (!webContents || webContents.isDestroyed() || !account) return;
  const liveAcct = (store && store.getAccountById(account.id)) || account;
  webContents.send('ai-view:config', {
    accountId: liveAcct.id,
    email: liveAcct.email || '',
    autoFillLoginEmail: Boolean(store.state.preferences.autoFillLoginEmail),
    hasGoogleSso: Boolean(liveAcct.authStatus && liveAcct.authStatus.google),
    isProviderAuthed: Boolean(providerId && liveAcct.authStatus && liveAcct.authStatus[providerId]),
    autoConnectSso: Boolean(store.state.preferences.autoConnectSso !== false),
    collapseAiSidebarByDefault: Boolean(store.state.preferences.collapseAiSidebarByDefault !== false),
    disableAiMemory: isMemoryIsolationEnabled(),
    writingStylePreset: getWritingStyleConfig().preset,
    writingStyleCustom: getWritingStyleConfig().custom,
    selectorOverrides: selectorManifestService ? selectorManifestService.getOverrides() : {},
    collapseNow: Boolean(extra && extra.collapseNow)
  });
  if (providerId) {
    syncViewContextMeta(webContents, providerId, liveAcct.id);
    syncDirectAgentConfigToView(webContents, providerId, liveAcct.id);
  }
}

function broadcastSelectorOverridesToViews(overrides) {
  if (!overrides || typeof overrides !== 'object') return;
  for (const entry of viewPool.values()) {
    if (entry.view && !entry.view.webContents.isDestroyed()) {
      entry.view.webContents.send('ai-view:selector-overrides', overrides);
    }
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
  const webContentsId = webContents.id;
  if (lastHttpUrl) {
    retryUrlByWebContentsId.set(webContentsId, lastHttpUrl);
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
      broadcast('knitz:view-loading', {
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
    retryUrlByWebContentsId.delete(webContentsId);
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
    `--knitz-account-id=${acctSnap.id}`,
    `--knitz-provider-id=${providerId}`,
    `--knitz-account-email=${acctSnap.email || ''}`,
    `--knitz-has-google-sso=${acctSnap.authStatus && acctSnap.authStatus.google ? '1' : '0'}`,
    `--knitz-autoconnect-sso=${store.state.preferences.autoConnectSso !== false ? '1' : '0'}`,
    `--knitz-collapse-ai-sidebar=${store.state.preferences.collapseAiSidebarByDefault !== false ? '1' : '0'}`,
    `--knitz-disable-ai-memory=${isMemoryIsolationEnabled() ? '1' : '0'}`,
    `--knitz-writing-style-preset=${getWritingStyleConfig().preset}`
  ];

  const view = new WebContentsView({
    webPreferences: {
      partition: account.partition,
      preload: aiPreload.preload,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: aiPreload.sandbox,
      backgroundThrottling: false,
      spellcheck: true,
      additionalArguments: buildPreloadArgs(liveInitialAcct)
    }
  });

  const targetUrl =
    initialUrl ||
    resolveProjectSavedUrl(providerId, account) ||
    getProviderUrlForAccount(providerId, account);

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
      broadcast('knitz:view-loading', { loading: true, url: view.webContents.getURL() });
    }
  });

  const recordViewNavigationUrl = (navUrl, { clearOnBlankChat = false } = {}) => {
    if (!contextEngine || contextEngine.state.activeMode !== 'project') return;
    contextEngine.setProjectViewUrl(providerId, account.id, navUrl, { clearOnBlankChat });
  };

  view.webContents.on('did-navigate', (_e, navUrl) => {
    recordViewNavigationUrl(navUrl, { clearOnBlankChat: false });
    ensureActiveSurfaceFocused();
  });

  view.webContents.on('did-navigate-in-page', (_e, navUrl, isMainFrame) => {
    if (isMainFrame) {
      recordViewNavigationUrl(navUrl, { clearOnBlankChat: activeViewKey === key });
    }
  });

  view.webContents.on('dom-ready', () => {
    ensureActiveSurfaceFocused();
  });

  view.webContents.on('did-stop-loading', () => {
    const curUrl = !view.webContents.isDestroyed() ? view.webContents.getURL() : '';
    recordViewNavigationUrl(curUrl, { clearOnBlankChat: activeViewKey === key });
    ensureActiveSurfaceFocused();
    sendAccountConfigToView(view.webContents, account, providerId);
    syncViewContextMeta(view.webContents, providerId, account.id);
    refreshAccountAuthStatus(account.id);
    if (activeViewKey === key) {
      broadcast('knitz:view-loading', {
        loading: false,
        url: curUrl,
        canGoBack: view.webContents.navigationHistory
          ? view.webContents.navigationHistory.canGoBack()
          : view.webContents.canGoBack(),
        canGoForward: view.webContents.navigationHistory
          ? view.webContents.navigationHistory.canGoForward()
          : view.webContents.canGoForward()
      });
    }
  });

  const viewWebContentsId = view.webContents.id;
  view.webContents.on('destroyed', () => {
    readyWebContentsIds.delete(viewWebContentsId);
  });

  mainWindow.contentView.addChildView(view);
  // Give hidden background views a standard desktop viewport so SPA composers mount normally
  view.setBounds({ x: 0, y: 0, width: 1100, height: 780 });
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
  if (interruptionManager && interruptionManager.isReparented(key)) {
    interruptionManager.resolveForView(key, { force: true });
  }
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

function isViewActiveForUnifiedBackground(viewKey) {
  if (!viewKey || !unifiedController) return false;
  const st = unifiedController.inFlight;
  return Boolean(st && `${st.providerId}::${st.accountId}` === viewKey);
}

function parkViewOffscreenForBackground(view) {
  if (!view || view.webContents.isDestroyed()) return;
  try {
    view.setBounds({ x: -12000, y: 0, width: 1100, height: 780 });
    view.setVisible(true);
  } catch (_) {}
}

function settleBackgroundUnifiedView(viewKey) {
  if (!viewKey || !viewPool.has(viewKey)) return;
  if (interruptionManager && interruptionManager.isReparented(viewKey)) return;
  if (viewKey === activeViewKey && isLayoutReadyForActiveView(layoutMetrics)) {
    applyActiveViewBounds();
    return;
  }
  const { view } = viewPool.get(viewKey);
  if (view && !view.webContents.isDestroyed()) {
    try {
      view.setVisible(false);
    } catch (_) {}
  }
}

function applyActiveViewBounds() {
  if (!activeViewKey || !viewPool.has(activeViewKey)) return;
  if (interruptionManager && interruptionManager.isReparented(activeViewKey)) return;
  const { view } = viewPool.get(activeViewKey);
  if (!isLayoutReadyForActiveView(layoutMetrics)) {
    const wasViewFocused = !view.webContents.isDestroyed() && view.webContents.isFocused();
    if (isViewActiveForUnifiedBackground(activeViewKey)) {
      parkViewOffscreenForBackground(view);
    } else {
      view.setVisible(false);
    }
    if (wasViewFocused) {
      ensureActiveSurfaceFocused();
    }
    return;
  }
  const x = Math.round(layoutMetrics.x);
  const y = Math.round(layoutMetrics.y);
  let width = Math.max(100, Math.round(layoutMetrics.width));
  let height = Math.max(100, Math.round(layoutMetrics.height));
  if (mainWindow && !mainWindow.isDestroyed()) {
    const content = mainWindow.getContentBounds();
    if (content.width > x) width = Math.min(width, content.width - x);
    if (content.height > y) height = Math.min(height, content.height - y);
  }
  view.setBounds({ x, y, width, height });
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

  const wasAlreadyWarm = viewPool.has(nextKey);
  const entry = getOrCreateView(providerId, account, initialUrl);
  activeViewKey = nextKey;

  if (contextEngine && contextEngine.state.activeMode === 'project') {
    contextEngine.setProjectLastView(providerId, account.id);
  }

  const rawSavedProjectUrl =
    !initialUrl && contextEngine && contextEngine.state.activeMode === 'project'
      ? contextEngine.getProjectViewUrl(providerId, account.id)
      : null;

  if (wasAlreadyWarm && rawSavedProjectUrl) {
    const curUrl = entry.view.webContents.getURL() || '';
    const classifiedCur = classifyProjectViewUrl(providerId, curUrl);
    if (classifiedCur.kind !== 'ignore' && !isSameConversationUrl(curUrl, rawSavedProjectUrl)) {
      const activeCtx = contextEngine.getActiveContext();
      const hasJoinedCurrentCtx = Boolean(
        activeCtx &&
        activeCtx.syncedViews &&
        Object.prototype.hasOwnProperty.call(activeCtx.syncedViews, nextKey)
      );
      if (!hasJoinedCurrentCtx || classifiedCur.kind === 'blank-chat') {
        entry.view.webContents.loadURL(resolveProjectSavedUrl(providerId, account) || rawSavedProjectUrl);
      }
    }
  }

  // When Fresh/No-Memory mode is active inside a Project and we switch into a warm view that has not
  // participated in the current project yet, never leave it sitting inside an old unrelated conversation.
  if (
    wasAlreadyWarm &&
    !initialUrl &&
    !rawSavedProjectUrl &&
    isMemoryIsolationEnabled() &&
    isProjectActive() &&
    !autoContinueInFlightKeys.has(nextKey) &&
    isSignedIn(account, providerId)
  ) {
    const activeCtx = contextEngine.getActiveContext();
    const hasJoinedCurrentCtx = Boolean(
      activeCtx &&
      activeCtx.syncedViews &&
      Object.prototype.hasOwnProperty.call(activeCtx.syncedViews, nextKey)
    );
    if (!hasJoinedCurrentCtx) {
      const curUrl = entry.view.webContents.getURL() || '';
      try {
        const parsed = curUrl ? new URL(curUrl) : null;
        const onOldConversation = Boolean(parsed && isConversationPath(providerId, parsed.pathname));
        const gptMissingTempFlag = Boolean(
          providerId === 'gpt' &&
          parsed &&
          parsed.hostname.endsWith('chatgpt.com') &&
          parsed.pathname === '/' &&
          !parsed.searchParams.has('temporary-chat')
        );
        if (onOldConversation || gptMissingTempFlag) {
          entry.view.webContents.loadURL(getProviderUrlForAccount(providerId, account));
        }
      } catch (_) {}
    }
  }

  syncViewContextMeta(entry.view.webContents, providerId, account.id);
  // Show the new page first, then hide the old one, so there is no blank flash in between
  applyActiveViewBounds();
  sendAccountConfigToView(entry.view.webContents, account, providerId);
  if (prevKey && prevKey !== nextKey && viewPool.has(prevKey)) {
    viewPool.get(prevKey).view.setVisible(false);
  }
  ensureActiveSurfaceFocused({ preferActiveView: prevViewWasFocused });
  setImmediate(() => {
    ensureActiveSurfaceFocused();
  });

  broadcast('knitz:view-loading', {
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
  // Keep the account you were on when switching AIs, so you don't have to re-pick it each time.
  // Only when it is signed in and enabled there; otherwise the AI keeps its own account.
  const prevPid = store.getActiveProvider();
  const prevAcct = prevPid !== providerId ? store.getActiveAccount(prevPid) : null;
  if (!store.setActiveProvider(providerId)) return;
  if (
    prevAcct &&
    prevAcct.enabledProviders[providerId] !== false &&
    isSignedIn(prevAcct, providerId) &&
    store.getActiveAccount(providerId).id !== prevAcct.id
  ) {
    store.setActiveAccount(prevAcct.id, providerId);
  }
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

  if (markCurrentLimitHit && prevAccount && isProjectActive()) {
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
    if (markCurrentLimitHit && prevAccount && isProjectActive()) {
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

/**
 * Ctrl+Tab / Ctrl+Shift+Tab: step through the signed-in accounts in list order (wraps around).
 * Plain order on purpose, so the two shortcuts always undo each other. The smart "least used /
 * not resting" pick is for the Switch button and Alt+L, not for walking the list.
 */
function stepAccount(direction) {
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
  // An active account that is not in the pool (e.g. signed out) starts from the first/last entry
  const target = idx < 0
    ? pool[direction > 0 ? 0 : pool.length - 1]
    : pool[(idx + direction + pool.length) % pool.length];
  store.setActiveAccount(target.id, pid);
  showActiveProviderAccount();
  broadcastSnapshot();
}

/** Ctrl+Shift+Tab: jump back to the account this AI was on before, and back again on a second press. */
function switchToPreviousAccount() {
  const pid = store.getActiveProvider();
  const back = store.getPreviousAccount(pid);
  if (!back) {
    stepAccount(-1);
    return;
  }
  store.setActiveAccount(back.id, pid);
  showActiveProviderAccount();
  broadcastSnapshot();
}

function switchToNextAccount() {
  stepAccount(1);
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
  badgeLabel = 'Knitz: continuing from previous account',
  settleDelayMs = 0
} = {}) {
  if (!isProjectActive() || !providerId || !accountId) {
    return { ok: false, error: 'Missing active project or target account' };
  }
  const viewKey = `${providerId}::${accountId}`;
  if (autoContinueInFlightKeys.has(viewKey)) {
    return { ok: false, error: 'Handoff already in progress' };
  }
  autoContinueInFlightKeys.add(viewKey);

  let entry = null;
  try {
    const acct = store.getAccountById(accountId);
    if (!acct) return { ok: false, error: 'Account not found' };
    const provName = (PROVIDERS[providerId] && PROVIDERS[providerId].name) || providerId;
    entry = viewPool.get(viewKey) || getOrCreateView(providerId, acct);
    if (!entry || !entry.view || entry.view.webContents.isDestroyed()) {
      return { ok: false, error: 'Target view unavailable' };
    }

    const wc = entry.view.webContents;
    const readyNow = !wc.isLoading() && readyWebContentsIds.has(wc.id);
    if (!readyNow || settleDelayMs > 0) {
      broadcastHandoffState({
        active: true,
        title: `Opening ${acct.label} on ${provName}...`,
        detail: 'Waiting for chat page to finish loading...',
        providerId,
        accountId,
        hideWebView: true
      });
    }

    if (settleDelayMs > 0) {
      await new Promise((r) => setTimeout(r, settleDelayMs));
    }

    const ready = await waitForViewReady(entry, 15_000);
    if (!ready || entry.view.webContents.isDestroyed()) {
      return { ok: false, error: 'Target view failed to load in time' };
    }

    const curUrl = entry.view.webContents.getURL() || '';
    if (/accounts\.google\.com|claude\.ai\/login|chatgpt\.com\/auth|auth\.openai\.com/i.test(curUrl)) {
      return { ok: false, isLoginPage: true, error: 'Next account needs sign-in first' };
    }

    broadcastHandoffState({
      active: true,
      title: `Continuing on ${acct.label}`,
      detail: 'Compiling context...',
      providerId,
      accountId,
      hideWebView: false
    });
    entry.view.webContents.send('ai-view:handoff-overlay', {
      active: true,
      title: `Continuing on ${acct.label}`,
      detail: 'Compiling context...'
    });
    if (layoutMetrics.overlayOpen) {
      await new Promise((r) => setTimeout(r, 25));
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
      resumeInterrupted,
      isolateMemory: isMemoryIsolationEnabled(),
      writingStyle: getWritingStyleConfig()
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

    const unattachedFiles = Array.isArray(ack && ack.unattachedFiles) ? ack.unattachedFiles.filter(Boolean) : [];
    const attachedAssetIds = Array.isArray(ack && ack.attachedAssetIds) ? ack.attachedAssetIds : [];
    const failedAssetIds = Array.isArray(ack && ack.failedAssetIds) ? ack.failedAssetIds : [];
    if (attachedAssetIds.length > 0 || failedAssetIds.length > 0) {
      contextEngine.recordViewAttachmentOutcome({
        providerId,
        accountId,
        attachedAssetIds,
        failedAssetIds
      });
    }
    broadcastSnapshot();
    return {
      ok: false,
      isLoginPage: Boolean(ack && ack.isLoginPage),
      unattachedFiles,
      error: (ack && ack.error) || 'Could not submit continuation prompt'
    };
  } finally {
    autoContinueInFlightKeys.delete(viewKey);
    broadcastHandoffState({ active: false });
    if (entry && entry.view && !entry.view.webContents.isDestroyed()) {
      entry.view.webContents.send('ai-view:handoff-overlay', { active: false });
    }
  }
}

function handleDetectedRateLimit({ accountId, providerId, bannerText, pendingComposerText = '', source = 'stream' }) {
  const acct = store.getAccountById(accountId);
  if (!acct || !PROVIDER_IDS.includes(providerId)) return;
  // Ignore "limit" signals from accounts that aren't signed in (e.g. login pages)
  if (!isSignedIn(acct, providerId)) return;

  const viewKey = `${providerId}::${accountId}`;
  const agentHandlingTurn = Boolean(agentController && agentController.isHandlingTurnForView(viewKey));

  // A notice read off the page stays on screen after it was handled (and after "Ready now").
  // Re-reading it must not restart the timer, re-show the banner or switch accounts again.
  if (source === 'page-text') {
    if (store.isRepeatLimitNotice(accountId, providerId, bannerText)) return;
    store.noteLimitNotice(accountId, providerId, bannerText);
    const resting = store.computeProviderStatus(acct, providerId).status === 'cooldown';
    if (resting && !agentHandlingTurn) {
      // Already known to be out of messages: only take a better reset time from the notice, if it has one
      store.markCooldown(accountId, providerId, { resetText: bannerText, reason: bannerText || 'Auto-detected rate limit' });
      broadcastSnapshot();
      return;
    }
  }

  if (isProjectActive()) {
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
      if (nextAcct && nextAcct.id !== accountId && isProjectActive()) {
        const ctx = contextEngine.getActiveContext();
        const shouldAutoContinue = Boolean(ctx && ctx.lastInterruptedTurn);
        if (shouldAutoContinue) {
          injectAndContinueOnView({
            providerId,
            accountId: nextAcct.id,
            resumeInterrupted: true,
            badgeLabel: `Knitz: continuing from ${acct.label}`,
            settleDelayMs: 450
          }).then((res) => {
            if (res && res.ok) {
              sendToast(`Continuing conversation on ${nextAcct.label} with shared context`, 'success');
            } else if (res && res.unattachedFiles && res.unattachedFiles.length > 0) {
              sendToast(
                `Switched to ${nextAcct.label} — please attach manually before sending: ${res.unattachedFiles.join(', ')}`,
                'warning'
              );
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
    broadcast('knitz:limit-alert', {
      accountId,
      accountLabel: acct.label,
      providerId,
      providerName: PROVIDERS[providerId].name,
      bannerText
    });
  }
}

function initBrowserAuthManager() {
  let browserAuthWasActive = false;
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
      broadcast('knitz:browser-auth-state', status);
      const isNowActive = Boolean(status && status.active);
      if (browserAuthWasActive && !isNowActive && mainWindow && !mainWindow.isDestroyed()) {
        if (restoreFullscreenAfterAuth) {
          restoreFullscreenAfterAuth = false;
          mainWindow.setFullScreen(true);
        }
        mainWindow.focus();
      }
      browserAuthWasActive = isNowActive;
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
    detail: `Firefox is signed in to Google. Knitz can copy the google.com sign-in cookies from your default Firefox profile into ${accountCount === 1 ? '1 account' : `${accountCount} accounts`} that are not signed in to Google yet. Only google.com cookies are copied, and nothing is sent anywhere.`
  });
  return response === 0;
}

async function confirmFirefoxProfileSignIn(profileName, accountLabel) {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  const { response } = await dialog.showMessageBox(mainWindow, {
    type: 'question',
    buttons: ['Use clean sign-in window', 'Use my Firefox profile'],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
    title: 'Use your Firefox profile to sign in?',
    message: `Use your Firefox profile for ${accountLabel || 'this account'}?`,
    detail: `Opening your Firefox profile (${profileName}) will copy any existing Google, Claude, and ChatGPT sign-in cookies from that profile into Knitz. Choose "Use clean sign-in window" to sign in from an isolated blank profile instead.`
  });
  return response === 1;
}

function registerIpcHandlers() {
  // Every channel below goes through the sender guard: knitz:* and agent:* only from the shell UI,
  // ai-view:* only from a known AI view, for its own account. See src/ipc-guard.js.
  const ipc = createGuardedIpc(ipcMain, {
    getShellWebContentsId: () => (mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents.id : null),
    shellFilePath: SHELL_PAGE_PATH,
    getAiViewBinding: (webContentsId) => aiViewBindings.get(webContentsId) || null
  });

  ipc.handle('knitz:get-snapshot', () => getEnrichedSnapshot());
  ipc.handle('knitz:get-app-update-status', () => appUpdateStatus);
  ipc.handle('knitz:check-app-updates', () => checkForAppUpdates({ manual: true }));
  ipc.handle('knitz:run-app-update', () => runAppUpdate());
  ipc.handle('knitz:skip-app-update', (_e, key) => skipAppUpdateVersion(key));

  ipc.handle('knitz:get-page-health', () => getPageHealthSnapshot());

  ipc.handle('knitz:select-provider', (_e, providerId) => {
    switchProviderAndShow(providerId);
    return store.getSnapshot();
  });

  ipc.handle('knitz:select-account', (_e, { accountId, providerId }) => {
    const pid = providerId || store.getActiveProvider();
    store.setActiveAccount(accountId, pid);
    if (pid === store.getActiveProvider()) {
      showActiveProviderAccount();
    }
    broadcastSnapshot();
    return store.getSnapshot();
  });

  ipc.handle('knitz:switch-next-available', (_e, options = {}) => {
    return performSmartSwitch(options);
  });

  ipc.handle('knitz:mark-cooldown', (_e, { accountId, providerId, durationHours, resetText, reason }) => {
    const pid = providerId || store.getActiveProvider();
    const aid = accountId || store.getActiveAccount(pid)?.id;
    const acct = aid ? store.getAccountById(aid) : null;
    if (acct && isSignedIn(acct, pid)) {
      store.markCooldown(aid, pid, { durationHours, resetText, reason: reason || 'Marked on cooldown' });
      broadcastSnapshot();
    }
    return store.getSnapshot();
  });

  ipc.handle('knitz:clear-cooldown', (_e, { accountId, providerId, resetWindowUsage = false }) => {
    const pid = providerId || store.getActiveProvider();
    if (accountId) {
      store.clearCooldown(accountId, pid, { resetWindowUsage, byUser: true });
      broadcastSnapshot();
    }
    return store.getSnapshot();
  });

  ipc.handle('knitz:add-account', async (_e, { label, email, source = 'manual', openGoogleSso = false, browserId = null, reuseUntouchedFirst = false } = {}) => {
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

  ipc.handle('knitz:add-bulk-accounts', (_e, rawText) => {
    const idsBefore = store.getAccounts().map((a) => a.id);
    const { added, skippedCount } = store.addBulkAccounts(rawText, { source: 'bulk' });
    // The empty starter "Account 1" is dropped when real accounts come in: close its page too
    for (const id of idsBefore) {
      if (!store.getAccountById(id)) {
        destroyAllViewsForAccount(id);
        if (contextEngine) contextEngine.purgeAccountReferences(id);
      }
    }
    if (added.length > 0) {
      store.setActiveAccount(added[0].id, store.getActiveProvider());
      showActiveProviderAccount();
    }
    broadcastSnapshot();
    return { addedCount: added.length, skippedCount, added, snapshot: store.getSnapshot() };
  });

  ipc.handle('knitz:update-account', (_e, { accountId, patch }) => {
    const acct = store.updateAccount(accountId, patch);
    if (acct) {
      for (const entry of viewPool.values()) {
        if (entry.accountId === accountId) {
          sendAccountConfigToView(entry.view.webContents, acct, entry.providerId);
        }
      }
      showActiveProviderAccount();
      broadcastSnapshot();
    }
    return store.getSnapshot();
  });

  ipc.handle('knitz:remove-account', async (_e, accountId) => {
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
    if (contextEngine) contextEngine.purgeAccountReferences(accountId);
    liveVerifiedAuthByAccount.delete(accountId);
    showActiveProviderAccount();
    broadcastSnapshot();
    return store.getSnapshot();
  });

  ipc.handle('knitz:open-google-signin', async (_e, payload) => {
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
  ipc.handle('knitz:open-login-page', (_e, { accountId } = {}) => {
    const pid = store.getActiveProvider();
    const acct = store.getAccountById(accountId) || store.getActiveAccount(pid);
    if (!acct) return store.getSnapshot();
    store.setActiveAccount(acct.id, pid);
    showActiveProviderAccount({ initialUrl: PROVIDERS[pid].loginUrl });
    broadcastSnapshot();
    return store.getSnapshot();
  });

  ipc.handle('knitz:list-browsers', () => {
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

  ipc.handle('knitz:new-chat', () => {
    // In a saved project, keep the project. Otherwise start with a clean memory.
    if (contextEngine && contextEngine.state.activeMode !== 'project') {
      contextEngine.activateEphemeralSession({ resetEphemeral: true });
    }
    if (activeViewKey && viewPool.has(activeViewKey)) {
      if (agentController) agentController.clearSeededView(activeViewKey);
      const { view, providerId, accountId } = viewPool.get(activeViewKey);
      if (contextEngine && contextEngine.state.activeMode === 'project') {
        contextEngine.resetViewSync(providerId, accountId);
        contextEngine.clearProjectViewUrl(providerId, accountId);
      }
      view.webContents.loadURL(getProviderUrlForAccount(providerId, store.getAccountById(accountId)));
    }
    broadcastSnapshot();
    return store.getSnapshot();
  });

  ipc.handle('knitz:finish-browser-signin', async () => {
    if (browserAuth) {
      await browserAuth.finishActiveSignIn({ closeBrowser: true });
    }
    return store.getSnapshot();
  });

  ipc.handle('knitz:get-browser-auth-status', () => {
    return browserAuth ? browserAuth.getActiveStatus() : { active: false };
  });

  ipc.handle('knitz:list-firefox-profiles', async () => {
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

  ipc.handle('knitz:use-firefox-profile', async (_e, { accountId, profileKey, action = 'open', targetProvider = null, mode = 'all' } = {}) => {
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
      customFirefoxProfile: firefoxProfileRef,
      allowUserProfileImport: true
    });

    return {
      ok: true,
      action: 'opened',
      profileName: chosenProf.iniName,
      snapshot: store.getSnapshot()
    };
  });

  ipc.handle('knitz:import-firefox-profiles', async (_e, selectedKeys = null) => {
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

  ipc.handle('knitz:update-preferences', (_e, patch) => {
    const prevDisableMemory = isMemoryIsolationEnabled();
    store.updatePreferences(patch);
    const nextDisableMemory = isMemoryIsolationEnabled();
    const collapseNow = Boolean(patch && patch.collapseAiSidebarByDefault === true);
    for (const entry of viewPool.values()) {
      const acct = store.getAccountById(entry.accountId);
      if (acct) sendAccountConfigToView(entry.view.webContents, acct, entry.providerId, { collapseNow });
    }
    if (prevDisableMemory !== nextDisableMemory && activeViewKey && viewPool.has(activeViewKey)) {
      const activeEntry = viewPool.get(activeViewKey);
      const curUrl = activeEntry.view.webContents.getURL() || '';
      if (
        (activeEntry.providerId === 'gpt' || activeEntry.providerId === 'grok') &&
        curUrl &&
        !isConversationPath(activeEntry.providerId, (() => { try { return new URL(curUrl).pathname; } catch (_) { return ''; } })())
      ) {
        const acct = store.getAccountById(activeEntry.accountId);
        activeEntry.view.webContents.loadURL(getProviderUrlForAccount(activeEntry.providerId, acct));
      }
    }
    broadcastSnapshot();
    if (unifiedController) broadcast('knitz:unified-state', unifiedController.getState());
    return store.getSnapshot();
  });

  ipc.handle('knitz:update-provider-settings', (_e, { providerId, patch }) => {
    store.updateProviderSettings(providerId, patch);
    broadcastSnapshot();
    return store.getSnapshot();
  });

  ipc.handle('knitz:navigate-view', (_e, action) => {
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
      if (contextEngine && contextEngine.state.activeMode === 'project') {
        contextEngine.clearProjectViewUrl(providerId, accountId);
      }
      wc.loadURL(getProviderUrlForAccount(providerId, store.getAccountById(accountId)));
    } else if (action === 'google-sso') {
      startBrowserSignIn({ accountId, targetProvider: providerId, mode: 'all' });
    }
  });

  ipc.handle('knitz:get-connectivity-state', () => {
    return getConnectivitySnapshot();
  });

  ipc.handle('knitz:retry-active-view', () => {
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

  ipc.handle('knitz:dismiss-connectivity-error', () => {
    if (activeViewKey) viewConnectivityErrors.delete(activeViewKey);
    popupConnectivityError = null;
    broadcastConnectivityState();
    return getConnectivitySnapshot();
  });

  ipc.on('knitz:network-status-changed', (_e, { online } = {}) => {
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

  ipc.handle('knitz:set-layout-metrics', (_e, metrics) => {
    if (metrics && typeof metrics === 'object') {
      layoutMetrics = { ...layoutMetrics, ...sanitizeLayoutMetrics(metrics) };
      applyActiveViewBounds();
    }
    return true;
  });

  ipc.handle('knitz:window-control', (_e, action) => {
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

  // DeepSeek, Qwen, Grok and Gemini: the page itself tells us whether the account is signed in.
  // Claude and ChatGPT: the page can overrule a stale login cookie by showing its login screen.
  ipc.on('ai-view:provider-auth-state', (_e, { accountId, providerId, signedIn } = {}) => {
    // Claude and ChatGPT only ever report "signed out" here (their login screen is showing)
    const cookieProvider = providerId === 'claude' || providerId === 'gpt';
    if (!accountId || typeof signedIn !== 'boolean') return;
    if (!hasPageVerdict(providerId) && !(cookieProvider && signedIn === false)) return;
    const acct = store.getAccountById(accountId);
    if (!acct) return;
    if (providerId === 'gemini' || cookieProvider) {
      // Gemini's login is a Google cookie, and Claude/ChatGPT cookies can be leftover or expired:
      // what the page shows decides
      const prevLive = liveVerifiedAuthByAccount.get(accountId) || {};
      liveVerifiedAuthByAccount.set(accountId, { ...prevLive, [providerId]: signedIn });
      refreshAccountAuthStatus(accountId);
      return;
    }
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
    broadcast('knitz:auth-changed', { accountId, previous: prev, current });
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
    if (!isProjectActive() || !accountId || !PROVIDER_IDS.includes(providerId)) return;
    const recorded = contextEngine.recordUserTurn({ providerId, accountId, text });
    if (recorded) {
      broadcastSnapshot();
    }
  });

  ipc.on('ai-view:stream-progress', (_e, { accountId, providerId, partialText, toolCalls, artifacts }) => {
    if (!isProjectActive() || !accountId || !PROVIDER_IDS.includes(providerId)) return;
    contextEngine.updateInFlightStream({
      providerId,
      accountId,
      partialText,
      toolCalls,
      artifacts
    });
  });

  ipc.on('ai-view:assistant-turn', (_e, { accountId, providerId, text, toolCalls, artifacts, status, interruptReason, fromLiveStream }) => {
    // A full reply streamed in on an account we think is out of messages: its messages are back.
    // Not for ChatGPT, which keeps answering on a smaller model after its limit.
    if (fromLiveStream && status === 'complete' && providerId !== 'gpt' && PROVIDER_IDS.includes(providerId)) {
      const acct = accountId ? store.getAccountById(accountId) : null;
      if (acct && store.computeProviderStatus(acct, providerId).status === 'cooldown') {
        store.clearCooldown(accountId, providerId);
        broadcastSnapshot();
        sendToast(`${acct.label} answered on ${PROVIDERS[providerId].name}, so it is marked ready again`, 'success');
      }
    }
    if (agentController && accountId && providerId && status !== 'interrupted') {
      agentController.handleDirectChatAssistantTurn({
        providerName: (PROVIDERS[providerId] && PROVIDERS[providerId].name) || providerId,
        text: text || '',
        artifacts: artifacts || []
      });
    }
    if (!isProjectActive() || !accountId || !PROVIDER_IDS.includes(providerId)) return;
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

  ipc.on('ai-view:provider-history', (_e, { accountId, providerId, items } = {}) => {
    if (!accountId || !PROVIDER_IDS.includes(providerId) || !Array.isArray(items)) return;
    const clean = [];
    const seen = new Set();
    for (const raw of items.slice(0, 30)) {
      if (!raw || typeof raw !== 'object') continue;
      const title = String(raw.title || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      const urlStr = String(raw.url || '').trim();
      if (!title || !urlStr) continue;
      let parsed;
      try {
        parsed = new URL(urlStr);
      } catch (_) {
        continue;
      }
      if (parsed.protocol !== 'https:' || providerForHostname(parsed.hostname) !== providerId) continue;
      const cleanUrl = `${parsed.origin}${parsed.pathname}`;
      if (seen.has(cleanUrl)) continue;
      seen.add(cleanUrl);
      clean.push({ title, url: cleanUrl, providerId, accountId });
    }
    if (clean.length === 0) return;
    const key = `${providerId}::${accountId}`;
    const prev = syncedProviderHistoryByKey.get(key) || [];
    const same = prev.length === clean.length && prev.every((p, i) => p.url === clean[i].url && p.title === clean[i].title);
    if (same) return;
    syncedProviderHistoryByKey.set(key, clean);
    broadcastSnapshot();
  });

  ipc.on('ai-view:unified-send-ack', (_e, payload) => {
    const id = payload && payload.requestId;
    if (!id || !pendingUnifiedSendAcks.has(id)) return;
    const resolve = pendingUnifiedSendAcks.get(id);
    pendingUnifiedSendAcks.delete(id);
    resolve(payload);
  });

  ipc.on('ai-view:unified-turn-progress', (_e, payload) => {
    if (unifiedController && payload && payload.requestId) {
      unifiedController.handleTurnProgress(payload);
    }
  });

  ipc.on('ai-view:unified-turn-done', (_e, payload) => {
    const activeFlight = unifiedController && unifiedController.inFlight ? unifiedController.inFlight : null;
    const prevKey = activeFlight
      ? `${activeFlight.providerId}::${activeFlight.accountId}`
      : null;
    if (unifiedController && payload && payload.requestId) {
      const doneProviderId = (payload.providerId && PROVIDER_IDS.includes(payload.providerId))
        ? payload.providerId
        : (activeFlight && activeFlight.providerId) || null;
      const doneAccountId = payload.accountId || (activeFlight && activeFlight.accountId) || null;
      const doneText = String(payload.text || (activeFlight && activeFlight.partialText) || '').trim();
      const doneArtifacts = Array.isArray(payload.artifacts) ? payload.artifacts : [];

      if (
        isProjectActive() &&
        !payload.rateLimited &&
        !payload.needsInterruption &&
        doneProviderId &&
        doneAccountId &&
        (doneText || doneArtifacts.length > 0)
      ) {
        contextEngine.recordAssistantTurn({
          providerId: doneProviderId,
          accountId: doneAccountId,
          text: doneText,
          artifacts: doneArtifacts,
          status: 'complete'
        });
      }

      unifiedController.handleTurnDone(payload);
      broadcastSnapshot();
    }
    if (prevKey && !isViewActiveForUnifiedBackground(prevKey)) {
      settleBackgroundUnifiedView(prevKey);
    }
  });

  ipc.handle('ai-view:native-composer-submit', async (event, payload = {}) => {
    const wc = event.sender;
    if (!wc || wc.isDestroyed()) return { ok: false };
    const action = String(payload && payload.action || 'submit');
    const text = typeof payload.text === 'string' ? payload.text : '';
    const winWasFocused = Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isFocused());
    const shellWasFocused = Boolean(winWasFocused && mainWindow.webContents.isFocused());

    let matchedView = null;
    for (const entry of viewPool.values()) {
      if (entry.view && !entry.view.webContents.isDestroyed() && entry.view.webContents.id === wc.id) {
        matchedView = entry.view;
        break;
      }
    }

    try {
      if (matchedView && (!activeViewKey || !isLayoutReadyForActiveView(layoutMetrics))) {
        parkViewOffscreenForBackground(matchedView);
      }
      // NEVER call wc.focus() when Knitz is not the active OS window — doing so steals focus
      // and raises Knitz over whichever other app the user is currently working in.
      if (winWasFocused) {
        wc.focus();
        await new Promise((r) => setTimeout(r, 20));
      }

      if ((action === 'insert' || action === 'insert-and-submit') && text) {
        await wc.insertText(text);
        await new Promise((r) => setTimeout(r, 80));
      }
      if (action === 'submit' || action === 'insert-and-submit') {
        wc.sendInputEvent({ type: 'keyDown', keyCode: 'Return' });
        wc.sendInputEvent({ type: 'char', keyCode: 'Return' });
        wc.sendInputEvent({ type: 'keyUp', keyCode: 'Return' });
        await new Promise((r) => setTimeout(r, 60));
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'Native submit failed' };
    } finally {
      if (winWasFocused && shellWasFocused && mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
        try {
          mainWindow.webContents.focus();
        } catch (_) {}
      }
    }
  });

  ipc.on('ai-view:interruption-state', (_e, { accountId, providerId, active, kind } = {}) => {
    if (!accountId || !providerId || !interruptionManager) return;
    const viewKey = `${providerId}::${accountId}`;
    if (!active) {
      if (interruptionManager.resolveForView(viewKey)) {
        sendToast(`${(PROVIDERS[providerId] && PROVIDERS[providerId].name) || 'AI'} is ready again.`, 'success');
      }
      return;
    }
    // Automatically pop open the helper window if Knitz Chat is currently routing through this view
    const inFlightMatch = Boolean(
      unifiedController &&
      unifiedController.inFlight &&
      unifiedController.inFlight.providerId === providerId &&
      unifiedController.inFlight.accountId === accountId
    );
    if (inFlightMatch && viewPool.has(viewKey)) {
      const entry = viewPool.get(viewKey);
      const acct = store ? store.getAccountById(accountId) : null;
      interruptionManager.openForView({
        viewKey,
        view: entry.view,
        providerId,
        providerName: (PROVIDERS[providerId] && PROVIDERS[providerId].name) || providerId,
        accountId,
        accountLabel: acct ? acct.label : '',
        kind: kind === 'captcha' ? 'captcha' : 'login'
      });
    }
  });

  ipc.handle('ai-view:prepare-direct-agent-prompt', (_e, { accountId, providerId, userPrompt }) => {
    if (!agentController || !accountId || !providerId) return { armed: false, needsWrap: false };
    return agentController.prepareDirectPrompt({
      viewKey: `${providerId}::${accountId}`,
      userPrompt
    });
  });

  ipc.on('ai-view:direct-user-sent', (_e, { accountId, providerId, userPrompt, threadPrompt }) => {
    if (!agentController || !accountId || !providerId) return;
    agentController.markDirectUserSent({
      viewKey: `${providerId}::${accountId}`,
      userPrompt,
      threadPrompt
    });
  });

  ipc.on('ai-view:asset-captured', (_e, payload) => {
    if (!isProjectActive() || !payload || !payload.filename) return;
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
        contextEngine.clearProjectViewUrl(payload.providerId, payload.accountId);
        broadcastSnapshot();
      }
    }
  });

  ipc.handle('ai-view:compile-handoff', (_e, { accountId, providerId, userPrompt }) => {
    if (!isProjectActive()) return { needed: false, combinedPrompt: userPrompt, attachments: [] };
    const pid = providerId || store.getActiveProvider();
    const aid = accountId || store.getActiveAccount(pid)?.id;
    return contextEngine.compileHandoffForView({
      providerId: pid,
      accountId: aid,
      userPrompt,
      isolateMemory: isMemoryIsolationEnabled(),
      writingStyle: getWritingStyleConfig()
    });
  });

  ipc.on('ai-view:handoff-applied', (_e, payload = {}) => {
    if (!isProjectActive()) return;
    const pid = payload.providerId || store.getActiveProvider();
    const aid = payload.accountId || store.getActiveAccount(pid)?.id;
    if (!pid || !aid) return;

    if (payload.ok) {
      const activeCtx = contextEngine.getActiveContext();
      if (activeCtx && activeCtx.type === 'project' && (activeCtx.lastInterruptedTurn || activeCtx.pendingHandoff)) {
        contextEngine.markHandoffSubmitted({ providerId: pid, accountId: aid });
      } else {
        contextEngine.markViewSynced(pid, aid);
      }
      broadcastSnapshot();
      return;
    }

    const unattachedFiles = Array.isArray(payload.unattachedFiles) ? payload.unattachedFiles.filter(Boolean) : [];
    const attachedAssetIds = Array.isArray(payload.attachedAssetIds) ? payload.attachedAssetIds : [];
    const failedAssetIds = Array.isArray(payload.failedAssetIds) ? payload.failedAssetIds : [];
    if (attachedAssetIds.length > 0 || failedAssetIds.length > 0) {
      contextEngine.recordViewAttachmentOutcome({
        providerId: pid,
        accountId: aid,
        attachedAssetIds,
        failedAssetIds
      });
    }
    if (unattachedFiles.length > 0) {
      sendToast(
        `Prompt placed in composer — please attach manually before sending: ${unattachedFiles.join(', ')}`,
        'warning'
      );
    }
    broadcastSnapshot();
  });

  ipc.on('ai-view:handoff-progress', (_e, payload = {}) => {
    const pid = payload.providerId || null;
    const aid = payload.accountId || null;
    if (activeViewKey && pid && aid && `${pid}::${aid}` !== activeViewKey) return;
    if (payload.active) {
      broadcastHandoffState({
        active: true,
        title: payload.title || 'Continuing conversation...',
        detail: payload.detail || '',
        providerId: pid,
        accountId: aid,
        hideWebView: false
      });
    } else {
      broadcastHandoffState({ active: false });
    }
  });

  ipc.handle('knitz:create-project', (_e, { name, objective = '', color = null, adoptCurrentEphemeral = false, startNewChat = false } = {}) => {
    const project = contextEngine.createProject({
      name,
      objective,
      color,
      adoptCurrentEphemeral,
      activate: true
    });
    if (startNewChat) {
      if (activeViewKey && viewPool.has(activeViewKey)) {
        const { view, providerId, accountId } = viewPool.get(activeViewKey);
        view.webContents.loadURL(getProviderUrlForAccount(providerId, store.getAccountById(accountId)));
        contextEngine.setProjectLastView(providerId, accountId, project.id);
      } else {
        const pid = store.getActiveProvider();
        const acct = store.getActiveAccount(pid);
        if (pid && acct) contextEngine.setProjectLastView(pid, acct.id, project.id);
      }
    } else {
      recordActiveProjectStateFromViews({ includeAllPoolViews: false });
    }
    broadcastSnapshot();
    return { project, snapshot: store.getSnapshot() };
  });

  ipc.handle('knitz:select-project', (_e, { projectId, startNewChat = false } = {}) => {
    const prevMode = contextEngine.state.activeMode;
    const prevProjectId = contextEngine.state.activeProjectId;
    if (prevMode === 'project' && prevProjectId && prevProjectId !== projectId) {
      recordActiveProjectStateFromViews({ includeAllPoolViews: false });
    }
    const project = contextEngine.selectProject(projectId);
    if (!project) {
      broadcastSnapshot();
      return { project: null, snapshot: store.getSnapshot() };
    }
    const switchingContext = prevMode !== 'project' || prevProjectId !== project.id;
    if (switchingContext) {
      syncStoreToProjectLastView(project);
      const pid = store.getActiveProvider();
      const acct = store.getActiveAccount(pid);
      const savedUrl = acct ? resolveProjectSavedUrl(pid, acct, project.id) : null;
      const rawSavedUrl = acct ? contextEngine.getProjectViewUrl(pid, acct.id, project.id) : null;
      const existingEntry = acct ? viewPool.get(`${pid}::${acct.id}`) : null;
      const existingUrl = existingEntry && !existingEntry.view.webContents.isDestroyed()
        ? existingEntry.view.webContents.getURL()
        : '';
      if (savedUrl) {
        const alreadyThere = existingUrl && rawSavedUrl && isSameConversationUrl(existingUrl, rawSavedUrl);
        showActiveProviderAccount({ initialUrl: alreadyThere ? null : savedUrl });
      } else if (startNewChat) {
        showActiveProviderAccount({ initialUrl: acct ? getProviderUrlForAccount(pid, acct) : null });
      } else {
        showActiveProviderAccount();
      }
    } else {
      showActiveProviderAccount();
    }
    broadcastSnapshot();
    return { project, snapshot: store.getSnapshot() };
  });

  ipc.handle('knitz:start-ephemeral-session', (_e, { resetEphemeral = false, startNewChat = true } = {}) => {
    if (contextEngine.state.activeMode === 'project') {
      recordActiveProjectStateFromViews({ includeAllPoolViews: false });
    }
    contextEngine.activateEphemeralSession({ resetEphemeral });
    if (startNewChat && activeViewKey && viewPool.has(activeViewKey)) {
      const { view, providerId, accountId } = viewPool.get(activeViewKey);
      view.webContents.loadURL(getProviderUrlForAccount(providerId, store.getAccountById(accountId)));
    }
    broadcastSnapshot();
    return { snapshot: store.getSnapshot() };
  });

  ipc.handle('knitz:update-project', (_e, { projectId, patch }) => {
    const updated = contextEngine.updateProject(projectId, patch);
    broadcastSnapshot();
    return { project: updated, snapshot: store.getSnapshot() };
  });

  ipc.handle('knitz:delete-project', (_e, projectId) => {
    const deleted = contextEngine.deleteProject(projectId);
    broadcastSnapshot();
    return { deleted, snapshot: store.getSnapshot() };
  });

  ipc.handle('knitz:save-context-artifact', (_e, { contextId, originalKey = null, filename = '', language = '', content = '' } = {}) => {
    const saved = contextEngine.upsertManualArtifact(contextId, { originalKey, filename, language, content });
    broadcastSnapshot();
    return { artifact: saved, snapshot: store.getSnapshot() };
  });

  ipc.handle('knitz:remove-context-artifact', (_e, { contextId, artifactKey }) => {
    contextEngine.removeArtifact(contextId, artifactKey);
    broadcastSnapshot();
    return store.getSnapshot();
  });

  ipc.handle('knitz:save-context-script', (_e, payload = {}) => {
    const saved = contextEngine.upsertManualScript(payload.contextId, payload);
    broadcastSnapshot();
    return { script: saved, snapshot: store.getSnapshot() };
  });

  ipc.handle('knitz:remove-context-script', (_e, { contextId, toolCallId } = {}) => {
    contextEngine.removeToolCall(contextId, toolCallId);
    broadcastSnapshot();
    return store.getSnapshot();
  });

  ipc.handle('knitz:upload-context-asset', (_e, { contextId = null, filename, mimeType = '', base64Data = '' } = {}) => {
    if (!filename || !base64Data) return { ok: false, snapshot: store.getSnapshot() };
    const asset = contextEngine.recordAsset({
      contextId,
      filename,
      mimeType,
      base64Data,
      kind: 'uploaded',
      intentCategory: 'persistent_reference',
      intent: 'Project file uploaded in workspace modal',
      purposeStatus: 'active',
      providerId: 'manual',
      accountId: 'user'
    });
    broadcastSnapshot();
    return { ok: true, asset, snapshot: store.getSnapshot() };
  });

  ipc.handle('knitz:update-context-asset-status', (_e, { contextId, assetId, purposeStatus } = {}) => {
    contextEngine.updateAssetStatus(contextId, assetId, { purposeStatus });
    broadcastSnapshot();
    return store.getSnapshot();
  });

  ipc.handle('knitz:remove-context-asset', (_e, { contextId, assetId } = {}) => {
    contextEngine.removeAsset(contextId, assetId);
    broadcastSnapshot();
    return store.getSnapshot();
  });

  ipc.handle('knitz:download-context-item', async (_e, { contextId, assetId = null, artifactKey = null } = {}) => {
    if (!contextEngine || !mainWindow || mainWindow.isDestroyed()) return { saved: false };
    let filename = '';
    let buf = null;
    if (assetId) {
      const data = contextEngine.getAssetBuffer(contextId, assetId);
      if (data && data.buffer) {
        filename = data.filename;
        buf = data.buffer;
      }
    } else if (artifactKey) {
      const ctx = contextEngine._resolveContextTarget(contextId);
      const art = ctx && ctx.artifacts && ctx.artifacts[artifactKey];
      if (art && art.content) {
        filename = art.filename || `${artifactKey}.txt`;
        buf = Buffer.from(art.content, 'utf8');
      }
    }
    if (!buf || !filename) return { saved: false };
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      defaultPath: filename
    });
    if (canceled || !filePath) return { saved: false };
    fs.writeFileSync(filePath, buf);
    return { saved: true, filename: path.basename(filePath), filePath };
  });

  ipc.handle('knitz:remove-context-turn', (_e, { contextId, turnId } = {}) => {
    if (turnId === '__all__') {
      contextEngine.clearTurns(contextId);
    } else if (turnId) {
      contextEngine.removeTurn(contextId, turnId);
    }
    broadcastSnapshot();
    return store.getSnapshot();
  });

  ipc.handle('knitz:save-context-handoff-prompt', (_e, { contextId, customText = null } = {}) => {
    contextEngine.setCustomHandoffPrompt(contextId, customText);
    broadcastSnapshot();
    return store.getSnapshot();
  });

  ipc.handle('knitz:send-project-handoff-now', async (_e, { contextId = null } = {}) => {
    if (!isProjectActive()) return { ok: false, error: 'Open a project first to send a handoff' };
    const providerId = store.getActiveProvider();
    const acct = store.getActiveAccount(providerId);
    if (!acct) return { ok: false, error: 'Select an account first' };
    contextEngine.resetViewSync(providerId, acct.id, contextId);
    if (isMemoryIsolationEnabled()) {
      contextEngine.clearProjectViewUrl(providerId, acct.id, contextId);
    }
    showActiveProviderAccount({
      initialUrl: isMemoryIsolationEnabled() ? getProviderUrlForAccount(providerId, acct) : null
    });
    if (isMemoryIsolationEnabled()) {
      await new Promise((r) => setTimeout(r, 900));
    }
    const res = await injectAndContinueOnView({
      providerId,
      accountId: acct.id,
      userPrompt: 'Review the project context and attached files above and confirm you are ready for my next instruction.',
      resumeInterrupted: false,
      badgeLabel: 'Knitz: sent project handoff'
    });
    return {
      ok: Boolean(res && res.ok),
      error: res && !res.ok ? (res.error || 'Could not send handoff prompt') : null,
      snapshot: store.getSnapshot()
    };
  });

  ipc.handle('knitz:preview-context-handoff', (_e, { userPrompt = '', providerId = null, accountId = null, contextId = null, fullPreview = false } = {}) => {
    const pid = fullPreview ? 'preview' : (providerId || store.getActiveProvider());
    const aid = fullPreview ? 'preview' : (accountId || store.getActiveAccount(pid)?.id || '');
    return contextEngine.compileHandoffForView({
      providerId: pid,
      accountId: aid,
      userPrompt,
      contextId,
      isolateMemory: isMemoryIsolationEnabled(),
      ignoreViewSync: Boolean(fullPreview),
      writingStyle: getWritingStyleConfig()
    });
  });

  ipc.handle('knitz:resume-interrupted-turn', async () => {
    if (!isProjectActive()) {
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
    // "Ready now" clicked after the cut-off: the user says this account has messages again, so continue here
    const cutOffAt = Math.max((pending && pending.updatedAt) || 0, (interrupted && interrupted.timestamp) || 0);
    const markedReadyAt = acct && acct.usage && acct.usage[providerId] ? acct.usage[providerId].markedReadyAt || 0 : 0;
    const userSaysReady = Boolean(isSameInterruptedAccount && !isOnCooldown && markedReadyAt > cutOffAt);

    if ((isSameInterruptedAccount && !userSaysReady) || isOnCooldown) {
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
        broadcastHandoffState({
          active: true,
          title: `Switching to ${nextCandidate.account.label}...`,
          detail: `Opening ${PROVIDERS[providerId].name} chat...`,
          providerId,
          accountId: nextCandidate.account.id,
          hideWebView: true
        });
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
      badgeLabel: 'Knitz: resuming interrupted turn with context'
    });
    if (res && res.unattachedFiles && res.unattachedFiles.length > 0) {
      sendToast(
        `Prompt placed in composer — please attach manually before sending: ${res.unattachedFiles.join(', ')}`,
        'warning'
      );
    }
    return {
      ok: Boolean(res && res.ok),
      isLoginPage: Boolean(res && res.isLoginPage),
      unattachedFiles: (res && res.unattachedFiles) || [],
      error: res ? res.error : null,
      stats: res ? res.stats : null,
      snapshot: store.getSnapshot()
    };
  });

  ipc.handle('knitz:dismiss-interrupted-turn', () => {
    if (contextEngine) {
      contextEngine.clearInterruptedBanner();
      broadcastSnapshot();
    }
    return store.getSnapshot();
  });

  ipc.handle('knitz:export-project-bundle', (_e, contextId) => {
    if (!contextEngine) return null;
    const ctx = contextId === 'ephemeral_active'
      ? contextEngine.state.ephemeralSession
      : (contextEngine.getProjectById(contextId) || contextEngine.getActiveContext());
    if (!ctx) return null;
    const compiledPreview = contextEngine.compileHandoffForView({
      providerId: 'export',
      accountId: 'preview',
      userPrompt: '',
      contextId: ctx.id,
      isolateMemory: isMemoryIsolationEnabled(),
      ignoreViewSync: true,
      writingStyle: getWritingStyleConfig()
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
    if (selectorManifestService) {
      selectorManifestService.refresh({ reason: 'selector-health' }).catch(() => {});
    }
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

      const targetHostWin = matchedEntry ? mainWindow : BrowserWindow.fromWebContents(wc);
      if (!targetHostWin || targetHostWin.isDestroyed() || !targetHostWin.isFocused()) {
        return { sent: false, skippedHidden: true };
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

  ipc.handle('knitz:start-sso-batch', async () => {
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

  ipc.handle('knitz:retry-sso-batch-step', () => {
    if (!ssoBatchRunner.active) return { active: false };
    runCurrentSsoBatchStep();
    return { active: ssoBatchRunner.active };
  });

  ipc.handle('knitz:skip-sso-batch-step', () => {
    if (!ssoBatchRunner.active) return { active: false };
    ssoBatchRunner.index++;
    runCurrentSsoBatchStep();
    return { active: ssoBatchRunner.active };
  });

  ipc.handle('knitz:stop-sso-batch', () => {
    stopSsoBatchRunner('Stopped SSO auto-connect queue');
    return { active: false };
  });

  /* ---------- Agent Workspace IPC ---------- */

  ipc.handle('agent:get-state', () => {
    return agentController ? agentController.getState() : null;
  });

  ipc.handle('agent:pick-directory', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return { canceled: true };
    if (!agentController) return { canceled: false, ok: false, error: 'Agent is not initialized.' };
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
      const picked = await agentController.selectWorkspaceFolder(result.filePaths[0]);
      return { canceled: false, ...picked };
    } finally {
      layoutMetrics.overlayOpen = prevOverlay;
      applyActiveViewBounds();
    }
  });

  ipc.handle('agent:pick-attachments', async () => {
    if (!mainWindow || mainWindow.isDestroyed() || !agentController) return { canceled: true };
    const prevOverlay = layoutMetrics.overlayOpen;
    layoutMetrics.overlayOpen = true;
    applyActiveViewBounds();
    try {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Attach files to chat',
        defaultPath: agentController.config.workspaceDir || undefined,
        properties: ['openFile', 'multiSelections']
      });
      if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
        return { canceled: true, state: agentController.getState() };
      }
      return agentController.queueAttachmentFiles(result.filePaths);
    } finally {
      layoutMetrics.overlayOpen = prevOverlay;
      applyActiveViewBounds();
    }
  });

  ipc.handle('agent:queue-pasted-images', (_e, images) => {
    return agentController
      ? agentController.queuePastedImages(images)
      : { ok: false, error: 'Agent not initialized.' };
  });

  ipc.handle('agent:remove-attachment', (_e, id) => {
    return agentController
      ? agentController.removeQueuedAttachment(id)
      : { ok: false, state: null };
  });

  const isKnownProjectDir = (dirPath) => {
    if (!agentController || typeof dirPath !== 'string' || !dirPath) return false;
    const wanted = path.resolve(dirPath);
    return (agentController.config.recentDirs || []).some((d) => {
      const resolved = path.resolve(d);
      return process.platform === 'win32' ? resolved.toLowerCase() === wanted.toLowerCase() : resolved === wanted;
    });
  };

  // The renderer may only switch to a folder the user already picked through the native dialog
  ipc.handle('agent:select-directory', async (_e, dirPath) => {
    if (!agentController) return { ok: false };
    const recent = (agentController.config.recentDirs || []).map((d) => path.resolve(d));
    const wanted = typeof dirPath === 'string' ? path.resolve(dirPath) : '';
    const known = recent.some((d) => (process.platform === 'win32' ? d.toLowerCase() === wanted.toLowerCase() : d === wanted));
    if (!known) return { ok: false, error: 'Pick the folder with Browse first.' };
    return agentController.selectWorkspaceFolder(wanted);
  });

  ipc.handle('agent:new-conversation', async (_e, dirPath) => {
    if (agentController && dirPath) {
      if (!isKnownProjectDir(dirPath)) return { ok: false, error: 'Import that project folder first.' };
      return agentController.startNewConversationInFolder(path.resolve(dirPath));
    }
    return agentController
      ? agentController.startNewConversation()
      : { ok: false, error: 'Agent is not initialized.' };
  });

  ipc.handle('agent:select-conversation', async (_e, conversationId, dirPath) => {
    if (agentController && dirPath) {
      if (!isKnownProjectDir(dirPath)) return { ok: false, error: 'Import that project folder first.' };
      return agentController.selectConversationInFolder(path.resolve(dirPath), conversationId);
    }
    return agentController
      ? agentController.selectConversation(conversationId)
      : { ok: false, error: 'Agent is not initialized.' };
  });

  ipc.handle('agent:rename-conversation', (_e, conversationId, dirPath, title) => {
    if (!agentController) return { ok: false, error: 'Agent is not initialized.' };
    if (!isKnownProjectDir(dirPath)) return { ok: false, error: 'Import that project folder first.' };
    return agentController.renameConversation(conversationId, title, path.resolve(dirPath));
  });

  ipc.handle('agent:pin-conversation', (_e, conversationId, dirPath, pinned) => {
    if (!agentController) return { ok: false, error: 'Agent is not initialized.' };
    if (!isKnownProjectDir(dirPath)) return { ok: false, error: 'Import that project folder first.' };
    return agentController.setConversationPinned(conversationId, pinned, path.resolve(dirPath));
  });

  ipc.handle('agent:delete-conversation', async (_e, conversationId, dirPath) => {
    if (!agentController) return { ok: false, error: 'Agent is not initialized.' };
    if (!isKnownProjectDir(dirPath)) return { ok: false, error: 'Import that project folder first.' };
    return agentController.deleteConversation(conversationId, path.resolve(dirPath));
  });

  ipc.handle('agent:close-directory', () => {
    return agentController ? agentController.closeDirectory() : null;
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
    // Only folders/files inside the current project; files are revealed in Explorer rather than executed
    const target = typeof targetPath === 'string' && targetPath ? path.resolve(root, targetPath) : root;
    if (!isSameOrInside(target, root) || !fs.existsSync(target)) return false;
    const stat = fs.statSync(target);
    if (stat.isFile()) {
      shell.showItemInFolder(target);
      return true;
    }
    if (!stat.isDirectory()) return false;
    await shell.openPath(target);
    return true;
  });

  ipc.handle('agent:read-returned-file', (_e, relativePath) => {
    if (!agentController) return { ok: false, error: 'Agent is not initialized.' };
    return agentController.readReturnedFile(relativePath);
  });

  ipc.handle('agent:copy-returned-image', (_e, relativePath) => {
    if (!agentController) return { ok: false, error: 'Agent is not initialized.' };
    const resolved = agentController.resolveReturnedFile(relativePath);
    if (!resolved.ok) return resolved;
    if (!resolved.isImage) return { ok: false, error: 'That file is not an image.' };
    try {
      const buf = fs.readFileSync(resolved.path);
      const image = nativeImage.createFromBuffer(buf);
      if (image.isEmpty()) return { ok: false, error: 'Could not decode image data.' };
      clipboard.writeImage(image);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'Could not copy image.' };
    }
  });

  ipc.handle('agent:save-returned-file', async (_e, relativePath) => {
    if (!agentController) return { ok: false, error: 'Agent is not initialized.' };
    const resolved = agentController.resolveReturnedFile(relativePath);
    if (!resolved.ok) return resolved;
    const prevOverlay = layoutMetrics.overlayOpen;
    layoutMetrics.overlayOpen = true;
    applyActiveViewBounds();
    try {
      const ext = path.extname(resolved.filename).replace(/^\./, '').toLowerCase();
      const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
        title: 'Save file',
        defaultPath: resolved.filename,
        ...(ext ? { filters: [{ name: `${ext.toUpperCase()} file`, extensions: [ext] }, { name: 'All files', extensions: ['*'] }] } : {})
      });
      if (canceled || !filePath) return { ok: false, canceled: true };
      fs.copyFileSync(resolved.path, filePath);
      return { ok: true, savedPath: filePath };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'Could not save file.' };
    } finally {
      layoutMetrics.overlayOpen = prevOverlay;
      applyActiveViewBounds();
    }
  });

  const mcpReply = async (work) => {
    const mcp = require('./agent/mcp-manager');
    try {
      const extra = await work(mcp);
      return { ok: true, servers: mcp.describeServers(), presets: mcp.PRESETS, ...extra };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  };
  ipc.handle('knitz:mcp-list', () => mcpReply(() => ({})));
  ipc.handle('knitz:mcp-add', (_e, server) => mcpReply((mcp) => mcp.saveServer(server)));
  ipc.handle('knitz:mcp-get', (_e, name) => mcpReply((mcp) => ({ server: mcp.getServer(String(name)) })));
  ipc.handle('knitz:mcp-update', (_e, original, server) => mcpReply((mcp) => mcp.updateServer(String(original), server)));
  ipc.handle('knitz:mcp-remove', (_e, name) => mcpReply((mcp) => mcp.removeServer(String(name))));
  ipc.handle('knitz:mcp-test', (_e, name) => mcpReply(async (mcp) => {
    const tools = await mcp.listServerTools(String(name), { cwd: require('os').tmpdir() });
    return { toolCount: tools.length };
  }));

  ipc.handle('agent:update-config', (_e, patch) => {
    return agentController ? agentController.updateConfig(patch) : null;
  });

  /* ---------- Knitz Chat, Sandboxed Artifact Preview & Helper Popup IPC ---------- */

  ipc.handle('knitz:unified-get-state', () => {
    return unifiedController ? unifiedController.getState() : null;
  });

  ipc.handle('knitz:unified-new-chat', (_e, payload = {}) => {
    if (!unifiedController) return null;
    const st = unifiedController.createChat(payload || {});
    prewarmNextUnifiedView({ resetIfUsed: true });
    return st;
  });

  ipc.handle('knitz:unified-select-chat', (_e, chatId) => {
    return unifiedController ? unifiedController.selectChat(String(chatId || '')) : null;
  });

  ipc.handle('knitz:unified-delete-chat', (_e, chatId) => {
    return unifiedController ? unifiedController.deleteChat(String(chatId || '')) : null;
  });

  ipc.handle('knitz:unified-rename-chat', (_e, payload = {}) => {
    if (!unifiedController) return null;
    return unifiedController.renameChat(String(payload && payload.chatId || ''), String(payload && payload.title || ''));
  });

  ipc.handle('knitz:unified-save-memory', (_e, payload = {}) => {
    if (!unifiedController) return null;
    return unifiedController.saveChatMemory(String(payload && payload.chatId || ''), String(payload && payload.summary || ''));
  });

  ipc.handle('knitz:unified-reset-memory', (_e, chatId) => {
    if (!unifiedController) return null;
    return unifiedController.resetChatMemory(String(chatId || ''));
  });

  ipc.handle('knitz:unified-set-model', (_e, modelMode) => {
    if (!unifiedController) return null;
    const mode = String(modelMode || 'knitz-v1');
    if (PROVIDER_IDS.includes(mode) && store) {
      store.setActiveProvider(mode);
      showActiveProviderAccount();
      broadcastSnapshot();
    }
    const st = unifiedController.setModelMode(mode);
    prewarmNextUnifiedView({ modelMode: mode });
    return st;
  });

  ipc.handle('knitz:unified-set-thinking', (_e, enabled) => {
    return unifiedController ? unifiedController.setThinkingEnabled(Boolean(enabled)) : null;
  });

  ipc.handle('knitz:unified-set-webview-fallback', (_e, open) => {
    if (!unifiedController) return null;
    const next = unifiedController.setWebViewFallback(Boolean(open));
    if (open && store) {
      const targetProvider =
        (next && next.inFlight && next.inFlight.providerId) ||
        (next && next.activeChat && next.activeChat.activeProvider) ||
        (next && next.nextRoute && next.nextRoute.providerId) ||
        null;
      const targetAccountId =
        (next && next.inFlight && next.inFlight.accountId) ||
        (next && next.activeChat && next.activeChat.activeAccountId) ||
        (next && next.nextRoute && next.nextRoute.accountId) ||
        null;
      if (targetProvider && PROVIDER_IDS.includes(targetProvider)) {
        store.setActiveProvider(targetProvider);
        if (targetAccountId && store.getAccountById(targetAccountId)) {
          store.setActiveAccount(targetAccountId, targetProvider);
        }
      }
      showActiveProviderAccount();
      broadcastSnapshot();
    }
    applyActiveViewBounds();
    return next;
  });

  // In project mode, record a new Knitz Chat prompt in the project context (send and edit).
  const recordUnifiedPromptForProject = (cleanPromptText) => {
    if (isProjectActive() && cleanPromptText) {
      const uState = unifiedController.getState();
      const route = (uState && uState.nextRoute) || null;
      const activeProv = (route && route.providerId) || store.getActiveProvider() || 'claude';
      const activeAcct = (route && route.accountId) || (store.getActiveAccount(activeProv) && store.getActiveAccount(activeProv).id) || '';
      if (activeAcct) {
        contextEngine.recordUserTurn({
          providerId: activeProv,
          accountId: activeAcct,
          text: cleanPromptText
        });
        broadcastSnapshot();
      }
    }
  };

  ipc.handle('knitz:unified-send', async (_e, payload) => {
    if (!unifiedController) return { ok: false, error: 'Knitz Chat is not initialized.' };
    recordUnifiedPromptForProject(String((payload && payload.text) || '').trim());
    const res = await unifiedController.sendPrompt(payload || {});
    broadcastSnapshot();
    return res;
  });

  ipc.handle('knitz:unified-stop', () => {
    return unifiedController ? unifiedController.stopActiveRun() : null;
  });

  ipc.handle('knitz:unified-retry-message', async (_e, messageId) => {
    if (!unifiedController) return { ok: false, error: 'Knitz Chat is not initialized.' };
    const res = await unifiedController.retryMessage(String(messageId || ''));
    broadcastSnapshot();
    return res;
  });

  // The user's own messages in Knitz Chat: edit (and re-send), send again, delete.
  ipc.handle('knitz:unified-edit-user-message', async (_e, payload) => {
    if (!unifiedController) return { ok: false, error: 'Knitz Chat is not initialized.' };
    const messageId = String(payload && payload.messageId || '');
    const text = String(payload && payload.text || '');
    const chat = unifiedController.getActiveChat();
    const isOwnMessage = Boolean(chat && Array.isArray(chat.messages) &&
      chat.messages.some((m) => m && m.id === messageId && m.role === 'user'));
    if (isOwnMessage && !unifiedController.inFlight) recordUnifiedPromptForProject(text.trim());
    const res = await unifiedController.editUserMessage(messageId, text);
    broadcastSnapshot();
    return res;
  });

  ipc.handle('knitz:unified-resend-user-message', async (_e, messageId) => {
    if (!unifiedController) return { ok: false, error: 'Knitz Chat is not initialized.' };
    const res = await unifiedController.resendUserMessage(String(messageId || ''));
    broadcastSnapshot();
    return res;
  });

  ipc.handle('knitz:unified-delete-user-message', (_e, messageId) => {
    if (!unifiedController) return { ok: false, error: 'Knitz Chat is not initialized.' };
    const res = unifiedController.deleteUserMessage(String(messageId || ''));
    broadcastSnapshot();
    return res;
  });

  ipc.handle('knitz:unified-pick-attachments', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return [];
    const picked = await dialog.showOpenDialog(mainWindow, {
      title: 'Attach files',
      properties: ['openFile', 'multiSelections']
    });
    if (picked.canceled || !Array.isArray(picked.filePaths)) return [];
    const MAX_FILE_BYTES = 12 * 1024 * 1024;
    const out = [];
    for (const filePath of picked.filePaths.slice(0, 6)) {
      try {
        const st = fs.statSync(filePath);
        if (!st.isFile() || st.size > MAX_FILE_BYTES) continue;
        const filename = path.basename(filePath);
        const mimeType = inferMimeTypeFromFilename(filename) || 'application/octet-stream';
        const dataB64 = fs.readFileSync(filePath).toString('base64');
        out.push({ filename, mimeType, dataB64, byteLength: st.size });
      } catch (_) {}
    }
    return out;
  });

  ipc.handle('knitz:unified-open-artifact', (_e, payload = {}) => {
    if (!unifiedController) return { ok: false };
    const id = typeof payload === 'string' ? payload : String(payload && payload.artifactId || '');
    const mode = payload && payload.mode === 'code' ? 'code' : 'preview';
    return unifiedController.openArtifact(id, { mode });
  });

  ipc.handle('knitz:unified-set-artifact-mode', (_e, mode) => {
    return unifiedController ? unifiedController.setArtifactDrawerMode(mode === 'code' ? 'code' : 'preview') : null;
  });

  ipc.handle('knitz:unified-close-artifact', () => {
    return unifiedController ? unifiedController.closeArtifactDrawer() : null;
  });

  ipc.handle('knitz:unified-set-artifact-bounds', (_e, rawBounds = {}) => {
    const x = Math.max(0, Math.min(100_000, Math.round(Number(rawBounds && rawBounds.x) || 0)));
    const y = Math.max(0, Math.min(100_000, Math.round(Number(rawBounds && rawBounds.y) || 0)));
    const width = Math.max(0, Math.min(100_000, Math.round(Number(rawBounds && rawBounds.width) || 0)));
    const height = Math.max(0, Math.min(100_000, Math.round(Number(rawBounds && rawBounds.height) || 0)));
    const visible = Boolean(rawBounds && rawBounds.visible && width >= 80 && height >= 80);
    artifactPreviewBounds = { x, y, width, height, visible };
    applyArtifactPreviewBounds();
    return { ok: true };
  });

  ipc.handle('knitz:unified-open-artifacts-folder', async (_e, chatId = '') => {
    if (!artifactStore) return { ok: false };
    const rootDir = artifactStore.getRootDir();
    fs.mkdirSync(rootDir, { recursive: true });
    let targetDir = rootDir;
    if (typeof chatId === 'string' && chatId.trim()) {
      const safeSub = path.resolve(rootDir, chatId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64));
      if (isSameOrInside(safeSub, rootDir) && fs.existsSync(safeSub)) {
        targetDir = safeSub;
      }
    }
    await shell.openPath(targetDir);
    return { ok: true, path: targetDir };
  });

  ipc.handle('knitz:unified-pick-artifacts-folder', async () => {
    if (!mainWindow || mainWindow.isDestroyed() || !store) return { ok: false };
    const picked = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose folder for downloaded artifacts',
      defaultPath: artifactStore ? artifactStore.getRootDir() : DATA_DIR,
      properties: ['openDirectory', 'createDirectory']
    });
    if (picked.canceled || !picked.filePaths || !picked.filePaths[0]) {
      return { ok: false, canceled: true };
    }
    const chosen = path.resolve(picked.filePaths[0]);
    store.updatePreferences({ artifactsDir: chosen });
    broadcastSnapshot();
    if (unifiedController) broadcast('knitz:unified-state', unifiedController.getState());
    return { ok: true, artifactsDir: chosen };
  });

  ipc.handle('knitz:unified-open-helper-window', (_e, payload = {}) => {
    if (!interruptionManager || !store) return { ok: false };
    let pid = typeof payload.providerId === 'string' && PROVIDER_IDS.includes(payload.providerId)
      ? payload.providerId
      : null;
    let acctId = typeof payload.accountId === 'string' ? payload.accountId : null;

    if (!pid && unifiedController) {
      const st = unifiedController.getState();
      if (st.inFlight && st.inFlight.providerId) {
        pid = st.inFlight.providerId;
      } else if (st.nextRoute && st.nextRoute.providerId) {
        pid = st.nextRoute.providerId;
        acctId = st.nextRoute.accountId;
      } else if (st.activeChat && st.activeChat.activeProvider) {
        pid = st.activeChat.activeProvider;
        acctId = st.activeChat.activeAccountId;
      }
    }
    if (!pid) pid = store.getActiveProvider();
    const acct = (acctId && store.getAccountById(acctId)) || store.getActiveAccount(pid);
    if (!acct) return { ok: false, error: 'No account found.' };

    const entry = getOrCreateView(pid, acct);
    const viewKey = `${pid}::${acct.id}`;
    const state = interruptionManager.openForView({
      viewKey,
      view: entry.view,
      providerId: pid,
      providerName: (PROVIDERS[pid] && PROVIDERS[pid].name) || pid,
      accountId: acct.id,
      accountLabel: acct.label,
      kind: payload.kind === 'captcha' || payload.kind === 'login' ? payload.kind : 'helper'
    });
    return { ok: true, state };
  });

  ipc.handle('knitz:unified-submit-dom-report', async (_e, rawUrl) => {
    const url = typeof rawUrl === 'string' ? rawUrl.trim() : '';
    if (!isSafeSupportMailtoUrl(url)) {
      return { ok: false, error: 'Blocked unsafe report email URL.' };
    }
    await shell.openExternal(url);
    return { ok: true };
  });

  ipc.handle('knitz:send-error-report-email', async (_e, payload = {}) => {
    const activeModel = unifiedController ? unifiedController.selectedModel : (store ? store.getActiveProvider() : 'unknown');
    const report = buildUserErrorReport({
      category: payload && payload.category,
      summary: payload && payload.summary,
      details: payload && payload.details,
      lastError: payload && payload.lastError,
      appVersion: app.getVersion(),
      platform: process.platform,
      arch: process.arch,
      activeModel
    });
    if (!isSafeSupportMailtoUrl(report.mailtoUrl)) {
      return { ok: false, error: 'Could not construct safe support email link.' };
    }
    await shell.openExternal(report.mailtoUrl);
    return { ok: true, report };
  });

  ipc.handle('knitz:unified-dismiss-dom-report', () => {
    return unifiedController ? unifiedController.dismissDomReport() : null;
  });

  ipc.handle('knitz:open-synced-history-chat', (_e, payload = {}) => {
    const providerId = String(payload && payload.providerId || '');
    const rawUrl = String(payload && payload.url || '').trim();
    if (!PROVIDER_IDS.includes(providerId) || !rawUrl) {
      return { ok: false, error: 'Invalid conversation link.' };
    }
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch (_) {
      return { ok: false, error: 'Invalid conversation URL.' };
    }
    if (parsed.protocol !== 'https:' || providerForHostname(parsed.hostname) !== providerId) {
      return { ok: false, error: 'Blocked mismatched provider URL.' };
    }
    const cleanUrl = `${parsed.origin}${parsed.pathname}`;
    store.setActiveProvider(providerId);
    const acct = store.getActiveAccount(providerId);
    if (!acct) return { ok: false, error: 'No signed-in account for this AI.' };
    const entry = getOrCreateView(providerId, acct, cleanUrl);
    if (entry && entry.view && !entry.view.webContents.isDestroyed()) {
      const cur = entry.view.webContents.getURL() || '';
      if (!cur.startsWith(cleanUrl)) {
        entry.view.webContents.loadURL(cleanUrl).catch(() => {});
      }
    }
    if (unifiedController) {
      unifiedController.setModelMode(providerId);
      unifiedController.setWebViewFallback(true);
    }
    showActiveProviderAccount();
    broadcastSnapshot();
    applyActiveViewBounds();
    return { ok: true, state: unifiedController ? unifiedController.getState() : null };
  });

  ipc.handle('agent:show-top-menu', async (_e, payload) => {
    if (!agentController || !mainWindow || mainWindow.isDestroyed()) return null;
    const kind = payload && payload.kind;
    const x = Math.round(Number(payload && payload.x));
    const y = Math.round(Number(payload && payload.y));
    const st = agentController.getState();
    const curMode = st.permissionMode || 'supervised';
    const items = kind === 'permission'
      ? [
        { label: 'Supervised', type: 'radio', checked: curMode === 'supervised', patch: { permissionMode: 'supervised' } },
        { label: 'Allow some', type: 'radio', checked: curMode === 'allow_some', patch: { permissionMode: 'allow_some' } },
        { label: 'Turbo', type: 'radio', checked: curMode === 'turbo', patch: { permissionMode: 'turbo' } }
      ]
      : (kind === 'settings'
        ? [
          { label: 'Token-Saver', type: 'checkbox', checked: st.tokenSaver !== false, patch: { tokenSaver: !(st.tokenSaver !== false) } },
          { type: 'separator' },
          { label: 'Supervised', type: 'radio', checked: curMode === 'supervised', patch: { permissionMode: 'supervised' } },
          { label: 'Allow some', type: 'radio', checked: curMode === 'allow_some', patch: { permissionMode: 'allow_some' } },
          { label: 'Turbo', type: 'radio', checked: curMode === 'turbo', patch: { permissionMode: 'turbo' } }
        ]
        : []);
    if (items.length === 0) return null;

    return await new Promise((resolve) => {
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        resolve(val);
      };
      const template = items.map((item) => {
        if (item.type === 'separator') return { type: 'separator' };
        return {
          label: item.label,
          type: item.type,
          checked: item.checked,
          click: () => {
            const nextState = agentController.updateConfig(item.patch);
            done({ ok: true, state: nextState });
          }
        };
      });
      const menu = Menu.buildFromTemplate(template);
      const opts = { window: mainWindow, callback: () => setTimeout(() => done({ ok: false, canceled: true }), 0) };
      if (Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0) {
        opts.x = x;
        opts.y = y;
      }
      menu.popup(opts);
    });
  });

  ipc.handle('agent:list-models', async (_e, override) => {
    if (!agentController) return { ok: false, error: 'Agent not initialized.' };
    try {
      return await agentController.listApiModels(override);
    } catch (err) {
      return { ok: false, error: err.message || 'Could not fetch models.' };
    }
  });

  ipc.handle('agent:remove-queued', (_e, id) => {
    return agentController ? agentController.removeQueuedMessage(String(id || '')) : null;
  });

  ipc.handle('agent:clear-queue', () => {
    return agentController ? agentController.clearQueue() : null;
  });

  ipc.handle('agent:send', (_e, text) => {
    return agentController ? agentController.sendPrompt(text) : { ok: false, error: 'Agent not initialized.' };
  });

  ipc.handle('agent:edit-message', (_e, payload = {}) => {
    const safe = payload && typeof payload === 'object' ? payload : {};
    return agentController
      ? agentController.editAndResendMessage({
          messageId: typeof safe.messageId === 'string' ? safe.messageId : null,
          userOrdinal: Number.isInteger(safe.userOrdinal) ? safe.userOrdinal : null,
          text: typeof safe.text === 'string' ? safe.text : ''
        })
      : { ok: false, error: 'Agent not initialized.' };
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

  ipc.handle('agent:stop', () => {
    return agentController ? agentController.stopRun() : null;
  });

  ipc.handle('agent:get-tx-diff', (_e, txId) => {
    return agentController ? agentController.getTransactionDiff(txId) : { ok: false, error: 'Agent is not initialized.' };
  });

  ipc.handle('agent:undo', (_e, txId) => {
    return agentController ? agentController.undoTransaction(txId) : { ok: false };
  });
}

function createWindowIcon() {
  const iconPath = path.join(__dirname, '..', 'icon.png');
  try {
    const img = nativeImage.createFromPath(iconPath);
    if (img.isEmpty()) return iconPath;
    const { width, height } = img.getSize();
    // Large icons (e.g. 1024x1024) become multi-megabyte _NET_WM_ICON properties on X11 and
    // stall the desktop compositor when the window maps.
    if (width > 128 || height > 128) {
      return img.resize({ width: 128, height: 128 });
    }
    return img;
  } catch (_) {
    return iconPath;
  }
}

function createMainWindow() {
  isMainWindowClosing = false;
  mainWindow = new BrowserWindow({
    title: 'Knitz',
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    show: false,
    fullscreen: !IS_TEST_SMOKE,
    autoHideMenuBar: true,
    backgroundColor: '#111113',
    icon: createWindowIcon(),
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

  let windowShown = false;
  let shellLoaded = false;
  let initialAiStarted = false;
  const startInitialAiViewAndAuth = () => {
    if (initialAiStarted || !windowShown || !shellLoaded || !mainWindow || mainWindow.isDestroyed()) return;
    initialAiStarted = true;
    setImmediate(async () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      showActiveProviderAccount();
      await Promise.all(store.getAccounts().map((acct) => refreshAccountAuthStatus(acct.id)));
      // Clean up any old "out of messages" timers on accounts that were never signed in
      if (store.clearCooldownsForSignedOutAccounts()) {
        broadcastSnapshot();
      }
    });
  };
  const showMainWindowOnceReady = () => {
    if (windowShown || !mainWindow || mainWindow.isDestroyed()) return;
    windowShown = true;
    clearTimeout(showFallbackTimer);
    mainWindow.show();
    startInitialAiViewAndAuth();
  };
  const showFallbackTimer = setTimeout(showMainWindowOnceReady, 1500);
  if (typeof showFallbackTimer.unref === 'function') showFallbackTimer.unref();
  mainWindow.once('ready-to-show', showMainWindowOnceReady);

  mainWindow.loadFile(path.join(__dirname, 'ui', 'index.html'));

  mainWindow.webContents.on('did-start-loading', () => {
    layoutMetrics = { ...layoutMetrics, overlayOpen: true };
    applyActiveViewBounds();
  });

  mainWindow.webContents.on('did-finish-load', () => {
    shellLoaded = true;
    if (contextEngine && contextEngine.state.activeMode === 'project') {
      syncStoreToProjectLastView();
    }
    broadcastSnapshot();
    broadcastConnectivityState();
    startInitialAiViewAndAuth();
  });

  // Keep the full-screen button in step with the real window (F11, Esc, sign-in all change it).
  // Windows doesn't always fire the full-screen events, but the window always resizes.
  let lastSentFullscreen = null;
  const sendWindowState = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const fullscreen = mainWindow.isFullScreen();
    if (fullscreen === lastSentFullscreen) return;
    lastSentFullscreen = fullscreen;
    mainWindow.webContents.send('knitz:window-state', { fullscreen });
  };

  mainWindow.on('focus', () => {
    setImmediate(() => {
      ensureActiveSurfaceFocused();
    });
  });
  mainWindow.on('close', () => {
    isMainWindowClosing = true;
    recordActiveProjectStateFromViews({ includeAllPoolViews: true });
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
    createAttachmentPreview,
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
    getWritingStyle: () => getWritingStyleConfig(),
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
      // Keep hidden Agent WebContentsViews rendered offscreen while attaching/sending so Chromium doesn't pause React uploads
      const needsOffscreenWake = !isLayoutReadyForActiveView(layoutMetrics) || viewKey !== activeViewKey;
      if (needsOffscreenWake && !entry.view.webContents.isDestroyed()) {
        parkViewOffscreenForBackground(entry.view);
      }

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
        const restoreVisibility = () => {
          if (!needsOffscreenWake) return;
          if (viewKey === activeViewKey && isLayoutReadyForActiveView(layoutMetrics)) {
            applyActiveViewBounds();
          } else if (!isViewActiveForUnifiedBackground(viewKey) && !entry.view.webContents.isDestroyed()) {
            try { entry.view.setVisible(false); } catch (_) {}
          }
        };
        const ackTimeoutMs = Array.isArray(attachments) && attachments.length > 0 ? 20000 : 9000;
        const timer = setTimeout(() => {
          pendingAgentSendAcks.delete(requestId);
          restoreVisibility();
          resolve({ ok: false, error: `${PROVIDERS[pid].name} did not respond to prompt injection. Check the AI tab on the left.` });
        }, ackTimeoutMs);
        pendingAgentSendAcks.set(requestId, (ack) => {
          clearTimeout(timer);
          restoreVisibility();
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
          badgeLabel: expectImage ? `Knitz Agent: generating image in ${PROVIDERS[pid].name}` : `Knitz Agent: step in ${PROVIDERS[pid].name}`
        });
      });
    },
    onDirectConfigChanged: () => {
      syncAllDirectAgentConfigs();
    },
    startFreshActiveChat: async () => {
      if (activeViewKey && viewPool.has(activeViewKey)) {
        const { view, providerId, accountId } = viewPool.get(activeViewKey);
        const acct = store.getAccountById(accountId);
        if (view && !view.webContents.isDestroyed() && acct) {
          view.webContents.loadURL(getProviderUrlForAccount(providerId, acct));
        }
      }
      broadcastSnapshot();
    },
    injectDirectFollowUp: async ({ viewKey = null, providerId = null, accountId = null, prompt, attachments = [], markSeeded = false, badgeLabel = 'Knitz Agent: continuing' }) => {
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
      const needsOffscreenWake = !isLayoutReadyForActiveView(layoutMetrics) || targetKey !== activeViewKey;
      if (needsOffscreenWake && !targetEntry.view.webContents.isDestroyed()) {
        parkViewOffscreenForBackground(targetEntry.view);
      }

      return new Promise((resolve) => {
        const restoreVisibility = () => {
          if (!needsOffscreenWake) return;
          if (targetKey === activeViewKey && isLayoutReadyForActiveView(layoutMetrics)) {
            applyActiveViewBounds();
          } else if (!isViewActiveForUnifiedBackground(targetKey) && !targetEntry.view.webContents.isDestroyed()) {
            try { targetEntry.view.setVisible(false); } catch (_) {}
          }
        };
        const ackTimeoutMs = Array.isArray(attachments) && attachments.length > 0 ? 20000 : 12000;
        const timer = setTimeout(() => {
          pendingAgentSendAcks.delete(requestId);
          restoreVisibility();
          resolve({ ok: false, error: 'Timed out returning tool result to AI chat.' });
        }, ackTimeoutMs);
        pendingAgentSendAcks.set(requestId, (ack) => {
          clearTimeout(timer);
          restoreVisibility();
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
      if (!isProjectActive() || !providerId || !accountId) return null;
      return contextEngine.compileHandoffForView({
        providerId,
        accountId,
        userPrompt,
        resumeInterrupted,
        isolateMemory: isMemoryIsolationEnabled(),
        writingStyle: getWritingStyleConfig()
      });
    },
    markContextSynced: ({ providerId, accountId } = {}) => {
      if (!isProjectActive() || !providerId || !accountId) return;
      contextEngine.markHandoffSubmitted({ providerId, accountId });
      broadcastSnapshot();
    },
    rotateActiveWebViewOnLimit: async (reason, { failedProviderId = null, failedAccountId = null } = {}) => {
      const waitWithOverlay = async (pid, acct, detail) => {
        const key = `${pid}::${acct.id}`;
        const entry = viewPool.get(key) || getOrCreateView(pid, acct);
        const wc = entry && entry.view ? entry.view.webContents : null;
        const readyNow = Boolean(wc && !wc.isDestroyed() && !wc.isLoading() && readyWebContentsIds.has(wc.id));
        broadcastHandoffState({
          active: true,
          title: `Switching to ${PROVIDERS[pid].name} (${acct.label})...`,
          detail,
          providerId: pid,
          accountId: acct.id,
          hideWebView: !readyNow
        });
        await waitForViewReady(entry, 12_000);
        if (!readyNow && layoutMetrics.overlayOpen) {
          broadcastHandoffState({
            active: true,
            title: `Continuing on ${acct.label}`,
            detail: 'Preparing Agent handoff...',
            providerId: pid,
            accountId: acct.id,
            hideWebView: false
          });
          await new Promise((r) => setTimeout(r, 25));
        }
      };

      try {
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
            if (isProjectActive()) {
              contextEngine.beginPendingHandoff({
                sourceProviderId: failedProviderId,
                sourceAccountId: failedAccountId,
                targetProviderId: curPid,
                targetAccountId: curAcct.id,
                reason: reason || 'Rate limit reached'
              });
            }
            await waitWithOverlay(curPid, curAcct, `Loading ${PROVIDERS[curPid].name} chat...`);
            return { switched: true, providerId: curPid, accountId: curAcct.id };
          }
        }

        const res = performSmartSwitch({ providerId: failedProviderId || curPid, markCurrentLimitHit: true, reason });
        const switchedPid = failedProviderId || curPid;
        const sameProviderSwitched = Boolean(
          res && res.account && res.tier !== 'already_on_only_available' && res.tier !== 'all_cooldown' && res.tier !== 'not_signed_in'
        );
        if (sameProviderSwitched) {
          if (isProjectActive()) {
            contextEngine.beginPendingHandoff({
              sourceProviderId: failedProviderId || curPid,
              sourceAccountId: failedAccountId || (curAcct && curAcct.id) || null,
              targetProviderId: switchedPid,
              targetAccountId: res.account.id,
              reason: reason || 'Rate limit reached'
            });
          }
          await waitWithOverlay(switchedPid, res.account, `Loading ${PROVIDERS[switchedPid].name} chat...`);
          return { switched: true, providerId: switchedPid, accountId: res.account.id };
        }
        // All accounts on this provider are resting: try failing over to another ready provider!
        for (const fallbackPid of PROVIDER_IDS) {
          if (fallbackPid === switchedPid) continue;
          const readyAcct = pickReadyAccountForProvider(fallbackPid);
          if (readyAcct) {
            store.setActiveProvider(fallbackPid);
            store.setActiveAccount(readyAcct.id, fallbackPid);
            if (isProjectActive()) {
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
            await waitWithOverlay(fallbackPid, readyAcct, 'Loading fallback provider chat...');
            return { switched: true, providerId: fallbackPid, accountId: readyAcct.id };
          }
        }
        return { switched: false };
      } finally {
        broadcastHandoffState({ active: false });
      }
    },
    onStateChange: (state) => {
      broadcast('agent:state', state);
    },
    onAssistantDelta: (delta) => {
      broadcast('agent:delta', delta);
    }
  });
}

function ensureSandboxedArtifactPreviewView() {
  if (!mainWindow || mainWindow.isDestroyed() || IS_TEST_SMOKE) return null;
  if (artifactPreviewView && !artifactPreviewView.webContents.isDestroyed()) {
    return artifactPreviewView;
  }
  const previewSession = session.fromPartition('artifact-preview-ephemeral');
  if (!artifactPreviewSessionConfigured) {
    artifactPreviewSessionConfigured = true;
    previewSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
    previewSession.setPermissionCheckHandler(() => false);
    previewSession.webRequest.onBeforeRequest((details, cb) => {
      const u = String(details.url || '');
      const allowed = u.startsWith('data:') || u === 'about:blank' || u.startsWith('devtools:');
      cb({ cancel: !allowed });
    });
  }

  const view = new WebContentsView({
    webPreferences: {
      partition: 'artifact-preview-ephemeral',
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false
    }
  });
  try {
    view.setBackgroundColor('#0c0d10');
  } catch (_) {}
  view.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  view.webContents.on('will-navigate', (event, url) => {
    if (!String(url || '').startsWith('data:') && url !== 'about:blank') {
      event.preventDefault();
    }
  });
  view.webContents.on('will-redirect', (event) => {
    event.preventDefault();
  });

  mainWindow.contentView.addChildView(view);
  view.setVisible(false);
  artifactPreviewView = view;
  return view;
}

function applyArtifactPreviewBounds() {
  if (!artifactPreviewView || artifactPreviewView.webContents.isDestroyed()) return;
  const shouldShow = Boolean(
    artifactPreviewDesiredOpen &&
    artifactPreviewBounds.visible &&
    artifactPreviewBounds.width >= 80 &&
    artifactPreviewBounds.height >= 80
  );
  if (!shouldShow) {
    artifactPreviewView.setVisible(false);
    return;
  }
  try {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.contentView.addChildView(artifactPreviewView);
    }
  } catch (_) {}
  artifactPreviewView.setBounds({
    x: artifactPreviewBounds.x,
    y: artifactPreviewBounds.y,
    width: artifactPreviewBounds.width,
    height: artifactPreviewBounds.height
  });
  artifactPreviewView.setVisible(true);
}

function initUnifiedChatSystem() {
  artifactStore = new ArtifactStore({
    defaultRootDir: path.join(DATA_DIR, 'artifacts'),
    getCustomRootDir: () => (store && store.state && store.state.preferences && store.state.preferences.artifactsDir) || ''
  });

  interruptionManager = new InterruptionWindowManager({
    getMainWindow: () => mainWindow,
    createPopupWindow: ({ title, width, height }) => {
      const popup = new BrowserWindow({
        width,
        height,
        title,
        parent: mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined,
        autoHideMenuBar: true,
        backgroundColor: '#16171a',
        webPreferences: {
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false
        }
      });
      popup.setMenuBarVisibility(false);
      return popup;
    },
    onRestoreView: ({ viewKey, view }) => {
      // Reset desktop bounds for background operation, then apply visible bounds if active
      try {
        view.setBounds({ x: 0, y: 0, width: 1100, height: 780 });
      } catch (_) {}
      if (viewKey === activeViewKey) {
        applyActiveViewBounds();
      }
    },
    onSettled: ({ accountId }) => {
      if (accountId) refreshAccountAuthStatus(accountId);
    },
    onStateChange: (state) => {
      broadcast('knitz:unified-interruption', state);
    }
  });

  const unifiedUsedViewKeys = new Set();

  unifiedController = new UnifiedChatController({
    dataDir: DATA_DIR,
    store,
    artifactStore,
    appVersion: app.getVersion(),
    bridge: {
      sendToView: async ({ requestId, providerId, accountId, prompt, attachments = [], thinkingEnabled = false, startNewChat = false }) => {
        const acct = store.getAccountById(accountId);
        if (!acct) return { ok: false, error: 'Selected account was not found.' };
        const viewKey = `${providerId}::${acct.id}`;
        const wasWarm = viewPool.has(viewKey);
        // Every new Knitz Chat session opens a fresh stateless URL (`disableAiMemory: true`)
        const initialUrl = startNewChat
          ? buildProviderAppUrl(providerId, PROVIDERS[providerId].url, acct, { disableAiMemory: true })
          : null;
        const entry = getOrCreateView(providerId, acct, initialUrl);
        const wc = entry.view.webContents;

        // Keep background view attached & visible offscreen so Chromium hydrates the SPA and
        // lays out ProseMirror/Quill composers at full desktop size without showing on screen.
        if (viewKey !== activeViewKey || !isLayoutReadyForActiveView(layoutMetrics)) {
          parkViewOffscreenForBackground(entry.view);
        }

        const waitForPageHydrated = (expectNavigation, timeoutMs = 15_000) => new Promise((resolve) => {
          if (wc.isDestroyed()) return resolve();
          const curUrl = wc.getURL() || '';
          if (!expectNavigation && /^https?:\/\//i.test(curUrl) && !wc.isLoading()) {
            return resolve();
          }

          let done = false;
          let settleTimer = null;
          let sawNavStart = !expectNavigation;
          const cleanup = () => {
            clearTimeout(hardTimer);
            if (settleTimer) clearTimeout(settleTimer);
            if (!wc.isDestroyed()) {
              wc.removeListener('did-start-loading', onStart);
              wc.removeListener('did-finish-load', onLoad);
              wc.removeListener('did-stop-loading', onLoad);
              wc.removeListener('did-fail-load', onFail);
            }
          };
          const finish = () => {
            if (done) return;
            done = true;
            cleanup();
            resolve();
          };
          const onStart = () => {
            sawNavStart = true;
            if (settleTimer) {
              clearTimeout(settleTimer);
              settleTimer = null;
            }
          };
          const onLoad = () => {
            if (wc.isDestroyed()) return finish();
            const urlNow = wc.getURL() || '';
            if (!/^https?:\/\//i.test(urlNow)) return;
            if (!sawNavStart && expectNavigation) return;
            if (wc.isLoading()) return;
            if (settleTimer) clearTimeout(settleTimer);
            settleTimer = setTimeout(finish, 120);
          };
          const onFail = () => {
            if (!done) setTimeout(finish, 250);
          };

          const hardTimer = setTimeout(finish, timeoutMs);
          wc.on('did-start-loading', onStart);
          wc.on('did-finish-load', onLoad);
          wc.on('did-stop-loading', onLoad);
          wc.on('did-fail-load', onFail);

          if (!expectNavigation && /^https?:\/\//i.test(curUrl) && !wc.isLoading()) {
            onLoad();
          }
        });

        let shouldWaitNav = !wasWarm;
        if (wasWarm && startNewChat && initialUrl && !wc.isDestroyed()) {
          const curUrl = wc.getURL() || '';
          // Always reload a fresh stateless chat if this view already served any turn (even on SPAs like
          // Gemini /app, DeepSeek /, or Qwen / whose pathname stays unchanged during a chat!)
          const previouslyUsed = unifiedUsedViewKeys.has(viewKey);
          const alreadyBlankChat = !previouslyUsed &&
            /^https?:\/\//i.test(curUrl) &&
            !wc.isLoading() &&
            !isConversationPath(providerId, (() => { try { return new URL(curUrl).pathname; } catch (_) { return ''; } })());
          if (!alreadyBlankChat) {
            shouldWaitNav = true;
            wc.loadURL(initialUrl).catch(() => {});
          }
        }
        unifiedUsedViewKeys.add(viewKey);

        if (shouldWaitNav || wc.isLoading() || !/^https?:\/\//i.test(wc.getURL() || '')) {
          await waitForPageHydrated(shouldWaitNav, 15_000);
        }

        if (wc.isDestroyed()) {
          return { ok: false, error: 'Background AI view closed unexpectedly.' };
        }

        return new Promise((resolve) => {
          const timer = setTimeout(() => {
            pendingUnifiedSendAcks.delete(requestId);
            settleBackgroundUnifiedView(viewKey);
            resolve({
              ok: false,
              viewKey,
              partition: acct.partition,
              url: !wc.isDestroyed() ? wc.getURL() : '',
              stage: 'composer',
              missingSelectors: ['composer'],
              error: `${(PROVIDERS[providerId] && PROVIDERS[providerId].name) || providerId} did not respond in the background.`
            });
          }, 11_000);

          pendingUnifiedSendAcks.set(requestId, (ack) => {
            clearTimeout(timer);
            if (!ack || !ack.ok) {
              settleBackgroundUnifiedView(viewKey);
            }
            resolve({
              ...(ack || {}),
              ok: Boolean(ack && ack.ok),
              viewKey,
              partition: acct.partition
            });
          });

          wc.send('ai-view:unified-send', {
            requestId,
            prompt,
            attachments,
            thinkingEnabled: Boolean(thinkingEnabled),
            startNewChat: Boolean(startNewChat),
            timeoutMs: 7_500
          });
        });
      },
      cancelViewRequest: ({ providerId, accountId }) => {
        const key = `${providerId}::${accountId}`;
        const entry = viewPool.get(key);
        if (entry && entry.view && !entry.view.webContents.isDestroyed()) {
          entry.view.webContents.send('ai-view:unified-cancel');
        }
        settleBackgroundUnifiedView(key);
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
      }
    },
    onStateChange: (state) => {
      broadcast('knitz:unified-state', state);
    },
    onDelta: (delta) => {
      broadcast('knitz:unified-delta', delta);
    },
    onArtifactPreview: (payload) => {
      const wantPreview = Boolean(payload && payload.open && payload.mode === 'preview' && payload.status === 'ready' && payload.previewHtml);
      artifactPreviewDesiredOpen = wantPreview;
      if (wantPreview) {
        const previewView = ensureSandboxedArtifactPreviewView();
        if (previewView && !previewView.webContents.isDestroyed()) {
          const b64Html = Buffer.from(String(payload.previewHtml || ''), 'utf8').toString('base64');
          const dataUrl = `data:text/html;charset=utf-8;base64,${b64Html}`;
          previewView.webContents.loadURL(dataUrl).catch(() => {});
        }
      }
      applyArtifactPreviewBounds();
    },
    onDomIssue: (report) => {
      broadcast('knitz:unified-dom-issue', report);
    },
    onInterruption: (info) => {
      if (!interruptionManager || !info || !info.viewKey || !viewPool.has(info.viewKey)) return;
      const entry = viewPool.get(info.viewKey);
      interruptionManager.openForView({
        ...info,
        view: entry.view
      });
    }
  });
}

// No page in this app embeds <webview>; refuse it so a compromised page cannot create one
app.on('web-contents-created', (_event, contents) => {
  contents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });
});

function prewarmNextUnifiedView({ modelMode = null, resetIfUsed = false } = {}) {
  if (IS_TEST_SMOKE || !unifiedController || !store || !mainWindow || mainWindow.isDestroyed()) return;
  if (store.state.preferences.unifiedChatEnabled === false) return;
  if (unifiedController.inFlight) return;
  const targetMode = modelMode || unifiedController.selectedModel || 'knitz-v1';
  const candidates = unifiedController.resolveRouteCandidates(targetMode);
  const route = candidates[0];
  if (!route || !route.account) return;
  const viewKey = route.viewKey;
  const initialUrl = buildProviderAppUrl(route.providerId, PROVIDERS[route.providerId].url, route.account, { disableAiMemory: true });
  const existed = viewPool.has(viewKey);
  const entry = getOrCreateView(route.providerId, route.account, initialUrl);
  if (!entry || !entry.view || entry.view.webContents.isDestroyed()) return;
  if (viewKey !== activeViewKey || !isLayoutReadyForActiveView(layoutMetrics)) {
    parkViewOffscreenForBackground(entry.view);
  }
  if (existed && resetIfUsed && unifiedUsedViewKeys.has(viewKey) && !isViewActiveForUnifiedBackground(viewKey)) {
    unifiedUsedViewKeys.delete(viewKey);
    entry.view.webContents.loadURL(initialUrl).catch(() => {});
  }
}

app.whenReady().then(() => {
  aiPreload = resolvePreloadPath('preload-ai.js', { isPackaged: app.isPackaged });
  applyShellPermissionPolicy(session.defaultSession);
  contextEngine = new ContextEngine(path.join(DATA_DIR, 'context'));
  store = new AccountStore(path.join(DATA_DIR, 'state.json'), contextEngine);
  selectorManifestService = new SelectorManifestService({
    cachePath: path.join(DATA_DIR, 'selector-manifest-cache.json'),
    onOverridesUpdated: (overrides, meta) => {
      console.log(`[selector-manifest] applied v${meta.version} (${meta.source})`);
      broadcastSelectorOverridesToViews(overrides);
    },
    log: (msg) => console.warn(msg)
  });
  selectorManifestService.loadCacheSync();
  initBrowserAuthManager();
  initAgentController();
  initUnifiedChatSystem();
  registerIpcHandlers();
  createMainWindow();

  if (!IS_TEST_SMOKE) {
    const initialUpdateCheck = setTimeout(() => {
      checkForAppUpdates();
    }, 8_000);
    initialUpdateCheck.unref();
    const updateCheckTicker = setInterval(() => {
      checkForAppUpdates();
    }, 6 * 60 * 60 * 1000);
    updateCheckTicker.unref();

    const initialManifestCheck = setTimeout(() => {
      if (selectorManifestService) {
        selectorManifestService.refresh({ reason: 'startup' }).catch(() => {});
      }
    }, 15_000);
    initialManifestCheck.unref();

    const prewarmTimer = setTimeout(() => {
      prewarmNextUnifiedView();
    }, 2_200);
    prewarmTimer.unref();
    const manifestTicker = setInterval(() => {
      if (selectorManifestService) {
        selectorManifestService.refresh({ reason: 'scheduled' }).catch(() => {});
      }
    }, 6 * 60 * 60 * 1000);
    manifestTicker.unref();
  }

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
  recordActiveProjectStateFromViews({ includeAllPoolViews: true });
  if (contextEngine) {
    contextEngine.flushPendingHandoffsOnClose();
  }
  if (agentController && agentController.busy) {
    agentController.stopRun();
  }
  if (agentController) {
    agentController.flushConversations();
  }
  if (browserAuth && browserAuth.isRunning()) {
    browserAuth.finishActiveSignIn({ closeBrowser: true });
  }
  if (interruptionManager) {
    interruptionManager.closeAll();
  }
});

app.on('window-all-closed', () => {
  app.quit();
});
