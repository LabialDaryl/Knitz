'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('knitz', {
  getSnapshot: () => ipcRenderer.invoke('knitz:get-snapshot'),
  getAppUpdateStatus: () => ipcRenderer.invoke('knitz:get-app-update-status'),
  checkAppUpdates: () => ipcRenderer.invoke('knitz:check-app-updates'),
  runAppUpdate: () => ipcRenderer.invoke('knitz:run-app-update'),
  skipAppUpdateVersion: (key) => ipcRenderer.invoke('knitz:skip-app-update', key),
  getPageHealth: () => ipcRenderer.invoke('knitz:get-page-health'),
  selectProvider: (providerId) => ipcRenderer.invoke('knitz:select-provider', providerId),
  selectAccount: (accountId, providerId) => ipcRenderer.invoke('knitz:select-account', { accountId, providerId }),

  switchNextAvailable: (options = {}) => ipcRenderer.invoke('knitz:switch-next-available', options),
  markCooldown: (payload) => ipcRenderer.invoke('knitz:mark-cooldown', payload),
  clearCooldown: (payload) => ipcRenderer.invoke('knitz:clear-cooldown', payload),

  addAccount: (payload) => ipcRenderer.invoke('knitz:add-account', payload),
  addBulkAccounts: (rawText) => ipcRenderer.invoke('knitz:add-bulk-accounts', rawText),
  updateAccount: (accountId, patch) => ipcRenderer.invoke('knitz:update-account', { accountId, patch }),
  removeAccount: (accountId) => ipcRenderer.invoke('knitz:remove-account', accountId),

  listFirefoxProfiles: () => ipcRenderer.invoke('knitz:list-firefox-profiles'),
  useFirefoxProfileForAccount: (payload) => ipcRenderer.invoke('knitz:use-firefox-profile', payload),
  importFirefoxProfilesAsAccounts: (selectedKeys) => ipcRenderer.invoke('knitz:import-firefox-profiles', selectedKeys),

  openGoogleSignIn: (accountId, options = {}) => ipcRenderer.invoke('knitz:open-google-signin', { accountId, ...options }),
  finishBrowserSignIn: () => ipcRenderer.invoke('knitz:finish-browser-signin'),
  getBrowserAuthStatus: () => ipcRenderer.invoke('knitz:get-browser-auth-status'),
  listBrowsers: () => ipcRenderer.invoke('knitz:list-browsers'),
  openLoginPage: (accountId) => ipcRenderer.invoke('knitz:open-login-page', { accountId }),
  newChat: () => ipcRenderer.invoke('knitz:new-chat'),
  startSsoBatchConnect: () => ipcRenderer.invoke('knitz:start-sso-batch'),
  retrySsoBatchStep: () => ipcRenderer.invoke('knitz:retry-sso-batch-step'),
  skipSsoBatchStep: () => ipcRenderer.invoke('knitz:skip-sso-batch-step'),
  stopSsoBatchConnect: () => ipcRenderer.invoke('knitz:stop-sso-batch'),
  getConnectivityState: () => ipcRenderer.invoke('knitz:get-connectivity-state'),
  retryActiveView: () => ipcRenderer.invoke('knitz:retry-active-view'),
  dismissConnectivityError: () => ipcRenderer.invoke('knitz:dismiss-connectivity-error'),
  reportNetworkStatus: (online) => ipcRenderer.send('knitz:network-status-changed', { online: Boolean(online) }),

  updatePreferences: (patch) => ipcRenderer.invoke('knitz:update-preferences', patch),
  updateProviderSettings: (providerId, patch) => ipcRenderer.invoke('knitz:update-provider-settings', { providerId, patch }),

  navigateView: (action) => ipcRenderer.invoke('knitz:navigate-view', action),
  setLayoutMetrics: (metrics) => ipcRenderer.invoke('knitz:set-layout-metrics', metrics),
  windowControl: (action) => ipcRenderer.invoke('knitz:window-control', action),

  createProject: (payload) => ipcRenderer.invoke('knitz:create-project', payload),
  selectProject: (payload) => ipcRenderer.invoke('knitz:select-project', payload),
  startEphemeralSession: (payload) => ipcRenderer.invoke('knitz:start-ephemeral-session', payload),
  updateProject: (projectId, patch) => ipcRenderer.invoke('knitz:update-project', { projectId, patch }),
  deleteProject: (projectId) => ipcRenderer.invoke('knitz:delete-project', projectId),
  saveContextArtifact: (payload) => ipcRenderer.invoke('knitz:save-context-artifact', payload),
  removeContextArtifact: (contextId, artifactKey) => ipcRenderer.invoke('knitz:remove-context-artifact', { contextId, artifactKey }),
  saveContextScript: (payload) => ipcRenderer.invoke('knitz:save-context-script', payload),
  removeContextScript: (contextId, toolCallId) => ipcRenderer.invoke('knitz:remove-context-script', { contextId, toolCallId }),
  uploadContextAsset: (payload) => ipcRenderer.invoke('knitz:upload-context-asset', payload),
  updateContextAssetStatus: (contextId, assetId, purposeStatus) => ipcRenderer.invoke('knitz:update-context-asset-status', { contextId, assetId, purposeStatus }),
  removeContextAsset: (contextId, assetId) => ipcRenderer.invoke('knitz:remove-context-asset', { contextId, assetId }),
  downloadContextItem: (payload) => ipcRenderer.invoke('knitz:download-context-item', payload),
  removeContextTurn: (contextId, turnId) => ipcRenderer.invoke('knitz:remove-context-turn', { contextId, turnId }),
  saveContextHandoffPrompt: (contextId, customText) => ipcRenderer.invoke('knitz:save-context-handoff-prompt', { contextId, customText }),
  sendProjectHandoffNow: (payload = {}) => ipcRenderer.invoke('knitz:send-project-handoff-now', payload),
  previewContextHandoff: (payload = {}) => ipcRenderer.invoke('knitz:preview-context-handoff', payload),
  resumeInterruptedTurn: () => ipcRenderer.invoke('knitz:resume-interrupted-turn'),
  dismissInterruptedTurn: () => ipcRenderer.invoke('knitz:dismiss-interrupted-turn'),
  exportProjectBundle: (contextId) => ipcRenderer.invoke('knitz:export-project-bundle', contextId),

  agentGetState: () => ipcRenderer.invoke('agent:get-state'),
  agentPickDirectory: () => ipcRenderer.invoke('agent:pick-directory'),
  agentPickAttachments: () => ipcRenderer.invoke('agent:pick-attachments'),
  agentQueuePastedImages: (images) => ipcRenderer.invoke('agent:queue-pasted-images', images),
  agentRemoveAttachment: (id) => ipcRenderer.invoke('agent:remove-attachment', id),
  agentSelectDirectory: (dirPath) => ipcRenderer.invoke('agent:select-directory', dirPath),
  agentNewConversation: (dirPath) => ipcRenderer.invoke('agent:new-conversation', dirPath),
  agentSelectConversation: (conversationId, dirPath) => ipcRenderer.invoke('agent:select-conversation', conversationId, dirPath),
  agentRenameConversation: (conversationId, dirPath, title) => ipcRenderer.invoke('agent:rename-conversation', conversationId, dirPath, title),
  agentPinConversation: (conversationId, dirPath, pinned) => ipcRenderer.invoke('agent:pin-conversation', conversationId, dirPath, pinned),
  agentDeleteConversation: (conversationId, dirPath) => ipcRenderer.invoke('agent:delete-conversation', conversationId, dirPath),
  agentCloseDirectory: () => ipcRenderer.invoke('agent:close-directory'),
  agentRemoveRecentDir: (dirPath) => ipcRenderer.invoke('agent:remove-recent-dir', dirPath),
  agentRefreshWorkspace: () => ipcRenderer.invoke('agent:refresh-workspace'),
  agentOpenInExplorer: (targetPath) => ipcRenderer.invoke('agent:open-in-explorer', targetPath),
  agentReadReturnedFile: (relativePath) => ipcRenderer.invoke('agent:read-returned-file', relativePath),
  agentCopyReturnedImage: (relativePath) => ipcRenderer.invoke('agent:copy-returned-image', relativePath),
  agentSaveReturnedFile: (relativePath) => ipcRenderer.invoke('agent:save-returned-file', relativePath),
  agentUpdateConfig: (patch) => ipcRenderer.invoke('agent:update-config', patch),
  mcpList: () => ipcRenderer.invoke('knitz:mcp-list'),
  mcpAdd: (server) => ipcRenderer.invoke('knitz:mcp-add', server),
  mcpGet: (name) => ipcRenderer.invoke('knitz:mcp-get', name),
  mcpUpdate: (original, server) => ipcRenderer.invoke('knitz:mcp-update', original, server),
  mcpRemove: (name) => ipcRenderer.invoke('knitz:mcp-remove', name),
  mcpTest: (name) => ipcRenderer.invoke('knitz:mcp-test', name),
  agentShowTopMenu: (payload) => ipcRenderer.invoke('agent:show-top-menu', payload),
  agentListModels: (override) => ipcRenderer.invoke('agent:list-models', override),
  agentSendPrompt: (text) => ipcRenderer.invoke('agent:send', text),
  agentEditMessage: (payload) => ipcRenderer.invoke('agent:edit-message', payload),
  agentRemoveQueued: (id) => ipcRenderer.invoke('agent:remove-queued', id),
  agentClearQueue: () => ipcRenderer.invoke('agent:clear-queue'),
  agentRespondPlan: (planId, approved) => ipcRenderer.invoke('agent:respond-plan', { planId, approved }),
  agentRespondCommand: (cmdId, approved, options = {}) => ipcRenderer.invoke('agent:respond-command', {
    cmdId,
    approved,
    confirmedHighRisk: Boolean(options && options.confirmedHighRisk)
  }),
  agentApplyDirectDraft: () => ipcRenderer.invoke('agent:apply-direct-draft'),
  agentDismissDirectDraft: () => ipcRenderer.invoke('agent:dismiss-direct-draft'),
  agentDismissActivityCards: () => ipcRenderer.invoke('agent:dismiss-activity-cards'),
  agentStopRun: () => ipcRenderer.invoke('agent:stop'),
  agentGetTxDiff: (txId) => ipcRenderer.invoke('agent:get-tx-diff', txId),
  agentUndoTransaction: (txId) => ipcRenderer.invoke('agent:undo', txId),

  unifiedGetState: () => ipcRenderer.invoke('knitz:unified-get-state'),
  unifiedNewChat: (payload = {}) => ipcRenderer.invoke('knitz:unified-new-chat', payload),
  unifiedSelectChat: (chatId) => ipcRenderer.invoke('knitz:unified-select-chat', chatId),
  unifiedDeleteChat: (chatId) => ipcRenderer.invoke('knitz:unified-delete-chat', chatId),
  unifiedRenameChat: (payload) => ipcRenderer.invoke('knitz:unified-rename-chat', payload),
  unifiedSaveMemory: (payload) => ipcRenderer.invoke('knitz:unified-save-memory', payload),
  unifiedResetMemory: (chatId) => ipcRenderer.invoke('knitz:unified-reset-memory', chatId),
  unifiedSetModel: (modelMode) => ipcRenderer.invoke('knitz:unified-set-model', modelMode),
  unifiedSetThinking: (enabled) => ipcRenderer.invoke('knitz:unified-set-thinking', enabled),
  unifiedSetWebViewFallback: (open) => ipcRenderer.invoke('knitz:unified-set-webview-fallback', open),
  unifiedSendPrompt: (payload) => ipcRenderer.invoke('knitz:unified-send', payload),
  unifiedStopRun: () => ipcRenderer.invoke('knitz:unified-stop'),
  unifiedRetryMessage: (messageId) => ipcRenderer.invoke('knitz:unified-retry-message', messageId),
  unifiedEditUserMessage: (payload) => ipcRenderer.invoke('knitz:unified-edit-user-message', payload),
  unifiedResendUserMessage: (messageId) => ipcRenderer.invoke('knitz:unified-resend-user-message', messageId),
  unifiedDeleteUserMessage: (messageId) => ipcRenderer.invoke('knitz:unified-delete-user-message', messageId),
  unifiedPickAttachments: () => ipcRenderer.invoke('knitz:unified-pick-attachments'),
  unifiedOpenArtifact: (payload) => ipcRenderer.invoke('knitz:unified-open-artifact', payload),
  unifiedSetArtifactMode: (mode) => ipcRenderer.invoke('knitz:unified-set-artifact-mode', mode),
  unifiedCloseArtifact: () => ipcRenderer.invoke('knitz:unified-close-artifact'),
  unifiedSetArtifactBounds: (bounds) => ipcRenderer.invoke('knitz:unified-set-artifact-bounds', bounds),
  unifiedOpenArtifactsFolder: (chatId) => ipcRenderer.invoke('knitz:unified-open-artifacts-folder', chatId),
  unifiedPickArtifactsFolder: () => ipcRenderer.invoke('knitz:unified-pick-artifacts-folder'),
  unifiedOpenHelperWindow: (payload = {}) => ipcRenderer.invoke('knitz:unified-open-helper-window', payload),
  unifiedSubmitDomReport: (url) => ipcRenderer.invoke('knitz:unified-submit-dom-report', url),
  unifiedDismissDomReport: () => ipcRenderer.invoke('knitz:unified-dismiss-dom-report'),
  openSyncedHistoryChat: (payload) => ipcRenderer.invoke('knitz:open-synced-history-chat', payload),
  sendErrorReportEmail: (payload = {}) => ipcRenderer.invoke('knitz:send-error-report-email', payload),

  onSnapshot: (callback) => {
    const listener = (_event, snapshot) => callback(snapshot);
    ipcRenderer.on('knitz:snapshot', listener);
    return () => ipcRenderer.removeListener('knitz:snapshot', listener);
  },
  onAppUpdateStatus: (callback) => {
    const listener = (_event, status) => callback(status);
    ipcRenderer.on('knitz:app-update-status', listener);
    return () => ipcRenderer.removeListener('knitz:app-update-status', listener);
  },
  onToast: (callback) => {
    const listener = (_event, toast) => callback(toast);
    ipcRenderer.on('knitz:toast', listener);
    return () => ipcRenderer.removeListener('knitz:toast', listener);
  },
  onLimitAlert: (callback) => {
    const listener = (_event, alert) => callback(alert);
    ipcRenderer.on('knitz:limit-alert', listener);
    return () => ipcRenderer.removeListener('knitz:limit-alert', listener);
  },
  onAuthChanged: (callback) => {
    const listener = (_event, eventData) => callback(snapshotOrData(eventData));
    function snapshotOrData(d) { return d; }
    ipcRenderer.on('knitz:auth-changed', listener);
    return () => ipcRenderer.removeListener('knitz:auth-changed', listener);
  },
  onWindowState: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('knitz:window-state', listener);
    return () => ipcRenderer.removeListener('knitz:window-state', listener);
  },
  onBrowserAuthState: (callback) => {
    const listener = (_event, status) => callback(status);
    ipcRenderer.on('knitz:browser-auth-state', listener);
    return () => ipcRenderer.removeListener('knitz:browser-auth-state', listener);
  },
  onViewLoading: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('knitz:view-loading', listener);
    return () => ipcRenderer.removeListener('knitz:view-loading', listener);
  },
  onHandoffState: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('knitz:handoff-state', listener);
    return () => ipcRenderer.removeListener('knitz:handoff-state', listener);
  },
  onSsoBatchState: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('knitz:sso-batch-state', listener);
    return () => ipcRenderer.removeListener('knitz:sso-batch-state', listener);
  },
  onPageHealth: (callback) => {
    const listener = (_event, entries) => callback(entries);
    ipcRenderer.on('knitz:page-health', listener);
    return () => ipcRenderer.removeListener('knitz:page-health', listener);
  },
  onConnectivityState: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('knitz:connectivity-state', listener);
    return () => ipcRenderer.removeListener('knitz:connectivity-state', listener);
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
  },
  onUnifiedState: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('knitz:unified-state', listener);
    return () => ipcRenderer.removeListener('knitz:unified-state', listener);
  },
  onUnifiedDelta: (callback) => {
    const listener = (_event, delta) => callback(delta);
    ipcRenderer.on('knitz:unified-delta', listener);
    return () => ipcRenderer.removeListener('knitz:unified-delta', listener);
  },
  onUnifiedDomIssue: (callback) => {
    const listener = (_event, report) => callback(report);
    ipcRenderer.on('knitz:unified-dom-issue', listener);
    return () => ipcRenderer.removeListener('knitz:unified-dom-issue', listener);
  },
  onUnifiedInterruption: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('knitz:unified-interruption', listener);
    return () => ipcRenderer.removeListener('knitz:unified-interruption', listener);
  }
});
