'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const { summarizeFolder, findFiles, normalizeWorkspacePath, getDefaultProtectedRoots } = require('./workspace-tools');
const { JournalStore, PlanExecutor, validatePlan } = require('./plan-engine');
const { API_PRESETS, OpenAiCompatibleClient, WebViewChatClient, parseWebAgentResponse } = require('./chat-client');
const { buildWebToolProtocolPrompt } = require('./tool-schemas');
const { AgentSession } = require('./agent-session');
const { assessCommandRisk, CommandAuditLog } = require('./command-safety');
const {
  parseProviderPreferencesFromPrompt,
  selectReadyProvider,
  extractFileOperationsFromReply
} = require('./multi-ai-router');
const {
  HEAVY_THREAD_BYTES,
  prepackWorkspaceContextForPrompt,
  compactToolResultForWeb,
  shouldStopAfterCleanPlan,
  isBridgeRefusalReply
} = require('./token-saver');

class AgentController {
  constructor({
    dataDir,
    safeStorage = null,
    trashItem = null,
    getRoster = null,
    selectProviderAccountForAgent = null,
    sendTurnToWebView = null,
    injectDirectFollowUp = null,
    startFreshActiveChat = null,
    onDirectConfigChanged = null,
    cancelWebViewWatchers = null,
    downloadImageFromPartition = null,
    rotateActiveWebViewOnLimit = null,
    compileContextHandoff = null,
    markContextSynced = null,
    getActiveWebViewLabel = null,
    onStateChange = null,
    onAssistantDelta = null
  }) {
    this.dataDir = dataDir;
    this.configFile = path.join(dataDir, 'agent-config.json');
    this.journalStore = new JournalStore(path.join(dataDir, 'agent-journal'));
    this.planExecutor = new PlanExecutor(this.journalStore, { trashItem });
    this.protectedRoots = getDefaultProtectedRoots([dataDir]);
    this.commandAudit = new CommandAuditLog(path.join(dataDir, 'agent-command-audit.jsonl'));
    this.safeStorage = safeStorage;

    this.getRoster = getRoster || (() => ({}));
    this.selectProviderAccountForAgent = selectProviderAccountForAgent;
    this.sendTurnToWebView = sendTurnToWebView;
    this.injectDirectFollowUp = injectDirectFollowUp;
    this.startFreshActiveChat = startFreshActiveChat;
    this.onDirectConfigChanged = onDirectConfigChanged;
    this.cancelWebViewWatchers = cancelWebViewWatchers;
    this.downloadImageFromPartition = downloadImageFromPartition;
    this.rotateActiveWebViewOnLimit = rotateActiveWebViewOnLimit;
    this.compileContextHandoff = compileContextHandoff;
    this.markContextSynced = markContextSynced;
    this.getActiveWebViewLabel = getActiveWebViewLabel || (() => 'Active Web AI');
    this.onStateChange = onStateChange;
    this.onAssistantDelta = onAssistantDelta;

    this.config = this._loadConfig();
    this.workspaceSummary = null;
    this.session = null;
    this.client = null;
    this.busy = false;
    this.activity = 'Ready';
    this.messages = [];
    this.pendingPlan = null;
    this._pendingPlanResolver = null;
    this.pendingCommand = null;
    this._pendingCommandResolver = null;
    this.detectedDirectDraft = null;
    this.lastImagePreview = null;
    this.lastCommandOutput = null;
    this.outgoingLog = [];
    this.totalBytesSent = 0;
    this._abortController = null;
    this._pendingWebRequests = new Map(); // requestId -> { onStreamText, finish, lastText, viewKey }
    this._seededDirectViews = new Set(); // viewKeys that have already received the direct-chat protocol header
    this._directRoundByView = new Map();
    this._directRefusalRetriedByView = new Set();
    this._threadBytesByView = new Map();
    this._lastActiveViewKey = null;
    this._activeDirectTurnViewKey = null;
    this._directProcessingViewKey = null;
    this._directLastUserPrompt = '';
    this._directProcessing = false;

    if (this.config.workspaceDir && fs.existsSync(this.config.workspaceDir)) {
      this._refreshSummaryOnly();
    } else if (this.config.workspaceDir) {
      this.config.workspaceDir = null;
      this._saveConfig();
    }
  }

  _defaultConfig() {
    return {
      version: 1,
      workspaceDir: null,
      recentDirs: [],
      transport: 'webview', // 'webview' | 'api'
      layoutMode: 'direct', // 'direct' | 'split'
      directAgentEnabled: true,
      tokenSaver: true,
      autoApplySafeEdits: false,
      watchDirectChat: true,
      api: {
        preset: 'groq',
        baseUrl: API_PRESETS.groq.baseUrl,
        model: API_PRESETS.groq.defaultModel,
        encryptedKeyB64: null,
        plainKeyFallback: null
      }
    };
  }

  _loadConfig() {
    const base = this._defaultConfig();
    try {
      if (fs.existsSync(this.configFile)) {
        const raw = JSON.parse(fs.readFileSync(this.configFile, 'utf8'));
        return {
          ...base,
          ...raw,
          recentDirs: Array.isArray(raw.recentDirs) ? raw.recentDirs.filter((d) => typeof d === 'string').slice(0, 8) : [],
          transport: raw.transport === 'api' ? 'api' : 'webview',
          layoutMode: raw.layoutMode === 'split' ? 'split' : 'direct',
          directAgentEnabled: raw.directAgentEnabled !== false,
          tokenSaver: raw.tokenSaver !== false,
          autoApplySafeEdits: Boolean(raw.autoApplySafeEdits),
          watchDirectChat: raw.watchDirectChat !== false,
          api: {
            ...base.api,
            ...(raw.api || {})
          }
        };
      }
    } catch (err) {
      console.warn('Could not read agent-config.json:', err.message);
    }
    return base;
  }

