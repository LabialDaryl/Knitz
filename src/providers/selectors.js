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
  composer: {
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
    any: [
      'button[data-testid="send-button"]',
      'button[aria-label="Send message"]',
      'button[aria-label="Send Message"]',
      'button[aria-label*="Send prompt" i]',
      'button[aria-label*="Send" i]:not([aria-label*="feedback" i])',
      'button[mattooltip*="Send" i]',
      'button.send-button',
      'button[aria-label="Send"]'
    ]
  },

  // Visible while an answer is still being written
  stopButton: {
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
const SIGN_IN_BUTTON_TEXT = /^(log\s?in|sign\s?in|sign\s?up|create\s+account|get\s+started)$/i;

/*
 * On-page text that means "this account is out of messages". Matched against the page text, so
 * keep them specific to the provider's wording.
 */
const LIMIT_TEXT = {
  claude: /(?:you['’]ve\s+reached\s+(?:the|your)\s+(?:message|usage|session|5-hour|weekly)?\s*limit|reached\s+your\s+(?:message|usage|session|5-hour|weekly)\s+limit|out\s+of\s+free\s+messages|(?:message|usage)\s+limit\s+reached)[^\n.]{0,140}/i,
  gpt: /(?:you['’]ve\s+hit\s+the\s+free\s+plan\s+limit|you['’]ve\s+reached\s+(?:our|your)\s+limit\s+of\s+messages|you['’]ve\s+reached\s+the\s+current\s+usage\s+cap|responses\s+will\s+use\s+another\s+model\s+until)[^\n.]{0,140}/i,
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
 * Selectors for one feature on the page at `hostname`. Returns a copy; empty when the feature
 * does not apply to this site.
 */
function getSelectors(feature, hostname) {
  const entry = SELECTORS[feature];
  if (!entry) return [];
  if (entry.any) return entry.any.slice();
  const provider = providerForHostname(hostname);
  return provider && entry[provider] ? entry[provider].slice() : [];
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

/**
 * Signed-in state of a page-auth provider from what is on screen.
 * @returns {'signed-in' | 'signed-out' | 'unknown'}
 */
function decidePageAuthState({ providerId, pathname = '', hasComposer = false, hasSignInButton = false }) {
  const rules = PAGE_AUTH[providerId];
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

module.exports = {
  PROVIDER_HOSTS,
  SELECTORS,
  SIGN_IN_BUTTON_TEXT,
  isFeatureVerified,
  getLimitTextPattern,
  usesPageAuth,
  decidePageAuthState,
  providerForHostname,
  getSelectors,
  isChatPagePath,
  isConversationPath,
  createSelectorHealthTracker
};
