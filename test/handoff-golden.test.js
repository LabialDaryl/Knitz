'use strict';

// Golden tests for the handoff compiler: fixed conversations go in, and the exact text that would be
// pasted into the next AI comes out. They lock today's behaviour so the context engine can be split
// up and refactored safely.
//
// If you changed the handoff on purpose, re-record and review the diff of test/fixtures/handoff/:
//   UPDATE_GOLDEN=1 node --test test/handoff-golden.test.js

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  ContextEngine,
  compileSmartHandoff,
  extractCodeBlocksFromMarkdown,
  stripConversationalFluff,
  extractConstraintsFromPrompt,
  classifyUploadedAssetIntent,
  inferCanonicalArtifactMeta
} = require('../src/context-engine');

const FIXTURE_DIR = path.join(__dirname, 'fixtures', 'handoff');
const UPDATE = process.env.UPDATE_GOLDEN === '1';
const START = Date.UTC(2026, 0, 15, 9, 0, 0);

/** Random ids and temp paths change on every run: swap them for stable placeholders. */
function normalize(value, tmpDir) {
  const ids = new Map();
  let json = JSON.stringify(value, null, 2);
  if (tmpDir) json = json.split(JSON.stringify(tmpDir).slice(1, -1)).join('<TMP>');
  json = json.replace(/\b([a-z]+)_([0-9a-f]{10})\b/g, (whole, prefix) => {
    if (!ids.has(whole)) ids.set(whole, `${prefix}_<${ids.size + 1}>`);
    return ids.get(whole);
  });
  return JSON.parse(json);
}

