// @ts-check
'use strict';

/**
 * Every CSS selector the AI-view preload uses to read or drive the Claude, ChatGPT and Gemini
 * pages, in one place.
 *
 * When a provider redesigns its page and something stops working (handoff, limit detection, agent
 * prompts), this is the file to fix: find the feature below, add the new selector at the FRONT of
 * its list, and keep the old ones as fallbacks until the old layout is gone everywhere.
 *
 * Lists are tried in order; the first match wins. Features keyed by provider id only apply on that
 * provider's site. Features under `any` apply on every page, because one list serves all three
 * sites and their sign-in pages.
 *
 * Pure data and functions only: this file is bundled into the sandboxed preload, so it must not
 * require anything (test/security.test.js checks this).
 */

const PROVIDER_HOSTS = {
  claude: ['claude.ai'],
  gpt: ['chatgpt.com'],
  gemini: ['gemini.google.com'],
  deepseek: ['chat.deepseek.com'],
  qwen: ['chat.qwen.ai'],
  grok: ['grok.com']
};

// URL paths of chat screens, where the prompt box must be on the page (not settings, etc.)
const CHAT_PAGE_PATHS = {
  claude: /^\/(new|chat\/|project\/)/,
  gpt: /^\/($|c\/|g\/)/,
  gemini: /^(\/u\/\d+)?\/(app|gem)(\/|$)/,
  deepseek: /^\/($|a\/chat\/)/,
  qwen: /^\/($|c\/)/,
  grok: /^\/($|c\/|chat\/)/
};

// URL paths that show an existing conversation, where user messages must be on the page
const CONVERSATION_PATHS = {
  claude: /\/chat\/[\w-]{8,}/,
  gpt: /\/c\/[\w-]{8,}/,
  gemini: /\/app\/[\w-]{8,}/,
  deepseek: /\/a\/chat\/s\/[\w-]{8,}/,
  qwen: /\/c\/[\w-]{8,}/,
  grok: /\/(c|chat)\/[\w-]{8,}/
};