  _saveConfig() {
    try {
      fs.mkdirSync(path.dirname(this.configFile), { recursive: true });
      const tmp = `${this.configFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.config, null, 2), 'utf8');
      fs.renameSync(tmp, this.configFile);
    } catch (err) {
      console.warn('Could not save agent-config.json:', err.message);
    }
  }

  _encryptApiKey(plainKey) {
    const clean = String(plainKey || '').trim();
    if (!clean) return { encryptedKeyB64: null, plainKeyFallback: null };
    try {
      if (this.safeStorage && this.safeStorage.isEncryptionAvailable()) {
        const buf = this.safeStorage.encryptString(clean);
        return { encryptedKeyB64: buf.toString('base64'), plainKeyFallback: null };
      }
    } catch (_) {}
    return { encryptedKeyB64: null, plainKeyFallback: clean };
  }

  _decryptApiKey() {
    const api = this.config.api || {};
    if (api.encryptedKeyB64 && this.safeStorage && this.safeStorage.isEncryptionAvailable()) {
      try {
        return this.safeStorage.decryptString(Buffer.from(api.encryptedKeyB64, 'base64'));
      } catch (_) {}
    }
    return api.plainKeyFallback || '';
  }

  _hasApiKey() {
    const api = this.config.api || {};
    return Boolean(api.encryptedKeyB64 || api.plainKeyFallback);
  }

  _refreshSummaryOnly() {
    if (!this.config.workspaceDir || !fs.existsSync(this.config.workspaceDir)) {
      this.workspaceSummary = null;
      return null;
    }
    const res = summarizeFolder('.', this.config.workspaceDir);
    this.workspaceSummary = res.ok ? res.data : null;
    return this.workspaceSummary;
  }

  _getFileListPreview() {
    if (!this.config.workspaceDir || !fs.existsSync(this.config.workspaceDir)) return [];
    const res = findFiles('.', this.config.workspaceDir, { pattern: '*', maxResults: 40 });
    return res.ok ? (res.data.files || []).map((f) => f.relative_path) : [];
  }

  _emitState() {
    if (this.onStateChange) this.onStateChange(this.getState());
  }

  isDirectAgentArmed() {
    return Boolean(
      this.config.transport === 'webview' &&
      this.config.layoutMode !== 'split' &&
      this.config.directAgentEnabled !== false &&
      this.config.workspaceDir &&
      fs.existsSync(this.config.workspaceDir)
    );
  }

  isViewSeeded(viewKey) {
    return Boolean(viewKey && this._seededDirectViews.has(viewKey));
  }

  markViewSeeded(viewKey) {
    if (!viewKey) return;
    this._seededDirectViews.add(viewKey);
    if (this.onDirectConfigChanged) this.onDirectConfigChanged();
  }

  isHandlingTurnForView(viewKey) {
    if (!viewKey) return false;
    for (const req of this._pendingWebRequests.values()) {
      if (req.viewKey === viewKey) return true;
    }
    if (!this.isDirectAgentArmed()) return false;
    return this._activeDirectTurnViewKey === viewKey || this._directProcessingViewKey === viewKey;
  }

  buildDirectHandoffHeader(userPrompt = '') {
    if (!this.isDirectAgentArmed()) return '';
    this._refreshSummaryOnly();
    const fileList = this._getFileListPreview();
    const useTokenSaver = this.config.tokenSaver !== false;
    const prepacked = useTokenSaver && this.config.workspaceDir
      ? prepackWorkspaceContextForPrompt(this.config.workspaceDir, userPrompt || '', fileList)
      : { promptSection: '' };
    return buildWebToolProtocolPrompt({
      workspaceSummary: this.workspaceSummary,
      roster: this.getRoster(),
      fileList,
      prepackedContext: prepacked.promptSection,
      tokenSaver: useTokenSaver
    });
  }

  clearSeededView(viewKey = null) {
    if (viewKey) {
      this._seededDirectViews.delete(viewKey);
      this._directRoundByView.delete(viewKey);
      this._directRefusalRetriedByView.delete(viewKey);
      this._threadBytesByView.delete(viewKey);
    } else {
      this._seededDirectViews.clear();
      this._directRoundByView.clear();
      this._directRefusalRetriedByView.clear();
      this._threadBytesByView.clear();
    }
    if (this.client && (!viewKey || this.client.seededViewKey === viewKey)) {
      this.client.seededViewKey = null;
    }
    if (this.onDirectConfigChanged) this.onDirectConfigChanged();
    this._emitState();
  }

  _addThreadBytes(viewKey, text) {
    if (!viewKey || !text) return;
    this._lastActiveViewKey = viewKey;
    const prev = this._threadBytesByView.get(viewKey) || 0;
    this._threadBytesByView.set(viewKey, prev + Buffer.byteLength(String(text), 'utf8'));
  }

  _getActiveThreadBytes() {
    let key = this._lastActiveViewKey;
    if (this.selectProviderAccountForAgent) {
      const cur = this.selectProviderAccountForAgent({ getCurrentOnly: true });
      if (cur && cur.providerId && cur.accountId) {
        key = `${cur.providerId}::${cur.accountId}`;
      }
    }
    return key ? (this._threadBytesByView.get(key) || 0) : 0;
  }

  async startFreshChat() {
    if (this.busy) this.stopRun();
    let clearedKey = this._lastActiveViewKey;
    if (this.selectProviderAccountForAgent) {
      const cur = this.selectProviderAccountForAgent({ getCurrentOnly: true });
      if (cur && cur.providerId && cur.accountId) {
        clearedKey = `${cur.providerId}::${cur.accountId}`;
      }
    }
    if (clearedKey) {
      this.clearSeededView(clearedKey);
    } else {
      this.clearSeededView(null);
    }
    if (this.startFreshActiveChat) {
      await this.startFreshActiveChat();
    }
    this.detectedDirectDraft = null;
    this.activity = 'Fresh chat ready';
    this._emitState();
    return { ok: true, state: this.getState() };
  }

  dismissActivityCards() {
    this.lastImagePreview = null;
    this.lastCommandOutput = null;
    this._emitState();
    return this.getState();
  }

  getState() {
    const recentTx = this.journalStore.loadRecent(12).map((tx) => ({
      id: tx.id,
      createdAt: tx.createdAt,
      workspaceRoot: tx.workspaceRoot,
      summary: tx.summary,
      undone: Boolean(tx.undone),
      doneCount: (tx.steps || []).filter((s) => s.status === 'done' || s.status === 'undone').length,
      totalSteps: (tx.steps || []).length
    }));
    const latestUndoableTx = recentTx.find((t) => !t.undone && t.workspaceRoot === this.config.workspaceDir) || null;

    return {
      workspaceDir: this.config.workspaceDir,
      workspaceName: this.config.workspaceDir ? path.basename(this.config.workspaceDir) : null,
      workspaceSummary: this.workspaceSummary,
      recentDirs: this.config.recentDirs.map((dir) => ({
        dir,
        name: path.basename(dir) || dir,
        exists: fs.existsSync(dir)
      })),
      transport: this.config.transport,
      layoutMode: this.config.layoutMode === 'split' ? 'split' : 'direct',
      directAgentEnabled: this.config.directAgentEnabled !== false,
      directAgentArmed: this.isDirectAgentArmed(),
      tokenSaver: this.config.tokenSaver !== false,
      activeThreadBytes: this._getActiveThreadBytes(),
      activeThreadHeavy: this._getActiveThreadBytes() >= HEAVY_THREAD_BYTES,
      autoApplySafeEdits: Boolean(this.config.autoApplySafeEdits),
      watchDirectChat: this.config.watchDirectChat !== false,
      activeWebLabel: this.getActiveWebViewLabel(),
      roster: this.getRoster(),
      api: {
        preset: this.config.api.preset || 'groq',
        baseUrl: this.config.api.baseUrl || '',
        model: this.config.api.model || '',
        hasApiKey: this._hasApiKey()
      },
      presets: API_PRESETS,
      busy: this.busy,
      activity: this.activity,
      messages: this.messages.slice(-70),
      pendingPlan: this.pendingPlan,
      pendingCommand: this.pendingCommand,
      detectedDirectDraft: this.detectedDirectDraft ? {
        id: this.detectedDirectDraft.id,
        providerName: this.detectedDirectDraft.providerName,
        fileCount: this.detectedDirectDraft.operations.length,
        files: this.detectedDirectDraft.operations.map((o) => o.target)
      } : null,
      lastImagePreview: this.lastImagePreview,
      lastCommandOutput: this.lastCommandOutput,
      latestUndoableTx,
      outgoingLog: this.outgoingLog.slice(-20),
      totalBytesSent: this.totalBytesSent,
      recentTransactions: recentTx
    };
  }

  selectDirectory(dirPath) {
    if (!dirPath || typeof dirPath !== 'string') return { ok: false, error: 'Invalid folder path.' };
    const resolved = path.resolve(dirPath);
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
      return { ok: false, error: 'Selected folder does not exist.' };
    }
    if (this.busy) this.stopRun();

    this.config.workspaceDir = resolved;
    const prev = this.config.recentDirs.filter((d) => d.toLowerCase() !== resolved.toLowerCase());
    this.config.recentDirs = [resolved, ...prev].slice(0, 8);
    this._saveConfig();

    this._refreshSummaryOnly();
    this.session = null;
    this.client = null;
    this.messages = [];
    this.pendingPlan = null;
    this.pendingCommand = null;
    this.detectedDirectDraft = null;
    this.lastImagePreview = null;
    this.lastCommandOutput = null;
    this._seededDirectViews.clear();
    this._directRoundByView.clear();
    this._threadBytesByView.clear();
    this.outgoingLog = [];
    this.totalBytesSent = 0;
    this.activity = 'Ready';
    if (this.onDirectConfigChanged) this.onDirectConfigChanged();
    this._emitState();
    return { ok: true, state: this.getState() };
  }

  removeRecentDirectory(dirPath) {
    const target = String(dirPath || '').toLowerCase();
    this.config.recentDirs = this.config.recentDirs.filter((d) => d.toLowerCase() !== target);
    if (this.config.workspaceDir && this.config.workspaceDir.toLowerCase() === target) {
      if (this.busy) this.stopRun();
      this.config.workspaceDir = null;
      this.workspaceSummary = null;
      this.session = null;
      this.client = null;
    }
    this._saveConfig();
    this._emitState();
    return this.getState();
  }

  refreshWorkspace() {
    this._refreshSummaryOnly();
    this._emitState();
    return this.getState();
  }

  updateConfig(patch = {}) {
    if (patch.transport === 'webview' || patch.transport === 'api') {
      if (this.config.transport !== patch.transport) {
        this.config.transport = patch.transport;
        this.session = null;
        this.client = null;
      }
    }
    if (patch.layoutMode === 'direct' || patch.layoutMode === 'split') {
      this.config.layoutMode = patch.layoutMode;
    }
    if (typeof patch.directAgentEnabled === 'boolean') {
      this.config.directAgentEnabled = patch.directAgentEnabled;
      if (!patch.directAgentEnabled && this.busy) {
        this.stopRun();
      }
    }
    if (typeof patch.tokenSaver === 'boolean') {
      this.config.tokenSaver = patch.tokenSaver;
      if (this.session) this.session.tokenSaver = patch.tokenSaver;
    }
    if (typeof patch.autoApplySafeEdits === 'boolean') {
      this.config.autoApplySafeEdits = patch.autoApplySafeEdits;
      if (this.session) this.session.autoApplySafeEdits = patch.autoApplySafeEdits;
    }
    if (typeof patch.watchDirectChat === 'boolean') {
      this.config.watchDirectChat = patch.watchDirectChat;
      if (!patch.watchDirectChat) this.detectedDirectDraft = null;
    }
    if (patch.api && typeof patch.api === 'object') {
      if (typeof patch.api.preset === 'string') this.config.api.preset = patch.api.preset;
      if (typeof patch.api.baseUrl === 'string') this.config.api.baseUrl = patch.api.baseUrl.trim();
      if (typeof patch.api.model === 'string') this.config.api.model = patch.api.model.trim();
      if (typeof patch.api.apiKey === 'string') {
        const enc = this._encryptApiKey(patch.api.apiKey);
        this.config.api.encryptedKeyB64 = enc.encryptedKeyB64;
        this.config.api.plainKeyFallback = enc.plainKeyFallback;
      } else if (patch.api.clearApiKey === true) {
        this.config.api.encryptedKeyB64 = null;
        this.config.api.plainKeyFallback = null;
      }
      this.session = null;
      this.client = null;
    }
    this._saveConfig();
    if (this.onDirectConfigChanged) this.onDirectConfigChanged();
    this._emitState();
    return this.getState();
  }

  async listApiModels(override = {}) {
    const baseUrl = String(override.baseUrl || this.config.api.baseUrl || '').trim();
    const apiKey = typeof override.apiKey === 'string' && override.apiKey.trim()
      ? override.apiKey.trim()
      : this._decryptApiKey();
    const client = new OpenAiCompatibleClient({ baseUrl, apiKey, model: 'probe' });
    const models = await client.listModels();
    return { ok: true, models };
  }

  _buildClient() {
    if (this.config.transport === 'api') {
      const api = this.config.api;
      const presetInfo = API_PRESETS[api.preset];
      const key = this._decryptApiKey();
      if (presetInfo && presetInfo.requiresKey && !key) {
        throw new Error(`Add your ${presetInfo.name} API key in Configure API first (or switch to Active Web AI).`);
      }
      return new OpenAiCompatibleClient({
        baseUrl: api.baseUrl,
        apiKey: key,
        model: api.model,
        label: `${presetInfo ? presetInfo.name : 'API'} · ${api.model}`
      });
    }

    return new WebViewChatClient({
      getContextMeta: (userText = '') => {
        const fileList = this._getFileListPreview();
        const useTokenSaver = this.config.tokenSaver !== false;
        const prepacked = useTokenSaver && this.config.workspaceDir
          ? prepackWorkspaceContextForPrompt(this.config.workspaceDir, userText, fileList)
          : { promptSection: '' };
        return {
          workspaceSummary: this.workspaceSummary,
          roster: this.getRoster(),
          fileList,
          prepackedContext: prepacked.promptSection,
          tokenSaver: useTokenSaver
        };
      },
      getActiveLabel: this.getActiveWebViewLabel,
      rotateOnRateLimit: this.rotateActiveWebViewOnLimit,
      sendPromptToWebView: ({ buildPrompt, attachments = [], onStreamText, onStatus, signal }) =>
        this._dispatchWebViewTurn({ buildPrompt, attachments, onStreamText, onStatus, signal, expectImage: false })
    });
  }

  async _dispatchWebViewTurn({
    providerId = null,
    startNewChat = false,
    buildPrompt,
    attachments = [],
    onStreamText = null,
    onStatus = null,
    expectImage = false,
    signal = null
  }) {
    if (!this.sendTurnToWebView) {
      return { error: 'Active Web AI bridge is not initialized.' };
    }
    if (signal && signal.aborted) {
      throw Object.assign(new Error('Cancelled'), { name: 'AbortError' });
    }

    const requestId = `agreq_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

    return new Promise(async (resolve, reject) => {
      let settled = false;
      let timeoutId = null;

      const finish = (result, isErr = false) => {
        if (settled) return;
        settled = true;
        if (timeoutId) clearTimeout(timeoutId);
        if (signal) signal.removeEventListener('abort', onAbort);
        this._pendingWebRequests.delete(requestId);
        if (isErr) reject(result);
        else resolve(result);
      };

      const onAbort = () => {
        if (this.cancelWebViewWatchers) this.cancelWebViewWatchers();
        finish(Object.assign(new Error('Cancelled'), { name: 'AbortError' }), true);
      };
      if (signal) signal.addEventListener('abort', onAbort, { once: true });

      this._pendingWebRequests.set(requestId, {
        requestId,
        viewKey: null,
        onStreamText,
        finish,
        lastText: ''
      });

      timeoutId = setTimeout(() => {
        if (this.cancelWebViewWatchers) this.cancelWebViewWatchers();
        finish({ error: 'Timed out waiting for the AI page to finish replying. Check the AI tab on the left.' });
      }, expectImage ? 180_000 : 150_000);

      try {
        if (onStatus) onStatus(`Sending to ${providerId ? providerId.toUpperCase() : this.getActiveWebViewLabel()}...`);
        const sent = await this.sendTurnToWebView({
          requestId,
          providerId,
          startNewChat,
          expectImage,
          attachments,
          buildPrompt: (vk) => {
            const p = buildPrompt(vk);
            if (!expectImage && vk) this._addThreadBytes(vk, p);
            return p;
          }
        });
        if (!sent || !sent.ok) {
          finish({ error: (sent && sent.error) || 'Could not send prompt to the AI page. Make sure an account is signed in and ready.' });
          return;
        }
        const entry = this._pendingWebRequests.get(requestId);
        if (entry) {
          entry.viewKey = sent.viewKey;
          entry.partition = sent.partition || null;
          entry.providerId = sent.providerId || providerId;
          entry.accountLabel = sent.accountLabel || '';
        }
        if (onStatus) {
          onStatus(expectImage
            ? `Waiting for ${sent.providerName || 'AI'} to generate image...`
            : `Waiting for ${sent.providerName || this.getActiveWebViewLabel()}...`);
        }
      } catch (err) {
        finish({ error: err.message || 'Failed to communicate with AI page.' });
      }
    });
  }

  handleWebViewAgentProgress({ requestId, text }) {
    const req = requestId && this._pendingWebRequests.get(requestId);
    if (!req) return;
    if (typeof text === 'string' && text.length >= req.lastText.length) {
      req.lastText = text;
      if (req.onStreamText) req.onStreamText(text);
    }
  }

  handleWebViewAgentDone({ requestId, text, images = [], artifacts = [], rateLimited = false, reason = null }) {
    const req = requestId && this._pendingWebRequests.get(requestId);
    if (!req) return;
    if (rateLimited) {
      req.finish({ rateLimited: true, reason: reason || 'Rate limit reached', viewKey: req.viewKey });
      return;
    }
    const finalText = text || req.lastText || '';
    if (req.viewKey) this._addThreadBytes(req.viewKey, finalText);
    req.finish({
      text: finalText,
      images,
      artifacts,
      viewKey: req.viewKey,
      partition: req.partition,
      providerId: req.providerId,
      accountLabel: req.accountLabel
    });
  }

  handleWebViewRateLimit({ viewKey, reason }) {
    let handledPending = false;
    for (const req of this._pendingWebRequests.values()) {
      if (!req.viewKey || !viewKey || req.viewKey === viewKey) {
        handledPending = true;
        req.finish({ rateLimited: true, reason: reason || 'Rate limit reached', viewKey: req.viewKey });
      }
    }
    if (!handledPending && viewKey && this.isDirectAgentArmed() && this._activeDirectTurnViewKey === viewKey && !this._directProcessing) {
      if (this.cancelWebViewWatchers) this.cancelWebViewWatchers();
      const [providerId, accountId] = String(viewKey).split('::');
      this.handleDirectAgentResponse({
        viewKey,
        providerId,
        accountId,
        rateLimited: true,
        reason: reason || 'Rate limit reached'
      }).catch(() => {});
    }
  }

  /**
   * Direct-chat native agent mode: called right when the user sends a prompt directly in
   * Claude, ChatGPT, or Gemini. On the first message of an unseeded chat, wraps the prompt with
   * the local tool protocol & project tree; follow-up turns pass through raw with zero clutter.
   */
  prepareDirectPrompt({ viewKey, userPrompt }) {
    const clean = String(userPrompt || '').trim();
    if (!clean || !this.isDirectAgentArmed()) {
      return { armed: false, needsWrap: false };
    }
    this._refreshSummaryOnly();
    this._directRoundByView.set(viewKey, 0);
    this._directRoundByView.set(viewKey, 0);
    this._directRefusalRetriedByView.delete(viewKey);
    this._activeDirectTurnViewKey = viewKey;
    this._directLastUserPrompt = clean;
    this.detectedDirectDraft = null;
    this.lastCommandOutput = null;

    if (this._seededDirectViews.has(viewKey)) {
      this._addThreadBytes(viewKey, clean);
      this.busy = true;
      this.activity = 'Watching reply...';
      this._emitState();
      return { armed: true, needsWrap: false };
    }

    const fileList = this._getFileListPreview();
    const useTokenSaver = this.config.tokenSaver !== false;
    const prepacked = useTokenSaver && this.config.workspaceDir
      ? prepackWorkspaceContextForPrompt(this.config.workspaceDir, clean, fileList)
      : { attachedFiles: [], promptSection: '' };

    const header = buildWebToolProtocolPrompt({
      workspaceSummary: this.workspaceSummary,
      roster: this.getRoster(),
      fileList,
      prepackedContext: prepacked.promptSection,
      tokenSaver: useTokenSaver
    });
    const combinedPrompt = `${header}\n\n---\nUser request:\n${clean}`;
    this._seededDirectViews.add(viewKey);
    this._addThreadBytes(viewKey, combinedPrompt);
    this.busy = true;
    this.activity = prepacked.attachedFiles.length > 0
      ? `Pre-loaded ${prepacked.attachedFiles.length} file${prepacked.attachedFiles.length === 1 ? '' : 's'} (Token-Saver)...`
      : 'Sending with local tools...';
    if (this.onDirectConfigChanged) this.onDirectConfigChanged();
    this._emitState();
    return {
      armed: true,
      needsWrap: true,
      prepackedCount: prepacked.attachedFiles.length,
      combinedPrompt
    };
  }

  markDirectUserSent({ viewKey, userPrompt }) {
    if (!this.isDirectAgentArmed()) return;
    this._directRoundByView.set(viewKey, 0);
    this._activeDirectTurnViewKey = viewKey;
    if (userPrompt) {
      this._directLastUserPrompt = String(userPrompt).trim();
      this._addThreadBytes(viewKey, userPrompt);
    }
    this.detectedDirectDraft = null;
    this.busy = true;
    this.activity = 'Waiting for AI reply...';
    this._emitState();
  }

  /**
   * Direct-chat native agent mode: executes any ```agent_tool calls emitted by the live
   * Claude / ChatGPT / Gemini chat, then injects compact tool results right back into that chat!
   */
  async handleDirectAgentResponse({
    viewKey,
    providerId,
    accountId,
    providerName = 'AI',
    text = '',
    artifacts = [],
    rateLimited = false,
    reason = null
  }) {
    if (!this.isDirectAgentArmed()) {
      this.busy = false;
      this.activity = 'Ready';
      this._emitState();
      return { handled: false };
    }
    if (this._directProcessing) return { handled: false };

    this._directProcessing = true;
    this._directProcessingViewKey = viewKey || null;
    this._activeDirectTurnViewKey = null;
    this.busy = true;
    this._abortController = new AbortController();
    const signal = this._abortController.signal;

    let keepBusy = false;
    try {
      if (viewKey && text) this._addThreadBytes(viewKey, text);
      if (rateLimited) {
        if (this.rotateActiveWebViewOnLimit && this.injectDirectFollowUp) {
          this.activity = 'Limit reached — rotating to next ready account...';
          this._emitState();
          const rotated = await this.rotateActiveWebViewOnLimit(reason || 'Rate limit reached', {
            failedProviderId: providerId || null,
            failedAccountId: accountId || null
          });
          if (rotated && rotated.switched) {
            this._refreshSummaryOnly();
            const fileList = this._getFileListPreview();
            const useTokenSaver = this.config.tokenSaver !== false;
            const userGoal = this._directLastUserPrompt || 'Continue the task from where the previous account stopped.';
            const prepacked = useTokenSaver && this.config.workspaceDir
              ? prepackWorkspaceContextForPrompt(this.config.workspaceDir, userGoal, fileList)
              : { promptSection: '' };
            const header = buildWebToolProtocolPrompt({
              workspaceSummary: this.workspaceSummary,
              roster: this.getRoster(),
              fileList,
              prepackedContext: prepacked.promptSection,
              tokenSaver: useTokenSaver
            });
            const compiled = this.compileContextHandoff
              ? this.compileContextHandoff({
                  providerId: rotated.providerId,
                  accountId: rotated.accountId,
                  userPrompt: userGoal,
                  resumeInterrupted: true
                })
              : null;
            const bodyPart = compiled && compiled.combinedPrompt
              ? compiled.combinedPrompt
              : `Previous AI hit its message limit mid-task. Continue and finish this request without redoing completed files:\n${userGoal}`;
            const resumePrompt = `${header}\n\n---\n${bodyPart}`;
            const sent = await this.injectDirectFollowUp({
              providerId: rotated.providerId,
              accountId: rotated.accountId,
              prompt: resumePrompt,
              attachments: (compiled && compiled.attachments) || [],
              markSeeded: true,
              badgeLabel: 'AI Hub Agent: continuing on next account'
            });
            if (sent && sent.ok) {
              if (sent.viewKey) {
                this._seededDirectViews.add(sent.viewKey);
                this._activeDirectTurnViewKey = sent.viewKey;
              }
              if (this.markContextSynced && rotated.providerId && rotated.accountId) {
                this.markContextSynced({ providerId: rotated.providerId, accountId: rotated.accountId });
              }
              if (this.onDirectConfigChanged) this.onDirectConfigChanged();
              keepBusy = true;
              this.activity = `Continuing on ${sent.providerName || 'next AI'}...`;
              return { handled: true, rotated: true };
            }
          }
        }
        this.activity = reason || 'Message limit reached';
        return { handled: true, rateLimited: true };
      }

      const parsed = parseWebAgentResponse(text || '');
      const round = this._directRoundByView.get(viewKey) || 0;

      if (parsed.parseError) {
        if (round < 14 && this.injectDirectFollowUp) {
          this._directRoundByView.set(viewKey, round + 1);
          const sent = await this.injectDirectFollowUp({
            viewKey,
            providerId,
            accountId,
            prompt: `[Local Tool Error] Your previous \`\`\`agent_tool JSON block was malformed (${parsed.parseError}). Re-emit ONLY a valid \`\`\`agent_tool JSON block.`,
            badgeLabel: 'AI Hub Agent: retrying malformed tool JSON'
          });
          if (sent && sent.ok) {
            keepBusy = true;
            this.activity = 'Retrying tool JSON...';
            return { handled: true, retried: true };
          }
        }
        this.activity = `Tool JSON error: ${parsed.parseError}`;
        return { handled: true, error: parsed.parseError };
      }

      if (parsed.toolCalls && parsed.toolCalls.length > 0) {
        if (round >= 14) {
          this.activity = 'Tool round limit reached — send a message to continue';
          return { handled: true, limitReached: true };
        }
        this._directRoundByView.set(viewKey, round + 1);
        const session = this._ensureSession();
        const toolResults = [];
        let rejectedKind = null;

        const useTokenSaver = this.config.tokenSaver !== false;
        for (const call of parsed.toolCalls) {
          if (signal.aborted) throw Object.assign(new Error('Cancelled'), { name: 'AbortError' });
          const { resultJson, rejected } = await session._dispatchTool(call, signal);
          const name = call.function?.name || 'tool';
          toolResults.push({
            name,
            resultJson: compactToolResultForWeb(name, resultJson, { tokenSaver: useTokenSaver })
          });
          if (rejected) rejectedKind = typeof rejected === 'string' ? rejected : 'plan';
        }

        if (rejectedKind) {
          this.activity = rejectedKind === 'command' ? 'Command rejected' : 'Plan rejected';
          return { handled: true, rejected: rejectedKind };
        }

        // Token-Saver: if every call was a clean final propose_plan apply, stop right here without wasting an extra AI turn!
        if (shouldStopAfterCleanPlan(parsed.toolCalls, toolResults, { tokenSaver: useTokenSaver })) {
          const totalDone = toolResults.reduce((acc, r) => {
            try { return acc + (Number(JSON.parse(r.resultJson).done_steps) || 0); } catch (_) { return acc; }
          }, 0);
          this.activity = totalDone > 0
            ? `Applied ${totalDone} change${totalDone === 1 ? '' : 's'} · saved 1 turn`
            : 'Applied · saved 1 turn';
          return { handled: true, toolCallsExecuted: toolResults.length, savedTurn: true };
        }

        const compactLines = toolResults.map((r) => `${r.name}: ${r.resultJson}`).join('\n');
        const attachments = session.consumeQueuedAttachments();
        const followUp = attachments.length > 0
          ? `[Local Tool Result]\n${compactLines}\n\nThe requested files (${attachments.map((a) => a.filename).join(', ')}) are attached to this message. Read them and continue.`
          : `[Local Tool Result]\n${compactLines}\n\nContinue with the next \`\`\`agent_tool JSON block if more steps are needed, or reply to the user normally now.`;

        if (this.injectDirectFollowUp) {
          this._addThreadBytes(viewKey, followUp);
          this.activity = attachments.length > 0
            ? `Attaching ${attachments.length} file(s) to ${providerName}...`
            : `Sending tool result to ${providerName}...`;
          this._emitState();
          const sent = await this.injectDirectFollowUp({
            viewKey,
            providerId,
            accountId,
            prompt: followUp,
            attachments,
            badgeLabel: attachments.length > 0
              ? `AI Hub Agent: attaching ${attachments.length} file(s) to ${providerName}`
              : 'AI Hub Agent: returning local tool result'
          });
          if (sent && sent.ok) {
            keepBusy = true;
            this.activity = `Waiting for ${providerName}...`;
            return { handled: true, toolCallsExecuted: toolResults.length };
          }
        }
        this.activity = 'Ready';
        return { handled: true, toolCallsExecuted: toolResults.length };
      }

      // Self-healing retry in Direct Chat mode if the AI mistakenly claims it is in a regular web chat without tools
      if (isBridgeRefusalReply(text || '') && !this._directRefusalRetriedByView.has(viewKey) && this.injectDirectFollowUp) {
        this._directRefusalRetriedByView.add(viewKey);
        const nudge = '[AI Account Hub Desktop Bridge Notice] You ARE connected live inside the AI Account Hub desktop app right now — every ```agent_tool JSON block in your reply executes automatically on the user\'s local folder. Do NOT ask the user to upload files or switch apps; emit the ```agent_tool JSON block now (for .docx/.pdf/.xlsx/.pptx use read_document or attach_files).';
        this._addThreadBytes(viewKey, nudge);
        this.activity = `Re-connecting ${providerName} tool bridge...`;
        this._emitState();
        const sent = await this.injectDirectFollowUp({
          viewKey,
          providerId,
          accountId,
          prompt: nudge,
          badgeLabel: 'AI Hub Agent: confirming live local tool bridge'
        });
        if (sent && sent.ok) {
          this._activeDirectTurnViewKey = sent.viewKey || viewKey;
          keepBusy = true;
          this.activity = `Waiting for ${providerName}...`;
          return { handled: true, refusalRetried: true };
        }
      }

      // No ```agent_tool call — check for plain markdown code blocks as a clean fallback
      const recoveredOps = extractFileOperationsFromReply(text || '', artifacts);
      if (recoveredOps.length > 0) {
        if (this.config.autoApplySafeEdits) {
          const session = this._ensureSession();
          const summary = `Apply ${recoveredOps.length} file${recoveredOps.length === 1 ? '' : 's'} from ${providerName}`;
          await session._handleProposePlan({ summary, operations: recoveredOps }, signal);
          this.activity = `Applied ${recoveredOps.length} file${recoveredOps.length === 1 ? '' : 's'}`;
        } else {
          this.detectedDirectDraft = {
            id: `draft_${crypto.randomBytes(4).toString('hex')}`,
            providerName: providerName || 'AI',
            operations: recoveredOps,
            timestamp: Date.now()
          };
          this.activity = `Detected ${recoveredOps.length} file${recoveredOps.length === 1 ? '' : 's'}`;
        }
        return { handled: true, recoveredFiles: recoveredOps.length };
      }

      this.activity = 'Ready';
      return { handled: true, done: true };
    } catch (err) {
      const isAbort = err && err.name === 'AbortError';
      this.activity = isAbort ? 'Stopped' : `Error: ${err.message || 'Tool failed'}`;
      return { handled: true, error: err.message };
    } finally {
      this._directProcessing = false;
      this._directProcessingViewKey = null;
      this._abortController = null;
      this.busy = keepBusy;
      this._emitState();
    }
  }

  /**
   * Passive fallback: if the user chatted without Direct Agent armed (or a view settled via DOM),
   * detect generated code files so they can be applied in 1 click.
   */
  handleDirectChatAssistantTurn({ providerName, text, artifacts = [] }) {
    if (this.busy || this._directProcessing || !this.config.watchDirectChat || !this.config.workspaceDir) return;
    const ops = extractFileOperationsFromReply(text || '', artifacts);
    if (ops.length === 0) return;
    this.detectedDirectDraft = {
      id: `draft_${crypto.randomBytes(4).toString('hex')}`,
      providerName: providerName || 'AI',
      operations: ops,
      timestamp: Date.now()
    };
    this._emitState();
  }

  async openDirectDraftForApproval() {
    if (!this.detectedDirectDraft || !this.config.workspaceDir) return { ok: false };
    const draft = this.detectedDirectDraft;
    this.detectedDirectDraft = null;
    const validated = validatePlan({
      summary: `Apply ${draft.operations.length} file${draft.operations.length === 1 ? '' : 's'} from ${draft.providerName}`,
      operations: draft.operations
    }, this.config.workspaceDir, { protectedRoots: this.protectedRoots });

    if (!validated.valid) {
      this.messages.push({
        id: `msg_${crypto.randomBytes(4).toString('hex')}`,
        role: 'system',
        text: `Could not stage files from ${draft.providerName}: ${validated.errors.map((e) => e.message).join('; ')}`,
        isError: true,
        timestamp: Date.now()
      });
      this._emitState();
      return { ok: false };
    }

    const approved = await this._requestPlanApproval(validated, null);
    if (approved) {
      const exec = await this.planExecutor.execute(validated);
      this._recordPlanExecution(exec);
      return { ok: true, state: this.getState() };
    }
    return { ok: false, state: this.getState() };
  }

  dismissDirectDraft() {
    this.detectedDirectDraft = null;
    this._emitState();
    return this.getState();
  }

  _requestPlanApproval(validatedPlan, signal) {
    return new Promise((resolve) => {
      const planId = `plan_${crypto.randomBytes(5).toString('hex')}`;
      this.pendingPlan = {
        planId,
        summary: validatedPlan.summary,
        isDestructive: validatedPlan.isDestructive,
        skippedCollisions: validatedPlan.skippedCollisions,
        operations: validatedPlan.operations.map((op) => ({
          index: op.index,
          op: op.op,
          label: op.label,
          relativeTarget: op.relativeTarget,
          relativeDestination: op.relativeDestination || null,
          destructive: Boolean(op.destructive),
          skipped: Boolean(op.skipped),
          diffPreview: op.diffPreview || null
        }))
      };
      const settle = (approved) => {
        this.pendingPlan = null;
        this._pendingPlanResolver = null;
        if (signal) signal.removeEventListener('abort', onAbort);
        this._emitState();
        resolve(Boolean(approved));
      };
      const onAbort = () => settle(false);
      if (signal) {
        if (signal.aborted) {
          settle(false);
          return;
        }
        signal.addEventListener('abort', onAbort, { once: true });
      }
      this._pendingPlanResolver = { planId, settle };
      this._emitState();
    });
  }

  _requestCommandApproval({ command, reason, cwd }, signal) {
    return new Promise((resolve) => {
      const cmdId = `cmd_${crypto.randomBytes(5).toString('hex')}`;
      const risk = assessCommandRisk(command);
      this.pendingCommand = { cmdId, command, reason, cwd, risk };
      const settle = (approved) => {
        this.commandAudit.record({
          event: approved ? 'approved' : 'rejected',
          command,
          reason,
          cwd,
          risk: risk.level,
          riskReasons: risk.reasons
        });
        this.pendingCommand = null;
        this._pendingCommandResolver = null;
        if (signal) signal.removeEventListener('abort', onAbort);
        this._emitState();
        resolve(Boolean(approved));
      };
      const onAbort = () => settle(false);
      if (signal) {
        if (signal.aborted) {
          settle(false);
          return;
        }
        signal.addEventListener('abort', onAbort, { once: true });
      }
      this._pendingCommandResolver = { cmdId, settle, riskLevel: risk.level };
      this._emitState();
    });
  }

  _recordPlanExecution(execution) {
    this._refreshSummaryOnly();
    const tx = execution.transaction;
    const doneCount = tx.steps.filter((s) => s.status === 'done').length;
    this.messages.push({
      id: `msg_${crypto.randomBytes(4).toString('hex')}`,
      role: 'plan_result',
      text: execution.succeeded
        ? `Applied "${tx.summary}" (${doneCount} step${doneCount === 1 ? '' : 's'}).`
        : `Partially applied "${tx.summary}" (${doneCount}/${tx.steps.length} steps).`,
      transactionId: tx.id,
      undone: false,
      timestamp: Date.now()
    });
    this._emitState();
  }

  async _handleGenerateImage({ provider = 'auto', prompt, saveAs, signal }) {
    const norm = normalizeWorkspacePath(saveAs, this.config.workspaceDir, { allowRoot: false, protectedRoots: this.protectedRoots });
    if (!norm.path) return { status: 'error', error: norm.error };

    const roster = this.getRoster();
    const order = provider === 'gpt' ? ['gpt', 'gemini'] : ['gemini', 'gpt'];
    const pick = selectReadyProvider(roster, order);
    if (!pick.providerId) {
      return { status: 'error', error: 'No ready Gemini or ChatGPT account is signed in for image generation.' };
    }

    const prevView = this.selectProviderAccountForAgent ? this.selectProviderAccountForAgent({ getCurrentOnly: true }) : null;
    if (pick.reason) {
      this.messages.push({
        id: `msg_${crypto.randomBytes(4).toString('hex')}`,
        role: 'system',
        text: `Image generation: ${pick.reason}`,
        timestamp: Date.now()
      });
      this._emitState();
    }

    try {
      const imgPrompt = `Generate one high-quality image and nothing else (no watermarks). Description: ${prompt}`;
      const turnRes = await this._dispatchWebViewTurn({
        providerId: pick.providerId,
        startNewChat: true,
        expectImage: true,
        buildPrompt: () => imgPrompt,
        onStatus: (s) => {
          this.activity = s;
          this._emitState();
        },
        signal
      });

      if (turnRes.rateLimited || turnRes.error) {
        return { status: 'error', error: turnRes.reason || turnRes.error || 'Image generation failed.' };
      }

      const firstImg = Array.isArray(turnRes.images) && turnRes.images.length > 0 ? turnRes.images[0] : null;
      if (!firstImg) {
        return {
          status: 'no_image_detected',
          provider: pick.providerId,
          reply_text: (turnRes.text || '').slice(0, 400),
          error: 'No generated image appeared in the response. You can retry with the other image provider or create a clean SVG asset instead.'
        };
      }

      let imgBuf = null;
      let mime = 'image/png';
      if (firstImg.dataUrl && firstImg.dataUrl.startsWith('data:image/')) {
        const m = firstImg.dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);
        if (m) {
          mime = m[1];
          imgBuf = Buffer.from(m[2], 'base64');
        }
      }
      if (!imgBuf && firstImg.src && this.downloadImageFromPartition && turnRes.partition) {
        const dl = await this.downloadImageFromPartition(turnRes.partition, firstImg.src);
        if (dl && dl.buffer) {
          imgBuf = dl.buffer;
          if (dl.mimeType) mime = dl.mimeType;
        }
      }

      if (!imgBuf || imgBuf.length === 0) {
        return { status: 'error', error: 'Image appeared on screen but its bytes could not be exported.' };
      }

      fs.mkdirSync(path.dirname(norm.path), { recursive: true });
      fs.writeFileSync(norm.path, imgBuf);
      this._refreshSummaryOnly();

      const previewDataUrl = `data:${mime};base64,${imgBuf.toString('base64')}`;
      this.lastImagePreview = {
        relativePath: norm.relativePath,
        text: `Saved image from ${pick.providerId.toUpperCase()} -> ${norm.relativePath} (${firstImg.width}x${firstImg.height})`,
        dataUrl: imgBuf.length <= 2 * 1024 * 1024 ? previewDataUrl : null,
        timestamp: Date.now()
      };
      this.messages.push({
        id: `msg_${crypto.randomBytes(4).toString('hex')}`,
        role: 'image_result',
        text: this.lastImagePreview.text,
        relativePath: norm.relativePath,
        dataUrl: this.lastImagePreview.dataUrl,
        timestamp: Date.now()
      });
      this._emitState();

      return {
        status: 'saved',
        provider: pick.providerId,
        account: turnRes.accountLabel || '',
        relative_path: norm.relativePath,
        width: firstImg.width,
        height: firstImg.height,
        bytes: imgBuf.length
      };
    } finally {
      if (prevView && prevView.providerId && prevView.accountId && this.selectProviderAccountForAgent) {
        this.selectProviderAccountForAgent({
          providerId: prevView.providerId,
          accountId: prevView.accountId,
          startNewChat: false
        });
      }
    }
  }

