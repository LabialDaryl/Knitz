'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  walkElementsDeep,
  querySelectorDeep,
  querySelectorAllDeep,
  scoreComposerCandidate,
  scoreSendButtonCandidate,
  scoreStopButtonCandidate,
  isLikelyAssistantReplyDelta
} = require('../src/providers/dom-heuristics');
const {
  getSelectors,
  sanitizeSelectorString,
  sanitizeSelectorOverrides,
  setSelectorOverrides,
  getSelectorOverrides,
  clearSelectorOverrides
} = require('../src/providers/selectors');
const {
  DEFAULT_MANIFEST_PUBLIC_KEY_PEM,
  canonicalJson,
  compareManifestVersions,
  signSelectorManifest,
  verifySelectorManifest,
  SelectorManifestService
} = require('../src/providers/selector-manifest');

/* ---------- Shadow DOM traversal ---------- */

function makeMockElement(tag, { attrs = {}, children = [], shadowChildren = null } = {}) {
  const matchesSelector = (el, sel) => {
    if (sel.startsWith('.')) {
      return String(el.attrs.class || '').split(/\s+/).includes(sel.slice(1));
    }
    if (sel.startsWith('#')) {
      return el.attrs.id === sel.slice(1);
    }
    return el.tagName.toLowerCase() === sel.toLowerCase();
  };

  const makeContainerMethods = (getKids) => ({
    querySelector(sel) {
      const stack = [...getKids()];
      while (stack.length > 0) {
        const cur = stack.shift();
        if (matchesSelector(cur, sel)) return cur;
        stack.unshift(...cur.children);
      }
      return null;
    },
    querySelectorAll(sel) {
      const out = [];
      const visit = (list) => {
        for (const item of list) {
          if (matchesSelector(item, sel)) out.push(item);
          visit(item.children);
        }
      };
      visit(getKids());
      return out;
    }
  });

  const el = {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    attrs,
    children,
    shadowRoot: null,
    ...makeContainerMethods(() => el.children)
  };

  if (shadowChildren) {
    el.shadowRoot = {
      nodeType: 11,
      children: shadowChildren,
      ...makeContainerMethods(() => el.shadowRoot.children)
    };
  }
  return el;
}

test('Shadow DOM helpers pierce nested open shadow roots cleanly', () => {
  const innerEditor = makeMockElement('div', { attrs: { class: 'secret-editor', id: 'deep-box' } });
  const innerHost = makeMockElement('rich-input', { shadowChildren: [innerEditor] });
  const outerHost = makeMockElement('chat-shell', { shadowChildren: [innerHost] });
  const lightBtn = makeMockElement('button', { attrs: { class: 'secret-editor' } });
  const root = makeMockElement('body', { children: [outerHost, lightBtn] });

  assert.equal(root.querySelector('#deep-box'), null, 'standard querySelector cannot see inside shadowRoot');
  assert.equal(querySelectorDeep(root, '#deep-box'), innerEditor);

  const allMatches = querySelectorAllDeep(root, '.secret-editor');
  assert.equal(allMatches.length, 2);
  assert.ok(allMatches.includes(lightBtn));
  assert.ok(allMatches.includes(innerEditor));

  const visitedTags = [];
  walkElementsDeep(root, (node) => {
    visitedTags.push(node.tagName);
  });
  assert.deepEqual(visitedTags, ['BODY', 'CHAT-SHELL', 'RICH-INPUT', 'DIV', 'BUTTON']);
});

/* ---------- Heuristic scoring ---------- */

test('scoreComposerCandidate selects obfuscated chat composer over search bar, sidebar, and modal inputs', () => {
  const viewport = { width: 1280, height: 800 };

  const realComposer = scoreComposerCandidate({
    tagName: 'DIV',
    contentEditable: true,
    ariaLabel: '',
    placeholder: '',
    rect: { left: 320, top: 680, right: 980, bottom: 740, width: 660, height: 60 }
  }, viewport);

  const topSearchBox = scoreComposerCandidate({
    tagName: 'INPUT',
    type: 'text',
    placeholder: 'Search conversations',
    rect: { left: 320, top: 24, right: 720, bottom: 56, width: 400, height: 32 }
  }, viewport);

  const sidebarInput = scoreComposerCandidate({
    tagName: 'TEXTAREA',
    inNavOrAside: true,
    rect: { left: 20, top: 680, right: 240, bottom: 720, width: 220, height: 40 }
  }, viewport);

  const modalInput = scoreComposerCandidate({
    tagName: 'TEXTAREA',
    inDialog: true,
    rect: { left: 400, top: 420, right: 880, bottom: 480, width: 480, height: 60 }
  }, viewport);

  const disabledComposer = scoreComposerCandidate({
    tagName: 'TEXTAREA',
    disabled: true,
    rect: { left: 320, top: 680, right: 980, bottom: 740, width: 660, height: 60 }
  }, viewport);

  assert.ok(realComposer >= 50, `expected high score for real composer, got ${realComposer}`);
  assert.ok(topSearchBox < 0);
  assert.ok(sidebarInput < 0);
  assert.ok(modalInput < 0);
  assert.ok(disabledComposer < 0);
  assert.ok(realComposer > topSearchBox && realComposer > sidebarInput && realComposer > modalInput);
});