function checkGolden(name, actual) {
  const file = path.join(FIXTURE_DIR, `${name}.json`);
  if (UPDATE || !fs.existsSync(file)) {
    if (!UPDATE && process.env.CI) assert.fail(`Missing golden file ${name}.json: run with UPDATE_GOLDEN=1`);
    fs.mkdirSync(FIXTURE_DIR, { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(actual, null, 2)}\n`);
    return;
  }
  const expected = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(actual, expected, `${name}: handoff output changed. If intended, run UPDATE_GOLDEN=1 and review the diff.`);
}

/** Runs a scenario with a frozen, step-by-step clock and a throwaway storage folder. */
function withEngine(run) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-hub-golden-'));
  const realNow = Date.now;
  let tick = 0;
  Date.now = () => START + (tick++) * 1000;
  try {
    const engine = new ContextEngine(tmpDir);
    return normalize(run(engine), tmpDir);
  } finally {
    Date.now = realNow;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function pickHandoff(h) {
  return {
    needed: h.needed,
    isDelta: h.isDelta,
    handoffText: h.handoffText,
    combinedPrompt: h.combinedPrompt,
    attachments: (h.attachments || []).map((a) => ({
      filename: a.filename,
      mimeType: a.mimeType,
      contentChars: a.content ? a.content.length : 0,
      hasBase64: Boolean(a.base64Data)
    })),
    stats: h.stats
  };
}

const BIG_CSS = Array.from({ length: 140 }, (_, i) => `.card-${i} { padding: 12px; color: #e4e4e7; }`).join('\n');

test('golden: first handoff to another AI after a coding session', () => {
  const out = withEngine((engine) => {
    engine.createProject({ name: 'Portfolio App', objective: 'Build a responsive portfolio site with a Python static generator' });
    engine.recordUserTurn({ providerId: 'claude', accountId: 'acct_1', text: 'Create index.html, styles.css and build.py. Never use external CSS frameworks.' });
    engine.recordAssistantTurn({
      providerId: 'claude',
      accountId: 'acct_1',
      text: [
        'Sure! I would be happy to help you with that!',
        '```html index.html', '<!DOCTYPE html>\n<html><body><h1>Draft v1</h1></body></html>', '```',
        '```css styles.css', BIG_CSS, '```',
        '```python build.py', 'import pathlib\n\ndef build_site():\n    print("building v1")\n', '```',
        'Let me know if you have any questions!'
      ].join('\n')
    });
    engine.recordUserTurn({ providerId: 'claude', accountId: 'acct_1', text: 'Update the index.html heading to v2 Production' });
    engine.recordAssistantTurn({
      providerId: 'claude',
      accountId: 'acct_1',
      text: '```html index.html\n<!DOCTYPE html>\n<html>\n<body>\n  <h1>v2 Production</h1>\n</body>\n</html>\n```'
    });
    return {
      sameView: pickHandoff(engine.compileHandoffForView({ providerId: 'claude', accountId: 'acct_1', userPrompt: 'Add a footer' })),
      toGemini: pickHandoff(engine.compileHandoffForView({ providerId: 'gemini', accountId: 'acct_2', userPrompt: 'Modify build.py so build_site writes output to dist/' }))
    };
  });
  checkGolden('first-handoff', out);
});

test('golden: delta handoff back to an AI that already saw the project', () => {
  const out = withEngine((engine) => {
    engine.recordUserTurn({ providerId: 'claude', accountId: 'acct_1', text: 'Write build.py that renders pages' });
    engine.recordAssistantTurn({ providerId: 'claude', accountId: 'acct_1', text: '```python build.py\ndef build_site():\n    print("v1")\n```' });
    engine.compileHandoffForView({ providerId: 'gemini', accountId: 'acct_2', userPrompt: 'Make it write to dist/' });
    engine.markViewSynced('gemini', 'acct_2');
    engine.recordUserTurn({ providerId: 'gemini', accountId: 'acct_2', text: 'Make it write to dist/' });
    engine.recordAssistantTurn({
      providerId: 'gemini',
      accountId: 'acct_2',
      text: '```python build.py\nimport pathlib\n\ndef build_site():\n    out = pathlib.Path("dist")\n    out.mkdir(exist_ok=True)\n```'
    });
    return pickHandoff(engine.compileHandoffForView({ providerId: 'claude', accountId: 'acct_1', userPrompt: 'Now add sitemap generation' }));
  });
  checkGolden('delta-handoff', out);
});

test('golden: resuming a reply that was cut off by a rate limit', () => {
  const out = withEngine((engine) => {
    engine.recordUserTurn({
      providerId: 'claude',
      accountId: 'acct_1',
      text: 'Build an HTML dashboard and a Python script export_data.py to compute weekly revenue. Never use external CSS frameworks.'
    });
    engine.updateInFlightStream({
      providerId: 'claude',
      accountId: 'acct_1',
      partialText: 'I created the base layout:\n```html index.html\n<!DOCTYPE html>\n<html><body><main id="app">Dashboard</main></body></html>\n```',
      toolCalls: [{
        id: 'toolu_01',
        toolName: 'repl',
        title: 'export_data.py',
        language: 'python',
        inputScript: 'import json\n\ndef export_weekly(records):\n    grouped = {}\n    for rec in records:',
        status: 'interrupted'
      }]
    });
    engine.markInFlightInterrupted({ providerId: 'claude', accountId: 'acct_1', reason: 'HTTP 429 rate limit reached' });
    return {
      withPrompt: pickHandoff(engine.compileHandoffForView({ providerId: 'gpt', accountId: 'acct_2', userPrompt: 'Finish export_data.py' })),
      resumeOnly: pickHandoff(engine.compileHandoffForView({ providerId: 'gpt', accountId: 'acct_3', resumeInterrupted: true }))
    };
  });
  checkGolden('interrupted-resume', out);
});

test('golden: an empty or already-synced context sends nothing extra', () => {
  assert.deepEqual(
    compileSmartHandoff(null, { userPrompt: 'hi' }),
    { needed: false, handoffText: '', combinedPrompt: 'hi', attachments: [], stats: { rawChars: 0, compiledChars: 0, estimatedTokens: 0, savedPercent: 0 } }
  );
  const out = withEngine((engine) => pickHandoff(engine.compileHandoffForView({ providerId: 'gpt', accountId: 'a', userPrompt: 'hello' })));
  assert.equal(out.needed, false);
  assert.equal(out.combinedPrompt, 'hello');
});

test('golden: parsing helpers used by the compiler', () => {
  const markdown = [
    'Here you go!',
    '```javascript src/app.js',
    'export function add(a, b) {\n  return a + b;\n}',
    '```',
    '<antArtifact identifier="page" type="text/html" title="landing.html">\n<html><body>Hi</body></html>\n</antArtifact>',
    '```',
    'plain block without a name',
    '```',
    '```css',
    'body { margin: 0; }'
  ].join('\n');
  const out = normalize({
    blocks: extractCodeBlocksFromMarkdown(markdown, { isInterrupted: true }),
    fluff: stripConversationalFluff('Sure! I would be happy to help.\nThe fix is in parser.js.\nLet me know if you have any questions!'),
    constraints: extractConstraintsFromPrompt('Build it in Vue. Never use jQuery. Must support dark mode. Do not add tracking. Keep it under 50KB.'),
    assetIntent: [
      classifyUploadedAssetIntent({ filename: 'logo.png', mimeType: 'image/png', promptText: 'use this logo in the header' }),
      classifyUploadedAssetIntent({ filename: 'error.png', mimeType: 'image/png', promptText: 'why does it crash like this screenshot' }),
      classifyUploadedAssetIntent({ filename: 'data.csv', mimeType: 'text/csv', promptText: 'chart this data' })
    ],
    artifactMeta: [
      inferCanonicalArtifactMeta({ language: 'python', infoLine: 'python scripts/build.py', code: 'print(1)' }),
      inferCanonicalArtifactMeta({ language: 'html', infoLine: 'html', code: '<!DOCTYPE html><title>Shop</title>' }),
      inferCanonicalArtifactMeta({ language: '', infoLine: '', code: 'def main():\n    pass' })
    ]
  });
  checkGolden('parsing-helpers', out);
});