  async _handleAskProvider({ provider, prompt, newChat = true, signal }) {
    const roster = this.getRoster();
    const pick = selectReadyProvider(roster, [provider, 'claude', 'gpt', 'gemini']);
    if (!pick.providerId) {
      return { status: 'error', error: 'No ready AI accounts available for delegation.' };
    }
    const prevView = this.selectProviderAccountForAgent ? this.selectProviderAccountForAgent({ getCurrentOnly: true }) : null;
    try {
      const res = await this._dispatchWebViewTurn({
        providerId: pick.providerId,
        startNewChat: Boolean(newChat),
        expectImage: false,
        buildPrompt: () => prompt,
        onStatus: (s) => {
          this.activity = s;
          this._emitState();
        },
        signal
      });
      if (res.rateLimited || res.error) {
        return { status: 'error', provider: pick.providerId, error: res.reason || res.error };
      }
      this.messages.push({
        id: `msg_${crypto.randomBytes(4).toString('hex')}`,
        role: 'system',
        text: `Delegated sub-task to ${pick.providerId.toUpperCase()}${res.accountLabel ? ` (${res.accountLabel})` : ''} (${(res.text || '').length} chars).`,
        timestamp: Date.now()
      });
      this._emitState();
      return {
        status: 'ok',
        provider: pick.providerId,
        fell_back_from: pick.fellBackFrom,
        account: res.accountLabel || '',
        text: (res.text || '').slice(0, 12_000)
      };
    } finally {
      if (prevView && prevView.providerId && prevView.accountId && this.selectProviderAccountForAgent) {
        this.selectProviderAccountForAgent({
          providerId: prevView.providerId,
          accountId: prevView.accountId,
          startNewChat: false
        });
      }
    }
  }

