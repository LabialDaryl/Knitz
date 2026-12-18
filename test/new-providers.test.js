'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { PROVIDERS, PROVIDER_IDS, AccountStore, isSignedIn } = require('../src/store');
const {
  PROVIDER_HOSTS,
  getSelectors,
  getLimitTextPattern,
  isChatPagePath,
  isFeatureVerified,
  usesPageAuth,
  decidePageAuthState,
  SIGN_IN_BUTTON_TEXT
} = require('../src/providers/selectors');
const { MESSAGE_REQUESTS, matchProviderMessageRequest } = require('../src/providers/requests');
const { matchAppShortcut, PROVIDER_SHORTCUT_ORDER } = require('../src/view-focus');
const { parseProviderPreferencesFromPrompt, selectReadyProvider } = require('../src/agent/multi-ai-router');
const { isProviderUrl } = require('../src/web-security');

const NEW_PROVIDERS = ['deepseek', 'qwen', 'grok'];

test('the platform has six AIs, with DeepSeek, Qwen and Grok marked beta', () => {
  assert.deepEqual(PROVIDER_IDS, ['claude', 'gpt', 'gemini', 'deepseek', 'qwen', 'grok']);
  for (const pid of PROVIDER_IDS) {
    const p = PROVIDERS[pid];
    assert.equal(p.id, pid);
    assert.match(p.url, /^https:\/\//);
    assert.ok(p.name && p.maker && p.color, `${pid} needs name, maker and color`);
    assert.ok(p.defaultLimitHours > 0 && p.defaultMessageBudget > 0);
    assert.equal(p.beta, NEW_PROVIDERS.includes(pid));
  }
  assert.match(PROVIDERS.deepseek.notice, /China/);
});

test('every AI is wired into hosts, chat pages, request matching, limit text, shortcuts and permissions', () => {
  for (const pid of PROVIDER_IDS) {
    const host = new URL(PROVIDERS[pid].url).hostname;
    assert.ok(PROVIDER_HOSTS[pid].includes(host), `${pid} host ${host}`);
    assert.ok(isChatPagePath(pid, new URL(PROVIDERS[pid].url).pathname), `${pid} start page counts as a chat page`);
    assert.ok(MESSAGE_REQUESTS[pid], `${pid} message request pattern`);
    assert.ok(getLimitTextPattern(host), `${pid} limit text`);
    assert.ok(PROVIDER_SHORTCUT_ORDER.includes(pid), `${pid} shortcut`);
    assert.ok(isProviderUrl(PROVIDERS[pid].url), `${pid} may ask for permissions`);
    for (const feature of ['composer', 'sendButton', 'userMessage', 'assistantMessage', 'assistantContainer']) {
      assert.ok(getSelectors(feature, host).length > 0, `${pid} ${feature}`);
    }
  }
});

test('message requests are matched per AI, POST only', () => {
  const cases = [
    ['claude', 'https://claude.ai/api/organizations/o1/chat_conversations/c1/completion'],
    ['gpt', 'https://chatgpt.com/backend-api/conversation'],
    ['gemini', 'https://gemini.google.com/_/BardChatUi/data/assistant.lamda.BardFrontendService/StreamGenerate?bl=x'],
    ['deepseek', 'https://chat.deepseek.com/api/v0/chat/completion'],
    ['qwen', 'https://chat.qwen.ai/api/v2/chat/completions?chat_id=abc'],
    ['qwen', 'https://chat.qwen.ai/api/chat/completions'],
    ['grok', 'https://grok.com/rest/app-chat/conversations/new'],
    ['grok', 'https://grok.com/rest/app-chat/conversations/3f2a9c1b/responses']
  ];
  for (const [pid, url] of cases) {
    assert.equal(matchProviderMessageRequest('POST', url), pid, url);
    assert.equal(matchProviderMessageRequest('GET', url), null);
  }
  assert.equal(matchProviderMessageRequest('POST', 'https://chat.deepseek.com/api/v0/users/current'), null);
  assert.equal(matchProviderMessageRequest('POST', 'https://grok.com/rest/app-chat/conversations'), null);
  assert.equal(matchProviderMessageRequest('POST', 'https://evil.example/api/v0/chat/completion'), null);
});

test('"out of messages" wording is recognised for each AI', () => {
  const samples = {
    'claude.ai': "You've reached your message limit. Your limit will reset at 5:00 PM.",
    'chatgpt.com': "You've hit the Free plan limit for GPT-5.",
    'gemini.google.com': "You've reached your limit for today.",
    'chat.deepseek.com': "You've reached the daily limit. Please try again tomorrow.",
    'chat.qwen.ai': 'Daily limit reached. Please come back tomorrow.',
    'grok.com': "You've reached your limit of 15 Grok questions per 2 hours for now."
  };
  for (const [host, text] of Object.entries(samples)) {
    assert.match(text, getLimitTextPattern(host), host);
  }
  assert.doesNotMatch('Here is how rate limiting works in Express.', getLimitTextPattern('grok.com'));
  assert.equal(getLimitTextPattern('example.com'), null);
});

test('sign-in for DeepSeek, Qwen and Grok is read from the page', () => {
  for (const pid of NEW_PROVIDERS) assert.equal(usesPageAuth(pid), true);
  for (const pid of ['claude', 'gpt', 'gemini']) assert.equal(usesPageAuth(pid), false);

  const cases = [
    [{ providerId: 'deepseek', pathname: '/sign_in' }, 'signed-out'],
    [{ providerId: 'deepseek', pathname: '/', hasComposer: true }, 'signed-in'],
    [{ providerId: 'deepseek', pathname: '/a/chat/s/abc12345', hasComposer: true }, 'signed-in'],
    [{ providerId: 'qwen', pathname: '/', hasComposer: true, hasSignInButton: true }, 'signed-out'],
    [{ providerId: 'qwen', pathname: '/', hasComposer: true }, 'signed-in'],
    [{ providerId: 'qwen', pathname: '/auth' }, 'signed-out'],
    [{ providerId: 'grok', pathname: '/', hasComposer: true, hasSignInButton: true }, 'signed-out'],
    [{ providerId: 'grok', pathname: '/c/0b5e7f2a-1c3d', hasComposer: true }, 'signed-in'],
    [{ providerId: 'grok', pathname: '/imagine', hasComposer: true }, 'unknown'],
    [{ providerId: 'grok', pathname: '/', hasComposer: false }, 'unknown'],
    [{ providerId: 'claude', pathname: '/new', hasComposer: true }, 'unknown']
  ];
  for (const [input, expected] of cases) {
    assert.equal(decidePageAuthState(input), expected, JSON.stringify(input));
  }

  for (const label of ['Log in', 'Login', 'Sign in', 'Sign up', 'Create account']) assert.match(label, SIGN_IN_BUTTON_TEXT);
  for (const label of ['Sign in with Google to save chats', 'Logout', 'Send']) assert.doesNotMatch(label, SIGN_IN_BUTTON_TEXT);
});

test('message selectors for the beta AIs are not used by the page health check until verified', () => {
  for (const pid of NEW_PROVIDERS) {
    assert.equal(isFeatureVerified(pid, 'userMessage'), false);
    assert.equal(isFeatureVerified(pid, 'composer'), true);
  }
  assert.equal(isFeatureVerified('claude', 'userMessage'), true);
});

test('Alt+4, Alt+5 and Alt+6 open DeepSeek, Qwen and Grok', () => {
  const press = (key) => matchAppShortcut({ type: 'keyDown', key, alt: true });
  assert.equal(press('1'), 'provider-claude');
  assert.equal(press('4'), 'provider-deepseek');
  assert.equal(press('5'), 'provider-qwen');
  assert.equal(press('6'), 'provider-grok');
  assert.equal(press('7'), null);
});

test('saved data from the three-AI version upgrades cleanly', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aihub-upgrade-'));
  try {
    const file = path.join(dir, 'state.json');
    const oldUsage = { timestamps: [Date.now() - 1000], lastUsedAt: Date.now() - 1000, cooldownUntil: null, cooldownReason: null, remoteUsage: null };
    fs.writeFileSync(file, JSON.stringify({
      version: 1,
      activeProvider: 'gpt',
      activeAccountByProvider: { claude: 'acct_a', gpt: 'acct_a', gemini: 'acct_a' },
      providerSettings: { claude: { limitHours: 3, messageBudget: 20 }, gpt: { limitHours: 5, messageBudget: 40 }, gemini: { limitHours: 24, messageBudget: 50 } },
      accounts: [{
        id: 'acct_a',
        label: 'Work',
        email: 'work@example.com',
        enabledProviders: { claude: true, gpt: false, gemini: true },
        authStatus: { google: true, claude: true, gpt: false, gemini: true },
        usage: { claude: oldUsage, gpt: oldUsage, gemini: oldUsage }
      }]
    }));

    const store = new AccountStore(file);
    const acct = store.getAccountById('acct_a');
    assert.equal(store.getActiveProvider(), 'gpt');
    assert.equal(store.state.providerSettings.claude.limitHours, 3, 'existing settings kept');
    assert.equal(acct.enabledProviders.gpt, false, 'existing choices kept');
    assert.equal(acct.usage.claude.timestamps.length, 1, 'existing usage kept');
    for (const pid of NEW_PROVIDERS) {
      assert.equal(acct.enabledProviders[pid], true, `${pid} enabled`);
      assert.equal(acct.authStatus[pid], false, `${pid} signed out`);
      assert.deepEqual(acct.usage[pid].timestamps, []);
      assert.equal(store.state.activeAccountByProvider[pid], 'acct_a');
      assert.equal(store.state.providerSettings[pid].limitHours, PROVIDERS[pid].defaultLimitHours);
      assert.equal(isSignedIn(acct, pid), false);
    }

    const snap = store.getSnapshot();
    for (const pid of NEW_PROVIDERS) {
      assert.ok(snap.providerSummaries[pid]);
      assert.equal(snap.accounts[0].providerStats[pid].signedIn, false);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the new AIs rotate accounts like the others once signed in', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aihub-rotate-new-'));
  try {
    const store = new AccountStore(path.join(dir, 'state.json'));
    const a = store.state.accounts[0];
    const { account: b } = store.addAccount({ label: 'Second' });
    store.updateAccount(a.id, { authStatus: { grok: true } });
    store.updateAccount(b.id, { authStatus: { grok: true } });
    store.setActiveProvider('grok');
    store.setActiveAccount(a.id, 'grok');

    store.markCooldown(a.id, 'grok', { reason: 'Limit reached' });
    assert.equal(store.findNextAvailableAccount('grok', { currentAccountId: a.id }).account.id, b.id);
    assert.equal(store.computeProviderStatus(store.getAccountById(a.id), 'grok').status, 'cooldown');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the agent uses DeepSeek, Qwen or Grok when named, and never picks them on its own', () => {
  const named = parseProviderPreferencesFromPrompt('build the landing page and let deepseek do the coding');
  assert.equal(named.explicitCoding, 'deepseek');
  assert.equal(parseProviderPreferencesFromPrompt('write the code with qwen').explicitCoding, 'qwen');
  assert.equal(parseProviderPreferencesFromPrompt('grok, implement the backend').codingOrder[0], 'grok');

  const unnamed = parseProviderPreferencesFromPrompt('build me a todo app');
  assert.deepEqual(unnamed.codingOrder, ['claude', 'gpt', 'gemini']);

  // Only Grok is signed in: the automatic choice does not fall through to it
  const roster = {
    claude: { readyCount: 0 }, gpt: { readyCount: 0 }, gemini: { readyCount: 0 },
    grok: { readyCount: 1, name: 'Grok' }
  };
  assert.equal(selectReadyProvider(roster, ['claude']).providerId, null);
  assert.equal(selectReadyProvider(roster, ['grok']).providerId, 'grok');
});

test('the sidebar shows three AIs and scrolls to the rest', () => {
  const renderer = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'renderer.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'styles.css'), 'utf8');
  assert.match(renderer, /const VISIBLE_PROVIDER_CARDS = 3;/);
  assert.match(renderer, /fitProviderListToThree\(\);/, 'renderProviders fits the list after each render');
  assert.match(renderer, /activePid !== lastRevealedProviderId/, 'only scrolls when the selected AI changes');
  const listRule = css.match(/\.provider-list \{[^}]*\}/);
  assert.ok(listRule, '.provider-list rule exists');
  assert.match(listRule[0], /overflow-y: auto;/);
  assert.ok(PROVIDER_IDS.length > 3, 'more AIs than fit, so the list scrolls');
});
