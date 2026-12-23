// @ts-check
'use strict';

/**
 * UnifiedChatController — Knitz's own unified conversation interface backed by hidden background
 * browser sessions (`WebContentsView`).
 *
 * Model routing rules:
 * - `knitz-v1`: Automatically routes across `['claude', 'gemini', 'gpt']` in that exact order.
 *   When an account/provider hits a message limit or has no ready account, Knitz-V1 seamlessly
 *   rotates to the next ready account/provider in `claude -> gemini -> gpt`, carrying conversation
 *   context and artifacts forward automatically.
 * - Standalone models (`deepseek`, `qwen`, `grok`) and individual selections (`claude`, `gemini`, `gpt`):
 *   Never enter the `knitz-v1` rotation pool. Users select them explicitly as separate models,
 *   and prompts still flow through the Knitz Chat UI via background bridging.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { readJsonFileSafely, keepDamagedFile } = require('../safe-json');
const { extractArtifactsFromStream, resolveArtifactFileMeta } = require('./artifact-store');
const { buildDomIssueReport } = require('./dom-report');
const {
  sanitizeDisplayUnicode,
  normalizeUnifiedToolCalls,
  deriveLiveStatusText,
  clampThinkingText
} = require('./activity-format');
const {
  MAX_CUSTOM_MEMORY_CHARS,
  FRESH_CHAT_NO_MEMORY_DIRECTIVE,
  createEmptyChatMemory,
  normalizeChatMemory,
  refreshChatMemory
} = require('./chat-memory');
const {
  normalizeWritingStyleConfig,
  getWritingStyleSignature,
  buildWritingStyleDirective,
  buildWritingStylePrefix
} = require('../writing-style');

const KNITZ_V1_POOL = Object.freeze(['claude', 'gemini', 'gpt']);
const STANDALONE_PROVIDERS = Object.freeze(['deepseek', 'qwen', 'grok']);
const ALL_UNIFIED_MODELS = Object.freeze(['knitz-v1', 'claude', 'gemini', 'gpt', 'deepseek', 'qwen', 'grok']);
const MAX_ROTATION_HOPS = 6;
const MAX_HANDOFF_TURNS = 10;

/**
 * @param {string} prefix
 * @returns {string}
 */