  _ensureSession() {
    if (this.session && this.session.workspaceRoot === this.config.workspaceDir) {
      this.session.autoApplySafeEdits = Boolean(this.config.autoApplySafeEdits);
      this.session.tokenSaver = this.config.tokenSaver !== false;
      return this.session;
    }
    this.client = this._buildClient();
    const host = {
      onActivity: (text) => {
        this.activity = text;
        this._emitState();
      },
      onOutgoing: (report) => {
        this.outgoingLog.push({ ...report, timestamp: Date.now() });
        if (this.outgoingLog.length > 30) this.outgoingLog = this.outgoingLog.slice(-30);
        const added = (report.items || []).reduce((sum, it) => sum + (Number(it.bytes) || 0), 0);
        this.totalBytesSent += added;
        this._emitState();
      },
      onAssistantDelta: (delta) => {
        if (this.onAssistantDelta) this.onAssistantDelta(delta);
      },
      reviewPlan: (validatedPlan, signal) => this._requestPlanApproval(validatedPlan, signal),
      onPlanExecuted: (execution) => this._recordPlanExecution(execution),
      reviewCommand: (cmdSpec, signal) => this._requestCommandApproval(cmdSpec, signal),
      onCommandExecuted: ({ command, exit_code, stdout, stderr, timed_out }) => {
        this.commandAudit.record({
          event: 'executed',
          command,
          cwd: this.config.workspaceDir,
          exitCode: exit_code,
          timedOut: Boolean(timed_out)
        });
        const entry = {
          id: `msg_${crypto.randomBytes(4).toString('hex')}`,
          role: 'command_result',
          command,
          exitCode: exit_code,
          timedOut: Boolean(timed_out),
          output: [stdout, stderr].filter(Boolean).join('\n').slice(0, 2500),
          timestamp: Date.now()
        };
        this.lastCommandOutput = entry;
        this.messages.push(entry);
        this._emitState();
      },
      generateImage: (opts) => this._handleGenerateImage(opts),
      askProvider: (opts) => this._handleAskProvider(opts)
    };

    this.session = new AgentSession({
      client: this.client,
      workspaceRoot: this.config.workspaceDir,
      planExecutor: this.planExecutor,
      host,
      protectedRoots: this.protectedRoots,
      autoApplySafeEdits: Boolean(this.config.autoApplySafeEdits),
      tokenSaver: this.config.tokenSaver !== false
    });
    return this.session;
  }

