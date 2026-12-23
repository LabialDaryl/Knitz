'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { AccountStore } = require('../src/store');
const { ArtifactStore } = require('../src/unified-chat/artifact-store');
const { UnifiedChatController } = require('../src/unified-chat/unified-controller');

/** A controller whose Claude account answers every prompt with "reply: <prompt tail>". */
function makeHarness() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'knitz-own-msg-test-'));
  const store = new AccountStore(path.join(tmpDir, 'state.json'));
  const acct = store.getAccounts()[0];
  store.updateAccount(acct.id, { authStatus: { claude: true } });
  const artifactStore = new ArtifactStore({ defaultRootDir: path.join(tmpDir, 'artifacts') });
  const sent = [];
  let controller = null;
  let n = 0;
  const bridge = {
    sendToView: async (req) => {
      sent.push(req);
      n++;
      const replyText = `reply ${n}`;
      setImmediate(() => {
        controller.handleTurnDone({ requestId: req.requestId, providerId: req.providerId, accountId: req.accountId, text: replyText });
      });
      return { ok: true, viewKey: `${req.providerId}::${req.accountId}`, partition: acct.partition };
    }
  };
  controller = new UnifiedChatController({ dataDir: tmpDir, store, artifactStore, appVersion: '2.2.0', bridge });
  const messages = () => controller.getState().activeChat.messages;
  const cleanup = () => fs.rmSync(tmpDir, { recursive: true, force: true });
  return { controller, sent, messages, cleanup, tmpDir, store, artifactStore, bridge };
}

test('editUserMessage replaces the text, drops later turns and sends the edited prompt', async () => {
  const h = makeHarness();
  try {
    await h.controller.sendPrompt({ text: 'first question' });
    await h.controller.sendPrompt({ text: 'second question' });
    assert.deepEqual(h.messages().map((m) => m.role), ['user', 'assistant', 'user', 'assistant']);

    const firstUserId = h.messages()[0].id;
    const res = await h.controller.editUserMessage(firstUserId, '  edited question  ');
    assert.equal(res.ok, true);

    const msgs = h.messages();
    assert.deepEqual(msgs.map((m) => m.role), ['user', 'assistant'], 'everything after the edited message was replaced');
    assert.equal(msgs[0].id, firstUserId, 'the message keeps its id');
    assert.equal(msgs[0].text, 'edited question');
    assert.ok(msgs[0].editedAt > 0);
    assert.equal(msgs[1].text, 'reply 3');
    assert.match(h.sent.at(-1).prompt, /edited question/);
    // The AI page still holds the old conversation, so the edited prompt starts a fresh session.
    assert.equal(h.sent.at(-1).startNewChat, true);
    assert.doesNotMatch(h.sent.at(-1).prompt, /second question/);
  } finally {
    h.cleanup();
  }
});

test('editUserMessage keeps an automatic title in step but never overwrites a renamed chat', async () => {
  const h = makeHarness();
  try {
    await h.controller.sendPrompt({ text: 'plan a trip' });
    const chatId = h.controller.getState().activeChatId;
    await h.controller.editUserMessage(h.messages()[0].id, 'plan a beach trip');
    assert.equal(h.controller.getState().activeChat.title, 'plan a beach trip');

    h.controller.renameChat(chatId, 'My trip');
    await h.controller.editUserMessage(h.messages()[0].id, 'plan a mountain trip');
    assert.equal(h.controller.getState().activeChat.title, 'My trip');
  } finally {
    h.cleanup();
  }
});

test('resendUserMessage sends the same text again and drops later turns', async () => {
  const h = makeHarness();
  try {
    await h.controller.sendPrompt({ text: 'question A' });
    await h.controller.sendPrompt({ text: 'question B' });
    const aId = h.messages()[0].id;
    const sentBefore = h.sent.length;

    const res = await h.controller.resendUserMessage(aId);
    assert.equal(res.ok, true);
    assert.equal(h.sent.length, sentBefore + 1);
    assert.match(h.sent.at(-1).prompt, /question A/);
    const msgs = h.messages();
    assert.deepEqual(msgs.map((m) => m.text), ['question A', 'reply 3']);
  } finally {
    h.cleanup();
  }
});

