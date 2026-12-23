'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  PROVIDER_HOSTS,
  SELECTORS,
  providerForHostname,
  getSelectors,
  isChatPagePath,
  isConversationPath,
  classifySidebarButtonAction,
  looksLikeSidebarToggleIcon,
  isExpandedLeftSidebarRect,
  createSelectorHealthTracker
} = require('../src/providers/selectors');
const { AccountStore } = require('../src/store');

/* ---------- selector registry ---------- */

test('providerForHostname maps AI sites and nothing else', () => {
  assert.equal(providerForHostname('claude.ai'), 'claude');
  assert.equal(providerForHostname('www.claude.ai'), 'claude');
  assert.equal(providerForHostname('chatgpt.com'), 'gpt');
  assert.equal(providerForHostname('gemini.google.com'), 'gemini');
  assert.equal(providerForHostname('accounts.google.com'), null);
  assert.equal(providerForHostname('notclaude.ai'), null);
  assert.equal(providerForHostname(''), null);
});

test('getSelectors returns per-provider lists, shared lists, and copies', () => {
  assert.deepEqual(getSelectors('userMessage', 'chatgpt.com'), ['[data-message-author-role="user"]']);
  assert.deepEqual(getSelectors('userMessage', 'accounts.google.com'), []);
  assert.deepEqual(getSelectors('no-such-feature', 'claude.ai'), []);
  // Provider-specific entries come first, then the shared list (#157).
  assert.equal(getSelectors('composer', 'gemini.google.com')[0], '#prompt-textarea');
  assert.deepEqual(
    getSelectors('composer', 'claude.ai'),
    [...SELECTORS.composer.claude, ...getSelectors('composer', 'gemini.google.com')]
  );

  const copy = getSelectors('sendButton', 'claude.ai');
  copy.push('mutated');
  assert.ok(!getSelectors('sendButton', 'claude.ai').includes('mutated'));
});

test('the registry keeps the exact lists the preload used before the move', () => {
  // Order matters: the first match wins. These pin the behaviour of the refactor.
  assert.deepEqual(SELECTORS.assistantContainer.gemini, ['model-response', 'response-container', 'message-content']);
  assert.deepEqual(SELECTORS.assistantMessage.gemini, ['model-response', 'message-content', '.model-response-text']);
  assert.deepEqual(SELECTORS.assistantContainer.gpt, ['[data-message-author-role="assistant"]', 'article[data-testid*="conversation-turn"]']);
  assert.equal(SELECTORS.stopButton.any.length, 11);
  assert.equal(SELECTORS.sendButton.any[0], 'button[data-testid="send-button"]');
  assert.equal(SELECTORS.loginEmailInput.any[0], 'input#identifierId');
  assert.equal(SELECTORS.humanChallenge.any[0], 'iframe[src*="challenges.cloudflare.com"]');
});

test('every feature has selectors for every provider, without duplicates or broken syntax', () => {
  const providers = Object.keys(PROVIDER_HOSTS);
  for (const [feature, entry] of Object.entries(SELECTORS)) {
    const lists = entry.any ? [entry.any] : providers.map((p) => {
      assert.ok(Array.isArray(entry[p]) && entry[p].length > 0, `${feature} has no selectors for ${p}`);
      return entry[p];
    });
    for (const list of lists) {
      assert.equal(new Set(list).size, list.length, `${feature} has a duplicate selector`);
      for (const sel of list) {
        assert.equal(typeof sel, 'string');
        assert.ok(sel.trim().length > 0);
        const count = (re) => (sel.match(re) || []).length;
        assert.equal(count(/\[/g), count(/\]/g), `unbalanced [] in ${sel}`);
        assert.equal(count(/\(/g), count(/\)/g), `unbalanced () in ${sel}`);
        assert.equal(count(/"/g) % 2, 0, `unbalanced quotes in ${sel}`);
      }
    }
  }
});

test('the preload reads selectors from the registry instead of inline lists', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'preload-ai.js'), 'utf8');
  for (const sel of ['#prompt-textarea', 'button[data-testid="send-button"]', 'input#identifierId', '#challenge-running']) {
    assert.ok(!src.includes(`'${sel}'`), `${sel} should live in src/providers/selectors.js`);
  }
  assert.match(src, /require\('\.\/providers\/selectors'\)/);
});