  async sendPrompt(userText) {
    const clean = String(userText || '').trim();
    if (!clean) return { ok: false, error: 'Type a message first.' };
    if (!this.config.workspaceDir || !fs.existsSync(this.config.workspaceDir)) {
      return { ok: false, error: 'Pick a project folder first.' };
    }
    if (this.busy) {
      return { ok: false, error: 'Agent is already running. Click Stop first.' };
    }

    this._refreshSummaryOnly();
    this.detectedDirectDraft = null;
    this.messages.push({
      id: `msg_${crypto.randomBytes(4).toString('hex')}`,
      role: 'user',
      text: clean,
      timestamp: Date.now()
    });

    // Smart Multi-AI Lead Router for Web AI mode: pick a ready account matching user preference (auto-fallback if Claude is resting!)
    if (this.config.transport === 'webview' && this.selectProviderAccountForAgent) {
      const roster = this.getRoster();
      const prefs = parseProviderPreferencesFromPrompt(clean);
      const current = this.selectProviderAccountForAgent({ getCurrentOnly: true });
      const activePid = current ? current.providerId : null;
      const desiredOrder = prefs.explicitCoding ? prefs.codingOrder : (activePid ? [activePid, ...prefs.codingOrder] : prefs.codingOrder);
      const pick = selectReadyProvider(roster, desiredOrder, { activeProvider: activePid });

      if (!pick.providerId) {
        const err = pick.reason;
        this.messages.push({
          id: `msg_${crypto.randomBytes(4).toString('hex')}`,
          role: 'system',
          text: err,
          isError: true,
          timestamp: Date.now()
        });
        this._emitState();
        return { ok: false, error: err, state: this.getState() };
      }

      if (pick.reason) {
        this.messages.push({
          id: `msg_${crypto.randomBytes(4).toString('hex')}`,
          role: 'system',
          text: pick.reason,
          timestamp: Date.now()
        });
      }

      const switched = this.selectProviderAccountForAgent({
        providerId: pick.providerId,
        ensureReady: true,
        startNewChat: false
      });
      if (switched && switched.switched && this.client && this.client.seededViewKey) {
        this.client.seededViewKey = null;
      }
    }

    this.busy = true;
    this.activity = 'Starting...';
    this._abortController = new AbortController();
    this._emitState();

    let outcome = null;
    try {
      const session = this._ensureSession();
      const res = await session.send(clean, {
        workspaceSummary: this.workspaceSummary,
        roster: this.getRoster(),
        fileList: this._getFileListPreview(),
        signal: this._abortController.signal
      });
      this.messages.push({
        id: `msg_${crypto.randomBytes(4).toString('hex')}`,
        role: 'assistant',
        text: res.replyText || '(Completed)',
        toolCallsMade: res.toolCallsMade || 0,
        usage: res.usage || null,
        timestamp: Date.now()
      });
      outcome = { ok: true };
    } catch (err) {
      const isAbort = err && err.name === 'AbortError';
      this.messages.push({
        id: `msg_${crypto.randomBytes(4).toString('hex')}`,
        role: 'system',
        text: isAbort ? 'Stopped.' : `Error: ${err.message || 'Request failed'}`,
        isError: !isAbort,
        timestamp: Date.now()
      });
      outcome = { ok: false, error: err.message };
    } finally {
      this.busy = false;
      this._abortController = null;
      if (this.activity === 'Starting...' || this.activity.endsWith('...')) {
        this.activity = 'Ready';
      }
      this._emitState();
    }
    return { ...outcome, state: this.getState() };
  }