test('deleteUserMessage removes the message and its reply, sends nothing, and resets the session', async () => {
  const h = makeHarness();
  try {
    await h.controller.sendPrompt({ text: 'keep me' });
    await h.controller.sendPrompt({ text: 'delete me secret-xyz' });
    await h.controller.sendPrompt({ text: 'keep me too' });
    const target = h.messages().find((m) => m.text === 'delete me secret-xyz');
    const sentBefore = h.sent.length;

    const res = h.controller.deleteUserMessage(target.id);
    assert.equal(res.ok, true);
    assert.equal(res.removed, 2);
    assert.equal(h.sent.length, sentBefore, 'delete sends nothing');
    assert.deepEqual(h.messages().map((m) => m.text), ['keep me', 'reply 1', 'keep me too', 'reply 3']);

    // The next prompt must not carry the deleted text into the AI session (handoff or memory).
    await h.controller.sendPrompt({ text: 'next' });
    const last = h.sent.at(-1);
    assert.equal(last.startNewChat, true);
    assert.doesNotMatch(last.prompt, /secret-xyz/);
    assert.match(last.prompt, /keep me too/);
  } finally {
    h.cleanup();
  }
});

test('deleting the only message leaves an empty chat', async () => {
  const h = makeHarness();
  try {
    await h.controller.sendPrompt({ text: 'only one' });
    const res = h.controller.deleteUserMessage(h.messages()[0].id);
    assert.equal(res.ok, true);
    assert.equal(h.messages().length, 0);
  } finally {
    h.cleanup();
  }
});

test('own-message actions refuse assistant messages, unknown ids, empty edits and in-flight runs', async () => {
  const h = makeHarness();
  try {
    await h.controller.sendPrompt({ text: 'hello' });
    const [userMsg, assistantMsg] = h.messages();

    assert.equal((await h.controller.editUserMessage(assistantMsg.id, 'x')).ok, false);
    assert.equal((await h.controller.resendUserMessage('nope')).ok, false);
    assert.equal(h.controller.deleteUserMessage(assistantMsg.id).ok, false);
    const empty = await h.controller.editUserMessage(userMsg.id, '   ');
    assert.equal(empty.ok, false);
    assert.equal(h.messages()[0].text, 'hello', 'a rejected edit changes nothing');

    h.controller.inFlight = { requestId: 'busy' };
    const busy = h.controller.deleteUserMessage(userMsg.id);
    assert.equal(busy.ok, false);
    assert.match(busy.error, /Wait for the current reply/);
    h.controller.inFlight = null;
    assert.equal(h.messages().length, 2);
  } finally {
    h.cleanup();
  }
});

test('edits and deletes are saved and survive a reload', async () => {
  const h = makeHarness();
  try {
    await h.controller.sendPrompt({ text: 'one' });
    await h.controller.sendPrompt({ text: 'two' });
    h.controller.deleteUserMessage(h.messages()[2].id);
    await h.controller.editUserMessage(h.messages()[0].id, 'one edited');

    const reloaded = new UnifiedChatController({ dataDir: h.tmpDir, store: h.store, artifactStore: h.artifactStore, bridge: h.bridge });
    const msgs = reloaded.getState().activeChat.messages;
    assert.deepEqual(msgs.map((m) => m.text), ['one edited', 'reply 3']);
  } finally {
    h.cleanup();
  }
});

test('shell bridge and main process expose the three own-message channels', () => {
  const preload = fs.readFileSync(path.join(__dirname, '..', 'src', 'preload-shell.js'), 'utf8');
  const main = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8');
  for (const ch of ['knitz:unified-edit-user-message', 'knitz:unified-resend-user-message', 'knitz:unified-delete-user-message']) {
    assert.ok(preload.includes(`'${ch}'`), `preload-shell exposes ${ch}`);
    assert.ok(main.includes(`ipc.handle('${ch}'`), `main handles ${ch}`);
  }
});