test('scoreSendButtonCandidate selects behavioral icon-only send button and rejects attach/mic/stop buttons', () => {
  const composerRect = { left: 320, top: 660, right: 980, bottom: 730, width: 660, height: 70 };

  // Completely obfuscated icon-only button that became enabled right after text was typed
  const obfuscatedSend = scoreSendButtonCandidate({
    tagName: 'BUTTON',
    hasSvg: true,
    sameFormOrScope: true,
    becameEnabledAfterInput: true,
    rect: { left: 936, top: 690, right: 972, bottom: 726, width: 36, height: 36 }
  }, composerRect);

  const attachBtn = scoreSendButtonCandidate({
    tagName: 'BUTTON',
    ariaLabel: 'Attach files',
    hasSvg: true,
    sameFormOrScope: true,
    rect: { left: 332, top: 690, right: 368, bottom: 726, width: 36, height: 36 }
  }, composerRect);

  const voiceBtn = scoreSendButtonCandidate({
    tagName: 'BUTTON',
    ariaLabel: 'Use microphone',
    hasSvg: true,
    sameFormOrScope: true,
    rect: { left: 892, top: 690, right: 928, bottom: 726, width: 36, height: 36 }
  }, composerRect);

  const stopBtn = scoreSendButtonCandidate({
    tagName: 'BUTTON',
    ariaLabel: 'Stop generating',
    hasSvg: true,
    sameFormOrScope: true,
    rect: { left: 936, top: 690, right: 972, bottom: 726, width: 36, height: 36 }
  }, composerRect);

  assert.ok(obfuscatedSend >= 60, `expected high score for behavioral send button, got ${obfuscatedSend}`);
  assert.ok(attachBtn < 0);
  assert.ok(voiceBtn < 0);
  assert.ok(stopBtn < 0);
});

test('scoreStopButtonCandidate recognizes stop labels and square stop icons near composer', () => {
  const composerRect = { left: 320, top: 660, right: 980, bottom: 730, width: 660, height: 70 };

  const explicitStop = scoreStopButtonCandidate({
    ariaLabel: 'Stop response',
    sameFormOrScope: true,
    rect: { left: 936, top: 690, right: 972, bottom: 726, width: 36, height: 36 }
  }, composerRect);

  const squareIconStop = scoreStopButtonCandidate({
    ariaLabel: '',
    svgHtml: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
    sameFormOrScope: true,
    rect: { left: 936, top: 690, right: 972, bottom: 726, width: 36, height: 36 }
  }, composerRect);

  const unrelatedIcon = scoreStopButtonCandidate({
    ariaLabel: 'Attach file',
    svgHtml: '<svg viewBox="0 0 24 24"><path d="M12 2L12 22"/></svg>',
    sameFormOrScope: true,
    rect: { left: 332, top: 690, right: 368, bottom: 726, width: 36, height: 36 }
  }, composerRect);

  assert.ok(explicitStop >= 50);
  assert.ok(squareIconStop >= 50);
  assert.ok(unrelatedIcon < 50);
});

