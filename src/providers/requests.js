// @ts-check
'use strict';

/**
 * Network requests that mean "the user sent a message" on each AI site. The main process watches
 * these to count messages per account and to spot HTTP 429 (rate limited) responses.
 *
 * Claude, ChatGPT and Gemini patterns are long-standing. DeepSeek, Qwen and Grok are beta: taken
 * from how their web apps were publicly documented to work, not yet confirmed with a signed-in
 * account. A wrong pattern only means messages are not counted automatically.
 */

const MESSAGE_REQUESTS = {
  claude: /^https:\/\/claude\.ai\/api\/organizations\/[^/]+\/chat_conversations\/[^/]+\/(?:completion|retry_completion)/i,
  gpt: /^https:\/\/chatgpt\.com\/backend-(?:api|anon)\/(?:f\/)?conversation(?:\?|$)/i,
  gemini: /^https:\/\/gemini\.google\.com\/_\/BardChatUi\/data\/assistant\.lamda\.BardFrontendService\/StreamGenerate/i,
  deepseek: /^https:\/\/chat\.deepseek\.com\/api\/v0\/chat\/completion(?:\?|$)/i,
  qwen: /^https:\/\/chat\.qwen\.ai\/api\/(?:v\d+\/)?chat\/completions(?:\?|$)/i,
  grok: /^https:\/\/grok\.com\/rest\/app-chat\/conversations\/(?:new|[^/]+\/responses)(?:\?|$)/i
};

/** Provider id when `method url` is a "send message" request, else null. */
function matchProviderMessageRequest(method, url) {
  if (String(method || '').toUpperCase() !== 'POST') return null;
  const target = String(url || '');
  for (const [providerId, re] of Object.entries(MESSAGE_REQUESTS)) {
    if (re.test(target)) return providerId;
  }
  return null;
}

module.exports = {
  MESSAGE_REQUESTS,
  matchProviderMessageRequest
};
