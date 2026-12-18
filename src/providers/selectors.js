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
  gemini: ['gemini.google.com']
};

// URL paths of chat screens, where the prompt box must be on the page (not settings, etc.)
const CHAT_PAGE_PATHS = {
  claude: /^\/(new|chat\/|project\/)/,
  gpt: /^\/($|c\/|g\/)/,
  gemini: /^(\/u\/\d+)?\/(app|gem)(\/|$)/
};

// URL paths that show an existing conversation, where user messages must be on the page
const CONVERSATION_PATHS = {
  claude: /\/chat\/[\w-]{8,}/,
  gpt: /\/c\/[\w-]{8,}/,
  gemini: /\/app\/[\w-]{8,}/
};

const SELECTORS = {
  // Last assistant reply container, used to watch a streaming answer
  assistantContainer: {
    claude: ['.font-claude-message', '[data-testid*="assistant-message"]', '[data-is-streaming]'],
    gpt: ['[data-message-author-role="assistant"]', 'article[data-testid*="conversation-turn"]'],
    gemini: ['model-response', 'response-container', 'message-content']
  },

  // Assistant message text, used to record the conversation for handoffs
  assistantMessage: {
    claude: ['.font-claude-message', '[data-testid*="assistant-message"]', '[data-is-streaming]'],
    gpt: ['[data-message-author-role="assistant"]'],
    gemini: ['model-response', 'message-content', '.model-response-text']
  },

  // User message text, used to record the conversation for handoffs
  userMessage: {
    claude: ['[data-testid="user-message"]', '.font-user-message'],
    gpt: ['[data-message-author-role="user"]'],
    gemini: ['user-query', '.user-query-bubble-with-background', '[data-test-id*="user-query"]']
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

/** Provider id ('claude' | 'gpt' | 'gemini') for a hostname, or null for other sites. */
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
  providerForHostname,
  getSelectors,
  isChatPagePath,
  isConversationPath,
  createSelectorHealthTracker
};
