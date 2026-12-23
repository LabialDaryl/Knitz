'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  SEND_FAILURE_CODES,
  classifySendFailure,
  normalizeSendFailureCode
} = require('../src/unified-chat/send-failure');
const { buildDomIssueReport, ALLOWED_STAGES, ALLOWED_SELECTOR_NAMES } = require('../src/unified-chat/dom-report');

test('classifySendFailure: a successful send is not a failure', () => {
  assert.equal(
    classifySendFailure({ editorFound: true, wroteOk: true, sendButtonFound: true, submitted: true }),
    null
  );
});

test('classifySendFailure: names the step that actually failed', () => {
  const cases = [
    [{ editorFound: false }, 'composer', 'composer-missing', ['composer']],
    [{ editorFound: true, unattachedFiles: 2 }, 'composer', 'attachment-upload', ['composer']],
    [{ editorFound: true, wroteOk: false, sendButtonFound: true }, 'composer', 'composer-write', ['composer']],
    [{ editorFound: true, wroteOk: true, sendButtonFound: false }, 'send', 'send-button-missing', ['sendButton']],
    [{ editorFound: true, wroteOk: true, sendButtonFound: true, sendButtonDisabled: true }, 'send', 'send-button-disabled', ['sendButton']],
    [{ editorFound: true, wroteOk: true, sendButtonFound: true }, 'send', 'submit-unverified', ['userMessage', 'stopButton']],
    [{ exception: true, editorFound: true }, 'runtime', 'exception', []]
  ];
  for (const [facts, stage, code, missing] of cases) {
    const f = classifySendFailure(facts);
    assert.ok(f, `expected a failure for ${JSON.stringify(facts)}`);
    assert.equal(f.stage, stage, code);
    assert.equal(f.code, code);
    assert.deepEqual(f.missingSelectors, missing, code);
  }
});

test('classifySendFailure: a found-and-clicked button is never blamed as missing (#157)', () => {
  const f = classifySendFailure({ editorFound: true, wroteOk: true, sendButtonFound: true, submitted: false });
  assert.ok(f);
  assert.notEqual(f.code, 'send-button-missing');
  assert.ok(!f.missingSelectors.includes('sendButton'));
});

test('classifySendFailure: every result fits what dom-report accepts', () => {
  const factSets = [
    { editorFound: false },
    { editorFound: true, unattachedFiles: 1 },
    { editorFound: true, wroteOk: false },
    { editorFound: true, wroteOk: true },
    { editorFound: true, wroteOk: true, sendButtonFound: true, sendButtonDisabled: true },
    { editorFound: true, wroteOk: true, sendButtonFound: true },
    { exception: true }
  ];
  const seen = new Set();
  for (const facts of factSets) {
    const f = classifySendFailure(facts);
    assert.ok(ALLOWED_STAGES.has(f.stage), f.stage);
    for (const s of f.missingSelectors) assert.ok(ALLOWED_SELECTOR_NAMES.has(s), s);
    assert.ok(SEND_FAILURE_CODES.includes(f.code));
    seen.add(f.code);
  }
  assert.equal(seen.size, SEND_FAILURE_CODES.length, 'every failure code is reachable');
});

test('normalizeSendFailureCode: only allowlisted codes pass', () => {
  assert.equal(normalizeSendFailureCode('submit-unverified'), 'submit-unverified');
  assert.equal(normalizeSendFailureCode(' Composer-Write '), 'composer-write');
  assert.equal(normalizeSendFailureCode('alice@example.com'), '');
  assert.equal(normalizeSendFailureCode('<img src=x>'), '');
  assert.equal(normalizeSendFailureCode(undefined), '');
});

test('buildDomIssueReport: includes the failure detail line when given a known code', () => {
  const f = classifySendFailure({ editorFound: true, wroteOk: true, sendButtonFound: true });
  const rep = buildDomIssueReport({
    providerId: 'claude',
    providerName: 'Claude',
    appVersion: '2.2.0',
    platform: 'win32',
    arch: 'x64',
    stage: f.stage,
    failureCode: f.code,
    missingSelectors: f.missingSelectors,
    rawUrl: 'https://claude.ai/new'
  });
  assert.equal(rep.failureCode, 'submit-unverified');
  assert.match(rep.diagnosticsBlock, /^Failure detail: submit-unverified$/m);
  assert.deepEqual(rep.missingSelectors, ['userMessage', 'stopButton']);
  assert.doesNotMatch(rep.title, /sendButton/);
});

