'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('aiHub', {
  getSnapshot: () => ipcRenderer.invoke('hub:get-snapshot'),
  getPageHealth: () => ipcRenderer.invoke('hub:get-page-health'),
  selectProvider: (providerId) => ipcRenderer.invoke('hub:select-provider', providerId),
  selectAccount: (accountId, providerId) => ipcRenderer.invoke('hub:select-account', { accountId, providerId }),

  switchNextAvailable: (options = {}) => ipcRenderer.invoke('hub:switch-next-available', options),
  markCooldown: (payload) => ipcRenderer.invoke('hub:mark-cooldown', payload),
  clearCooldown: (payload) => ipcRenderer.invoke('hub:clear-cooldown', payload),

  addAccount: (payload) => ipcRenderer.invoke('hub:add-account', payload),
  addBulkAccounts: (rawText) => ipcRenderer.invoke('hub:add-bulk-accounts', rawText),
  updateAccount: (accountId, patch) => ipcRenderer.invoke('hub:update-account', { accountId, patch }),
  removeAccount: (accountId) => ipcRenderer.invoke('hub:remove-account', accountId),

  listFirefoxProfiles: () => ipcRenderer.invoke('hub:list-firefox-profiles'),
  useFirefoxProfileForAccount: (payload) => ipcRenderer.invoke('hub:use-firefox-profile', payload),
  importFirefoxProfilesAsAccounts: (selectedKeys) => ipcRenderer.invoke('hub:import-firefox-profiles', selectedKeys),

  openGoogleSignIn: (accountId, options = {}) => ipcRenderer.invoke('hub:open-google-signin', { accountId, ...options }),
  finishBrowserSignIn: () => ipcRenderer.invoke('hub:finish-browser-signin'),
  getBrowserAuthStatus: () => ipcRenderer.invoke('hub:get-browser-auth-status'),
  listBrowsers: () => ipcRenderer.invoke('hub:list-browsers'),
  openLoginPage: (accountId) => ipcRenderer.invoke('hub:open-login-page', { accountId }),
  newChat: () => ipcRenderer.invoke('hub:new-chat'),
  startSsoBatchConnect: () => ipcRenderer.invoke('hub:start-sso-batch'),
  retrySsoBatchStep: () => ipcRenderer.invoke('hub:retry-sso-batch-step'),
  skipSsoBatchStep: () => ipcRenderer.invoke('hub:skip-sso-batch-step'),
  stopSsoBatchConnect: () => ipcRenderer.invoke('hub:stop-sso-batch'),
  getConnectivityState: () => ipcRenderer.invoke('hub:get-connectivity-state'),
  retryActiveView: () => ipcRenderer.invoke('hub:retry-active-view'),
  dismissConnectivityError: () => ipcRenderer.invoke('hub:dismiss-connectivity-error'),
  reportNetworkStatus: (online) => ipcRenderer.send('hub:network-status-changed', { online: Boolean(online) }),

  updatePreferences: (patch) => ipcRenderer.invoke('hub:update-preferences', patch),
  updateProviderSettings: (providerId, patch) => ipcRenderer.invoke('hub:update-provider-settings', { providerId, patch }),

  navigateView: (action) => ipcRenderer.invoke('hub:navigate-view', action),
  setLayoutMetrics: (metrics) => ipcRenderer.invoke('hub:set-layout-metrics', metrics),
  windowControl: (action) => ipcRenderer.invoke('hub:window-control', action),

  createProject: (payload) => ipcRenderer.invoke('hub:create-project', payload),
  selectProject: (payload) => ipcRenderer.invoke('hub:select-project', payload),
  startEphemeralSession: (payload) => ipcRenderer.invoke('hub:start-ephemeral-session', payload),
  updateProject: (projectId, patch) => ipcRenderer.invoke('hub:update-project', { projectId, patch }),
  deleteProject: (projectId) => ipcRenderer.invoke('hub:delete-project', projectId),
  removeContextArtifact: (contextId, artifactKey) => ipcRenderer.invoke('hub:remove-context-artifact', { contextId, artifactKey }),
  previewContextHandoff: (payload = {}) => ipcRenderer.invoke('hub:preview-context-handoff', payload),
  resumeInterruptedTurn: () => ipcRenderer.invoke('hub:resume-interrupted-turn'),
  dismissInterruptedTurn: () => ipcRenderer.invoke('hub:dismiss-interrupted-turn'),
  exportProjectBundle: (contextId) => ipcRenderer.invoke('hub:export-project-bundle', contextId),

  agentGetState: () => ipcRenderer.invoke('agent:get-state'),
  agentPickDirectory: () => ipcRenderer.invoke('agent:pick-directory'),
  agentSelectDirectory: (dirPath) => ipcRenderer.invoke('agent:select-directory', dirPath),
  agentRemoveRecentDir: (dirPath) => ipcRenderer.invoke('agent:remove-recent-dir', dirPath),
  agentRefreshWorkspace: () => ipcRenderer.invoke('agent:refresh-workspace'),
  agentOpenInExplorer: (targetPath) => ipcRenderer.invoke('agent:open-in-explorer', targetPath),
  agentUpdateConfig: (patch) => ipcRenderer.invoke('agent:update-config', patch),
  agentListModels: (override) => ipcRenderer.invoke('agent:list-models', override),
  agentSendPrompt: (text) => ipcRenderer.invoke('agent:send', text),
  agentRespondPlan: (planId, approved) => ipcRenderer.invoke('agent:respond-plan', { planId, approved }),
  agentRespondCommand: (cmdId, approved, options = {}) => ipcRenderer.invoke('agent:respond-command', {
    cmdId,
    approved,
    confirmedHighRisk: Boolean(options && options.confirmedHighRisk)
  }),
  agentApplyDirectDraft: () => ipcRenderer.invoke('agent:apply-direct-draft'),
  agentDismissDirectDraft: () => ipcRenderer.invoke('agent:dismiss-direct-draft'),
  agentDismissActivityCards: () => ipcRenderer.invoke('agent:dismiss-activity-cards'),
  agentFreshChat: () => ipcRenderer.invoke('agent:fresh-chat'),
  agentStopRun: () => ipcRenderer.invoke('agent:stop'),
  agentResetChat: () => ipcRenderer.invoke('agent:reset'),
  agentUndoTransaction: (txId) => ipcRenderer.invoke('agent:undo', txId),

  onSnapshot: (callback) => {
    const listener = (_event, snapshot) => callback(snapshot);
    ipcRenderer.on('hub:snapshot', listener);
    return () => ipcRenderer.removeListener('hub:snapshot', listener);
  },
  onToast: (callback) => {
    const listener = (_event, toast) => callback(toast);
    ipcRenderer.on('hub:toast', listener);
    return () => ipcRenderer.removeListener('hub:toast', listener);
  },
  onLimitAlert: (callback) => {
    const listener = (_event, alert) => callback(alert);
    ipcRenderer.on('hub:limit-alert', listener);
    return () => ipcRenderer.removeListener('hub:limit-alert', listener);
  },
  onAuthChanged: (callback) => {
    const listener = (_event, eventData) => callback(snapshotOrData(eventData));
    function snapshotOrData(d) { return d; }
    ipcRenderer.on('hub:auth-changed', listener);
    return () => ipcRenderer.removeListener('hub:auth-changed', listener);
  },
  onWindowState: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('hub:window-state', listener);
    return () => ipcRenderer.removeListener('hub:window-state', listener);
  },
  onBrowserAuthState: (callback) => {
    const listener = (_event, status) => callback(status);
    ipcRenderer.on('hub:browser-auth-state', listener);
    return () => ipcRenderer.removeListener('hub:browser-auth-state', listener);
  },
  onPromptFirefoxProfile: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('hub:prompt-firefox-profile', listener);
    return () => ipcRenderer.removeListener('hub:prompt-firefox-profile', listener);
  },
  onViewLoading: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('hub:view-loading', listener);
    return () => ipcRenderer.removeListener('hub:view-loading', listener);
  },
  onOpenNewChatModal: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('hub:open-new-chat-modal', listener);
    return () => ipcRenderer.removeListener('hub:open-new-chat-modal', listener);
  },
  onSsoBatchState: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('hub:sso-batch-state', listener);
    return () => ipcRenderer.removeListener('hub:sso-batch-state', listener);
  },
  onPageHealth: (callback) => {
    const listener = (_event, entries) => callback(entries);
    ipcRenderer.on('hub:page-health', listener);
    return () => ipcRenderer.removeListener('hub:page-health', listener);
  },
  onConnectivityState: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('hub:connectivity-state', listener);
    return () => ipcRenderer.removeListener('hub:connectivity-state', listener);
  },
  onAgentState: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('agent:state', listener);
    return () => ipcRenderer.removeListener('agent:state', listener);
  },
  onAgentDelta: (callback) => {
    const listener = (_event, delta) => callback(delta);
    ipcRenderer.on('agent:delta', listener);
    return () => ipcRenderer.removeListener('agent:delta', listener);
  }
});