const SELECTORS = {
  // Last assistant reply container, used to watch a streaming answer
  assistantContainer: {
    claude: ['.font-claude-message', '[data-testid*="assistant-message"]', '[data-is-streaming]'],
    gpt: ['[data-message-author-role="assistant"]', 'article[data-testid*="conversation-turn"]'],
    gemini: ['model-response', 'response-container', 'message-content'],
    deepseek: ['.ds-markdown', '[class*="assistant" i] [class*="markdown" i]'],
    qwen: ['.chat-assistant', '#response-content-container', '[class*="response-message" i]'],
    grok: ['.items-start .message-bubble', '[data-testid="assistant-message"]']
  },

  // Assistant message text, used to record the conversation for handoffs
  assistantMessage: {
    claude: ['.font-claude-message', '[data-testid*="assistant-message"]', '[data-is-streaming]'],
    gpt: ['[data-message-author-role="assistant"]'],
    gemini: ['model-response', 'message-content', '.model-response-text'],
    deepseek: ['.ds-markdown', '[class*="assistant" i] [class*="markdown" i]'],
    qwen: ['.chat-assistant', '#response-content-container', '[class*="response-message" i]'],
    grok: ['.items-start .message-bubble', '[data-testid="assistant-message"]']
  },

  // User message text, used to record the conversation for handoffs
  userMessage: {
    claude: ['[data-testid="user-message"]', '.font-user-message'],
    gpt: ['[data-message-author-role="user"]'],
    gemini: ['user-query', '.user-query-bubble-with-background', '[data-test-id*="user-query"]'],
    deepseek: ['[class*="user-message" i]', '[data-role="user"]'],
    qwen: ['.chat-user', '[class*="user-message" i]'],
    grok: ['.items-end .message-bubble', '[data-testid="user-message"]']
  },

  // The prompt box the app types handoffs and agent prompts into
  // Per-provider lists here are tried before the shared `any` list (see getSelectors).
  composer: {
    // claude.ai, Dec 2026 (#157): tiptap/ProseMirror box with a stable test id
    claude: [
      'div[data-testid="chat-input"][contenteditable="true"]',
      '[data-testid="chat-input"][contenteditable="true"]'
    ],
    any: [
      '#prompt-textarea',
      'div.ProseMirror[contenteditable="true"]',
      'rich-textarea div.ql-editor[contenteditable="true"]',
      'div.ql-editor[contenteditable="true"]',
      'fieldset div[contenteditable="true"]',
      'textarea:not([readonly]):not([disabled])',
      'div[contenteditable="true"][role="textbox"]'
    ]
  },

  sendButton: {
    // claude.ai, Dec 2026 (#157): test id changed from "send-button" to "chat-input-send"
    claude: [
      'button[data-testid="chat-input-send"]',
      'form button[type="submit"][aria-label="Send message"]'
    ],
    any: [
      'button[data-testid="send-button"]',
      'button[aria-label="Send message"]',
      'button[aria-label="Send Message"]',
      'button[aria-label*="Send prompt" i]',
      'button[aria-label*="Send" i]:not([aria-label*="feedback" i])',
      'button[mattooltip*="Send" i]',
      'button.send-button',
      'button[aria-label="Send"]',
      'button[type="submit"]:not([aria-label*="search" i]):not([aria-label*="feedback" i])'
    ]
  },

  // Visible while an answer is still being written
  stopButton: {
    // claude.ai, Dec 2026 (#157): seen in the composer while a reply is being written
    claude: ['button[data-testid="chat-input-stop"]'],
    any: [
      'button[data-testid="stop-button"]',
      'button[data-testid="stop-generating-button"]',
      'button[aria-label="Stop generating"]',
      'button[aria-label="Stop response"]',
      'button[aria-label*="Stop streaming" i]',
      'button[aria-label*="Stop generating" i]',
      'button[aria-label="Stop"]',
      '[data-is-streaming="true"]',
      '.result-streaming',
      'mat-icon[data-mat-icon-name="stop"]',
      '.stop-icon'
    ]
  },

  // Anti-bot or CAPTCHA pages: automation pauses so the user can solve them
  humanChallenge: {
    any: [
      'iframe[src*="challenges.cloudflare.com"]',
      'iframe[src*="turnstile"]',
      '#challenge-running',
      '#challenge-form',
      '#challenge-stage',
      '[id*="cf-chl"]',
      'iframe[src*="recaptcha"]',
      'iframe[src*="hcaptcha"]',
      'altcha-widget'
    ]
  },

  // Email field on Google, Claude and OpenAI sign-in pages, for auto-filling the account email
  loginEmailInput: {
    any: [
      'input#identifierId',
      'input[type="email"]:not([disabled]):not([readonly])',
      'input[name="email"]:not([disabled]):not([readonly])',
      'input[name="username"]:not([disabled]):not([readonly])',
      'input#email-input:not([disabled]):not([readonly])'
    ]
  },

  // Left-side navigation container inside each AI website (measured to tell expanded vs collapsed)
  sidebarContainer: {
    claude: [
      'nav[aria-label*="Sidebar" i]',
      'nav[data-testid*="sidebar" i]',
      '[data-testid="sidebar"]',
      '[data-testid*="page-sidebar" i]',
      'aside',
      'nav'
    ],
    gpt: [
      '#stage-slideover-sidebar',
      'nav[aria-label*="Chat history" i]',
      '[data-testid="sidebar"]',
      '[data-testid*="stage-sidebar" i]',
      'aside',
      'nav'
    ],
    gemini: [
      '.sidenav-with-history-container',
      'bard-sidenav-content',
      'side-navigation-content',
      'bard-sidenav > *',
      'side-navigation-v2 > *',
      'bard-sidenav',
      'side-navigation-v2',
      'mat-sidenav',
      '[data-test-id*="sidenav" i]',
      'nav[aria-label*="navigation" i]',
      'aside'
    ],
    deepseek: [
      '[class*="sidebar" i]',
      '[class*="sider" i]',
      'aside',
      'nav'
    ],
    qwen: [
      '#sidebar',
      'aside[class*="sidebar" i]',
      '[class*="sidebar" i]',
      '[class*="sider" i]',
      'aside',
      'nav'
    ],
    grok: [
      '[data-sidebar="sidebar"]',
      '[data-testid*="sidebar" i]',
      'aside',
      'nav',
      '[class*="sidebar" i]'
    ]
  },

  // Button that closes or toggles each AI website's own left sidebar (explicit close buttons first)
  sidebarCollapseButton: {
    claude: [
      'button[aria-label="Close sidebar"]',
      'button[aria-label="Collapse sidebar"]',
      'button[aria-label="Unpin sidebar"]',
      'button[aria-label*="Close sidebar" i]',
      'button[aria-label*="Collapse sidebar" i]',
      'button[aria-label*="Hide sidebar" i]',
      'button[aria-label*="Unpin sidebar" i]',
      'button[data-testid="pin-sidebar-toggle"]',
      'button[data-testid*="close-sidebar" i]',
      'button[data-testid*="sidebar-toggle" i]',
      'button[data-sidebar="trigger"]',
      'button[aria-label="Sidebar"]',
      'button[aria-label*="Toggle sidebar" i]'
    ],
    gpt: [
      'button[data-testid="close-sidebar-button"]',
      'button[aria-label="Close sidebar"]',
      'button[aria-label*="Close sidebar" i]',
      'button[aria-label*="Collapse sidebar" i]',
      'button[aria-label*="Hide sidebar" i]',
      '#stage-slideover-sidebar button[aria-controls="stage-slideover-sidebar"]',
      'button[aria-controls="stage-slideover-sidebar"][aria-expanded="true"]',
      'button[data-testid="sidebar-toggle-button"]',
      'button[data-sidebar="trigger"]',
      'button[aria-label*="Toggle sidebar" i]'
    ],
    gemini: [
      'button[aria-label="Collapse menu"]',
      'button[aria-label="Hide menu"]',
      'button[aria-label="Close menu"]',
      'button[mattooltip*="Collapse menu" i]',
      'button[mattooltip*="Hide menu" i]',
      'button[data-test-id="side-nav-menu-button"]',
      '[data-test-id="side-nav-menu-button"] button',
      'button[aria-label="Main menu"]',
      'button[aria-label*="Main menu" i]',
      'button[mattooltip*="Main menu" i]'
    ],
    deepseek: [
      'button[aria-label*="Close sidebar" i]',
      'button[aria-label*="Collapse sidebar" i]',
      'button[aria-label*="Hide sidebar" i]',
      '[role="button"][aria-label*="Close sidebar" i]',
      '[role="button"][aria-label*="Collapse sidebar" i]',
      '[title*="Close sidebar" i]',
      '[title*="Collapse" i]',
      '[data-testid*="close-sidebar" i]',
      '[data-testid*="sidebar-toggle" i]',
      '[class*="sidebar" i] button[class*="toggle" i]',
      '[class*="sidebar" i] button[class*="collapse" i]'
    ],
    qwen: [
      'button[aria-label*="Close sidebar" i]',
      'button[aria-label*="Collapse sidebar" i]',
      'button[aria-label*="Hide sidebar" i]',
      '[role="button"][aria-label*="Close sidebar" i]',
      '[role="button"][aria-label*="Collapse sidebar" i]',
      '[title*="Close sidebar" i]',
      '[title*="Collapse" i]',
      '[data-testid*="close-sidebar" i]',
      '[data-testid*="sidebar-toggle" i]',
      'button[aria-label*="Toggle sidebar" i]'
    ],
    grok: [
      'button[aria-label="Close sidebar"]',
      'button[aria-label="Collapse sidebar"]',
      'button[aria-label*="Close sidebar" i]',
      'button[aria-label*="Collapse sidebar" i]',
      'button[aria-label*="Hide sidebar" i]',
      '[data-sidebar="trigger"]',
      'button[aria-label="Toggle Sidebar"]',
      'button[aria-label*="Toggle sidebar" i]'
    ]
  },

  // Best-effort Extended Thinking / Reasoning mode toggles in each AI composer
  thinkingToggle: {
    claude: [
      'button[aria-label*="Extended thinking" i]',
      '[role="switch"][aria-label*="thinking" i]',
      'button[data-testid*="thinking" i]',
      'button[aria-label*="Thinking" i]'
    ],
    gpt: [
      'button[aria-label*="Reason" i]',
      'button[aria-label*="Think" i]',
      'button[data-testid*="reason" i]',
      'button[data-testid*="think" i]'
    ],
    gemini: [
      'button[aria-label*="Thinking" i]',
      '[data-test-id*="thinking" i]',
      'button[mattooltip*="Thinking" i]'
    ],
    deepseek: [
      'button[aria-label*="DeepThink" i]',
      '[role="button"][aria-label*="DeepThink" i]',
      '[role="button"][class*="think" i]'
    ],
    qwen: [
      'button[aria-label*="Thinking" i]',
      '[role="button"][aria-label*="Thinking" i]',
      '[class*="thinking" i][role="button"]'
    ],
    grok: [
      'button[aria-label*="Think" i]',
      'button[data-testid*="think" i]'
    ]
  }
};