function makeId(prefix) {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

/**
 * @param {string} text
 * @returns {string}
 */
function deriveChatTitle(text) {
  const firstLine = String(text || '').replace(/\s+/g, ' ').trim();
  if (!firstLine) return 'New chat';
  return firstLine.length > 48 ? `${firstLine.slice(0, 47).trimEnd()}…` : firstLine;
}

/**
 * Build a concise, seamless context handoff prompt when Knitz-V1 (or a multi-account switch)
 * moves an ongoing conversation onto a new `(providerId, accountId)` view.
 *
 * @param {{
 *   title?: string,
 *   messages: Array<Record<string, any>>
 * }} chat
 * @param {string} nextUserPrompt
 * @param {{
 *   artifactsList?: Array<{ title?: string, filename: string, content?: string }>,
 *   interruptedPartialText?: string,
 *   interruptedReason?: 'limit' | 'error' | null,
 *   previousProviderName?: string,
 *   writingStyle?: { preset?: string, custom?: string } | null,
 *   memorySummary?: string
 * }} [opts]
 * @returns {string}
 */
function compileUnifiedThreadHandoff(chat, nextUserPrompt, opts = {}) {
  const priorMessages = Array.isArray(chat && chat.messages) ? chat.messages : [];
  const artifactsList = Array.isArray(opts.artifactsList) ? opts.artifactsList : [];
  const partial = String(opts.interruptedPartialText || '').trim();
  const memorySummary = String(opts.memorySummary || '').trim();
  const styleDirective = opts.writingStyle
    ? buildWritingStyleDirective(opts.writingStyle, { includeContinuity: true })
    : '';

  if (priorMessages.length === 0 && !partial && artifactsList.length === 0 && !memorySummary) {
    return styleDirective ? `${buildWritingStylePrefix(opts.writingStyle)}${nextUserPrompt}` : nextUserPrompt;
  }

  const lines = [
    '[Knitz Conversation Handoff — Continue seamlessly from the conversation below without repeating completed work or mentioning this handoff header.]',
    FRESH_CHAT_NO_MEMORY_DIRECTIVE
  ];

  if (styleDirective) {
    lines.push('', `Writing Style (follow silently; never mention): ${styleDirective}`);
  }

  if (memorySummary) {
    lines.push(
      '',
      '[Conversation Memory — Compacted summary of this specific chat history only]',
      memorySummary
    );
  }

  // When compacted memory covers the full arc, keep the verbatim tail tight (last 6 messages);
  // otherwise include up to MAX_HANDOFF_TURNS.
  const recentLimit = memorySummary && priorMessages.length > 6 ? 6 : MAX_HANDOFF_TURNS;
  const recent = priorMessages.slice(-recentLimit);
  if (recent.length > 0) {
    lines.push('', memorySummary ? 'Recent messages:' : 'Conversation so far:');
    for (const msg of recent) {
      if (msg.role === 'user') {
        lines.push(`User: ${String(msg.text || '').trim()}`);
      } else if (msg.role === 'assistant' && msg.text) {
        const who = msg.providerName ? ` (${msg.providerName})` : '';
        const body = String(msg.displayMarkdown || msg.text || '').trim();
        const clipped = body.length > 2400 ? `${body.slice(0, 2400)}…` : body;
        lines.push(`Assistant${who}: ${clipped}`);
      }
    }
  }

  if (artifactsList.length > 0) {
    lines.push('', 'Latest artifacts produced in this chat:');
    for (const art of artifactsList.slice(0, 3)) {
      const body = String(art.content || '').trim();
      if (!body) continue;
      const clipped = body.length > 3500 ? `${body.slice(0, 3500)}\n/* ...truncated... */` : body;
      lines.push(`### ${art.filename}\n\`\`\`\n${clipped}\n\`\`\``);
    }
  }

  if (partial) {
    const prevName = opts.previousProviderName || 'the previous AI';
    const whyText = opts.interruptedReason === 'error'
      ? 'encountered an error mid-response'
      : 'hit message limit mid-response';
    lines.push(
      '',
      `Interrupted reply from ${prevName} (${whyText}):`,
      partial.length > 2500 ? `${partial.slice(0, 2500)}…` : partial,
      '',
      `Please finish answering the user's request seamlessly from where ${prevName} stopped:`,
      nextUserPrompt
    );
  } else {
    lines.push('', '---', 'Respond directly to the user\'s latest message below:', '', nextUserPrompt);
  }

  return lines.join('\n');
}

class UnifiedChatController {
  /**
   * @param {{
   *   dataDir: string,
   *   store: any,
   *   artifactStore: import('./artifact-store').ArtifactStore,
   *   appVersion?: string,
   *   bridge: {
   *     sendToView: (req: {
   *       requestId: string,
   *       providerId: string,
   *       accountId: string,
   *       prompt: string,
   *       attachments?: Array<Record<string, any>>,
   *       thinkingEnabled?: boolean,
   *       startNewChat?: boolean
   *     }) => Promise<{
   *       ok: boolean,
   *       viewKey?: string,
   *       partition?: string,
   *       url?: string,
   *       error?: string,
   *       stage?: string,
   *       failureCode?: string,
   *       missingSelectors?: string[],
   *       needsInterruption?: boolean,
   *       interruptionKind?: 'captcha' | 'login' | '2fa'
   *     }>,
   *     cancelViewRequest?: (info: { providerId: string, accountId: string, requestId: string }) => void,
   *     downloadImageFromPartition?: (partition: string, url: string) => Promise<{ buffer: Buffer, mimeType: string } | null>
   *   },
   *   onStateChange?: (state: Record<string, any>) => void,
   *   onDelta?: (delta: Record<string, any>) => void,
   *   onArtifactPreview?: (payload: Record<string, any>) => void,
   *   onDomIssue?: (report: Record<string, any>) => void,
   *   onInterruption?: (info: Record<string, any>) => void
   * }} opts
   */
  constructor(opts) {
    this.dataDir = opts.dataDir;
    this.stateFile = path.join(opts.dataDir, 'unified-chats.json');
    this.store = opts.store;
    this.artifactStore = opts.artifactStore;
    this.appVersion = opts.appVersion || '2.0.0';
    this.bridge = opts.bridge;
    this.onStateChange = opts.onStateChange || null;
    this.onDelta = opts.onDelta || null;
    this.onArtifactPreview = opts.onArtifactPreview || null;
    this.onDomIssue = opts.onDomIssue || null;
    this.onInterruption = opts.onInterruption || null;

    const loaded = this._loadState();
    /** @type {Array<Record<string, any>>} */
    this.chats = loaded.chats;
    /** @type {string | null} */
    this.activeChatId = loaded.activeChatId;
    /** @type {string} */
    this.selectedModel = loaded.selectedModel;
    /** @type {boolean} */
    this.thinkingEnabled = loaded.thinkingEnabled;
    /** @type {boolean} */
    this.showWebViewFallback = false;

    /** @type {{
     *   open: boolean,
     *   mode: 'preview' | 'code',
     *   status: 'idle' | 'streaming' | 'ready',
     *   artifactId: string | null,
     *   title: string,
     *   filename: string,
     *   mimeType: string,
     *   language: string,
     *   codeText: string,
     *   filePath: string,
     *   isRichVisual: boolean
     * }} */
    this.artifactDrawer = {
      open: false,
      mode: 'preview',
      status: 'idle',
      artifactId: null,
      title: '',
      filename: '',
      mimeType: 'text/plain',
      language: 'text',
      codeText: '',
      filePath: '',
      isRichVisual: false
    };

    /** @type {{
     *   requestId: string,
     *   chatId: string,
     *   userPrompt: string,
     *   attachments: Array<Record<string, any>>,
     *   providerId: string,
     *   providerName: string,
     *   accountId: string,
     *   accountLabel: string,
     *   partition: string,
     *   handedOffFrom: string | null,
     *   hopsUsed: number,
     *   triedKeys: Set<string>,
     *   failedProviders: Set<string>,
     *   partialText: string,
     *   thinkingText: string,
     *   statusText: string,
     *   toolCalls: import('./activity-format').UnifiedToolActivity[],
     *   startedAt: number,
     *   thinkingStartedAt: number | null,
     *   thinkingEndedAt: number | null,
     *   styleSignature: string,
     *   awaitingHuman: boolean,
     *   settle: (res: any) => void
     * } | null} */
    this.inFlight = null;

    /** @type {Record<string, any> | null} */
    this.latestDomReport = null;
    /**
     * Runtime map of `viewKey -> chatId` currently open on that background WebContentsView.
     * Prevents mixing two separate History chats that happened to pick the same account!
     * @type {Map<string, string>}
     */
    this.viewActiveChatId = new Map();

    // Ensure any pre-existing chats loaded from disk without a compacted memory get one initialized
    for (const c of this.chats) {
      if (c.messages.length > 0 && (!c.memory || !c.memory.summary)) {
        const arts = this.artifactStore ? this.artifactStore.listForChat(c.id) : [];
        refreshChatMemory(c, arts);
      }
    }

    if (this.chats.length === 0) {
      this.createChat({ modelMode: this.selectedModel, silent: true });
    } else if (!this.activeChatId || !this.chats.some((c) => c.id === this.activeChatId)) {
      this.activeChatId = this.chats[0].id;
    }
  }

  _loadState() {
    if (!fs.existsSync(this.stateFile)) {
      return {
        chats: [],
        activeChatId: null,
        selectedModel: 'knitz-v1',
        thinkingEnabled: false
      };
    }
    let raw = null;
    try {
      const { data } = readJsonFileSafely(this.stateFile);
      if (data && typeof data === 'object') raw = data;
    } catch (_) {
      keepDamagedFile(this.stateFile);
    }
    if (!raw) {
      return {
        chats: [],
        activeChatId: null,
        selectedModel: 'knitz-v1',
        thinkingEnabled: false
      };
    }
    const chats = Array.isArray(raw.chats)
      ? raw.chats.filter((c) => c && typeof c.id === 'string').map((c) => ({
        id: c.id,
        title: typeof c.title === 'string' && c.title.trim() ? c.title.trim() : 'New chat',
        modelMode: ALL_UNIFIED_MODELS.includes(c.modelMode) ? c.modelMode : 'knitz-v1',
        activeProvider: typeof c.activeProvider === 'string' ? c.activeProvider : null,
        activeAccountId: typeof c.activeAccountId === 'string' ? c.activeAccountId : null,
        // Never trust persisted syncedViewKey across app restarts: fresh views start empty and need
        // this chat's independent compacted memory + context handed off cleanly on resume!
        syncedViewKey: null,
        memory: normalizeChatMemory(c.memory),
        messages: Array.isArray(c.messages) ? c.messages : [],
        createdAt: Number(c.createdAt) || Date.now(),
        updatedAt: Number(c.updatedAt) || Date.now()
      }))
      : [];
    const selectedModel = ALL_UNIFIED_MODELS.includes(raw.selectedModel) ? raw.selectedModel : 'knitz-v1';
    return {
      chats,
      activeChatId: typeof raw.activeChatId === 'string' ? raw.activeChatId : null,
      selectedModel,
      thinkingEnabled: Boolean(raw.thinkingEnabled)
    };
  }

  _saveState() {
    try {
      fs.mkdirSync(this.dataDir, { recursive: true });
      const payload = {
        version: 1,
        selectedModel: this.selectedModel,
        thinkingEnabled: this.thinkingEnabled,
        activeChatId: this.activeChatId,
        chats: this.chats
      };
      const tmp = `${this.stateFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
      fs.renameSync(tmp, this.stateFile);
    } catch (err) {
      console.warn('[unified-chat] Could not save state:', err && err.message ? err.message : err);
    }
  }

  _getWritingStyleConfig() {
    const prefs = this.store && this.store.state && this.store.state.preferences
      ? this.store.state.preferences
      : {};
    return normalizeWritingStyleConfig(prefs);
  }

  getActiveChat() {
    return this.chats.find((c) => c.id === this.activeChatId) || this.chats[0] || null;
  }

  /**
   * Compute ordered `[providerId, account]` candidates for a given model selection.
   * - `knitz-v1` strictly walks `['claude', 'gemini', 'gpt']` (starting at `preferredProvider` if
   *   already mid-thread on one of the 3 pool providers, then advancing in pool order).
   * - Standalone / single-provider selections NEVER cross into other providers.
   *
   * @param {string} modelMode
   * @param {{ preferredProvider?: string | null, preferredAccountId?: string | null, excludeKeys?: Set<string>, excludeProviders?: Set<string> }} [opts]
   * @returns {Array<{ providerId: string, providerName: string, account: any, viewKey: string }>}
   */
  resolveRouteCandidates(modelMode, { preferredProvider = null, preferredAccountId = null, excludeKeys = new Set(), excludeProviders = new Set() } = {}) {
    const snap = this.store.getSnapshot();
    const providersMeta = (snap && snap.providers) || {};
    const accounts = (snap && Array.isArray(snap.accounts)) ? snap.accounts : [];
    const now = Date.now();

    /** @type {string[]} */
    let providerOrder = [];
    if (modelMode === 'knitz-v1') {
      const startIdx = preferredProvider ? KNITZ_V1_POOL.indexOf(preferredProvider) : 0;
      const idx = startIdx >= 0 ? startIdx : 0;
      providerOrder = [
        ...KNITZ_V1_POOL.slice(idx),
        ...KNITZ_V1_POOL.slice(0, idx)
      ];
    } else if (ALL_UNIFIED_MODELS.includes(modelMode)) {
      providerOrder = [modelMode];
    } else {
      providerOrder = [...KNITZ_V1_POOL];
    }

    /** @type {Array<{ providerId: string, providerName: string, account: any, viewKey: string }>} */
    const candidates = [];

    for (const pid of providerOrder) {
      if (excludeProviders.has(pid)) continue;
      const pMeta = providersMeta[pid];
      if (!pMeta) continue;

      const eligible = accounts.filter((acct) => {
        if (acct.enabledProviders && acct.enabledProviders[pid] === false) return false;
        const st = acct.providerStats && acct.providerStats[pid];
        if (!st || !st.signedIn) return false;
        if (st.status === 'cooldown' && st.resetsAt && st.resetsAt > now) return false;
        return true;
      });

      // Keep current chat's active account first for continuity, then active store account, then others
      const storeActiveId = snap.activeAccountByProvider && snap.activeAccountByProvider[pid];
      eligible.sort((a, b) => {
        if (preferredProvider === pid && preferredAccountId) {
          if (a.id === preferredAccountId && b.id !== preferredAccountId) return -1;
          if (b.id === preferredAccountId && a.id !== preferredAccountId) return 1;
        }
        if (a.id === storeActiveId && b.id !== storeActiveId) return -1;
        if (b.id === storeActiveId && a.id !== storeActiveId) return 1;
        return 0;
      });

      for (const acct of eligible) {
        const viewKey = `${pid}::${acct.id}`;
        if (excludeKeys.has(viewKey)) continue;
        candidates.push({
          providerId: pid,
          providerName: pMeta.name || pid,
          account: acct,
          viewKey
        });
      }
    }
    return candidates;
  }

  /**
   * Summarize readiness of `Knitz-V1` (`Claude -> Gemini -> ChatGPT`) and standalone models for the UI.
   */
  getPoolReadiness() {
    const snap = this.store.getSnapshot();
    const providersMeta = (snap && snap.providers) || {};
    const accounts = (snap && Array.isArray(snap.accounts)) ? snap.accounts : [];
    const now = Date.now();

    /** @type {Record<string, { ready: number, signedIn: number, earliestResetAt: number | null }>} */
    const byProvider = {};
    for (const pid of [...KNITZ_V1_POOL, ...STANDALONE_PROVIDERS]) {
      let ready = 0;
      let signedIn = 0;
      /** @type {number | null} */
      let earliestResetAt = null;
      for (const acct of accounts) {
        if (acct.enabledProviders && acct.enabledProviders[pid] === false) continue;
        const st = acct.providerStats && acct.providerStats[pid];
        if (!st || !st.signedIn) continue;
        signedIn += 1;
        if (st.status === 'cooldown' && st.resetsAt && st.resetsAt > now) {
          if (!earliestResetAt || st.resetsAt < earliestResetAt) earliestResetAt = st.resetsAt;
        } else {
          ready += 1;
        }
      }
      byProvider[pid] = { ready, signedIn, earliestResetAt };
    }

    const poolReady = KNITZ_V1_POOL.reduce((sum, pid) => sum + (byProvider[pid] ? byProvider[pid].ready : 0), 0);
    const poolSignedIn = KNITZ_V1_POOL.reduce((sum, pid) => sum + (byProvider[pid] ? byProvider[pid].signedIn : 0), 0);
    const nextRoute = this.resolveRouteCandidates('knitz-v1')[0] || null;

    return {
      poolOrder: [...KNITZ_V1_POOL],
      standaloneProviders: [...STANDALONE_PROVIDERS],
      poolReady,
      poolSignedIn,
      nextProviderId: nextRoute ? nextRoute.providerId : null,
      nextProviderName: nextRoute ? nextRoute.providerName : (providersMeta.claude ? providersMeta.claude.name : 'Claude'),
      nextAccountLabel: nextRoute ? nextRoute.account.label : null,
      byProvider
    };
  }

  getState() {
    const activeChat = this.getActiveChat();
    const readiness = this.getPoolReadiness();
    const chatArtifacts = activeChat ? this.artifactStore.listForChat(activeChat.id) : [];
    const curCandidates = activeChat
      ? this.resolveRouteCandidates(activeChat.modelMode, {
        preferredProvider: activeChat.activeProvider,
        preferredAccountId: activeChat.activeAccountId
      })
      : [];
    const nextTarget = curCandidates[0] || null;

    return {
      selectedModel: activeChat ? activeChat.modelMode : this.selectedModel,
      thinkingEnabled: this.thinkingEnabled,
      showWebViewFallback: this.showWebViewFallback,
      artifactsDir: this.artifactStore.getRootDir(),
      writingStyle: this._getWritingStyleConfig(),
      readiness,
      nextRoute: nextTarget
        ? {
          providerId: nextTarget.providerId,
          providerName: nextTarget.providerName,
          accountId: nextTarget.account.id,
          accountLabel: nextTarget.account.label
        }
        : null,
      busy: Boolean(this.inFlight),
      inFlight: this.inFlight
        ? {
          requestId: this.inFlight.requestId,
          chatId: this.inFlight.chatId,
          providerId: this.inFlight.providerId,
          providerName: this.inFlight.providerName,
          accountId: this.inFlight.accountId,
          accountLabel: this.inFlight.accountLabel,
          handedOffFrom: this.inFlight.handedOffFrom,
          partialText: this.inFlight.partialText,
          thinkingText: this.inFlight.thinkingText,
          statusText: deriveLiveStatusText({
            statusText: this.inFlight.statusText,
            thinking: this.inFlight.thinkingText,
            toolCalls: this.inFlight.toolCalls,
            hasAnswerText: Boolean(this.inFlight.partialText),
            providerName: this.inFlight.providerName
          }),
          toolCalls: this.inFlight.toolCalls,
          startedAt: this.inFlight.startedAt,
          awaitingHuman: this.inFlight.awaitingHuman
        }
        : null,
      activeChatId: activeChat ? activeChat.id : null,
      activeChat: activeChat
        ? {
          ...activeChat,
          memory: normalizeChatMemory(activeChat.memory),
          artifacts: chatArtifacts
        }
        : null,
      chats: [...this.chats]
        .sort((a, b) => {
          // Keep an untouched active "New chat" at the top, otherwise order newest-updated first
          const aFreshActive = a.id === this.activeChatId && a.messages.length === 0;
          const bFreshActive = b.id === this.activeChatId && b.messages.length === 0;
          if (aFreshActive !== bFreshActive) return aFreshActive ? -1 : 1;
          return (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0);
        })
        .map((c) => {
          const mem = normalizeChatMemory(c.memory);
          return {
            id: c.id,
            title: c.title,
            modelMode: c.modelMode,
            activeProvider: c.activeProvider,
            messageCount: c.messages.length,
            memorySummary: mem.summary,
            memoryAutoSummary: mem.autoSummary,
            memoryIsCustom: mem.isCustom,
            memoryUpdatedAt: mem.updatedAt,
            createdAt: c.createdAt,
            updatedAt: c.updatedAt
          };
        }),
      artifactDrawer: { ...this.artifactDrawer },
      latestDomReport: this.latestDomReport
    };
  }

  createChat({ modelMode = this.selectedModel, silent = false } = {}) {
    const mode = ALL_UNIFIED_MODELS.includes(modelMode) ? modelMode : 'knitz-v1';
    this.selectedModel = mode;
    const now = Date.now();

    // Reuse an existing empty, untouched "New chat" instead of piling up blank rows, while still
    // guaranteeing a fresh stateless AI session (`syncedViewKey = null` & clean empty memory).
    const cur = this.getActiveChat();
    if (cur && cur.messages.length === 0 && (!cur.memory || !cur.memory.isCustom)) {
      cur.modelMode = mode;
      cur.activeProvider = null;
      cur.activeAccountId = null;
      cur.syncedViewKey = null;
      cur.syncedStyleSignature = '';
      cur.memory = createEmptyChatMemory();
      cur.updatedAt = now;
      this.closeArtifactDrawer({ silent: true });
      this._saveState();
      if (!silent) this._emitState();
      return this.getState();
    }

    const chat = {
      id: makeId('uchat'),
      title: 'New chat',
      modelMode: mode,
      activeProvider: null,
      activeAccountId: null,
      syncedViewKey: null,
      memory: createEmptyChatMemory(),
      messages: [],
      createdAt: now,
      updatedAt: now
    };
    this.chats.unshift(chat);
    this.activeChatId = chat.id;
    this.closeArtifactDrawer({ silent: true });
    this._saveState();
    if (!silent) this._emitState();
    return this.getState();
  }

  /**
   * Rename a chat in History.
   * @param {string} chatId
   * @param {string} newTitle
   */
  renameChat(chatId, newTitle) {
    const found = this.chats.find((c) => c.id === chatId);
    const clean = sanitizeDisplayUnicode(String(newTitle || '')).replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!found || !clean) return this.getState();
    found.title = clean;
    found.updatedAt = Date.now();
    this._saveState();
    this._emitState();
    return this.getState();
  }

  /**
   * Save or update the independent memory summary for a specific chat in History.
   * Passing an empty summary resets back to the auto-compacted summary for that chat.
   *
   * @param {string} chatId
   * @param {string} customSummary
   */
  saveChatMemory(chatId, customSummary) {
    const target = this.chats.find((c) => c.id === chatId) || this.getActiveChat();
    if (!target) return this.getState();
    const clean = sanitizeDisplayUnicode(String(customSummary || '')).trim().slice(0, MAX_CUSTOM_MEMORY_CHARS);
    if (!clean) {
      return this.resetChatMemory(target.id);
    }
    const prev = normalizeChatMemory(target.memory);
    target.memory = {
      summary: clean,
      autoSummary: prev.autoSummary,
      isCustom: true,
      turnCount: target.messages.length,
      updatedAt: Date.now()
    };
    this._saveState();
    this._emitState();
    return this.getState();
  }

  /**
   * Discard custom edits on a chat's memory and regenerate its compacted summary from that chat's history.
   *
   * @param {string} chatId
   */
  resetChatMemory(chatId) {
    const target = this.chats.find((c) => c.id === chatId) || this.getActiveChat();
    if (!target) return this.getState();
    target.memory = createEmptyChatMemory();
    const arts = this.artifactStore ? this.artifactStore.listForChat(target.id) : [];
    refreshChatMemory(target, arts);
    this._saveState();
    this._emitState();
    return this.getState();
  }

  selectChat(chatId) {
    const found = this.chats.find((c) => c.id === chatId);
    if (!found) return this.getState();
    this.activeChatId = found.id;
    this.selectedModel = found.modelMode;
    this.closeArtifactDrawer({ silent: true });
    this._saveState();
    this._emitState();
    return this.getState();
  }

  deleteChat(chatId) {
    const idx = this.chats.findIndex((c) => c.id === chatId);
    if (idx < 0) return this.getState();
    if (this.inFlight && this.inFlight.chatId === chatId) {
      this.stopActiveRun();
    }
    this.chats.splice(idx, 1);
    if (this.chats.length === 0) {
      this.createChat({ modelMode: this.selectedModel, silent: true });
    } else if (this.activeChatId === chatId) {
      this.activeChatId = this.chats[0].id;
    }
    this.closeArtifactDrawer({ silent: true });
    this._saveState();
    this._emitState();
    return this.getState();
  }

  setModelMode(modelMode) {
    if (!ALL_UNIFIED_MODELS.includes(modelMode)) return this.getState();
    this.selectedModel = modelMode;
    const chat = this.getActiveChat();
    if (chat) {
      chat.modelMode = modelMode;
      // When switching to a standalone/specific model, clear incompatible activeProvider so next send routes cleanly
      if (modelMode !== 'knitz-v1' && chat.activeProvider && chat.activeProvider !== modelMode) {
        chat.activeProvider = modelMode;
        chat.activeAccountId = null;
      } else if (modelMode === 'knitz-v1' && chat.activeProvider && !KNITZ_V1_POOL.includes(chat.activeProvider)) {
        chat.activeProvider = null;
        chat.activeAccountId = null;
      }
    }
    this._saveState();
    this._emitState();
    return this.getState();
  }

  setThinkingEnabled(enabled) {
    this.thinkingEnabled = Boolean(enabled);
    this._saveState();
    this._emitState();
    return this.getState();
  }

  setWebViewFallback(open) {
    this.showWebViewFallback = Boolean(open);
    this._emitState();
    return this.getState();
  }

  openArtifact(artifactId, { mode = 'preview' } = {}) {
    const loaded = this.artifactStore.loadArtifact(artifactId);
    if (!loaded) return { ok: false, state: this.getState() };
    const rec = loaded.record;
    this.artifactDrawer = {
      open: true,
      mode: mode === 'code' ? 'code' : (rec.isRichVisual ? 'preview' : 'code'),
      status: 'ready',
      artifactId: rec.id,
      title: rec.title || rec.filename,
      filename: rec.filename,
      mimeType: rec.mimeType,
      language: rec.language,
      codeText: loaded.text,
      filePath: rec.filePath,
      isRichVisual: Boolean(rec.isRichVisual)
    };
    this._emitState();
    if (this.onArtifactPreview) {
      this.onArtifactPreview({
        open: true,
        mode: this.artifactDrawer.mode,
        status: 'ready',
        artifact: rec,
        previewHtml: loaded.previewHtml
      });
    }
    return { ok: true, state: this.getState() };
  }

  setArtifactDrawerMode(mode) {
    if (!this.artifactDrawer.open) return this.getState();
    this.artifactDrawer.mode = mode === 'code' ? 'code' : 'preview';
    this._emitState();
    if (this.artifactDrawer.artifactId && this.onArtifactPreview) {
      const loaded = this.artifactStore.loadArtifact(this.artifactDrawer.artifactId);
      if (loaded) {
        this.onArtifactPreview({
          open: true,
          mode: this.artifactDrawer.mode,
          status: this.artifactDrawer.status,
          artifact: loaded.record,
          previewHtml: loaded.previewHtml
        });
      }
    }
    return this.getState();
  }

  closeArtifactDrawer({ silent = false } = {}) {
    this.artifactDrawer = {
      ...this.artifactDrawer,
      open: false,
      status: 'idle'
    };
    if (this.onArtifactPreview) {
      this.onArtifactPreview({ open: false });
    }
    if (!silent) this._emitState();
    return this.getState();
  }

  dismissDomReport() {
    this.latestDomReport = null;
    this._emitState();
    return this.getState();
  }

  stopActiveRun() {
    const cur = this.inFlight;
    if (!cur) return this.getState();
    this.inFlight = null;
    if (this.bridge && typeof this.bridge.cancelViewRequest === 'function') {
      this.bridge.cancelViewRequest({
        providerId: cur.providerId,
        accountId: cur.accountId,
        requestId: cur.requestId
      });
    }
    const chat = this.chats.find((c) => c.id === cur.chatId);
    if (chat && cur.partialText.trim()) {
      const extracted = extractArtifactsFromStream(cur.partialText);
      chat.messages.push({
        id: makeId('umsg'),
        role: 'assistant',
        text: cur.partialText,
        displayMarkdown: extracted.displayMarkdown || cur.partialText,
        providerId: cur.providerId,
        providerName: cur.providerName,
        accountId: cur.accountId,
        accountLabel: cur.accountLabel,
        handedOffFrom: cur.handedOffFrom,
        artifacts: [],
        status: 'stopped',
        createdAt: Date.now()
      });
      chat.updatedAt = Date.now();
      this._saveState();
    }
    cur.settle({ ok: true, stopped: true, state: this.getState() });
    this._emitState();
    return this.getState();
  }

  /**
   * Send a user message through Knitz Chat, handling automatic `Claude -> Gemini -> ChatGPT`
   * rotation, context handoff, optimistic artifact streaming, interruption popups, and DOM reports.
   *
   * @param {{ text: string, attachments?: Array<Record<string, any>> }} payload
   */
  async sendPrompt(payload) {
    const cleanText = String(payload && payload.text || '').trim();
    const attachments = Array.isArray(payload && payload.attachments) ? payload.attachments : [];
    if (!cleanText && attachments.length === 0) {
      return { ok: false, error: 'Type a message first.' };
    }
    if (this.inFlight) {
      return { ok: false, error: 'Wait for the current reply to finish, or click Stop.' };
    }

    let chat = this.getActiveChat();
    if (!chat) {
      this.createChat({ modelMode: this.selectedModel, silent: true });
      chat = this.getActiveChat();
    }

    const candidates = this.resolveRouteCandidates(chat.modelMode, {
      preferredProvider: chat.activeProvider,
      preferredAccountId: chat.activeAccountId
    });
    if (candidates.length === 0) {
      const targetLabel = chat.modelMode === 'knitz-v1'
        ? 'Claude, Gemini, or ChatGPT'
        : ((this.store.getSnapshot().providers[chat.modelMode] || {}).name || chat.modelMode);
      return {
        ok: false,
        noReadyAccount: true,
        error: `No signed-in, ready account is available for ${targetLabel}. Sign in to an account on the left or wait for a resting account to reset.`
      };
    }

    const userMsg = {
      id: makeId('umsg'),
      role: 'user',
      text: cleanText,
      attachments: attachments.map((a) => {
        const mimeType = String(a.mimeType || 'application/octet-stream');
        const item = {
          filename: String(a.filename || 'file'),
          mimeType,
          byteLength: Number(a.byteLength) || 0
        };
        if (typeof a.previewDataUrl === 'string' && a.previewDataUrl.startsWith('data:image/') && a.previewDataUrl.length <= 260_000) {
          item.previewDataUrl = a.previewDataUrl;
        } else if (mimeType.startsWith('image/') && typeof a.dataB64 === 'string' && a.dataB64.length > 0 && a.dataB64.length <= 240_000) {
          item.previewDataUrl = `data:${mimeType};base64,${a.dataB64}`;
        }
        if (typeof a.previewText === 'string' && a.previewText.length > 0) {
          item.previewText = a.previewText.slice(0, 24_000);
        } else if (
          typeof a.dataB64 === 'string' &&
          a.dataB64.length > 0 &&
          a.dataB64.length <= 120_000 &&
          (mimeType.startsWith('text/') || /json|xml|javascript|typescript|svg|csv|yaml|x-sh|x-python/i.test(mimeType))
        ) {
          try {
            item.previewText = Buffer.from(a.dataB64, 'base64').toString('utf8').slice(0, 24_000);
          } catch (_) {}
        }
        return item;
      }),
      createdAt: Date.now()
    };
    if (chat.messages.length === 0 && cleanText) {
      chat.title = deriveChatTitle(cleanText);
    }
    chat.messages.push(userMsg);
    chat.updatedAt = Date.now();
    this._saveState();

    return this._dispatchWithRotation({
      chat,
      userPrompt: cleanText,
      attachments,
      triedKeys: new Set(),
      failedProviders: new Set(),
      hopsUsed: 0,
      handedOffFrom: null,
      interruptedPartialText: '',
      interruptedReason: null
    });
  }

  /**
   * Regenerate / retry an assistant message by removing it (and any later turns) and re-sending
   * the preceding user prompt cleanly.
   *
   * @param {string} messageId
   */
  async retryMessage(messageId) {
    if (this.inFlight) {
      return { ok: false, error: 'Wait for the current reply to finish, or click Stop.' };
    }
    const chat = this.getActiveChat();
    if (!chat || !Array.isArray(chat.messages) || chat.messages.length === 0) {
      return { ok: false, error: 'Nothing to retry.' };
    }
    let targetIdx = chat.messages.findIndex((m) => m && m.id === messageId && m.role === 'assistant');
    if (targetIdx < 0) {
      for (let i = chat.messages.length - 1; i >= 0; i--) {
        if (chat.messages[i] && chat.messages[i].role === 'assistant') {
          targetIdx = i;
          break;
        }
      }
    }
    if (targetIdx < 0) {
      return { ok: false, error: 'No assistant response found to retry.' };
    }

    let userIdx = -1;
    for (let i = targetIdx - 1; i >= 0; i--) {
      if (chat.messages[i] && chat.messages[i].role === 'user') {
        userIdx = i;
        break;
      }
    }
    if (userIdx < 0) {
      return { ok: false, error: 'Could not find the original prompt for this response.' };
    }

    const userMsg = chat.messages[userIdx];
    const userPrompt = String(userMsg.text || '').trim();
    const retryAttachments = Array.isArray(userMsg.attachments) ? userMsg.attachments : [];

    // Keep up through the user message; drop the retried assistant message and anything after it
    chat.messages = chat.messages.slice(0, userIdx + 1);
    chat.syncedViewKey = null;
    chat.updatedAt = Date.now();
    this.closeArtifactDrawer({ silent: true });
    this._saveState();

    return this._dispatchWithRotation({
      chat,
      userPrompt,
      attachments: retryAttachments,
      triedKeys: new Set(),
      failedProviders: new Set(),
      hopsUsed: 0,
      handedOffFrom: null,
      interruptedPartialText: '',
      interruptedReason: null
    });
  }

  /**
   * Locate one of the user's own messages in the active chat for edit / resend / delete.
   *
   * @param {string} messageId
   * @returns {{ ok: true, chat: Record<string, any>, idx: number } | { ok: false, error: string }}
   */
  _findOwnUserMessage(messageId) {
    if (this.inFlight) {
      return { ok: false, error: 'Wait for the current reply to finish, or click Stop.' };
    }
    const chat = this.getActiveChat();
    if (!chat || !Array.isArray(chat.messages)) {
      return { ok: false, error: 'No chat is open.' };
    }
    const id = String(messageId || '');
    const idx = id ? chat.messages.findIndex((m) => m && m.id === id && m.role === 'user') : -1;
    if (idx < 0) {
      return { ok: false, error: 'That message is no longer in this chat.' };
    }
    return { ok: true, chat, idx };
  }

  /**
   * After the user's own history changed (edit or delete): the AI page still holds the old
   * conversation, so the next send must start a fresh session with a handoff built from the
   * history as it is now, and the compacted memory must not keep text that was removed.
   *
   * @param {Record<string, any>} chat
   */
  _afterOwnHistoryChanged(chat) {
    chat.syncedViewKey = null;
    chat.updatedAt = Date.now();
    const arts = this.artifactStore ? this.artifactStore.listForChat(chat.id) : [];
    refreshChatMemory(chat, arts);
    this.closeArtifactDrawer({ silent: true });
  }

  /**
   * Edit one of the user's own messages: replace its text, drop every later turn, and send the
   * edited prompt again (like editing a message in Claude or ChatGPT).
   *
   * @param {string} messageId
   * @param {string} newText
   */
  async editUserMessage(messageId, newText) {
    const found = this._findOwnUserMessage(messageId);
    if (!found.ok) return found;
    const { chat, idx } = found;
    const cleanText = String(newText || '').trim();
    if (!cleanText) {
      return { ok: false, error: 'Type a message first.' };
    }
    const userMsg = chat.messages[idx];
    const oldText = String(userMsg.text || '');
    // Keep an automatic title in step with the first prompt; never overwrite a renamed chat.
    if (idx === 0 && chat.title === deriveChatTitle(oldText)) {
      chat.title = deriveChatTitle(cleanText);
    }
    userMsg.text = cleanText;
    userMsg.editedAt = Date.now();
    chat.messages = chat.messages.slice(0, idx + 1);
    this._afterOwnHistoryChanged(chat);
    this._saveState();

    return this._dispatchWithRotation({
      chat,
      userPrompt: cleanText,
      attachments: Array.isArray(userMsg.attachments) ? userMsg.attachments : [],
      triedKeys: new Set(),
      failedProviders: new Set(),
      hopsUsed: 0,
      handedOffFrom: null,
      interruptedPartialText: '',
      interruptedReason: null
    });
  }

  /**
   * Send one of the user's own messages again unchanged: drop every later turn and re-send it.
   *
   * @param {string} messageId
   */
  async resendUserMessage(messageId) {
    const found = this._findOwnUserMessage(messageId);
    if (!found.ok) return found;
    const { chat, idx } = found;
    const userMsg = chat.messages[idx];
    const userPrompt = String(userMsg.text || '').trim();
    const attachments = Array.isArray(userMsg.attachments) ? userMsg.attachments : [];
    if (!userPrompt && attachments.length === 0) {
      return { ok: false, error: 'This message is empty.' };
    }
    chat.messages = chat.messages.slice(0, idx + 1);
    this._afterOwnHistoryChanged(chat);
    this._saveState();

    return this._dispatchWithRotation({
      chat,
      userPrompt,
      attachments,
      triedKeys: new Set(),
      failedProviders: new Set(),
      hopsUsed: 0,
      handedOffFrom: null,
      interruptedPartialText: '',
      interruptedReason: null
    });
  }

  /**
   * Delete one of the user's own messages together with the replies to it (every assistant
   * message up to the next user message). Nothing is sent.
   *
   * @param {string} messageId
   */
  deleteUserMessage(messageId) {
    const found = this._findOwnUserMessage(messageId);
    if (!found.ok) return found;
    const { chat, idx } = found;
    let end = idx + 1;
    while (end < chat.messages.length && chat.messages[end] && chat.messages[end].role !== 'user') {
      end++;
    }
    const removed = end - idx;
    chat.messages = [...chat.messages.slice(0, idx), ...chat.messages.slice(end)];
    this._afterOwnHistoryChanged(chat);
    this._saveState();
    this._emitState();
    return { ok: true, removed };
  }

  /**
   * Check whether Knitz-V1 has another ready candidate AI left to route to after a contained AI
   * encounters an error (send failure, DOM timeout, crash, captcha/login gate, or bridge error).
   * Standalone models never cross into other providers.
   *
   * @param {Record<string, any>} chat
   * @param {Set<string>} triedKeys
   * @param {number} hopsUsed
   * @param {Set<string>} [failedProviders]
   * @returns {boolean}
   */
  _hasKnitzV1FallbackCandidate(chat, triedKeys, hopsUsed, failedProviders = new Set()) {
    if (!chat || chat.modelMode !== 'knitz-v1' || hopsUsed >= MAX_ROTATION_HOPS) return false;
    const remaining = this.resolveRouteCandidates('knitz-v1', {
      preferredProvider: chat.activeProvider,
      preferredAccountId: chat.activeAccountId,
      excludeKeys: triedKeys,
      excludeProviders: failedProviders
    });
    return remaining.length > 0;
  }

  /**
   * @param {{
   *   chat: Record<string, any>,
   *   userPrompt: string,
   *   attachments: Array<Record<string, any>>,
   *   triedKeys: Set<string>,
   *   failedProviders?: Set<string>,
   *   hopsUsed: number,
   *   handedOffFrom: string | null,
   *   interruptedPartialText: string,
   *   interruptedReason?: 'limit' | 'error' | null
   * }} ctx
   */
  async _dispatchWithRotation(ctx) {
    const failedProviders = ctx.failedProviders instanceof Set ? ctx.failedProviders : new Set();
    const candidates = this.resolveRouteCandidates(ctx.chat.modelMode, {
      preferredProvider: ctx.chat.activeProvider,
      preferredAccountId: ctx.chat.activeAccountId,
      excludeKeys: ctx.triedKeys,
      excludeProviders: failedProviders
    });

    if (candidates.length === 0) {
      this._emitState();
      return {
        ok: false,
        rateLimitedAll: true,
        error: ctx.chat.modelMode === 'knitz-v1'
          ? 'All signed-in Claude, Gemini, and ChatGPT accounts have reached their message limits. Add another account or wait for one to reset.'
          : 'This model reached its message limit on all signed-in accounts.'
      };
    }

    const route = candidates[0];
    ctx.triedKeys.add(route.viewKey);

    const priorMessagesBeforeThisTurn = ctx.chat.messages.slice(0, -1);
    const viewCurrentlyHoldsThisChat = this.viewActiveChatId.get(route.viewKey) === ctx.chat.id;
    const isSameSyncedView = Boolean(
      ctx.chat.syncedViewKey &&
      ctx.chat.syncedViewKey === route.viewKey &&
      viewCurrentlyHoldsThisChat &&
      !ctx.interruptedPartialText
    );
    const chatMem = normalizeChatMemory(ctx.chat.memory);
    const hasCustomSeedMemory = Boolean(chatMem.isCustom && chatMem.summary);
    const needsHandoff = !isSameSyncedView && (
      priorMessagesBeforeThisTurn.length > 0 ||
      Boolean(ctx.interruptedPartialText) ||
      hasCustomSeedMemory
    );
    const startNewChat = !isSameSyncedView;

    if (startNewChat) {
      // Reserve this view for this specific chat so any earlier chat that used `route.viewKey`
      // knows the view was reset to a new session.
      this.viewActiveChatId.set(route.viewKey, ctx.chat.id);
    }

    const allChatArtifacts = this.artifactStore.listForChat(ctx.chat.id);
    const savedChatArtifacts = allChatArtifacts.slice(0, 3).map((rec) => {
      const loaded = this.artifactStore.loadArtifact(rec.id);
      return {
        title: rec.title,
        filename: rec.filename,
        content: loaded ? loaded.text : ''
      };
    });

    // Ensure compacted memory is up-to-date before handing off to another session
    if (needsHandoff && priorMessagesBeforeThisTurn.length > 0 && !chatMem.summary) {
      refreshChatMemory(
        { ...ctx.chat, messages: priorMessagesBeforeThisTurn, memory: chatMem },
        allChatArtifacts
      );
    }
    const activeMemorySummary = normalizeChatMemory(ctx.chat.memory).summary ||
      (priorMessagesBeforeThisTurn.length > 0
        ? refreshChatMemory({ title: ctx.chat.title, messages: priorMessagesBeforeThisTurn, memory: chatMem }, allChatArtifacts).summary
        : '');

    const styleConfig = this._getWritingStyleConfig();
    const styleSignature = getWritingStyleSignature(styleConfig);
    const styleChangedOnSameView = isSameSyncedView && ctx.chat.syncedStyleSignature !== styleSignature;

    const outboundPrompt = needsHandoff
      ? compileUnifiedThreadHandoff(
        { title: ctx.chat.title, messages: priorMessagesBeforeThisTurn },
        ctx.userPrompt,
        {
          artifactsList: savedChatArtifacts,
          interruptedPartialText: ctx.interruptedPartialText,
          interruptedReason: ctx.interruptedReason || 'limit',
          previousProviderName: ctx.handedOffFrom || '',
          writingStyle: styleConfig,
          memorySummary: activeMemorySummary
        }
      )
      : (startNewChat
        ? `${FRESH_CHAT_NO_MEMORY_DIRECTIVE}\n\n${buildWritingStylePrefix(styleConfig)}${ctx.userPrompt}`
        : (styleChangedOnSameView
          ? `${buildWritingStylePrefix(styleConfig)}${ctx.userPrompt}`
          : ctx.userPrompt));

    const previousProviderMeta = ctx.chat.activeProvider && ctx.chat.activeProvider !== route.providerId
      ? ((this.store.getSnapshot().providers[ctx.chat.activeProvider] || {}).name || ctx.chat.activeProvider)
      : null;
    const effectiveHandedOffFrom = ctx.handedOffFrom || previousProviderMeta;

    const requestId = makeId('ureq');

    return new Promise((resolve) => {
      this.inFlight = {
        requestId,
        chatId: ctx.chat.id,
        userPrompt: ctx.userPrompt,
        attachments: ctx.attachments,
        providerId: route.providerId,
        providerName: route.providerName,
        accountId: route.account.id,
        accountLabel: route.account.label,
        partition: route.account.partition,
        handedOffFrom: effectiveHandedOffFrom,
        hopsUsed: ctx.hopsUsed,
        triedKeys: ctx.triedKeys,
        failedProviders,
        partialText: '',
        thinkingText: '',
        statusText: '',
        toolCalls: [],
        startedAt: Date.now(),
        thinkingStartedAt: null,
        thinkingEndedAt: null,
        styleSignature,
        awaitingHuman: false,
        settle: resolve
      };
      this._emitState();

      this.bridge.sendToView({
        requestId,
        providerId: route.providerId,
        accountId: route.account.id,
        prompt: outboundPrompt,
        attachments: ctx.attachments,
        thinkingEnabled: this.thinkingEnabled,
        startNewChat
      }).then((ack) => {
        if (!this.inFlight || this.inFlight.requestId !== requestId) return;
        if (ack && ack.partition) {
          this.inFlight.partition = ack.partition;
        }
        if (ack && ack.ok) {
          if (typeof this.store.recordMessageSent === 'function') {
            this.store.recordMessageSent(route.account.id, route.providerId);
          }
          return;
        }

        // Human challenge / sign-in required: if Knitz-V1 has another ready AI in its pool,
        // auto-route seamlessly instead of blocking the user; otherwise open the helper window.
        if (ack && ack.needsInterruption) {
          if (this._hasKnitzV1FallbackCandidate(ctx.chat, ctx.triedKeys, ctx.hopsUsed, failedProviders)) {
            this.inFlight = null;
            this._dispatchWithRotation({
              chat: ctx.chat,
              userPrompt: ctx.userPrompt,
              attachments: ctx.attachments,
              triedKeys: ctx.triedKeys,
              failedProviders,
              hopsUsed: ctx.hopsUsed + 1,
              handedOffFrom: route.providerName,
              interruptedPartialText: ctx.interruptedPartialText,
              interruptedReason: 'error'
            }).then(resolve);
            return;
          }
          this.inFlight.awaitingHuman = true;
          this._emitState();
          if (this.onInterruption) {
            this.onInterruption({
              viewKey: route.viewKey,
              providerId: route.providerId,
              providerName: route.providerName,
              accountId: route.account.id,
              accountLabel: route.account.label,
              kind: ack.interruptionKind || 'login'
            });
          }
          const cur = this.inFlight;
          this.inFlight = null;
          this._emitState();
          resolve({
            ok: false,
            awaitingHuman: true,
            error: `Complete the ${ack.interruptionKind === 'captcha' ? 'security check' : 'sign-in'} in the helper window for ${route.providerName}, then send again.`
          });
          if (cur) void cur;
          return;
        }

        // Send / DOM layout error on one contained AI -> skip that whole broken provider and
        // immediately try a different AI in Knitz-V1 BEFORE ever popping the error detected modal!
        const nextFailedProviders = new Set(failedProviders);
        nextFailedProviders.add(route.providerId);
        if (this._hasKnitzV1FallbackCandidate(ctx.chat, ctx.triedKeys, ctx.hopsUsed, nextFailedProviders)) {
          this.inFlight = null;
          this._dispatchWithRotation({
            chat: ctx.chat,
            userPrompt: ctx.userPrompt,
            attachments: ctx.attachments,
            triedKeys: ctx.triedKeys,
            failedProviders: nextFailedProviders,
            hopsUsed: ctx.hopsUsed + 1,
            handedOffFrom: route.providerName,
            interruptedPartialText: ctx.interruptedPartialText,
            interruptedReason: 'error'
          }).then(resolve);
          return;
        }

        // No fallback AI available -> emit sanitized diagnostic report modal!
        const report = buildDomIssueReport({
          providerId: route.providerId,
          providerName: route.providerName,
          appVersion: this.appVersion,
          stage: (ack && ack.stage) || 'composer',
          missingSelectors: (ack && ack.missingSelectors) || ['composer'],
          failureCode: (ack && ack.failureCode) || '',
          rawUrl: (ack && ack.url) || ''
        });
        this.latestDomReport = report;
        this.inFlight = null;
        this._emitState();
        if (this.onDomIssue) this.onDomIssue(report);
        resolve({
          ok: false,
          domIssue: true,
          report,
          error: (ack && ack.error) || report.summaryText
        });
      }).catch((err) => {
        if (!this.inFlight || this.inFlight.requestId !== requestId) return;
        const nextFailedProviders = new Set(failedProviders);
        nextFailedProviders.add(route.providerId);
        if (this._hasKnitzV1FallbackCandidate(ctx.chat, ctx.triedKeys, ctx.hopsUsed, nextFailedProviders)) {
          this.inFlight = null;
          this._dispatchWithRotation({
            chat: ctx.chat,
            userPrompt: ctx.userPrompt,
            attachments: ctx.attachments,
            triedKeys: ctx.triedKeys,
            failedProviders: nextFailedProviders,
            hopsUsed: ctx.hopsUsed + 1,
            handedOffFrom: route.providerName,
            interruptedPartialText: ctx.interruptedPartialText,
            interruptedReason: 'error'
          }).then(resolve);
          return;
        }
        this.inFlight = null;
        this._emitState();
        resolve({
          ok: false,
          error: err && err.message ? err.message : 'Failed to send message.'
        });
      });
    });
  }

  /**
   * Handle live streaming progress from `preload-ai` (answer text, thinking/reasoning text,
   * provider flavor status, and tool calls), optimistically opening the right-hand Artifact
   * Preview drawer as soon as an artifact tag or visual code block begins arriving.
   *
   * @param {{
   *   requestId: string,
   *   accountId?: string,
   *   providerId?: string,
   *   text?: string,
   *   thinking?: string,
   *   statusText?: string,
   *   toolCalls?: Array<Record<string, any>>,
   *   artifacts?: Array<{ identifier?: string, title?: string, filename?: string, content?: string, language?: string, type?: string, isStreaming?: boolean }>
   * }} payload
   */
  handleTurnProgress(payload) {
    if (!this.inFlight || !payload || payload.requestId !== this.inFlight.requestId) return;
    const text = sanitizeDisplayUnicode(String(payload.text || ''));
    const thinking = sanitizeDisplayUnicode(String(payload.thinking || ''));
    const rawStatus = sanitizeDisplayUnicode(String(payload.statusText || '')).trim();
    const rawTools = Array.isArray(payload.toolCalls) ? payload.toolCalls : [];
    const livePayloadArtifacts = Array.isArray(payload.artifacts) ? payload.artifacts : [];

    if (!text && !thinking && !rawStatus && rawTools.length === 0 && livePayloadArtifacts.length === 0) return;

    const now = Date.now();
    if (text) {
      if (!this.inFlight.partialText && this.inFlight.thinkingStartedAt && !this.inFlight.thinkingEndedAt) {
        this.inFlight.thinkingEndedAt = now;
      }
      this.inFlight.partialText = text;
    }
    if (thinking && thinking.length >= this.inFlight.thinkingText.length) {
      if (!this.inFlight.thinkingStartedAt) this.inFlight.thinkingStartedAt = now;
      this.inFlight.thinkingText = clampThinkingText(thinking);
    }
    if (rawStatus) {
      if (!this.inFlight.thinkingStartedAt && /think|ponder|reason/i.test(rawStatus)) {
        this.inFlight.thinkingStartedAt = now;
      }
      this.inFlight.statusText = rawStatus;
    }
    if (rawTools.length > 0) {
      this.inFlight.toolCalls = normalizeUnifiedToolCalls(rawTools);
    }

    const activeText = this.inFlight.partialText;
    const extracted = activeText ? extractArtifactsFromStream(activeText) : { streaming: null, completed: [], displayMarkdown: '' };

    // Also inspect live tool/DOM artifacts (e.g. Claude `artifacts` / `create_file` tool_use or iframe srcdoc)
    const streamingPayloadArt = livePayloadArtifacts.find((a) => a && a.isStreaming && a.content);
    const completedPayloadArts = livePayloadArtifacts.filter((a) => a && !a.isStreaming && a.content);

    const activeStreamArt = extracted.streaming || (streamingPayloadArt
      ? (() => {
          const meta = resolveArtifactFileMeta({
            title: streamingPayloadArt.title,
            filename: streamingPayloadArt.filename,
            type: streamingPayloadArt.type,
            language: streamingPayloadArt.language,
            identifier: streamingPayloadArt.identifier,
            content: streamingPayloadArt.content
          });
          return {
            identifier: streamingPayloadArt.identifier || meta.filename,
            title: sanitizeDisplayUnicode(streamingPayloadArt.title || meta.filename),
            filename: meta.filename,
            mimeType: meta.mimeType,
            language: meta.language,
            partialContent: sanitizeDisplayUnicode(streamingPayloadArt.content || ''),
            isRichVisual: meta.isRichVisual
          };
        })()
      : null);

    if (activeStreamArt) {
      const wasClosed = !this.artifactDrawer.open;
      this.artifactDrawer = {
        open: true,
        mode: 'code',
        status: 'streaming',
        artifactId: null,
        title: activeStreamArt.title,
        filename: activeStreamArt.filename,
        mimeType: activeStreamArt.mimeType,
        language: activeStreamArt.language,
        codeText: activeStreamArt.partialContent,
        filePath: '',
        isRichVisual: activeStreamArt.isRichVisual
      };
      if (wasClosed) {
        if (this.onArtifactPreview) {
          this.onArtifactPreview({ open: false, optimisticPreparing: true });
        }
        this._emitState();
      }
    } else if (extracted.completed.length > 0 || completedPayloadArts.length > 0) {
      // A complete artifact arrived mid-stream! Save and open its Preview right away.
      const latest = completedPayloadArts.length > 0
        ? completedPayloadArts[completedPayloadArts.length - 1]
        : extracted.completed[extracted.completed.length - 1];
      const saved = this.artifactStore.saveArtifact({
        chatId: this.inFlight.chatId,
        identifier: latest.identifier,
        title: sanitizeDisplayUnicode(latest.title || latest.filename || 'Artifact'),
        filename: latest.filename,
        type: /** @type {any} */ (latest).type || /** @type {any} */ (latest).mimeType,
        language: latest.language,
        content: sanitizeDisplayUnicode(latest.content || ''),
        providerId: this.inFlight.providerId
      });
      if (!this.artifactDrawer.open || this.artifactDrawer.artifactId !== saved.id || this.artifactDrawer.status === 'streaming') {
        this.openArtifact(saved.id, { mode: saved.isRichVisual ? 'preview' : 'code' });
      }
    }

    const liveStatusText = deriveLiveStatusText({
      statusText: this.inFlight.statusText,
      thinking: this.inFlight.thinkingText,
      toolCalls: this.inFlight.toolCalls,
      hasAnswerText: Boolean(activeText),
      providerName: this.inFlight.providerName
    });

    if (this.onDelta) {
      this.onDelta({
        requestId: this.inFlight.requestId,
        chatId: this.inFlight.chatId,
        providerId: this.inFlight.providerId,
        providerName: this.inFlight.providerName,
        accountLabel: this.inFlight.accountLabel,
        handedOffFrom: this.inFlight.handedOffFrom,
        displayMarkdown: extracted.displayMarkdown || activeText,
        thinkingText: this.inFlight.thinkingText,
        statusText: liveStatusText,
        toolCalls: this.inFlight.toolCalls,
        startedAt: this.inFlight.startedAt,
        artifactDrawer: { ...this.artifactDrawer }
      });
    }
  }

  /**
   * Handle turn completion (or mid-turn rate limit) from `preload-ai`.
   * Automatically saves all artifacts to disk, renders the sandboxed right-side preview,
   * and rotates `Claude -> Gemini -> ChatGPT` if a rate limit hit!
   *
   * @param {{
   *   requestId: string,
   *   accountId?: string,
   *   providerId?: string,
   *   text?: string,
   *   thinking?: string,
   *   statusText?: string,
   *   toolCalls?: Array<Record<string, any>>,
   *   artifacts?: Array<{ title?: string, filename?: string, content?: string, language?: string, type?: string }>,
   *   images?: Array<{ src?: string, dataUrl?: string, alt?: string }>,
   *   rateLimited?: boolean,
   *   reason?: string | null,
   *   needsInterruption?: boolean,
   *   interruptionKind?: 'captcha' | 'login' | '2fa',
   *   domTimeout?: boolean,
   *   error?: string | null,
   *   url?: string
   * }} payload
   */
  async handleTurnDone(payload) {
    const cur = this.inFlight;
    if (!cur || !payload || payload.requestId !== cur.requestId) return;

    const chat = this.chats.find((c) => c.id === cur.chatId);
    const finalText = sanitizeDisplayUnicode(String(payload.text || cur.partialText || '')).trim();

    if (payload.needsInterruption) {
      if (chat && this._hasKnitzV1FallbackCandidate(chat, cur.triedKeys, cur.hopsUsed, cur.failedProviders)) {
        this.inFlight = null;
        const nextResult = await this._dispatchWithRotation({
          chat,
          userPrompt: cur.userPrompt,
          attachments: cur.attachments,
          triedKeys: cur.triedKeys,
          failedProviders: cur.failedProviders,
          hopsUsed: cur.hopsUsed + 1,
          handedOffFrom: cur.providerName,
          interruptedPartialText: finalText,
          interruptedReason: 'error'
        });
        cur.settle(nextResult);
        return;
      }
      this.inFlight = null;
      this._emitState();
      if (this.onInterruption) {
        this.onInterruption({
          viewKey: `${cur.providerId}::${cur.accountId}`,
          providerId: cur.providerId,
          providerName: cur.providerName,
          accountId: cur.accountId,
          accountLabel: cur.accountLabel,
          kind: payload.interruptionKind || 'captcha'
        });
      }
      cur.settle({
        ok: false,
        awaitingHuman: true,
        error: `Complete the check in the helper window for ${cur.providerName}, then continue.`
      });
      return;
    }

    // Rate limit hit -> mark cooldown and rotate seamlessly across Claude -> Gemini -> ChatGPT (or next account)!
    if (payload.rateLimited) {
      this.store.markCooldown(cur.accountId, cur.providerId, {
        resetText: payload.reason || null,
        reason: payload.reason || 'Message limit reached'
      });

      if (chat && cur.hopsUsed < MAX_ROTATION_HOPS) {
        this.inFlight = null;
        const nextResult = await this._dispatchWithRotation({
          chat,
          userPrompt: cur.userPrompt,
          attachments: cur.attachments,
          triedKeys: cur.triedKeys,
          failedProviders: cur.failedProviders,
          hopsUsed: cur.hopsUsed + 1,
          handedOffFrom: cur.providerName,
          interruptedPartialText: finalText,
          interruptedReason: 'limit'
        });
        cur.settle(nextResult);
        return;
      }
    }

    // Empty response + stream timeout or explicit provider error -> skip that broken provider and
    // try a different AI in Knitz-V1 first BEFORE ever showing the error detected modal!
    if (!finalText && (payload.domTimeout || payload.error) && (!Array.isArray(payload.images) || payload.images.length === 0)) {
      const nextFailedProviders = new Set(cur.failedProviders || []);
      nextFailedProviders.add(cur.providerId);
      if (chat && this._hasKnitzV1FallbackCandidate(chat, cur.triedKeys, cur.hopsUsed, nextFailedProviders)) {
        this.inFlight = null;
        const nextResult = await this._dispatchWithRotation({
          chat,
          userPrompt: cur.userPrompt,
          attachments: cur.attachments,
          triedKeys: cur.triedKeys,
          failedProviders: nextFailedProviders,
          hopsUsed: cur.hopsUsed + 1,
          handedOffFrom: cur.providerName,
          interruptedPartialText: finalText,
          interruptedReason: 'error'
        });
        cur.settle(nextResult);
        return;
      }
      const report = buildDomIssueReport({
        providerId: cur.providerId,
        providerName: cur.providerName,
        appVersion: this.appVersion,
        stage: 'stream',
        missingSelectors: ['assistantMessage'],
        rawUrl: payload.url || ''
      });
      this.latestDomReport = report;
      this.inFlight = null;
      this._emitState();
      if (this.onDomIssue) this.onDomIssue(report);
      cur.settle({ ok: false, domIssue: true, report, error: payload.error || report.summaryText });
      return;
    }

    this.inFlight = null;

    /** @type {Array<Record<string, any>>} */
    const savedArtifacts = [];
    const extracted = extractArtifactsFromStream(finalText);

    if (chat) {
      for (const item of extracted.completed) {
        const rec = this.artifactStore.saveArtifact({
          chatId: chat.id,
          identifier: item.identifier,
          title: item.title,
          filename: item.filename,
          mimeType: item.mimeType,
          language: item.language,
          content: item.content,
          providerId: cur.providerId
        });
        savedArtifacts.push(rec);
      }

      if (Array.isArray(payload.artifacts)) {
        for (const domArt of payload.artifacts) {
          if (!domArt || !domArt.content) continue;
          const cleanTitle = sanitizeDisplayUnicode(domArt.title || domArt.filename || 'Artifact');
          const cleanContent = sanitizeDisplayUnicode(domArt.content);
          const dupIdx = savedArtifacts.findIndex((s) => s.title === cleanTitle || (domArt.filename && s.filename === domArt.filename));
          if (dupIdx >= 0 && savedArtifacts[dupIdx].byteLength >= Buffer.byteLength(cleanContent, 'utf8')) {
            continue;
          }
          const rec = this.artifactStore.saveArtifact({
            chatId: chat.id,
            identifier: /** @type {any} */ (domArt).identifier,
            title: cleanTitle,
            filename: domArt.filename,
            type: domArt.type,
            language: domArt.language,
            content: cleanContent,
            providerId: cur.providerId
          });
          if (dupIdx >= 0) savedArtifacts[dupIdx] = rec;
          else savedArtifacts.push(rec);
        }
      }

      if (Array.isArray(payload.images)) {
        let imgIdx = 0;
        for (const img of payload.images) {
          if (!img) continue;
          let buf = null;
          let mimeType = 'image/png';
          if (typeof img.dataUrl === 'string' && img.dataUrl.startsWith('data:image/')) {
            const m = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(img.dataUrl);
            if (m) {
              mimeType = m[1].toLowerCase();
              buf = Buffer.from(m[2], 'base64');
            }
          } else if (img.src && this.bridge && typeof this.bridge.downloadImageFromPartition === 'function') {
            const fetched = await this.bridge.downloadImageFromPartition(cur.partition, img.src);
            if (fetched && fetched.buffer) {
              buf = fetched.buffer;
              mimeType = fetched.mimeType || 'image/png';
            }
          }
          if (buf && buf.length > 0) {
            imgIdx += 1;
            const ext = mimeType.includes('jpeg') ? 'jpg' : (mimeType.split('/')[1] || 'png');
            const rec = this.artifactStore.saveArtifact({
              chatId: chat.id,
              title: img.alt || `Generated Image ${imgIdx}`,
              filename: `generated-image-${imgIdx}.${ext}`,
              mimeType,
              binaryBuffer: buf,
              providerId: cur.providerId
            });
            savedArtifacts.push(rec);
          }
        }
      }

      const finalThinking = clampThinkingText(payload.thinking || cur.thinkingText || '');
      const mergedTools = normalizeUnifiedToolCalls(
        (Array.isArray(payload.toolCalls) && payload.toolCalls.length > 0) ? payload.toolCalls : cur.toolCalls,
        { markAllDone: true }
      );
      const thinkEnd = cur.thinkingEndedAt || Date.now();
      const thinkingDurationSec = (finalThinking || cur.thinkingStartedAt)
        ? Math.max(1, Math.round((thinkEnd - (cur.thinkingStartedAt || cur.startedAt)) / 1000))
        : 0;

      const syncedKey = `${cur.providerId}::${cur.accountId}`;
      chat.activeProvider = cur.providerId;
      chat.activeAccountId = cur.accountId;
      chat.syncedViewKey = syncedKey;
      chat.syncedStyleSignature = cur.styleSignature || '';
      this.viewActiveChatId.set(syncedKey, chat.id);
      chat.messages.push({
        id: makeId('umsg'),
        role: 'assistant',
        text: finalText,
        displayMarkdown: extracted.displayMarkdown || finalText,
        thinking: finalThinking || undefined,
        thinkingDurationSec: thinkingDurationSec || undefined,
        toolCalls: mergedTools.length > 0 ? mergedTools : undefined,
        providerId: cur.providerId,
        providerName: cur.providerName,
        accountId: cur.accountId,
        accountLabel: cur.accountLabel,
        handedOffFrom: cur.handedOffFrom,
        artifacts: savedArtifacts.map((r) => ({
          id: r.id,
          title: r.title,
          filename: r.filename,
          mimeType: r.mimeType,
          language: r.language,
          isRichVisual: r.isRichVisual,
          filePath: r.filePath
        })),
        status: 'complete',
        createdAt: Date.now()
      });
      refreshChatMemory(chat, this.artifactStore.listForChat(chat.id));
      chat.updatedAt = Date.now();
      this._saveState();
    }

    if (savedArtifacts.length > 0) {
      const richVisuals = savedArtifacts.filter((a) => a.isRichVisual);
      const primary = richVisuals.length > 0
        ? richVisuals[richVisuals.length - 1]
        : savedArtifacts[savedArtifacts.length - 1];
      this.openArtifact(primary.id, { mode: primary.isRichVisual ? 'preview' : 'code' });
    } else if (this.artifactDrawer.status === 'streaming') {
      this.closeArtifactDrawer({ silent: true });
    }

    this._emitState();
    cur.settle({ ok: true, state: this.getState() });
  }

  _emitState() {
    if (this.onStateChange) {
      this.onStateChange(this.getState());
    }
  }
}

module.exports = {
  KNITZ_V1_POOL,
  STANDALONE_PROVIDERS,
  ALL_UNIFIED_MODELS,
  compileUnifiedThreadHandoff,
  UnifiedChatController
};
