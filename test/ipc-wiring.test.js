'use strict';

// Checks the IPC wiring as a whole, by reading the source:
// - every handler in main goes through the sender guard (no raw ipcMain.handle / ipcMain.on)
// - every channel a preload calls has a handler of the right kind, in a scope that preload may use
// - no handler is left without a caller, and no page listens for a message main never sends
// A typo in a channel name fails here instead of silently doing nothing in the app.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { channelScope } = require('../src/ipc-guard');

const SRC = path.join(__dirname, '..', 'src');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

function listJsFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'generated' ? [] : listJsFiles(full);
    return e.name.endsWith('.js') ? [full] : [];
  });
}

const mainSource = read('main.js');
const handlers = [...mainSource.matchAll(/\bipc\.(handle|on)\(\s*'([^']+)'/g)].map((m) => ({ kind: m[1], channel: m[2] }));

const PRELOADS = {
  'preload-shell.js': { allowedScopes: ['shell', 'shared'] },
  'preload-ai.js': { allowedScopes: ['ai-view', 'shared'] }
};
const calls = Object.fromEntries(Object.keys(PRELOADS).map((file) => [
  file,
  [...read(file).matchAll(/ipcRenderer\.(invoke|send|sendSync)\(\s*'([^']+)'/g)].map((m) => ({ kind: m[1], channel: m[2] }))
]));
const listeners = Object.fromEntries(Object.keys(PRELOADS).map((file) => [
  file,
  [...read(file).matchAll(/ipcRenderer\.on\(\s*'([^']+)'/g)].map((m) => m[1])
]));

test('no IPC handler skips the sender guard', () => {
  for (const file of listJsFiles(SRC)) {
    if (path.basename(file) === 'ipc-guard.js') continue;
    const src = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(src, /\bipcMain\.(handle|handleOnce|on|once)\s*\(/, `${path.relative(SRC, file)} registers IPC without the guard`);
  }
  assert.ok(handlers.length > 50, 'main.js handlers were found');
});

test('every handler has a known scope and is registered once', () => {
  const seen = new Set();
  for (const { kind, channel } of handlers) {
    assert.notEqual(channelScope(channel), 'unknown', `${channel} has no scope (use hub:, agent: or ai-view:)`);
    const key = `${kind} ${channel}`;
    assert.ok(!seen.has(key), `${key} is registered twice`);
    seen.add(key);
  }
});

test('every preload call reaches a handler of the right kind, in a scope that page may use', () => {
  for (const [file, list] of Object.entries(calls)) {
    assert.ok(list.length > 0, `${file} calls were found`);
    for (const { kind, channel } of list) {
      const wanted = kind === 'invoke' ? 'handle' : 'on';
      assert.ok(
        handlers.some((h) => h.channel === channel && h.kind === wanted),
        `${file} uses ipcRenderer.${kind}('${channel}') but main.js has no ipc.${wanted}('${channel}')`
      );
      assert.ok(
        PRELOADS[file].allowedScopes.includes(channelScope(channel)),
        `${file} uses '${channel}', which the guard would reject from that page`
      );
    }
  }
});

test('no handler is left without a caller', () => {
  const used = new Set(Object.values(calls).flat().map((c) => c.channel));
  const unused = handlers.filter((h) => !used.has(h.channel)).map((h) => h.channel);
  assert.deepEqual(unused, [], 'remove handlers nothing calls: they only add surface');
});

test('pages only listen for messages main actually sends', () => {
  const senders = [mainSource, read(path.join('agent', 'agent-controller.js'))].join('\n');
  for (const [file, list] of Object.entries(listeners)) {
    for (const channel of list) {
      assert.ok(
        senders.includes(`'${channel}'`),
        `${file} listens for '${channel}', but nothing in main sends it`
      );
    }
  }
});
