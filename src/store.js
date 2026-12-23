// @ts-check
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { readJsonFileSafely, keepDamagedFile } = require('./safe-json');
const {
  DEFAULT_WRITING_STYLE_PRESET,
  normalizeWritingStyleConfig
} = require('./writing-style');

const PROVIDERS = {
  claude: {
    id: 'claude',
    name: 'Claude',
    shortName: 'Claude',
    url: 'https://claude.ai/new',
    homeUrl: 'https://claude.ai/',
    loginUrl: 'https://claude.ai/login',
    color: '#D97757',
    defaultLimitHours: 5,
    defaultMessageBudget: 45,
    description: 'Anthropic Claude (5h rolling session window)',
    maker: 'by Anthropic',
    beta: false
  },
  gpt: {
    id: 'gpt',
    name: 'ChatGPT',
    shortName: 'ChatGPT',
    url: 'https://chatgpt.com/',
    homeUrl: 'https://chatgpt.com/',
    loginUrl: 'https://chatgpt.com/auth/login',
    color: '#10A37F',
    defaultLimitHours: 5,
    defaultMessageBudget: 40,
    description: 'OpenAI ChatGPT (3h–5h rolling window)',
    maker: 'by OpenAI',
    beta: false
  },
  gemini: {
    id: 'gemini',
    name: 'Gemini',
    shortName: 'Gemini',
    url: 'https://gemini.google.com/app',
    homeUrl: 'https://gemini.google.com/app',
    loginUrl: 'https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fgemini.google.com%2Fapp',
    color: '#4E86F5',
    defaultLimitHours: 24,
    defaultMessageBudget: 50,
    description: 'Google Gemini (daily / rolling window)',
    maker: 'by Google',
    beta: false
  },
  // Beta: these sites have not been tested with signed-in accounts yet. Sign-in is detected from
  // the page (see src/providers/selectors.js), and the limits below are rough starting points the
  // user can change in Settings.
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    shortName: 'DeepSeek',
    url: 'https://chat.deepseek.com/',
    homeUrl: 'https://chat.deepseek.com/',
    loginUrl: 'https://chat.deepseek.com/sign_in',
    color: '#4D6BFE',
    defaultLimitHours: 24,
    defaultMessageBudget: 100,
    description: 'DeepSeek chat (no published message limit; daily window)',
    maker: 'by DeepSeek',
    beta: true,
    notice: 'DeepSeek says it stores your chats on servers in China.'
  },
  qwen: {
    id: 'qwen',
    name: 'Qwen',
    shortName: 'Qwen',
    url: 'https://chat.qwen.ai/',
    homeUrl: 'https://chat.qwen.ai/',
    loginUrl: 'https://chat.qwen.ai/auth?action=signin',
    color: '#615CED',
    defaultLimitHours: 24,
    defaultMessageBudget: 100,
    description: 'Qwen Chat by Alibaba (daily window)',
    maker: 'by Alibaba',
    beta: true
  },
  grok: {
    id: 'grok',
    name: 'Grok',
    shortName: 'Grok',
    url: 'https://grok.com/',
    homeUrl: 'https://grok.com/',
    loginUrl: 'https://grok.com/',
    color: '#9CA3AF',
    defaultLimitHours: 2,
    defaultMessageBudget: 15,
    description: 'xAI Grok (short rolling window on the free plan)',
    maker: 'by xAI',
    beta: true
  }
};

const PROVIDER_IDS = Object.keys(PROVIDERS);

const GOOGLE_SSO_URL = 'https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fgemini.google.com%2Fapp';

const AVATAR_COLORS = [
  '#475569', '#0F766E', '#B45309', '#1D4ED8', '#3F6212',
  '#9F1239', '#0369A1', '#57534E', '#047857', '#A16207'
];

const SEVEN_DAYS_MS = 7 * 24 * 3600 * 1000;

/**
 * True when the account has a real login session for this AI.
 * Gemini rides on the Google login.
 */
function isSignedIn(account, providerId) {
  const auth = (account && account.authStatus) || {};
  if (providerId === 'gemini') return Boolean(auth.gemini);
  return Boolean(auth[providerId]);
}

function createEmptyProviderUsage() {
  return {
    timestamps: [],
    lastUsedAt: null,
    cooldownUntil: null,
    cooldownReason: null,
    // Where cooldownUntil came from: 'provider' (the AI said when), 'user' (typed a duration),
    // 'estimate' (worked out from the configured window), or null for older saved data
    cooldownSource: null,
    // The last "out of messages" notice read off the page: { text, at }. While it stays on screen
    // it must not restart the timer or nag again, until the account sends another message.
    lastLimitNotice: null,
    // When the user last said "Ready now": later automatic steps must not mark it out of messages again
    markedReadyAt: null,
    remoteUsage: null // { percent: number|null, label: string|null, resetText: string|null, updatedAt: number }
  };
}