test('isLikelyAssistantReplyDelta accepts new assistant text and rejects chrome or user prompt echoes', () => {
  assert.equal(isLikelyAssistantReplyDelta({
    text: 'Here is a step-by-step breakdown of how Shadow DOM works.',
    beforeText: 'Previous answer',
    userText: 'Explain how Shadow DOM works in modern browsers.'
  }), true);

  // Rejects UI buttons, composer, chrome, unchanged prior text, and user echo
  assert.equal(isLikelyAssistantReplyDelta({ text: 'Copy code' }), false);
  assert.equal(isLikelyAssistantReplyDelta({ text: 'Real text', insideComposer: true }), false);
  assert.equal(isLikelyAssistantReplyDelta({ text: 'Real text', insideChrome: true }), false);
  assert.equal(isLikelyAssistantReplyDelta({ text: 'Previous answer', beforeText: 'Previous answer' }), false);
  assert.equal(isLikelyAssistantReplyDelta({
    text: 'Explain how Shadow DOM works in modern browsers.',
    userText: 'Explain how Shadow DOM works in modern browsers.'
  }), false);
});

/* ---------- Runtime selector overrides ---------- */

test('runtime selector overrides prepend safely, deduplicate, and strip invalid selectors', () => {
  try {
    assert.equal(sanitizeSelectorString('div[data-testid="ok"]'), 'div[data-testid="ok"]');
    assert.equal(sanitizeSelectorString('div[unbalanced'), null);
    assert.equal(sanitizeSelectorString('javascript:alert(1)'), null);
    assert.equal(sanitizeSelectorString('a\nb'), null);

    const sanitized = sanitizeSelectorOverrides({
      composer: {
        claude: ['.new-claude-composer', '.new-claude-composer', 'broken[selector'],
        any: ['.shared-hotfix-composer'],
        evilProvider: ['.ignored']
      },
      unknownFeature: { any: ['.ignored'] }
    });

    assert.deepEqual(sanitized, {
      composer: {
        claude: ['.new-claude-composer'],
        any: ['.shared-hotfix-composer']
      }
    });

    const claudeBase = getSelectors('composer', 'claude.ai');
    const gptBase = getSelectors('composer', 'chatgpt.com');
    setSelectorOverrides(sanitized);
    const claudeComposer = getSelectors('composer', 'claude.ai');
    assert.equal(claudeComposer[0], '.new-claude-composer');
    assert.equal(claudeComposer[1], '.shared-hotfix-composer');
    assert.equal(claudeComposer[2], claudeBase[0]);

    const gptComposer = getSelectors('composer', 'chatgpt.com');
    assert.equal(gptComposer[0], '.shared-hotfix-composer');
    assert.equal(gptComposer[1], gptBase[0]);
    assert.equal(gptBase[0], '#prompt-textarea');

    assert.deepEqual(getSelectorOverrides(), sanitized);
  } finally {
    clearSelectorOverrides();
  }
  assert.equal(getSelectors('composer', 'claude.ai')[0], 'div[data-testid="chat-input"][contenteditable="true"]');
});

test('Claude-specific composer/send selectors come before the shared list (#157)', () => {
  const composer = getSelectors('composer', 'claude.ai');
  const send = getSelectors('sendButton', 'claude.ai');
  assert.equal(composer[0], 'div[data-testid="chat-input"][contenteditable="true"]');
  assert.equal(send[0], 'button[data-testid="chat-input-send"]');
  // The shared fallbacks are still there, after the Claude ones.
  assert.ok(composer.includes('div.ProseMirror[contenteditable="true"]'));
  assert.ok(send.indexOf('button[aria-label="Send message"]') > send.indexOf('button[data-testid="chat-input-send"]'));
  // Other providers are unaffected.
  assert.ok(!getSelectors('sendButton', 'chatgpt.com').includes('button[data-testid="chat-input-send"]'));
  assert.equal(getSelectors('composer', 'chatgpt.com')[0], '#prompt-textarea');
});

/* ---------- Signed remote selector manifest ---------- */