/*
 * Selectors not yet checked against a signed-in page. The page health check skips these so a
 * guess does not raise a false "changed its page" alarm; confirm them with a real account, then
 * remove the provider from this list.
 */
const UNVERIFIED_FEATURES = {
  deepseek: ['assistantContainer', 'assistantMessage', 'userMessage'],
  qwen: ['assistantContainer', 'assistantMessage', 'userMessage'],
  grok: ['assistantContainer', 'assistantMessage', 'userMessage']
};

/*
 * Providers whose sign-in is read from the page (no known session cookie or API yet). The
 * preload reports signed-in when a chat page shows the prompt box and no sign-in button, and
 * signed-out on a sign-in page or when a "Log in" / "Sign in" button is visible.
 */
const PAGE_AUTH = {
  deepseek: { signedOutPaths: /^\/(sign_in|sign_up)/ },
  qwen: { signedOutPaths: /^\/auth/ },
  grok: { signedOutPaths: /^\/(sign-in|sign-up|login)/ }
};
/*
 * Gemini rides on the Google login, so a Google cookie alone cannot prove the account is signed
 * in to Gemini (it can be a half-finished or different Google sign-in). The page has the final
 * say: a visible "Sign in" button means signed out even when Google cookies exist.
 */
const PAGE_VERDICT_RULES = {
  ...PAGE_AUTH,
  gemini: { signedOutPaths: /^\/(signin|welcome)/ }
};
const SIGN_IN_BUTTON_TEXT =/^(log\s?in|sign\s?in|sign\s?up|create\s+account|get\s+started)$/i;