test('chat and conversation page detection per provider', () => {
  const cases = [
    ['claude', '/new', true, false],
    ['claude', '/chat/0b5e7f2a-1c3d-4e5f', true, true],
    ['claude', '/project/abc', true, false],
    ['claude', '/settings/profile', false, false],
    ['gpt', '/', true, false],
    ['gpt', '/c/6801a2b3-c4d5', true, true],
    ['gpt', '/g/g-abc/c/6801a2b3-c4d5', true, true],
    ['gpt', '/gpts', false, false],
    ['gemini', '/app', true, false],
    ['gemini', '/app/3f2a9c1b7d', true, true],
    ['gemini', '/u/1/app/3f2a9c1b7d', true, true],
    ['gemini', '/settings', false, false]
  ];
  for (const [p, route, chat, convo] of cases) {
    assert.equal(isChatPagePath(p, route), chat, `chat page ${p} ${route}`);
    assert.equal(isConversationPath(p, route), convo, `conversation ${p} ${route}`);
  }
  assert.equal(isChatPagePath('unknown', '/'), false);
});

test('selector health only reports a feature after several misses in a row', () => {
  const t = createSelectorHealthTracker({ failAfter: 3 });
  assert.deepEqual(t.update({ composer: false }), { changed: false, healthy: true, missing: [] });
  assert.deepEqual(t.update({ composer: false }), { changed: false, healthy: true, missing: [] });
  assert.deepEqual(t.update({ composer: false }), { changed: true, healthy: false, missing: ['composer'] });
  // Still broken: no change to report
  assert.deepEqual(t.update({ composer: false }), { changed: false, healthy: false, missing: ['composer'] });
  // One success clears it
  assert.deepEqual(t.update({ composer: true }), { changed: true, healthy: true, missing: [] });
});

test('selector health ignores features that do not apply, and a miss streak restarts after a hit', () => {
  const t = createSelectorHealthTracker({ failAfter: 2 });
  t.update({ composer: true, userMessage: false });
  t.update({ composer: true, userMessage: null }); // left the conversation: not applicable
  assert.equal(t.update({ composer: true, userMessage: false }).healthy, true);
  assert.deepEqual(t.update({ composer: false, userMessage: false }), { changed: true, healthy: false, missing: ['userMessage'] });
  assert.deepEqual(t.update({ composer: false, userMessage: false }), { changed: true, healthy: false, missing: ['composer', 'userMessage'] });
  assert.deepEqual(t.reset(), { changed: true, healthy: true, missing: [] });
  assert.deepEqual(t.reset(), { changed: false, healthy: true, missing: [] });
});

/* ---------- usage estimates ---------- */

function makeStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'knitz-cooldown-source-'));
  const store = new AccountStore(path.join(dir, 'state.json'));
  const { account } = store.addAccount({ label: 'Work', email: 'work@example.com' });
  account.authStatus = { ...(account.authStatus || {}), claude: true, gpt: true, gemini: true, google: true };
  return { dir, store, account };
}