test('Ed25519 signing and verification accept valid manifests and reject tampering or wrong keys', () => {
  const kpA = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });
  const kpB = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });

  const signed = signSelectorManifest({
    version: '2026.12.22.1',
    updatedAt: '2026-12-22T12:00:00Z',
    selectors: {
      composer: { claude: ['.claude-v2-input'] },
      assistantMessage: { gpt: ['[data-testid="gpt-reply-v2"]'] }
    }
  }, kpA.privateKey);

  // Reordered keys still verify because canonical JSON sorts keys deterministically
  const reordered = {
    signature: signed.signature,
    selectors: {
      assistantMessage: { gpt: ['[data-testid="gpt-reply-v2"]'] },
      composer: { claude: ['.claude-v2-input'] }
    },
    updatedAt: signed.updatedAt,
    version: signed.version,
    schemaVersion: signed.schemaVersion
  };
  assert.equal(canonicalJson({ b: 1, a: 2 }), '{"a":2,"b":1}');

  const okVerdict = verifySelectorManifest(reordered, kpA.publicKey);
  assert.equal(okVerdict.ok, true);
  assert.deepEqual(okVerdict.manifest.selectors.composer.claude, ['.claude-v2-input']);

  // Fails closed when no public key is pinned
  assert.equal(verifySelectorManifest(signed, '').ok, false);

  // Rejects wrong public key
  assert.equal(verifySelectorManifest(signed, kpB.publicKey).ok, false);

  // Rejects tampered payload
  const tampered = {
    ...signed,
    selectors: { composer: { claude: ['.injected-selector'] } }
  };
  assert.equal(verifySelectorManifest(tampered, kpA.publicKey).ok, false);

  assert.equal(compareManifestVersions('2026.12.22.2', '2026.12.22.1'), 1);
  assert.equal(compareManifestVersions('2026.12.22.1', '2026.12.22.1'), 0);
  assert.equal(compareManifestVersions('2026.12.21.9', '2026.12.22.1'), -1);
});

test('SelectorManifestService caches verified manifests, rejects downgrades/tampered caches, and throttles refreshes', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'knitz-manifest-'));
  const cachePath = path.join(dir, 'selector-manifest-cache.json');
  try {
    const kp = crypto.generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
    });

    const v1 = signSelectorManifest({
      version: '2026.12.22.1',
      updatedAt: '2026-12-22T12:00:00Z',
      selectors: { composer: { claude: ['.hotfix-v1'] } }
    }, kp.privateKey);

    const v2 = signSelectorManifest({
      version: '2026.12.22.2',
      updatedAt: '2026-12-22T13:00:00Z',
      selectors: { composer: { claude: ['.hotfix-v2'] } }
    }, kp.privateKey);

    let remotePayload = v2;
    const updates = [];
    const svc = new SelectorManifestService({
      cachePath,
      publicKeyPem: kp.publicKey,
      fetchJson: async () => remotePayload,
      lazyRefreshCooldownMs: 60_000,
      minRefreshIntervalMs: 300_000,
      onOverridesUpdated: (overrides, meta) => updates.push({ overrides, meta })
    });

    const r1 = await svc.refresh({ reason: 'startup', now: 1_000_000 });
    assert.deepEqual(r1, { ok: true, updated: true });
    assert.deepEqual(svc.getOverrides(), { composer: { claude: ['.hotfix-v2'] } });
    assert.equal(updates.length, 1);

    // Throttled within cooldown window
    const throttled = await svc.refresh({ reason: 'selector-health', now: 1_010_000 });
    assert.deepEqual(throttled, { ok: true, updated: false, reason: 'throttled' });

    // Downgrade to older version (v1 < v2) is rejected even with valid signature
    remotePayload = v1;
    const downgrade = await svc.refresh({ reason: 'selector-health', now: 1_100_000 });
    assert.equal(downgrade.ok, false);
    assert.equal(downgrade.reason, 'downgrade rejected');
    assert.deepEqual(svc.getOverrides(), { composer: { claude: ['.hotfix-v2'] } });

    // Fresh instance reloads & verifies disk cache synchronously
    const svc2 = new SelectorManifestService({ cachePath, publicKeyPem: kp.publicKey });
    assert.equal(svc2.loadCacheSync(), true);
    assert.deepEqual(svc2.getOverrides(), { composer: { claude: ['.hotfix-v2'] } });

    // Tampering with disk cache causes loadCacheSync() to reject it
    const disk = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    disk.selectors.composer.claude = ['.tampered-on-disk'];
    fs.writeFileSync(cachePath, JSON.stringify(disk), 'utf8');
    const svc3 = new SelectorManifestService({ cachePath, publicKeyPem: kp.publicKey });
    assert.equal(svc3.loadCacheSync(), false);
    assert.deepEqual(svc3.getOverrides(), {});
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('committed selectors-manifest.json verifies against the pinned Ed25519 public key', () => {
  assert.ok(DEFAULT_MANIFEST_PUBLIC_KEY_PEM.includes('BEGIN PUBLIC KEY'), 'public key should be pinned');
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'selectors-manifest.json'), 'utf8'));
  const verdict = verifySelectorManifest(raw, DEFAULT_MANIFEST_PUBLIC_KEY_PEM);
  assert.equal(verdict.ok, true, verdict.ok ? '' : verdict.reason);
});