  respondToPlan(planId, approved) {
    if (!this._pendingPlanResolver || this._pendingPlanResolver.planId !== planId) {
      return { ok: false };
    }
    this._pendingPlanResolver.settle(Boolean(approved));
    return { ok: true };
  }

  respondToCommand(cmdId, approved, { confirmedHighRisk = false } = {}) {
    if (!this._pendingCommandResolver || this._pendingCommandResolver.cmdId !== cmdId) {
      return { ok: false };
    }
    // A flagged command needs a second, explicit confirmation from the UI before it can run
    if (approved && this._pendingCommandResolver.riskLevel === 'high' && confirmedHighRisk !== true) {
      return { ok: false, needsHighRiskConfirmation: true };
    }
    this._pendingCommandResolver.settle(Boolean(approved));
    return { ok: true };
  }

  stopRun() {
    if (this._pendingPlanResolver) this._pendingPlanResolver.settle(false);
    if (this._pendingCommandResolver) this._pendingCommandResolver.settle(false);
    if (this._abortController) this._abortController.abort();
    if (this.cancelWebViewWatchers) this.cancelWebViewWatchers();
    for (const req of [...this._pendingWebRequests.values()]) {
      req.finish(Object.assign(new Error('Cancelled'), { name: 'AbortError' }), true);
    }
    this.busy = false;
    this.activity = 'Stopped';
    this._emitState();
    return this.getState();
  }

  resetChat() {
    if (this.busy) this.stopRun();
    this.session = null;
    this.client = null;
    this.messages = [];
    this.pendingPlan = null;
    this.pendingCommand = null;
    this.detectedDirectDraft = null;
    this.outgoingLog = [];
    this.totalBytesSent = 0;
    this.activity = 'Ready';
    this._emitState();
    return this.getState();
  }

  undoTransaction(txId) {
    const res = this.planExecutor.undo(txId);
    if (res.ok) {
      this._refreshSummaryOnly();
      for (const m of this.messages) {
        if (m.transactionId === txId) m.undone = true;
      }
      this.messages.push({
        id: `msg_${crypto.randomBytes(4).toString('hex')}`,
        role: 'system',
        text: `Undid "${res.transaction.summary}" (${res.undoneSteps} step${res.undoneSteps === 1 ? '' : 's'} restored${res.warnings.length ? `; ${res.warnings.join('; ')}` : ''}).`,
        timestamp: Date.now()
      });
      this._emitState();
    }
    return { ...res, state: this.getState() };
  }
}

module.exports = {
  AgentController
};
