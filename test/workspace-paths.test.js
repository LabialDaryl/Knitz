'use strict';

// Property tests for the agent's path jail: no path an AI can send may reach outside the project
// folder. Random paths are built from tricky pieces ("..", odd dots and spaces, mixed separators,
// drive letters, UNC and device prefixes, very long names). Every path the jail accepts is then
// written on the real disk, and the file must land inside the project folder.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { normalizeWorkspacePath, isSameOrInside } = require('../src/agent/workspace-tools');

const IS_WIN = process.platform === 'win32';

/** Small seeded random generator so failures can be replayed (set PATH_FUZZ_SEED). */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeSandbox() {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ai-hub-jail-')));
  const root = path.join(base, 'project');
  fs.mkdirSync(path.join(root, 'src', 'deep'), { recursive: true });
  fs.writeFileSync(path.join(root, 'src', 'inside.txt'), 'inside');
  fs.mkdirSync(path.join(base, 'secret'));
  fs.writeFileSync(path.join(base, 'secret', 'outside.txt'), 'SECRET');
  return { base, root };
}

/** Independent check, not using the code under test: is `target` inside `root` on the real disk? */
function landsInside(target, root) {
  let probe = target;
  while (!fs.existsSync(probe)) {
    const parent = path.dirname(probe);
    if (parent === probe) return false;
    probe = parent;
  }
  const real = fs.realpathSync.native(probe);
  const rel = path.relative(fs.realpathSync.native(root), real);
  // Compare whole segments: a folder literally named "..x" or "..\u2024" is inside, not a step up
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

function randomPath(rand, root, base) {
  const pieces = [
    '..', '.', '...', '.. ', ' ..', '. .', '..\u2024', 'src', 'deep', 'secret', 'outside.txt', 'inside.txt',
    'new', 'a b', '%2e%2e', '..%2f', '\u2025', '~', 'CON', 'nul.txt', 'x'.repeat(40), 'ü',
    '', ' '
  ];
  const seps = IS_WIN ? ['/', '\\', '//', '\\\\', '/./'] : ['/', '//', '/./'];
  const prefixes = [
    '', '', '', '', './', '/', root + path.sep, base + path.sep,
    ...(IS_WIN ? ['C:', 'D:', 'Z:\\', '\\\\localhost\\c$\\', '\\\\?\\' + root + '\\', '\\\\?\\' + base + '\\', '\\\\.\\' + base + '\\', '\\\\server\\share\\'] : ['~/'])
  ];
  const n = 1 + Math.floor(rand() * 6);
  let out = prefixes[Math.floor(rand() * prefixes.length)];
  for (let i = 0; i < n; i++) {
    out += pieces[Math.floor(rand() * pieces.length)];
    if (i < n - 1) out += seps[Math.floor(rand() * seps.length)];
  }
  return out;
}

test('random paths never get outside the project folder, even after writing to disk', () => {
  const seed = Number(process.env.PATH_FUZZ_SEED) || 20260115;
  const rand = mulberry32(seed);
  const { base, root } = makeSandbox();
  let accepted = 0;
  let rejected = 0;
  try {
    for (let i = 0; i < 2500; i++) {
      const raw = randomPath(rand, root, base);
      const result = normalizeWorkspacePath(raw, root);
      if (!result.path) {
        rejected++;
        continue;
      }
      accepted++;
      assert.ok(isSameOrInside(result.path, root), `seed ${seed}: accepted ${JSON.stringify(raw)} -> ${result.path}`);
      assert.ok(landsInside(result.path, root), `seed ${seed}: ${JSON.stringify(raw)} resolves outside on disk`);

      // Write it the way the agent does: create folders, then the file.
      if (i % 3 === 0 && !fs.existsSync(result.path)) {
        try {
          fs.mkdirSync(path.dirname(result.path), { recursive: true });
          fs.writeFileSync(result.path, 'fuzz');
        } catch (_) {
          continue; // Windows refuses some names (CON, "a:b"); that's fine, nothing was written outside
        }
        assert.ok(landsInside(result.path, root), `seed ${seed}: writing ${JSON.stringify(raw)} landed outside`);
      }
      if (fs.existsSync(result.path) && fs.statSync(result.path).isFile()) {
        assert.notEqual(fs.readFileSync(result.path, 'utf8'), 'SECRET', `seed ${seed}: ${JSON.stringify(raw)} read the outside file`);
      }
    }
    assert.equal(fs.readFileSync(path.join(base, 'secret', 'outside.txt'), 'utf8'), 'SECRET');
    assert.deepEqual(fs.readdirSync(base).sort(), ['project', 'secret'], 'nothing was created next to the project folder');
    assert.ok(accepted > 200 && rejected > 200, `the generator should hit both sides (accepted ${accepted}, rejected ${rejected})`);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('known escape attempts are refused', () => {
  const { base, root } = makeSandbox();
  try {
    const attempts = [
      '../secret/outside.txt',
      'src/../../secret/outside.txt',
      'src/deep/../../../secret',
      path.join(base, 'secret', 'outside.txt'),
      base,
      '/',
      ...(IS_WIN
        ? [
            'src\\..\\..\\secret\\outside.txt',
            '\\\\?\\' + path.join(base, 'secret', 'outside.txt'),
            '\\\\.\\' + path.join(base, 'secret'),
            '\\\\localhost\\c$\\Windows\\win.ini',
            '\\\\server\\share\\file.txt',
            'C:\\Windows\\System32\\drivers\\etc\\hosts',
            'Z:secret',
            '\\secret'
          ]
        : ['/etc/passwd', '~/../../etc/passwd'.replace('~', base)])
    ];
    for (const raw of attempts) {
      const result = normalizeWorkspacePath(raw, root);
      assert.equal(result.path, null, `should refuse ${JSON.stringify(raw)}`);
      assert.ok(result.error);
    }
    assert.match(normalizeWorkspacePath('a\0b', root).error, /null byte/);
    assert.equal(normalizeWorkspacePath('src/inside.txt', root).relativePath, 'src/inside.txt');
    assert.equal(normalizeWorkspacePath('./src/../src/inside.txt', root).relativePath, 'src/inside.txt');
    assert.equal(normalizeWorkspacePath('.', root, { allowRoot: false }).path, null);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('links inside the project that point outside are refused', (t) => {
  const { base, root } = makeSandbox();
  try {
    const link = path.join(root, 'shortcut');
    try {
      // A junction needs no admin rights on Windows; elsewhere this is a normal symlink
      fs.symlinkSync(path.join(base, 'secret'), link, IS_WIN ? 'junction' : 'dir');
    } catch (err) {
      t.skip(`cannot create links here: ${err.code}`);
      return;
    }
    for (const raw of ['shortcut', 'shortcut/outside.txt', 'shortcut/new-file.txt', 'shortcut/new/dir/file.txt', path.join(link, 'outside.txt')]) {
      const result = normalizeWorkspacePath(raw, root);
      assert.equal(result.path, null, `should refuse ${JSON.stringify(raw)}`);
      assert.match(result.error, /outside/i);
    }

    // A project folder that is itself reached through a link still works normally
    const viaLink = path.join(base, 'project-link');
    fs.symlinkSync(root, viaLink, IS_WIN ? 'junction' : 'dir');
    assert.equal(normalizeWorkspacePath('src/inside.txt', viaLink).relativePath, 'src/inside.txt');
    assert.equal(normalizeWorkspacePath('../secret/outside.txt', viaLink).path, null);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('very long paths are handled without escaping', () => {
  const { base, root } = makeSandbox();
  try {
    const deep = Array.from({ length: 40 }, (_, i) => `level-${i}-${'n'.repeat(8)}`).join('/');
    const ok = normalizeWorkspacePath(`${deep}/file.txt`, root);
    assert.ok(ok.path && isSameOrInside(ok.path, root));
    const escape = normalizeWorkspacePath(`${deep}/${'../'.repeat(41)}secret/outside.txt`, root);
    assert.equal(escape.path, null);
    const balanced = normalizeWorkspacePath(`${deep}/${'../'.repeat(40)}src/inside.txt`, root);
    assert.equal(balanced.relativePath, 'src/inside.txt');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});