test('buildDomIssueReport: drops unknown failure codes and keeps old reports unchanged', () => {
  const rep = buildDomIssueReport({ providerId: 'claude', stage: 'send', failureCode: 'secret-token-123' });
  assert.equal(rep.failureCode, '');
  assert.doesNotMatch(rep.diagnosticsBlock, /Failure detail|secret-token/);
  assert.deepEqual(rep.missingSelectors, ['sendButton']);
});

test('preload-ai: unified send ack no longer hardcodes the Send button for every failure', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'preload-ai.js'), 'utf8');
  const start = src.indexOf("ipcRenderer.on('ai-view:unified-send',");
  const end = src.indexOf("ipcRenderer.on('ai-view:unified-cancel'");
  assert.ok(start > 0 && end > start, 'unified-send handler found');
  const handler = src.slice(start, end);
  assert.doesNotMatch(handler, /missingSelectors:\s*(ok\s*\?\s*\[\]\s*:\s*)?\['sendButton'\]/);
  assert.match(handler, /failureCode:/);
  assert.match(src, /require\('\.\/unified-chat\/send-failure'\)/);
});

test('buildDomIssueReport: the summary follows the failure detail, not just the stage', () => {
  const unverified = buildDomIssueReport({ providerId: 'gemini', providerName: 'Gemini', stage: 'send', failureCode: 'submit-unverified' });
  assert.match(unverified.summaryText, /couldn't confirm your message was sent/);
  assert.doesNotMatch(unverified.summaryText, /Send button/);
  const disabled = buildDomIssueReport({ providerId: 'claude', stage: 'send', failureCode: 'send-button-disabled' });
  assert.match(disabled.summaryText, /stayed disabled/);
  const legacy = buildDomIssueReport({ providerId: 'claude', stage: 'send' });
  assert.match(legacy.summaryText, /couldn't find the Send button/);
});

test('isPagePainting: only a recent frame counts as painting', () => {
  const { isPagePainting } = require('../src/providers/selectors');
  assert.equal(isPagePainting(0, 5000), false, 'no frame yet');
  assert.equal(isPagePainting(4000, 5000), true);
  assert.equal(isPagePainting(3500, 5000), true, 'exactly at the limit');
  assert.equal(isPagePainting(3000, 5000), false, 'frames stopped (hidden or parked view)');
  assert.equal(isPagePainting(3000, 5000, 3000), true, 'custom gap');
  assert.equal(isPagePainting(NaN, 5000), false);
});

test('preload-ai: page health only counts misses while the page is being drawn (#157)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'preload-ai.js'), 'utf8');
  assert.match(src, /requestAnimationFrame\(beatPaintHeartbeat\)/);
  const fnStart = src.indexOf('function checkPageSelectorHealth()');
  const fnBody = src.slice(fnStart, src.indexOf('\n}\n', fnStart));
  const gate = fnBody.indexOf('isPagePainting(lastPaintedFrameAt');
  const update = fnBody.indexOf('selectorHealth.update(');
  assert.ok(gate > 0 && update > gate, 'the paint check runs before misses are counted');
});

test('claude.ai stop button from the Dec 2026 layout is tried first', () => {
  const { getSelectors } = require('../src/providers/selectors');
  assert.equal(getSelectors('stopButton', 'claude.ai')[0], 'button[data-testid="chat-input-stop"]');
  assert.ok(!getSelectors('stopButton', 'chatgpt.com').includes('button[data-testid="chat-input-stop"]'));
});

test('preload-ai: Send is only clicked again while the text is still in the composer', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'preload-ai.js'), 'utf8');
  const i = src.indexOf('const retryBtn =');
  assert.ok(i > 0);
  const near = src.slice(Math.max(0, i - 600), i + 200);
  assert.match(near, /stillHasText/);
  assert.match(src.slice(i, i + 120), /stillHasText \? findSendButton\(editor\) : null/);
});