/*
 * On-page text that means "this account is out of messages". Matched against the page text, so
 * keep them specific to the provider's wording.
 */
const LIMIT_TEXT = {
  claude: /(?:you['’]ve\s+reached\s+(?:the|your)\s+(?:message|usage|session|5-hour|weekly)?\s*limit|reached\s+your\s+(?:message|usage|session|5-hour|weekly)\s+limit|out\s+of\s+free\s+messages|(?:message|usage)\s+limit\s+reached)[^\n.]{0,140}/i,
  gpt: /(?:you['’]ve\s+hit\s+the\s+free\s+plan\s+limit|you['’]ve\s+reached\s+(?:our|your)\s+limit\s+of\s+messages|you['’]ve\s+reached\s+the\s+current\s+usage\s+cap)[^\n.]{0,140}/i,
  gemini: /(?:you['’]ve\s+reached\s+your\s+(?:usage\s+)?limit|reached\s+your\s+gemini\s+limit|try\s+again\s+later[^\n.]{0,80}limit)[^\n.]{0,140}/i,
  // Beta guesses from public reports of each site's wording
  deepseek: /(?:you['’]ve\s+reached\s+(?:the|your)\s+(?:daily\s+|usage\s+|message\s+)?limit|(?:message|usage|chat)\s+limit\s+(?:reached|exceeded))[^\n.]{0,140}/i,
  qwen: /(?:you['’]ve\s+reached\s+(?:the|your)\s+(?:daily\s+|usage\s+)?limit|(?:daily|usage)\s+limit\s+(?:reached|exceeded))[^\n.]{0,140}/i,
  grok: /(?:you['’]ve\s+reached\s+your\s+limit\s+of[^\n.]{0,80}|(?:message|query|rate)\s+limit\s+reached)[^\n.]{0,140}/i
};

/** Provider id (e.g. 'claude', 'grok') for a hostname, or null for other sites. */
function providerForHostname(hostname) {
  const host = String(hostname || '').toLowerCase();
  for (const [id, hosts] of Object.entries(PROVIDER_HOSTS)) {
    if (hosts.some((h) => host === h || host.endsWith(`.${h}`))) return id;
  }
  return null;
}

/**
 * Validate a single CSS selector string from a remote override manifest.
 * Data-only guard: rejects malformed syntax, control characters, or suspicious payloads.
 * @param {unknown} raw
 * @returns {string | null}
 */
function sanitizeSelectorString(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s || s.length > 240) return null;
  if (/[\x00-\x1f\x7f]/.test(s)) return null;
  if (/(?:javascript:|expression\s*\(|@import|<script)/i.test(s)) return null;
  const count = (re) => (s.match(re) || []).length;
  if (count(/\[/g) !== count(/\]/g)) return null;
  if (count(/\(/g) !== count(/\)/g)) return null;
  if (count(/"/g) % 2 !== 0) return null;
  return s;
}

/**
 * Strictly sanitize a selector-override map `{ [feature]: { any?: string[], [providerId]?: string[] } }`.
 * Unknown features, unknown provider keys, duplicates, and invalid selectors are dropped.
 * @param {unknown} raw
 * @returns {Record<string, Record<string, string[]>>}
 */
function sanitizeSelectorOverrides(raw) {
  /** @type {Record<string, Record<string, string[]>>} */
  const clean = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return clean;
  const allowedProviders = new Set(['any', ...Object.keys(PROVIDER_HOSTS)]);
  for (const [feature, scopeMap] of Object.entries(raw)) {
    if (!Object.prototype.hasOwnProperty.call(SELECTORS, feature)) continue;
    if (!scopeMap || typeof scopeMap !== 'object' || Array.isArray(scopeMap)) continue;
    /** @type {Record<string, string[]>} */
    const cleanScope = {};
    for (const [scopeKey, list] of Object.entries(scopeMap)) {
      if (!allowedProviders.has(scopeKey) || !Array.isArray(list)) continue;
      const seen = new Set();
      const out = [];
      for (const item of list) {
        if (out.length >= 30) break;
        const valid = sanitizeSelectorString(item);
        if (valid && !seen.has(valid)) {
          seen.add(valid);
          out.push(valid);
        }
      }
      if (out.length > 0) cleanScope[scopeKey] = out;
    }
    if (Object.keys(cleanScope).length > 0) clean[feature] = cleanScope;
  }
  return clean;
}

/** @type {Record<string, Record<string, string[]>>} */
let activeSelectorOverrides = {};

/**
 * Replace runtime selector overrides (typically pushed from a verified remote manifest).
 * Overrides are prepended ahead of the bundled `SELECTORS` defaults.
 * @param {unknown} rawOverrides
 * @returns {Record<string, Record<string, string[]>>}
 */
function setSelectorOverrides(rawOverrides) {
  activeSelectorOverrides = sanitizeSelectorOverrides(rawOverrides);
  return getSelectorOverrides();
}

/** Return a deep copy of the currently active selector overrides. */
function getSelectorOverrides() {
  /** @type {Record<string, Record<string, string[]>>} */
  const copy = {};
  for (const [feature, scopeMap] of Object.entries(activeSelectorOverrides)) {
    copy[feature] = {};
    for (const [scopeKey, list] of Object.entries(scopeMap)) {
      copy[feature][scopeKey] = list.slice();
    }
  }
  return copy;
}

/** Clear all runtime selector overrides (revert strictly to bundled defaults). */
function clearSelectorOverrides() {
  activeSelectorOverrides = {};
}

/**
 * Selectors for one feature on the page at `hostname`. Returns a copy; empty when the feature
 * does not apply to this site. Verified runtime overrides are tried first, followed by bundled defaults.
 */
function getSelectors(feature, hostname) {
  const entry = SELECTORS[feature];
  if (!entry) return [];
  const provider = providerForHostname(hostname);
  // Provider-specific selectors first, then the shared list (when the feature has one).
  const providerList = provider && Array.isArray(entry[provider]) ? entry[provider] : [];
  const base = entry.any ? [...providerList, ...entry.any] : providerList;

  const overrideEntry = activeSelectorOverrides[feature];
  if (!overrideEntry) return base.slice();

  const merged = [];
  const seen = new Set();
  const addList = (list) => {
    if (!Array.isArray(list)) return;
    for (const sel of list) {
      if (!seen.has(sel)) {
        seen.add(sel);
        merged.push(sel);
      }
    }
  };

  if (provider && overrideEntry[provider]) addList(overrideEntry[provider]);
  if (overrideEntry.any && (entry.any || provider)) addList(overrideEntry.any);
  addList(base);
  return merged;
}

function isChatPagePath(providerId, pathname) {
  const re = CHAT_PAGE_PATHS[providerId];
  return Boolean(re && re.test(String(pathname || '')));
}

function isFeatureVerified(providerId, feature) {
  return !(UNVERIFIED_FEATURES[providerId] || []).includes(feature);
}

/** The "out of messages" text pattern for the site at `hostname`, or null. */
function getLimitTextPattern(hostname) {
  const provider = providerForHostname(hostname);
  return provider ? LIMIT_TEXT[provider] || null : null;
}

function usesPageAuth(providerId) {
  return Boolean(PAGE_AUTH[providerId]);
}

/** True when the page itself is read to decide signed-in vs signed-out (page-auth AIs and Gemini). */
function hasPageVerdict(providerId) {
  return Boolean(PAGE_VERDICT_RULES[providerId]);
}

/**
 * Signed-in state of a provider from what is on screen.
 * @returns {'signed-in' | 'signed-out' | 'unknown'}
 */
function decidePageAuthState({ providerId, pathname = '', hasComposer = false, hasSignInButton = false }) {
  const rules = PAGE_VERDICT_RULES[providerId];
  if (!rules) return 'unknown';
  if (rules.signedOutPaths.test(String(pathname))) return 'signed-out';
  if (hasSignInButton) return 'signed-out';
  if (hasComposer && isChatPagePath(providerId, pathname)) return 'signed-in';
  return 'unknown';
}

function isConversationPath(providerId, pathname) {
  const re = CONVERSATION_PATHS[providerId];
  return Boolean(re && re.test(String(pathname || '')));
}

/**
 * Turns individual page checks into a stable verdict, so a page that is still loading does not
 * raise a false alarm. A feature counts as broken only after `failAfter` checks in a row miss it;
 * a single success clears it.
 *
 * update({ composer: true, userMessage: false | null, ... }) -> { changed, healthy, missing }
 * A value of null means "not applicable on this page right now" and is ignored.
 */
function createSelectorHealthTracker({ failAfter = 3 } = {}) {
  const misses = new Map();
  let lastMissingKey = '';
  return {
    update(probe = {}) {
      for (const [feature, found] of Object.entries(probe)) {
        if (found === null || found === undefined) {
          misses.delete(feature);
        } else if (found) {
          misses.delete(feature);
        } else {
          misses.set(feature, (misses.get(feature) || 0) + 1);
        }
      }
      const missing = [...misses.entries()]
        .filter(([, count]) => count >= failAfter)
        .map(([feature]) => feature)
        .sort();
      const key = missing.join(',');
      const changed = key !== lastMissingKey;
      lastMissingKey = key;
      return { changed, healthy: missing.length === 0, missing };
    },
    reset() {
      misses.clear();
      const changed = lastMissingKey !== '';
      lastMissingKey = '';
      return { changed, healthy: true, missing: [] };
    }
  };
}

/**
 * True when the page has drawn a frame recently. A background AI view (hidden, or parked
 * outside the window) can report document.visibilityState === 'visible' while Chromium draws
 * no frames for it, and some pages (claude.ai since Dec 2026) only add chat messages to the DOM
 * on a drawn frame. Judging selectors on such a page raises a false "changed its page" alarm (#157).
 * @param {number} lastFrameAt performance.now() of the last requestAnimationFrame callback (0 = never)
 * @param {number} now performance.now()
 * @param {number} [maxGapMs]
 */
function isPagePainting(lastFrameAt, now, maxGapMs = 1500) {
  if (!Number.isFinite(lastFrameAt) || lastFrameAt <= 0) return false;
  return now - lastFrameAt <= maxGapMs;
}

/**
 * Classifies a candidate AI-page sidebar button so auto-collapse never accidentally opens an
 * already-collapsed sidebar:
 * - 'open':   explicitly opens/expands or has aria-expanded="false" -> never click
 * - 'close':  explicitly closes/collapses/hides -> safe to click when visible
 * - 'toggle': generic toggle -> click only when aria-expanded="true" or an expanded left sidebar is measured
 * @returns {'open' | 'close' | 'toggle'}
 */
function classifySidebarButtonAction({ label = '', title = '', testId = '', ariaExpanded = null } = {}) {
  const expanded = ariaExpanded == null ? '' : String(ariaExpanded).trim().toLowerCase();
  const humanText = `${label || ''} ${title || ''}`.trim();
  const combined = `${humanText} ${testId || ''}`.trim();
  if (/(?:^|[\s_-])(?:open|expand|show)(?:[\s_-]|$)|展开|打开/i.test(combined)) {
    return 'open';
  }
  if (/\bpin\s+sidebar\b/i.test(humanText) && !/\bunpin\b/i.test(humanText)) {
    return 'open';
  }
  if (expanded === 'false') {
    return 'open';
  }
  if (/(?:^|[\s_-])(?:close|collapse|hide|unpin)(?:[\s_-]|$)|收起|关闭/i.test(combined)) {
    return 'close';
  }
  return 'toggle';
}

const FORBIDDEN_SIDEBAR_BTN_RE =
  /\b(?:new[\s_-]*chat|compose|create|plus|add|search|find|magnifying|explore|upgrade|pricing|plan|setting|gear|cog|profile|account|avatar|user|logout|sign[\s_-]*out|delete|trash|rename|edit|pencil|pen|share|export|download|upload|attach|paperclip|help|question|feedback|thumb|copy|voice|mic|audio|send|stop|model)\b|新建|开启新对话|搜索|设置|分享|删除/i;

/**
 * Recognizes an icon-only sidebar/panel-left toggle SVG inside a confirmed expanded left sidebar
 * header (when tooltips only mount on hover so no aria-label/title is present in the DOM yet),
 * while strictly rejecting New Chat, Search, Settings, Profile, and other action icons.
 */
function looksLikeSidebarToggleIcon({ svgHtml = '', className = '', labelText = '' } = {}) {
  const meta = `${labelText || ''} ${className || ''}`;
  if (FORBIDDEN_SIDEBAR_BTN_RE.test(meta) || FORBIDDEN_SIDEBAR_BTN_RE.test(svgHtml)) {
    return false;
  }
  if (
    /(?:panel[-_]?left|sidebar|side[-_]?nav|sidenav|layout[-_]?sidebar|collapse|menu[-_]?fold|dock[-_]?left)/i.test(
      `${className || ''} ${svgHtml || ''}`
    )
  ) {
    return true;
  }
  const svg = String(svgHtml || '');
  if (!/<svg\b/i.test(svg) || /<circle\b/i.test(svg)) {
    return false;
  }
  const rectCount = (svg.match(/<rect\b/gi) || []).length;
  if (rectCount >= 2) return true;
  if (rectCount === 1) {
    if (/<line\b/i.test(svg)) return true;
    if (
      /\bM\s*(?:7|8|9|9\.5|10|14|15)(?:\.\d+)?[\s,]*(?:3|4|5)(?:\.\d+)?\s*(?:v\s*(?:14|15|16|17|18)|V\s*(?:18|19|20|21)|L\s*(?:7|8|9|9\.5|10|14|15)(?:\.\d+)?[\s,]*(?:18|19|20|21))/i.test(
        svg
      )
    ) {
      return true;
    }
  }
  return false;
}

/**
 * True when a DOM rect looks like an expanded vertical sidebar anchored to the left edge
 * (wider than a collapsed icon rail, taller than a top header bar, and not hidden/offscreen).
 */
function isExpandedLeftSidebarRect({
  left = 0,
  right = 0,
  width = 0,
  height = 0,
  viewportWidth = 1200,
  stateAttr = '',
  ariaHidden = ''
} = {}) {
  if (String(ariaHidden || '').toLowerCase() === 'true') return false;
  if (/^(collapsed|closed|hidden)$/i.test(String(stateAttr || '').trim())) return false;
  const maxSidebarWidth = Math.min(520, Math.max(280, (viewportWidth || 1200) * 0.55));
  return (
    height >= 200 &&
    left >= -24 &&
    left <= 80 &&
    right >= 160 &&
    width >= 160 &&
    width <= maxSidebarWidth
  );
}

/**
 * Pure helper to determine whether a toggle button / switch element is currently active/pressed.
 * @param {{
 *   ariaPressed?: string | null,
 *   ariaChecked?: string | null,
 *   dataState?: string | null,
 *   className?: string | null
 * }} [attrs]
 * @returns {boolean}
 */
function isElementToggleActive(attrs = {}) {
  if (String(attrs.ariaPressed || '').toLowerCase() === 'true') return true;
  if (String(attrs.ariaChecked || '').toLowerCase() === 'true') return true;
  if (/^(?:on|active|checked|selected|open|true)$/i.test(String(attrs.dataState || '').trim())) return true;
  if (/\b(?:is-active|active|selected|checked|bg-accent)\b/i.test(String(attrs.className || ''))) return true;
  return false;
}

/**
 * True when the current hostname/pathname is a sign-in or authentication gate for `providerId`.
 * @param {string} providerId
 * @param {string} hostname
 * @param {string} pathname
 * @returns {boolean}
 */
function isLoginRedirectPath(providerId, hostname, pathname) {
  const host = String(hostname || '').toLowerCase();
  const p = String(pathname || '');
  if (host === 'accounts.google.com' || host === 'auth.openai.com') return true;
  if (providerId === 'claude' && host.endsWith('claude.ai') && /^\/(login|signup)(\/|$)/i.test(p)) return true;
  if (providerId === 'gpt' && host.endsWith('chatgpt.com') && /^\/auth(\/|$)/i.test(p)) return true;
  if (providerId === 'gemini' && host.endsWith('gemini.google.com') && /^\/(signin|welcome)(\/|$)/i.test(p)) return true;
  if (providerId === 'deepseek' && /^\/(sign_in|sign_up)(\/|$)/i.test(p)) return true;
  if (providerId === 'qwen' && /^\/auth(\/|$)/i.test(p)) return true;
  if (providerId === 'grok' && /^\/(sign-in|sign-up|login)(\/|$)/i.test(p)) return true;
  return false;
}

module.exports = {
  PROVIDER_HOSTS,
  SELECTORS,
  SIGN_IN_BUTTON_TEXT,
  isFeatureVerified,
  getLimitTextPattern,
  usesPageAuth,
  hasPageVerdict,
  decidePageAuthState,
  classifySidebarButtonAction,
  looksLikeSidebarToggleIcon,
  isExpandedLeftSidebarRect,
  isElementToggleActive,
  isLoginRedirectPath,
  providerForHostname,
  getSelectors,
  sanitizeSelectorString,
  sanitizeSelectorOverrides,
  setSelectorOverrides,
  getSelectorOverrides,
  clearSelectorOverrides,
  isChatPagePath,
  isConversationPath,
  createSelectorHealthTracker,
  isPagePainting
};