// An account whose name is an email address signs in with that address
function emailFromLabel(label) {
  const clean = String(label || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) ? clean : '';
}

/**
 * @param {{ id?: string, label: string, email?: string, color: string, source?: string, firefoxProfile?: any, now?: number }} options
 */
function createAccountObject({ id, label, email = '', color, source = 'manual', firefoxProfile = null, now = Date.now() }) {
  const acctId = id || crypto.randomBytes(6).toString('hex');
  return {
    id: acctId,
    partition: `persist:acct_${acctId}`,
    label: (label || email || 'Account').trim(),
    email: (email || '').trim() || emailFromLabel(label),
    color: color || AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    source,
    firefoxProfile: firefoxProfile || null, // { name: string, dir: string } | null
    createdAt: now,
    enabledProviders: Object.fromEntries(PROVIDER_IDS.map((pid) => [pid, true])),
    authStatus: {
      google: false,
      ...Object.fromEntries(PROVIDER_IDS.map((pid) => [pid, false]))
    },
    usage: Object.fromEntries(PROVIDER_IDS.map((pid) => [pid, createEmptyProviderUsage()]))
  };
}

function parseBulkAccountsInput(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];
  const lines = rawText
    .split(/[\r\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const results = [];
  const seenKeys = new Set();
  const emailRegex = /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/;

  for (let line of lines) {
    // Strip leading list numbering like "1. " or "- "
    line = line.replace(/^\s*(?:\d+[.)]\s*|[-*•]\s*)/, '').trim();
    if (!line) continue;

    const match = line.match(emailRegex);
    if (match) {
      const email = match[1].toLowerCase();
      if (seenKeys.has(email)) continue;
      seenKeys.add(email);

      // Check if user wrote "Label <email>" or "email - Label"
      const remainder = line
        .replace(match[1], '')
        .replace(/[<>()[\]\-\u2013\u2014:|]/g, ' ')
        .trim();
      const label = remainder ? `${remainder} (${email})` : email;
      results.push({ label, email });
    } else {
      const key = `label:${line.toLowerCase()}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      results.push({ label: line, email: '' });
    }
  }
  return results;
}

/**
 * Try to parse human reset strings seen on Claude / ChatGPT / Gemini banners, e.g.:
 * - "resets at 3:00 PM" / "until 4:15 PM" / "after 14:30"
 * - "in 2 hours 15 minutes" / "in 45 minutes" / "in 3h"
 */
function parseDetectedResetTime(text, now = Date.now()) {
  if (!text || typeof text !== 'string') return null;

  // Relative pattern: "in X hours Y minutes" or "in X minutes"
  const relHoursMatch = text.match(/\bin\s+(\d+)\s*(?:hours?|hrs?|h)(?:\s*(?:and\s*)?(\d+)\s*(?:minutes?|mins?|m))?/i);
  if (relHoursMatch) {
    const hrs = parseInt(relHoursMatch[1], 10) || 0;
    const mins = parseInt(relHoursMatch[2], 10) || 0;
    if (hrs > 0 || mins > 0) {
      return now + (hrs * 3600 + mins * 60) * 1000;
    }
  }
  const relMinsMatch = text.match(/\bin\s+(\d+)\s*(?:minutes?|mins?|m)\b/i);
  if (relMinsMatch) {
    const mins = parseInt(relMinsMatch[1], 10) || 0;
    if (mins > 0) return now + mins * 60 * 1000;
  }

  // Clock time pattern: "(?:resets?|until|after|at|by)\s+(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?"
  const clockMatch = text.match(/\b(?:resets?(?:\s+at)?|until|after|at|available\s+at)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i);
  if (clockMatch) {
    let hour = parseInt(clockMatch[1], 10);
    const minute = clockMatch[2] ? parseInt(clockMatch[2], 10) : 0;
    const meridiem = clockMatch[3] ? clockMatch[3].toLowerCase() : null;

    if (!meridiem && clockMatch[2] == null) {
      // Avoid false positives like "at 5" without AM/PM or colon
      return null;
    }
    if (meridiem === 'pm' && hour < 12) hour += 12;
    if (meridiem === 'am' && hour === 12) hour = 0;
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      const target = new Date(now);
      target.setHours(hour, minute, 0, 0);
      if (target.getTime() <= now) {
        target.setDate(target.getDate() + 1);
      }
      return target.getTime();
    }
  }

  return null;
}

class AccountStore {
  constructor(filePath, contextEngine = null) {
    this.filePath = filePath;
    this.contextEngine = contextEngine;
    this.state = this._loadOrInitialize();
    // The account each AI was on before its current one (for the "go back" shortcut). Kept in
    // memory only: it is about this session's navigation.
    this.previousAccountByProvider = {};
  }

  setContextEngine(contextEngine) {
    this.contextEngine = contextEngine;
  }

  _defaultState() {
    const firstAccount = createAccountObject({
      label: 'Account 1',
      color: AVATAR_COLORS[0],
      source: 'default'
    });
    const providerSettings = {};
    for (const pid of PROVIDER_IDS) {
      providerSettings[pid] = {
        limitHours: PROVIDERS[pid].defaultLimitHours,
        messageBudget: PROVIDERS[pid].defaultMessageBudget
      };
    }
    return {
      version: 1,
      activeProvider: 'claude',
      activeAccountByProvider: Object.fromEntries(PROVIDER_IDS.map((pid) => [pid, firstAccount.id])),
      preferences: {
        sidebarCollapsed: false,
        collapseAiSidebarByDefault: true,
        disableAiMemory: true,
        autoSwitchOnLimitDetected: false,
        autoAdvanceRapidAdd: false,
        autoFillLoginEmail: true,
        autoConnectSso: true,
        syncAccountSwitchAcrossProviders: false,
        hideSetupCallout: false,
        // First-run tutorial (src/ui/onboarding.js) has been shown
        onboardingCompleted: false,
        signInBrowser: 'auto',
        skippedUpdateVersion: '',
        knitzV1DisclosureAccepted: false,
        unifiedChatEnabled: true,
        artifactsDir: '',
        writingStylePreset: DEFAULT_WRITING_STYLE_PRESET,
        writingStyleCustom: ''
      },
      providerSettings,
      accounts: [firstAccount]
    };
  }

  _loadOrInitialize() {
    try {
      // A damaged file is kept aside (never overwritten), so accounts can still be recovered
      const { data } = readJsonFileSafely(this.filePath);
      if (data) return this._normalizeState(data);
    } catch (err) {
      console.error('Failed to read state file, initializing fresh state:', err);
      keepDamagedFile(this.filePath);
    }
    const initial = this._defaultState();
    this._saveToDisk(initial);
    return initial;
  }

  _normalizeState(raw) {
    const base = this._defaultState();
    const state = {
      ...base,
      ...raw,
      preferences: { ...base.preferences, ...(raw.preferences || {}) },
      providerSettings: { ...base.providerSettings },
      activeAccountByProvider: { ...base.activeAccountByProvider, ...(raw.activeAccountByProvider || {}) }
    };

    // The tutorial is for new installs. A saved file from before it existed belongs to someone
    // who already uses Knitz, so they don't get it after updating (Settings > Help replays it).
    if (!raw.preferences || typeof raw.preferences.onboardingCompleted !== 'boolean') {
      state.preferences.onboardingCompleted = true;
    }

    if (raw.providerSettings) {
      for (const pid of PROVIDER_IDS) {
        if (raw.providerSettings[pid]) {
          state.providerSettings[pid] = {
            ...base.providerSettings[pid],
            ...raw.providerSettings[pid]
          };
        }
      }
    }

    if (Array.isArray(raw.accounts) && raw.accounts.length > 0) {
      state.accounts = raw.accounts.map((acct, idx) => {
        const normalized = createAccountObject({
          id: acct.id,
          label: acct.label || acct.email || `Account ${idx + 1}`,
          email: acct.email || '',
          color: acct.color || AVATAR_COLORS[idx % AVATAR_COLORS.length],
          source: acct.source || 'manual',
          firefoxProfile: acct.firefoxProfile || null,
          now: acct.createdAt || Date.now()
        });
        normalized.enabledProviders = { ...normalized.enabledProviders, ...(acct.enabledProviders || {}) };
        normalized.authStatus = { ...normalized.authStatus, ...(acct.authStatus || {}) };
        for (const pid of PROVIDER_IDS) {
          const u = (acct.usage && acct.usage[pid]) || {};
          normalized.usage[pid] = {
            ...createEmptyProviderUsage(),
            ...u,
            timestamps: Array.isArray(u.timestamps) ? u.timestamps.filter((t) => typeof t === 'number') : []
          };
        }
        return normalized;
      });
    }

    const normalizedStyle = normalizeWritingStyleConfig(state.preferences);
    state.preferences.writingStylePreset = normalizedStyle.preset;
    state.preferences.writingStyleCustom = normalizedStyle.custom;

    if (!PROVIDER_IDS.includes(state.activeProvider)) {
      state.activeProvider = 'claude';
    }
    this._ensureValidActiveAccounts(state);
    return state;
  }

  _ensureValidActiveAccounts(state = this.state) {
    for (const pid of PROVIDER_IDS) {
      const enabled = state.accounts.filter((a) => a.enabledProviders[pid] !== false);
      const pool = enabled.length > 0 ? enabled : state.accounts;
      const currentId = state.activeAccountByProvider[pid];
      if (!pool.some((a) => a.id === currentId)) {
        state.activeAccountByProvider[pid] = pool[0] ? pool[0].id : null;
      }
    }
  }

  _saveToDisk(state = this.state) {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
      fs.renameSync(tmp, this.filePath);
    } catch (err) {
      console.error('Failed saving state:', err);
    }
  }

  save() {
    this._saveToDisk(this.state);
  }

  _isUntouchedDefaultPlaceholder(acct) {
    if (!acct || acct.source !== 'default' || acct.email) return false;
    if (acct.label !== 'Account 1') return false;
    const anyAuth = Object.values(acct.authStatus || {}).some(Boolean);
    if (anyAuth) return false;
    for (const pid of PROVIDER_IDS) {
      const u = acct.usage[pid];
      if (u.lastUsedAt || u.cooldownUntil || (u.timestamps && u.timestamps.length > 0)) {
        return false;
      }
    }
    return true;
  }

  getAccounts() {
    return this.state.accounts;
  }

  getAccountById(accountId) {
    return this.state.accounts.find((a) => a.id === accountId) || null;
  }

  getActiveProvider() {
    return this.state.activeProvider;
  }

  getActiveAccount(providerId = this.state.activeProvider) {
    const id = this.state.activeAccountByProvider[providerId];
    return this.getAccountById(id) || this.state.accounts[0] || null;
  }

  /** The account this AI was on before the current one, if it still exists and is enabled. */
  getPreviousAccount(providerId = this.state.activeProvider) {
    const acct = this.getAccountById(this.previousAccountByProvider[providerId]);
    const current = this.state.activeAccountByProvider[providerId];
    if (!acct || acct.id === current || acct.enabledProviders[providerId] === false) return null;
    return acct;
  }

  setActiveProvider(providerId) {
    if (!PROVIDER_IDS.includes(providerId)) return false;
    this.state.activeProvider = providerId;
    this._ensureValidActiveAccounts();
    this.save();
    return true;
  }

  setActiveAccount(accountId, providerId = this.state.activeProvider) {
    const acct = this.getAccountById(accountId);
    if (!acct) return null;
    const pids = this.state.preferences.syncAccountSwitchAcrossProviders ? PROVIDER_IDS : [providerId];
    for (const pid of pids) {
      const before = this.state.activeAccountByProvider[pid];
      if (before && before !== acct.id) this.previousAccountByProvider[pid] = before;
      this.state.activeAccountByProvider[pid] = acct.id;
    }
    this.save();
    return acct;
  }

  /**
   * @param {{ label?: string, email?: string, source?: string, firefoxProfile?: any, activate?: boolean }} [options]
   */
  addAccount({ label, email = '', source = 'manual', firefoxProfile = null, activate = true } = {}) {
    const index = this.state.accounts.length + 1;
    const color = AVATAR_COLORS[(index - 1) % AVATAR_COLORS.length];
    const cleanEmail = (email || '').trim().toLowerCase();

    if (firefoxProfile && firefoxProfile.dir) {
      const existingByProfile = this.state.accounts.find(
        (a) => a.firefoxProfile && a.firefoxProfile.dir === firefoxProfile.dir
      );
      if (existingByProfile) {
        if (cleanEmail && !existingByProfile.email) {
          this.updateAccount(existingByProfile.id, { email: cleanEmail });
        }
        if (activate) {
          for (const pid of PROVIDER_IDS) {
            this.state.activeAccountByProvider[pid] = existingByProfile.id;
          }
          this.save();
        }
        return { account: existingByProfile, created: false };
      }
    }

    if (cleanEmail) {
      const existing = this.state.accounts.find((a) => a.email && a.email.toLowerCase() === cleanEmail);
      if (existing) {
        if (firefoxProfile && !existing.firefoxProfile) {
          existing.firefoxProfile = firefoxProfile;
        }
        if (activate) {
          for (const pid of PROVIDER_IDS) {
            this.state.activeAccountByProvider[pid] = existing.id;
          }
          this.save();
        }
        return { account: existing, created: false };
      }
    }

    const acct = createAccountObject({
      label: (label || cleanEmail || `Account ${index}`).trim(),
      email: cleanEmail,
      color,
      source,
      firefoxProfile
    });
    this.state.accounts.push(acct);

    if (activate) {
      for (const pid of PROVIDER_IDS) {
        this.state.activeAccountByProvider[pid] = acct.id;
      }
    }
    this.save();
    return { account: acct, created: true };
  }

  addBulkAccounts(rawText, { source = 'bulk' } = {}) {
    const parsed = parseBulkAccountsInput(rawText);
    if (parsed.length === 0) {
      return { added: [], skippedCount: 0 };
    }

    // Remove untouched initial placeholder if user is importing real accounts
    if (this.state.accounts.length === 1 && this._isUntouchedDefaultPlaceholder(this.state.accounts[0])) {
      this.state.accounts = [];
    }

    const added = [];
    let skippedCount = 0;

    for (const item of parsed) {
      const cleanEmail = (item.email || '').toLowerCase();
      if (cleanEmail && this.state.accounts.some((a) => a.email && a.email.toLowerCase() === cleanEmail)) {
        skippedCount++;
        continue;
      }
      if (!cleanEmail && this.state.accounts.some((a) => a.label.toLowerCase() === item.label.toLowerCase())) {
        skippedCount++;
        continue;
      }
      const idx = this.state.accounts.length;
      const acct = createAccountObject({
        label: item.label,
        email: cleanEmail,
        color: AVATAR_COLORS[idx % AVATAR_COLORS.length],
        source
      });
      this.state.accounts.push(acct);
      added.push(acct);
    }

    this._ensureValidActiveAccounts();
    if (added.length > 0 && !this.getActiveAccount()) {
      for (const pid of PROVIDER_IDS) {
        this.state.activeAccountByProvider[pid] = added[0].id;
      }
    }
    this.save();
    return { added, skippedCount };
  }

  updateAccount(accountId, patch = {}) {
    const acct = this.getAccountById(accountId);
    if (!acct) return null;
    if (typeof patch.label === 'string' && patch.label.trim()) {
      acct.label = patch.label.trim();
      if (!acct.email && typeof patch.email !== 'string') acct.email = emailFromLabel(acct.label);
    }
    const nextEmail = typeof patch.email === 'string' ? patch.email.trim().toLowerCase() : null;
    const emailTaken = Boolean(nextEmail) && this.state.accounts.some(
      (a) => a.id !== acct.id && (a.email || '').toLowerCase() === nextEmail
    );
    // Two accounts with one email would be impossible to tell apart: keep the old email
    if (nextEmail !== null && !emailTaken) {
      acct.email = nextEmail;
      // Auto-upgrade generic "Account N" label when email is discovered!
      if (acct.email && /^Account\s+\d+$/i.test(acct.label)) {
        acct.label = acct.email;
      }
    }
    if (typeof patch.color === 'string' && patch.color.trim()) {
      acct.color = patch.color.trim();
    }
    if (patch.enabledProviders && typeof patch.enabledProviders === 'object') {
      acct.enabledProviders = { ...acct.enabledProviders, ...patch.enabledProviders };
    }
    if (patch.authStatus && typeof patch.authStatus === 'object') {
      acct.authStatus = { ...acct.authStatus, ...patch.authStatus };
    }
    if ('firefoxProfile' in patch) {
      acct.firefoxProfile = patch.firefoxProfile || null;
    }
    this._ensureValidActiveAccounts();
    this.save();
    return acct;
  }

  removeAccount(accountId) {
    const idx = this.state.accounts.findIndex((a) => a.id === accountId);
    if (idx === -1) return null;
    const [removed] = this.state.accounts.splice(idx, 1);
    if (this.state.accounts.length === 0) {
      const replacement = createAccountObject({
        label: 'Account 1',
        color: AVATAR_COLORS[0],
        source: 'default'
      });
      this.state.accounts.push(replacement);
    }
    this._ensureValidActiveAccounts();
    this.save();
    return removed;
  }

  /**
   * An account that is not signed in to an AI can never have hit that AI's limit.
   * Clears leftover "resting" timers on such accounts. Returns true if anything changed.
   */
  clearCooldownsForSignedOutAccounts() {
    let changed = false;
    for (const acct of this.state.accounts) {
      for (const pid of PROVIDER_IDS) {
        const u = acct.usage[pid];
        if (u && u.cooldownUntil && !isSignedIn(acct, pid)) {
          u.cooldownUntil = null;
          u.cooldownReason = null;
          u.cooldownSource = null;
          // markCooldown stamps lastUsedAt; drop it too if no message was ever really sent
          if (!u.timestamps || u.timestamps.length === 0) u.lastUsedAt = null;
          changed = true;
        }
      }
    }
    if (changed) this.save();
    return changed;
  }

  updatePreferences(patch = {}) {
    // Only known settings, with the right type: a stray key or a string "false" must not stick
    const clean = {};
    const defaults = this._defaultState().preferences;
    for (const [key, value] of Object.entries(patch || {})) {
      if (!(key in defaults)) continue;
      if (typeof value !== typeof defaults[key]) continue;
      clean[key] = value;
    }
    this.state.preferences = { ...this.state.preferences, ...clean };
    const normalizedStyle = normalizeWritingStyleConfig(this.state.preferences);
    this.state.preferences.writingStylePreset = normalizedStyle.preset;
    this.state.preferences.writingStyleCustom = normalizedStyle.custom;
    this.save();
    return this.state.preferences;
  }

  updateProviderSettings(providerId, patch = {}) {
    if (!PROVIDER_IDS.includes(providerId)) return null;
    const cur = this.state.providerSettings[providerId];
    const next = { ...cur };
    if (patch.limitHours != null) {
      const val = Number(patch.limitHours);
      if (Number.isFinite(val) && val >= 0.25 && val <= 720) {
        next.limitHours = val;
      }
    }
    if (patch.messageBudget != null) {
      const val = Math.round(Number(patch.messageBudget));
      if (Number.isFinite(val) && val >= 1 && val <= 10000) {
        next.messageBudget = val;
      }
    }
    this.state.providerSettings[providerId] = next;
    this.save();
    return next;
  }

  recordMessageSent(accountId, providerId, now = Date.now()) {
    const acct = this.getAccountById(accountId);
    if (!acct || !PROVIDER_IDS.includes(providerId)) return null;
    const u = acct.usage[providerId];

    // Debounce duplicate network hooks within 1.5 seconds
    const lastTs = u.timestamps.length > 0 ? u.timestamps[u.timestamps.length - 1] : 0;
    if (now - lastTs < 1500) {
      return u;
    }

    u.timestamps.push(now);
    u.timestamps = u.timestamps.filter((ts) => ts > now - SEVEN_DAYS_MS);
    u.lastUsedAt = now;

    // If cooldown had already expired, clear stale fields
    if (u.cooldownUntil && u.cooldownUntil <= now) {
      u.cooldownUntil = null;
      u.cooldownReason = null;
      u.cooldownSource = null;
    }
    this.save();
    return u;
  }

  updateRemoteUsage(accountId, providerId, remotePatch = {}, now = Date.now()) {
    const acct = this.getAccountById(accountId);
    if (!acct || !PROVIDER_IDS.includes(providerId)) return null;
    const u = acct.usage[providerId];
    u.remoteUsage = {
      ...(u.remoteUsage || {}),
      ...remotePatch,
      updatedAt: now
    };
    this.save();
    return u.remoteUsage;
  }

  markCooldown(accountId, providerId, { until = null, durationHours = null, resetText = null, reason = 'Limit reached', now = Date.now() } = {}) {
    const acct = this.getAccountById(accountId);
    if (!acct || !PROVIDER_IDS.includes(providerId)) return null;
    const u = acct.usage[providerId];
    const limitHours = durationHours != null ? Number(durationHours) : this.state.providerSettings[providerId].limitHours;
    const limitMs = limitHours * 3600 * 1000;

    let targetUntil = until;
    let source = until ? 'provider' : null;
    if (!targetUntil && resetText) {
      targetUntil = parseDetectedResetTime(resetText, now);
      if (targetUntil) source = 'provider';
    }
    if (!targetUntil) {
      // Check if an active rolling window started earlier and still has >= 10 mins remaining
      const windowTimestamps = (u.timestamps || []).filter((ts) => ts > now - limitMs);
      if (windowTimestamps.length > 0) {
        const rollingReset = windowTimestamps[0] + limitMs;
        if (rollingReset - now >= 10 * 60 * 1000) {
          targetUntil = rollingReset;
        }
      }
    }
    if (!targetUntil || targetUntil <= now) {
      targetUntil = now + limitMs;
      source = null;
    }

    // Already resting: a guess must not move the time we already have (only the AI's own
    // reset time, or a duration the user typed, may change it)
    const alreadyResting = Boolean(u.cooldownUntil && u.cooldownUntil > now);
    if (alreadyResting && source !== 'provider' && durationHours == null) {
      return u;
    }

    u.cooldownUntil = targetUntil;
    u.cooldownReason = reason;
    u.cooldownSource = source || (durationHours != null ? 'user' : 'estimate');
    if (!u.lastUsedAt) u.lastUsedAt = now;
    this.save();
    return u;
  }

  /**
   * True when this "out of messages" text is the same notice already handled and the account
   * has not sent a message since: it is just still on screen (an old chat, or after "Ready now").
   */
  isRepeatLimitNotice(accountId, providerId, text) {
    const acct = this.getAccountById(accountId);
    if (!acct || !PROVIDER_IDS.includes(providerId)) return false;
    const u = acct.usage[providerId];
    const seen = u.lastLimitNotice;
    if (!seen || !seen.text || seen.text !== String(text || '').trim()) return false;
    const lastSent = u.timestamps && u.timestamps.length > 0 ? u.timestamps[u.timestamps.length - 1] : 0;
    return lastSent <= seen.at;
  }

  noteLimitNotice(accountId, providerId, text, now = Date.now()) {
    const acct = this.getAccountById(accountId);
    if (!acct || !PROVIDER_IDS.includes(providerId)) return;
    const clean = String(text || '').trim().slice(0, 300);
    if (!clean) return;
    acct.usage[providerId].lastLimitNotice = { text: clean, at: now };
    this.save();
  }

  clearCooldown(accountId, providerId, { resetWindowUsage = false, byUser = false, now = Date.now() } = {}) {
    const acct = this.getAccountById(accountId);
    if (!acct || !PROVIDER_IDS.includes(providerId)) return null;
    const u = acct.usage[providerId];
    u.cooldownUntil = null;
    u.cooldownReason = null;
    u.cooldownSource = null;
    if (byUser) u.markedReadyAt = now;
    if (resetWindowUsage) {
      u.timestamps = [];
      u.lastUsedAt = null;
      u.remoteUsage = null;
    }
    this.save();
    return u;
  }

  computeProviderStatus(account, providerId, now = Date.now()) {
    const settings = this.state.providerSettings[providerId] || {
      limitHours: PROVIDERS[providerId].defaultLimitHours,
      messageBudget: PROVIDERS[providerId].defaultMessageBudget
    };
    const limitMs = settings.limitHours * 3600 * 1000;
    const u = (account.usage && account.usage[providerId]) || createEmptyProviderUsage();

    const windowMessages = (u.timestamps || []).filter((ts) => ts > now - limitMs);
    const windowCount = windowMessages.length;

    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const todayTs = startOfToday.getTime();
    const todayCount = (u.timestamps || []).filter((ts) => ts >= todayTs).length;

    const isCooldown = Boolean(u.cooldownUntil && u.cooldownUntil > now);
    const usedByTimestamp = Boolean(u.lastUsedAt && now - u.lastUsedAt < limitMs);
    const isUsedInWindow = windowCount > 0 || usedByTimestamp;

    let status = 'fresh'; // 'fresh' | 'used' | 'cooldown'
    let resetsAt = null;
    let remainingMs = 0;

    if (isCooldown) {
      status = 'cooldown';
      resetsAt = u.cooldownUntil;
      remainingMs = Math.max(0, u.cooldownUntil - now);
    } else if (isUsedInWindow) {
      status = 'used';
      const lastTouch = windowMessages.length > 0 ? windowMessages[windowMessages.length - 1] : u.lastUsedAt;
      const firstTouch = windowMessages.length > 0 ? windowMessages[0] : u.lastUsedAt;
      resetsAt = firstTouch + limitMs;
      const fullyFreshAt = lastTouch + limitMs;
      remainingMs = Math.max(0, resetsAt - now);
      return {
        status,
        signedIn: isSignedIn(account, providerId),
        windowCount,
        todayCount,
        limitHours: settings.limitHours,
        messageBudget: settings.messageBudget,
        lastUsedAt: u.lastUsedAt,
        resetsAt,
        fullyFreshAt,
        remainingMs,
        cooldownReason: null,
        cooldownSource: null,
        remoteUsage: this._freshRemoteUsage(u.remoteUsage, limitMs, now),
        percent: this._computePercent(status, windowCount, settings.messageBudget, u.remoteUsage, limitMs, now)
      };
    }

    return {
      status,
      signedIn: isSignedIn(account, providerId),
      windowCount,
      todayCount,
      limitHours: settings.limitHours,
      messageBudget: settings.messageBudget,
      lastUsedAt: u.lastUsedAt,
      resetsAt,
      fullyFreshAt: resetsAt,
      remainingMs,
      cooldownReason: isCooldown ? u.cooldownReason : null,
      cooldownSource: isCooldown ? (u.cooldownSource || null) : null,
      remoteUsage: this._freshRemoteUsage(u.remoteUsage, limitMs, now),
      percent: this._computePercent(status, windowCount, settings.messageBudget, u.remoteUsage, limitMs, now)
    };
  }

  _freshRemoteUsage(remoteUsage, limitMs, now) {
    if (!remoteUsage || !remoteUsage.updatedAt) return null;
    if (now - remoteUsage.updatedAt > limitMs) return null;
    return remoteUsage;
  }

  _computePercent(status, windowCount, budget, remoteUsage, limitMs, now) {
    if (status === 'cooldown') return 100;
    const freshRemote = this._freshRemoteUsage(remoteUsage, limitMs, now);
    if (freshRemote && typeof freshRemote.percent === 'number') {
      return Math.max(0, Math.min(100, Math.round(freshRemote.percent)));
    }
    if (windowCount === 0) return 0;
    if (!budget || budget <= 0) return 0;
    return Math.min(99, Math.round((windowCount / budget) * 100));
  }

  /**
   * Smart Next-Available Account Switcher:
   * 1. Prefer accounts completely UNUSED during this AI's limit window (status === 'fresh')
   *    in round-robin order starting after currentAccountId.
   * 2. Fallback to available (non-cooldown) accounts with the lowest usage in the current window.
   * 3. If all accounts are on cooldown, report which account resets soonest.
   */
  findNextAvailableAccount(providerId = this.state.activeProvider, { currentAccountId = null, now = Date.now() } = {}) {
    const enabled = this.state.accounts.filter((a) => a.enabledProviders[providerId] !== false);
    const basePool = enabled.length > 0 ? enabled : this.state.accounts;
    // Only rotate between accounts that are actually signed in to this AI.
    // If none are signed in yet, rotate between all of them so the user can sign in.
    const signedInPool = basePool.filter((a) => isSignedIn(a, providerId));
    const pool = signedInPool.length > 0 ? signedInPool : basePool;
    if (pool.length === 0) {
      return { account: null, tier: 'empty', soonestAccount: null, resetsInMs: 0 };
    }

    const curId = currentAccountId || this.state.activeAccountByProvider[providerId];
    const startIdx = pool.findIndex((a) => a.id === curId);

    // Build circular order starting right after current account
    const ordered = [];
    for (let offset = 1; offset <= pool.length; offset++) {
      const idx = startIdx >= 0 ? (startIdx + offset) % pool.length : offset - 1;
      ordered.push(pool[idx]);
    }

    const evaluated = ordered.map((acct) => ({
      account: acct,
      info: this.computeProviderStatus(acct, providerId, now)
    }));

    // Tier 1: Completely fresh / unused for the duration of the AI's limit (excluding current first)
    const freshOther = evaluated.find((e) => e.account.id !== curId && e.info.status === 'fresh');
    if (freshOther) {
      return {
        account: freshOther.account,
        info: freshOther.info,
        tier: 'fresh'
      };
    }

    // Check if current itself is fresh and is the only fresh one
    const freshSelf = evaluated.find((e) => e.account.id === curId && e.info.status === 'fresh');
    // Tier 2: Least-used non-cooldown OTHER account
    const usedOthers = evaluated
      .filter((e) => e.account.id !== curId && e.info.status !== 'cooldown')
      .sort((a, b) => {
        if (a.info.windowCount !== b.info.windowCount) {
          return a.info.windowCount - b.info.windowCount;
        }
        return (a.info.lastUsedAt || 0) - (b.info.lastUsedAt || 0);
      });

    if (usedOthers.length > 0) {
      return {
        account: usedOthers[0].account,
        info: usedOthers[0].info,
        tier: 'least_used'
      };
    }

    if (freshSelf) {
      return {
        account: freshSelf.account,
        info: freshSelf.info,
        tier: 'already_on_only_available'
      };
    }

    const usedSelf = evaluated.find((e) => e.account.id === curId && e.info.status !== 'cooldown');
    if (usedSelf) {
      return {
        account: usedSelf.account,
        info: usedSelf.info,
        tier: 'already_on_only_available'
      };
    }

    // Tier 3: Every account is on cooldown -> find soonest reset
    const bySoonest = [...evaluated].sort((a, b) => (a.info.resetsAt || Infinity) - (b.info.resetsAt || Infinity));
    const soonest = bySoonest[0];
    return {
      account: null,
      tier: 'all_cooldown',
      soonestAccount: soonest ? soonest.account : null,
      resetsAt: soonest ? soonest.info.resetsAt : null,
      resetsInMs: soonest ? soonest.info.remainingMs : 0
    };
  }

  switchToNextAvailable(providerId = this.state.activeProvider, { markCurrentLimitHit = false, resetText = null, reason = 'Limit reached', now = Date.now() } = {}) {
    const current = this.getActiveAccount(providerId);
    if (markCurrentLimitHit && current) {
      this.markCooldown(current.id, providerId, { resetText, reason, now });
    }
    const result = this.findNextAvailableAccount(providerId, {
      currentAccountId: current ? current.id : null,
      now
    });
    if (result.account) {
      this.setActiveAccount(result.account.id, providerId);
    }
    return result;
  }

  getSnapshot(now = Date.now()) {
    const accountsWithStats = this.state.accounts.map((acct) => {
      const providerStats = {};
      for (const pid of PROVIDER_IDS) {
        providerStats[pid] = this.computeProviderStatus(acct, pid, now);
      }
      return {
        ...acct,
        providerStats
      };
    });

    const providerSummaries = {};
    for (const pid of PROVIDER_IDS) {
      const enabled = accountsWithStats.filter((a) => a.enabledProviders[pid] !== false);
      const freshCount = enabled.filter((a) => a.providerStats[pid].status === 'fresh').length;
      const availableCount = enabled.filter((a) => a.providerStats[pid].status !== 'cooldown').length;
      const cooldownCount = enabled.filter((a) => a.providerStats[pid].status === 'cooldown').length;
      const signedIn = enabled.filter((a) => a.providerStats[pid].signedIn);
      providerSummaries[pid] = {
        ...PROVIDERS[pid],
        ...this.state.providerSettings[pid],
        totalAccounts: enabled.length,
        freshCount,
        availableCount,
        cooldownCount,
        signedInCount: signedIn.length,
        readyCount: signedIn.filter((a) => a.providerStats[pid].status !== 'cooldown').length,
        restingCount: signedIn.filter((a) => a.providerStats[pid].status === 'cooldown').length
      };
    }

    return {
      now,
      providers: PROVIDERS,
      providerSummaries,
      activeProvider: this.state.activeProvider,
      activeAccountByProvider: { ...this.state.activeAccountByProvider },
      preferences: { ...this.state.preferences },
      providerSettings: { ...this.state.providerSettings },
      accounts: accountsWithStats,
      context: this.contextEngine ? this.contextEngine.getSnapshot() : null
    };
  }
}

module.exports = {
  PROVIDERS,
  PROVIDER_IDS,
  GOOGLE_SSO_URL,
  AVATAR_COLORS,
  AccountStore,
  isSignedIn,
  parseBulkAccountsInput,
  parseDetectedResetTime
};
