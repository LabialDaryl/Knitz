'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const Tour = require('../src/ui/onboarding');
const { AccountStore } = require('../src/store');

const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'index.html'), 'utf8');
const renderer = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'renderer.js'), 'utf8');

const words = (text) => String(text || '').replace(/\*\*/g, '').trim().split(/\s+/).filter(Boolean);
const sentences = (text) => String(text || '').replace(/\*\*/g, '').split(/[.!?](?:\s|$)/).filter((s) => s.trim());
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function withTempStateFile(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'knitz-tour-'));
  try {
    return fn(path.join(dir, 'state.json'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/* ---------- Step order and targets ---------- */

test('steps run in the order the issue asks for, ending with the replay hint', () => {
  assert.deepEqual(Tour.STEPS.map((s) => s.id), [
    'pick-ai', 'add-account', 'status', 'switch', 'projects', 'agent', 'done'
  ]);
});

test('every step points at elements that exist in index.html, and the last step has none', () => {
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  for (const step of Tour.STEPS) {
    for (const id of step.targets) {
      assert.ok(ids.has(id), `Step "${step.id}" points at missing id="${id}"`);
    }
  }
  for (const step of Tour.STEPS.slice(0, -1)) {
    assert.ok(step.targets.length > 0, `Step "${step.id}" should point at something`);
  }
  assert.deepEqual(Tour.STEPS[Tour.STEPS.length - 1].targets, []);
});

test('steps open only sidebar tabs that exist, and never the Agent tab (it starts an Agent chat)', () => {
  for (const step of Tour.STEPS) {
    assert.ok([null, 'accounts', 'projects'].includes(step.sidebarTab), `Step "${step.id}" opens "${step.sidebarTab}"`);
  }
});

test('Next and Back stay inside the steps, and the counter reads "Step 2 of 7"', () => {
  const last = Tour.STEPS.length - 1;
  assert.equal(Tour.nextIndex(0), 1);
  assert.equal(Tour.nextIndex(last), last);
  assert.equal(Tour.prevIndex(1), 0);
  assert.equal(Tour.prevIndex(0), 0);
  assert.equal(Tour.isLastStep(last), true);
  assert.equal(Tour.isLastStep(last - 1), false);
  assert.equal(Tour.stepLabel(1), `Step 2 of ${Tour.STEPS.length}`);
});

test('a step points at its first visible target, then its fallback, then a centered card', () => {
  const step = { targets: ['main-btn', 'rail-btn'] };
  assert.equal(Tour.resolveTarget(step, () => true), 'main-btn');
  assert.equal(Tour.resolveTarget(step, (id) => id === 'rail-btn'), 'rail-btn');
  assert.equal(Tour.resolveTarget(step, () => false), null);
  assert.equal(Tour.resolveTarget({ targets: [] }, () => true), null);
});

test('keys: Esc skips, Right arrow and Enter go on, Left arrow goes back', () => {
  assert.equal(Tour.actionForKey('Escape'), 'skip');
  assert.equal(Tour.actionForKey('ArrowRight'), 'next');
  assert.equal(Tour.actionForKey('Enter'), 'next');
  assert.equal(Tour.actionForKey('ArrowLeft'), 'back');
  assert.equal(Tour.actionForKey('a'), null);
});

test('bold markers split into plain and bold parts', () => {
  assert.deepEqual(Tour.splitBold('Click **Add account** to sign in.'), [
    { text: 'Click ', bold: false },
    { text: 'Add account', bold: true },
    { text: ' to sign in.', bold: false }
  ]);
  assert.deepEqual(Tour.splitBold('No bold here'), [{ text: 'No bold here', bold: false }]);
});

/* ---------- Plain words ---------- */

test('tutorial text avoids words non-technical people may not know', () => {
  for (const step of Tour.STEPS) {
    const text = [step.title, step.body, step.tip || ''].join(' ');
    for (const word of Tour.AVOID_WORDS) {
      assert.doesNotMatch(text, new RegExp(`\\b${escapeRe(word)}\\b`, 'i'), `Step "${step.id}" uses "${word}"`);
    }
  }
});

test('titles and bodies stay short', () => {
  for (const step of Tour.STEPS) {
    assert.ok(words(step.title).length <= Tour.LIMITS.titleWords, `Step "${step.id}" title is too long`);
    assert.ok(words(step.body).length <= Tour.LIMITS.bodyWords, `Step "${step.id}" body has ${words(step.body).length} words`);
    assert.ok(sentences(step.body).length <= Tour.LIMITS.bodySentences, `Step "${step.id}" body has too many sentences`);
    if (step.tip) assert.ok(words(step.tip).length <= Tour.LIMITS.tipWords, `Step "${step.id}" tip is too long`);
  }
});

test('every bold button name matches a label on screen', () => {
  const page = html.replace(/&amp;/g, '&');
  for (const step of Tour.STEPS) {
    for (const part of Tour.splitBold(step.body).filter((p) => p.bold)) {
      const label = escapeRe(part.text);
      const onScreen = new RegExp(`>\\s*${label}\\s*<|title="${label}|aria-label="${label}"`).test(page);
      assert.ok(onScreen, `Step "${step.id}" names "${part.text}", which is not a label in index.html`);
    }
  }
});

/* ---------- The "seen" flag ---------- */

test('a fresh data folder shows the tutorial on first launch', () => {
  withTempStateFile((file) => {
    const store = new AccountStore(file);
    assert.equal(store.state.preferences.onboardingCompleted, false);
    assert.equal(Tour.shouldShowOnLaunch(store.state.preferences), true);
    // Not marked yet (the app was closed before the tour opened): still shown next time
    assert.equal(new AccountStore(file).state.preferences.onboardingCompleted, false);
  });
});

test('once shown, later launches do not show it again', () => {
  withTempStateFile((file) => {
    new AccountStore(file).updatePreferences({ onboardingCompleted: true });
    const reopened = new AccountStore(file);
    assert.equal(reopened.state.preferences.onboardingCompleted, true);
    assert.equal(Tour.shouldShowOnLaunch(reopened.state.preferences), false);
  });
});

test('people updating from a version without the tutorial do not get it', () => {
  withTempStateFile((file) => {
    const fresh = new AccountStore(file);
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    delete saved.preferences.onboardingCompleted;
    fs.writeFileSync(file, JSON.stringify(saved));
    assert.ok(fresh);
    const updated = new AccountStore(file);
    assert.equal(updated.state.preferences.onboardingCompleted, true);
    assert.equal(Tour.shouldShowOnLaunch(updated.state.preferences), false);
  });
});

test('the flag only takes a real true or false', () => {
  withTempStateFile((file) => {
    const store = new AccountStore(file);
    store.updatePreferences({ onboardingCompleted: 'true' });
    assert.equal(store.state.preferences.onboardingCompleted, false);
    assert.equal(Tour.shouldShowOnLaunch(null), false);
  });
});

/* ---------- Wiring in the window ---------- */

test('UI contract: the tutorial loads before the renderer, hides the AI page and can be replayed', () => {
  assert.ok(html.indexOf('<script src="onboarding.js">') < html.indexOf('<script src="renderer.js">'));
  assert.match(renderer, /const hideWebView = Boolean\(activeModalId\) \|\| tourActive \|\|/);
  assert.match(renderer, /ssoConnectCalloutEl\.classList\.toggle\('hidden', hideSetupCallout \|\| tourActive \|\|/);
  // Tour keys run first (capture), so Esc and Tab do not reach other handlers
  assert.match(renderer, /window\.addEventListener\('keydown', \(e\) => \{\s*if \(!tourActive\) return;[\s\S]*?\}, true\);/);
  const helpStart = html.indexOf('id="settings-pane-help"');
  const helpEnd = html.indexOf('id="btn-settings-check-updates"', helpStart);
  assert.ok(html.slice(helpStart, helpEnd).includes('id="btn-settings-replay-tour"'), 'Replay sits in Settings > Help');
  assert.match(html, /id="btn-settings-replay-tour"[^>]*>Show the tutorial again</);
});