test('cooldowns record whether the AI, the user or the app chose the end time', () => {
  const { dir, store, account } = makeStore();
  try {
    const now = Date.now();

    store.markCooldown(account.id, 'claude', { resetText: 'Your limit will reset at 5:00 PM', now });
    const fromProvider = store.computeProviderStatus(account, 'claude', now);
    assert.equal(fromProvider.cooldownSource, 'provider');

    store.markCooldown(account.id, 'gpt', { durationHours: 2, now });
    assert.equal(store.computeProviderStatus(account, 'gpt', now).cooldownSource, 'user');

    store.markCooldown(account.id, 'gemini', { reason: 'Limit reached', now });
    const estimated = store.computeProviderStatus(account, 'gemini', now);
    assert.equal(estimated.cooldownSource, 'estimate');
    assert.equal(estimated.status, 'cooldown');

    store.clearCooldown(account.id, 'gemini');
    assert.equal(store.computeProviderStatus(account, 'gemini', now).cooldownSource, null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('an unparseable reset message falls back to an estimate', () => {
  const { dir, store, account } = makeStore();
  try {
    const now = Date.now();
    store.markCooldown(account.id, 'claude', { resetText: 'You are out of messages', now });
    assert.equal(store.computeProviderStatus(account, 'claude', now).cooldownSource, 'estimate');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('AI sidebar auto-collapse classifies close/open/toggle buttons and expanded left rects safely', () => {
  // Never click explicit open/expand buttons or buttons with aria-expanded="false"
  assert.equal(classifySidebarButtonAction({ label: 'Open sidebar', testId: 'open-sidebar-button' }), 'open');
  assert.equal(classifySidebarButtonAction({ label: 'Expand menu' }), 'open');
  assert.equal(classifySidebarButtonAction({ label: 'Pin sidebar' }), 'open');
  assert.equal(classifySidebarButtonAction({ label: 'Main menu', ariaExpanded: 'false' }), 'open');
  assert.equal(classifySidebarButtonAction({ label: '展开侧边栏' }), 'open');

  // Explicit close/collapse/hide/unpin buttons are safe to click
  assert.equal(classifySidebarButtonAction({ testId: 'close-sidebar-button', label: 'Close sidebar' }), 'close');
  assert.equal(classifySidebarButtonAction({ label: 'Unpin sidebar' }), 'close');
  assert.equal(classifySidebarButtonAction({ label: 'Collapse menu' }), 'close');
  assert.equal(classifySidebarButtonAction({ title: 'Hide sidebar' }), 'close');
  assert.equal(classifySidebarButtonAction({ title: '收起边栏' }), 'close');

  // Generic toggles require expanded sidebar verification before clicking
  assert.equal(classifySidebarButtonAction({ testId: 'pin-sidebar-toggle', label: 'Sidebar' }), 'toggle');
  assert.equal(classifySidebarButtonAction({ testId: 'side-nav-menu-button', label: 'Main menu', ariaExpanded: 'true' }), 'toggle');
  assert.equal(classifySidebarButtonAction({ label: 'Toggle Sidebar' }), 'toggle');

  // Structural SVG fallback matches panel-left / sidebar icons while rejecting New Chat, Search, Settings, Profile
  assert.equal(
    looksLikeSidebarToggleIcon({
      svgHtml: '<svg viewBox="0 0 24 24"><rect width="18" height="18" x="3" y="3" rx="2"></rect><path d="M9 3v18"></path></svg>'
    }),
    true
  );
  assert.equal(
    looksLikeSidebarToggleIcon({
      svgHtml: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="9" y1="3" x2="9" y2="21"></line></svg>'
    }),
    true
  );
  assert.equal(
    looksLikeSidebarToggleIcon({
      className: 'lucide lucide-panel-left-close',
      svgHtml: '<svg viewBox="0 0 24 24"><path d="M3 3h18v18H3z"/></svg>'
    }),
    true
  );
  // Reject New Chat square-pen, Search magnifying glass, Settings gear, and labeled New Chat buttons
  assert.equal(
    looksLikeSidebarToggleIcon({
      svgHtml: '<svg viewBox="0 0 24 24"><path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"/></svg>'
    }),
    false
  );
  assert.equal(
    looksLikeSidebarToggleIcon({
      svgHtml: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"></circle><path d="m21 21-4.3-4.3"></path></svg>'
    }),
    false
  );
  assert.equal(
    looksLikeSidebarToggleIcon({
      labelText: 'New chat',
      svgHtml: '<svg viewBox="0 0 24 24"><rect width="18" height="18" x="3" y="3" rx="2"></rect><path d="M9 3v18"></path></svg>'
    }),
    false
  );

  // Expanded left-edge sidebar vs collapsed rail / off-screen drawer / top navbar / full-width container
  assert.equal(isExpandedLeftSidebarRect({ left: 0, right: 260, width: 260, height: 780, viewportWidth: 1200 }), true);
  assert.equal(isExpandedLeftSidebarRect({ left: 0, right: 56, width: 56, height: 780, viewportWidth: 1200 }), false);
  assert.equal(isExpandedLeftSidebarRect({ left: 0, right: 72, width: 72, height: 780, viewportWidth: 1200 }), false);
  assert.equal(isExpandedLeftSidebarRect({ left: -260, right: 0, width: 260, height: 780, viewportWidth: 1200 }), false);
  assert.equal(isExpandedLeftSidebarRect({ left: 0, right: 1200, width: 1200, height: 56, viewportWidth: 1200 }), false);
  assert.equal(isExpandedLeftSidebarRect({ left: 0, right: 900, width: 900, height: 780, viewportWidth: 1200 }), false);
  assert.equal(isExpandedLeftSidebarRect({ left: 0, right: 260, width: 260, height: 780, viewportWidth: 1200, stateAttr: 'collapsed' }), false);
  assert.equal(isExpandedLeftSidebarRect({ left: 0, right: 260, width: 260, height: 780, viewportWidth: 1200, ariaHidden: 'true' }), false);
});
