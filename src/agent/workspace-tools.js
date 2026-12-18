// @ts-check
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  'bin',
  'obj',
  '.next',
  '.nuxt',
  '__pycache__',
  '.venv',
  'venv',
  '.idea',
  '.vs',
  'target',
  'coverage'
]);

const STACK_MARKERS = [
  ['package.json', 'Node.js / JS'],
  ['tsconfig.json', 'TypeScript'],
  ['Cargo.toml', 'Rust'],
  ['go.mod', 'Go'],
  ['pyproject.toml', 'Python'],
  ['requirements.txt', 'Python'],
  ['CMakeLists.txt', 'C/C++ (CMake)'],
  ['pom.xml', 'Java (Maven)'],
  ['build.gradle', 'Gradle']
];

const IS_WIN = process.platform === 'win32';

function normCmp(p) {
  const resolved = path.resolve(p);
  return IS_WIN ? resolved.toLowerCase() : resolved;
}

function isSameOrInside(candidate, root) {
  const c = normCmp(candidate).replace(/[\\/]+$/, '');
  const r = normCmp(root).replace(/[\\/]+$/, '');
  if (!r) return false;
  if (c === r) return true;
  const sep = IS_WIN ? '\\' : '/';
  return c.startsWith(r + sep);
}

function getDefaultProtectedRoots(extraRoots = []) {
  const roots = [];
  if (IS_WIN) {
    const sysRoot = process.env.SystemRoot || 'C:\\Windows';
    const pf = process.env.ProgramFiles || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const progData = process.env.ProgramData || 'C:\\ProgramData';
    roots.push(sysRoot, pf, pf86, progData);
  } else if (process.platform === 'darwin') {
    roots.push('/System', '/Library', '/usr', '/bin', '/sbin', '/etc', '/private/etc');
  } else {
    roots.push('/usr', '/bin', '/sbin', '/etc', '/boot', '/proc', '/sys', '/dev');
  }
  for (const extra of extraRoots) {
    if (extra && typeof extra === 'string') roots.push(extra);
  }
  return [...new Set(roots.filter(Boolean).map((p) => path.resolve(p)))];
}

function isProtectedPath(absPath, protectedRoots = getDefaultProtectedRoots()) {
  const clean = path.resolve(absPath);
  const parsed = path.parse(clean);
  if (clean === parsed.root) return true;
  return protectedRoots.some((root) => isSameOrInside(clean, root));
}

function resolveRealExistingAncestor(targetPath) {
  let cur = path.resolve(targetPath);
  const tail = [];
  while (true) {
    if (fs.existsSync(cur)) {
      let real = cur;
      try {
        real = fs.realpathSync(cur);
      } catch (_) {}
      return tail.length > 0 ? path.join(real, ...tail.reverse()) : real;
    }
    const parent = path.dirname(cur);
    if (parent === cur) return path.resolve(targetPath);
    tail.push(path.basename(cur));
    cur = parent;
  }
}

/**
 * Normalize and jail any user/model path strictly inside `workspaceRoot`.
 * Accepts either relative paths (resolved against workspaceRoot) or absolute paths inside workspaceRoot.
 */
function normalizeWorkspacePath(rawPath, workspaceRoot, { allowRoot = true, protectedRoots = null } = {}) {
  if (!workspaceRoot || typeof workspaceRoot !== 'string') {
    return { path: null, error: 'No project folder selected.' };
  }
  const absRoot = path.resolve(workspaceRoot);
  if (!fs.existsSync(absRoot)) {
    return { path: null, error: `Project folder does not exist: ${absRoot}` };
  }
  let realRoot = absRoot;
  try {
    realRoot = fs.realpathSync(absRoot);
  } catch (_) {}

  const cleanedRaw = String(rawPath == null ? '' : rawPath).trim();
  if (!cleanedRaw || cleanedRaw === '.' || cleanedRaw === './') {
    if (!allowRoot) return { path: null, error: 'Operation cannot target the project root itself.' };
    return { path: realRoot, relativePath: '.', error: null };
  }
  if (cleanedRaw.includes('\0')) {
    return { path: null, error: 'Path contains invalid null byte.' };
  }

  const candidate = path.isAbsolute(cleanedRaw)
    ? path.resolve(cleanedRaw)
    : path.resolve(realRoot, cleanedRaw);

  if (!isSameOrInside(candidate, realRoot)) {
    return { path: null, error: `Path escapes the selected project folder: ${cleanedRaw}` };
  }

  // Verify symlinks on the existing ancestor do not escape the workspace root.
  const realTarget = resolveRealExistingAncestor(candidate);
  if (!isSameOrInside(realTarget, realRoot)) {
    return { path: null, error: `Symlink resolves outside the selected project folder: ${cleanedRaw}` };
  }

  if (!allowRoot && normCmp(realTarget) === normCmp(realRoot)) {
    return { path: null, error: 'Operation cannot target the project root folder itself.' };
  }

  const prot = protectedRoots || getDefaultProtectedRoots();
  if (isProtectedPath(realTarget, prot)) {
    return { path: null, error: `Path is inside a protected system directory: ${realTarget}` };
  }

  const rel = path.relative(realRoot, realTarget) || '.';
  return { path: realTarget, relativePath: rel.replace(/\\/g, '/'), error: null };
}

function wildcardToRegex(pattern) {
  const escaped = String(pattern || '*')
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`, 'i');
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function toolError(message) {
  return JSON.stringify({ error: String(message || 'Unknown error') });
}

/**
 * Compact overview of a folder (counts by extension, subfolders, sample filenames, detected stack).
 */
function summarizeFolder(targetPath, workspaceRoot, { maxScanFiles = 3000 } = {}) {
  const norm = normalizeWorkspacePath(targetPath, workspaceRoot, { allowRoot: true });
  if (!norm.path) return { ok: false, error: norm.error, json: toolError(norm.error) };

  let stat;
  try {
    stat = fs.statSync(norm.path);
  } catch (err) {
    return { ok: false, error: err.message, json: toolError(err.message) };
  }
  if (!stat.isDirectory()) {
    const msg = `Not a directory: ${norm.relativePath}`;
    return { ok: false, error: msg, json: toolError(msg) };
  }

  const extCounts = new Map();
  const topDirs = [];
  const topFiles = [];
  const detectedStacks = new Set();
  let totalFiles = 0;
  let totalDirs = 0;
  let totalBytes = 0;
  let truncated = false;

  let topEntries = [];
  try {
    topEntries = fs.readdirSync(norm.path, { withFileTypes: true });
  } catch (err) {
    return { ok: false, error: err.message, json: toolError(err.message) };
  }

  for (const ent of topEntries) {
    if (ent.isDirectory()) {
      if (!IGNORED_DIRS.has(ent.name)) topDirs.push(ent.name);
    } else if (ent.isFile()) {
      topFiles.push(ent.name);
      for (const [marker, label] of STACK_MARKERS) {
        if (ent.name.toLowerCase() === marker.toLowerCase()) detectedStacks.add(label);
      }
      if (/\.csproj$|\.slnx?$/i.test(ent.name)) detectedStacks.add('.NET / C#');
    }
  }

  const queue = [norm.path];
  while (queue.length > 0 && !truncated) {
    const dir = queue.shift();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (_) {
      continue;
    }
    for (const ent of entries) {
      if (ent.isSymbolicLink()) continue;
      if (ent.isDirectory()) {
        if (IGNORED_DIRS.has(ent.name)) continue;
        totalDirs++;
        queue.push(path.join(dir, ent.name));
      } else if (ent.isFile()) {
        totalFiles++;
        if (totalFiles > maxScanFiles) {
          truncated = true;
          break;
        }
        const ext = path.extname(ent.name).toLowerCase() || '(no ext)';
        extCounts.set(ext, (extCounts.get(ext) || 0) + 1);
        try {
          totalBytes += fs.statSync(path.join(dir, ent.name)).size;
        } catch (_) {}
      }
    }
  }

  const topExtensions = [...extCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([ext, count]) => ({ ext, count }));

  const data = {
    path: norm.path,
    relative_path: norm.relativePath,
    name: path.basename(norm.path) || norm.path,
    total_files: totalFiles,
    total_dirs: totalDirs,
    total_bytes: totalBytes,
    total_size: formatBytes(totalBytes),
    truncated,
    stacks: [...detectedStacks],
    subfolders: topDirs.sort().slice(0, 30),
    root_files: topFiles.sort().slice(0, 30),
    extensions: topExtensions
  };
  return { ok: true, data, json: JSON.stringify(data) };
}

function listDirectory(targetPath, workspaceRoot, { maxEntries = 60 } = {}) {
  const norm = normalizeWorkspacePath(targetPath, workspaceRoot, { allowRoot: true });
  if (!norm.path) return { ok: false, error: norm.error, json: toolError(norm.error) };

  const cap = Math.max(1, Math.min(150, Number(maxEntries) || 60));
  let entries;
  try {
    entries = fs.readdirSync(norm.path, { withFileTypes: true });
  } catch (err) {
    return { ok: false, error: err.message, json: toolError(err.message) };
  }

  const items = [];
  let omitted = 0;
  entries.sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name));

  for (const ent of entries) {
    if (ent.isDirectory() && IGNORED_DIRS.has(ent.name)) continue;
    if (items.length >= cap) {
      omitted++;
      continue;
    }
    const full = path.join(norm.path, ent.name);
    let size = null;
    try {
      if (ent.isFile()) size = fs.statSync(full).size;
    } catch (_) {}
    items.push({
      name: ent.name,
      type: ent.isDirectory() ? 'dir' : (ent.isSymbolicLink() ? 'symlink' : 'file'),
      relative_path: path.relative(path.resolve(workspaceRoot), full).replace(/\\/g, '/'),
      ...(size != null ? { size_bytes: size } : {})
    });
  }

  const data = {
    path: norm.path,
    relative_path: norm.relativePath,
    count: items.length,
    omitted,
    entries: items
  };
  return { ok: true, data, json: JSON.stringify(data) };
}

function getInfo(targetPath, workspaceRoot) {
  const norm = normalizeWorkspacePath(targetPath, workspaceRoot, { allowRoot: true });
  if (!norm.path) return { ok: false, error: norm.error, json: toolError(norm.error) };

  try {
    const stat = fs.lstatSync(norm.path);
    const data = {
      path: norm.path,
      relative_path: norm.relativePath,
      exists: true,
      type: stat.isDirectory() ? 'dir' : (stat.isSymbolicLink() ? 'symlink' : 'file'),
      size_bytes: stat.size,
      size: formatBytes(stat.size),
      modified_iso: stat.mtime.toISOString()
    };
    return { ok: true, data, json: JSON.stringify(data) };
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      const data = { path: norm.path, relative_path: norm.relativePath, exists: false };
      return { ok: true, data, json: JSON.stringify(data) };
    }
    return { ok: false, error: err.message, json: toolError(err.message) };
  }
}

/**
 * Breadth-first path-aware search matching wildcards (*.js) or multi-word path queries.
 */
function findFiles(targetRoot, workspaceRoot, { pattern = '*', recursive = true, sortBy = 'relevance', maxResults = 30 } = {}) {
  const norm = normalizeWorkspacePath(targetRoot || '.', workspaceRoot, { allowRoot: true });
  if (!norm.path) return { ok: false, error: norm.error, json: toolError(norm.error) };

  const cap = Math.max(1, Math.min(150, Number(maxResults) || 30));
  const rawPat = String(pattern || '*').trim() || '*';
  const isWildcard = /[*?]/.test(rawPat);
  const regex = isWildcard ? wildcardToRegex(rawPat) : null;
  const words = isWildcard ? [] : rawPat.toLowerCase().split(/\s+/).filter(Boolean);
  const absRoot = path.resolve(workspaceRoot);

  const matches = [];
  const queue = [norm.path];
  let scanned = 0;
  const MAX_SCAN = 12_000;

  while (queue.length > 0 && scanned < MAX_SCAN) {
    const dir = queue.shift();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (_) {
      continue;
    }

    for (const ent of entries) {
      if (ent.isSymbolicLink()) continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (IGNORED_DIRS.has(ent.name)) continue;
        if (recursive) queue.push(full);
        continue;
      }
      if (!ent.isFile()) continue;
      scanned++;

      const rel = path.relative(absRoot, full).replace(/\\/g, '/');
      const relLow = rel.toLowerCase();
      const nameLow = ent.name.toLowerCase();

      let score = 0;
      if (rawPat === '*') {
        score = 1;
      } else if (regex) {
        if (regex.test(ent.name) || regex.test(rel)) score = 10;
      } else {
        if (words.every((w) => relLow.includes(w))) {
          score = words.every((w) => nameLow.includes(w)) ? 12 : 6;
          if (nameLow === rawPat.toLowerCase()) score += 10;
        }
      }

      if (score > 0) {
        let size = 0;
        let mtimeMs = 0;
        try {
          const st = fs.statSync(full);
          size = st.size;
          mtimeMs = st.mtimeMs;
        } catch (_) {}
        matches.push({ path: full, relative_path: rel, size_bytes: size, mtime_ms: mtimeMs, score });
      }
    }
  }

  if (sortBy === 'size') {
    matches.sort((a, b) => b.size_bytes - a.size_bytes || a.relative_path.localeCompare(b.relative_path));
  } else {
    matches.sort((a, b) => b.score - a.score || a.relative_path.length - b.relative_path.length || a.relative_path.localeCompare(b.relative_path));
  }

  const sliced = matches.slice(0, cap).map((m) => ({
    relative_path: m.relative_path,
    size_bytes: m.size_bytes
  }));

  const data = {
    root: norm.relativePath,
    pattern: rawPat,
    total_matches: matches.length,
    truncated: matches.length > cap || scanned >= MAX_SCAN,
    files: sliced
  };
  return { ok: true, data, json: JSON.stringify(data) };
}

function looksBinary(buf) {
  const sampleLen = Math.min(buf.length, 4096);
  let nullCount = 0;
  for (let i = 0; i < sampleLen; i++) {
    if (buf[i] === 0) nullCount++;
  }
  return nullCount > 0;
}

function readTextFile(targetPath, workspaceRoot, { maxBytes = 16_000, startLine = null, endLine = null } = {}) {
  const norm = normalizeWorkspacePath(targetPath, workspaceRoot, { allowRoot: false });
  if (!norm.path) return { ok: false, error: norm.error, contentBytes: 0, json: toolError(norm.error) };

  let stat;
  try {
    stat = fs.statSync(norm.path);
  } catch (err) {
    return { ok: false, error: err.message, contentBytes: 0, json: toolError(err.message) };
  }
  if (!stat.isFile()) {
    const msg = `Not a file: ${norm.relativePath}`;
    return { ok: false, error: msg, contentBytes: 0, json: toolError(msg) };
  }

  const cap = Math.max(256, Math.min(64_000, Number(maxBytes) || 16_000));
  let buf;
  try {
    // Read up to 256 KB when slicing by line range, else read cap + 1 bytes
    const readLen = startLine != null || endLine != null ? Math.min(stat.size, 256 * 1024) : Math.min(stat.size, cap + 1);
    const fd = fs.openSync(norm.path, 'r');
    try {
      buf = Buffer.alloc(readLen);
      const n = fs.readSync(fd, buf, 0, readLen, 0);
      buf = buf.slice(0, n);
    } finally {
      fs.closeSync(fd);
    }
  } catch (err) {
    return { ok: false, error: err.message, contentBytes: 0, json: toolError(err.message) };
  }

  if (looksBinary(buf)) {
    const msg = `Binary file cannot be read as text: ${norm.relativePath} (${formatBytes(stat.size)})`;
    return { ok: false, error: msg, contentBytes: 0, json: toolError(msg) };
  }

  let text = buf.toString('utf8');
  let truncated = buf.length < stat.size;
  let totalLines = null;

  if (startLine != null || endLine != null) {
    const lines = text.split(/\r?\n/);
    totalLines = lines.length;
    const s = Math.max(1, Number(startLine) || 1);
    const e = Math.min(lines.length, Number(endLine) || lines.length);
    text = lines.slice(s - 1, e).map((l, idx) => `${s + idx}: ${l}`).join('\n');
    if (Buffer.byteLength(text, 'utf8') > cap) {
      text = text.slice(0, cap);
      truncated = true;
    }
  } else if (Buffer.byteLength(text, 'utf8') > cap) {
    text = text.slice(0, cap);
    truncated = true;
  }

  const contentBytes = Buffer.byteLength(text, 'utf8');
  const data = {
    path: norm.path,
    relative_path: norm.relativePath,
    size_bytes: stat.size,
    ...(totalLines != null ? { total_lines: totalLines } : {}),
    truncated,
    content: text
  };
  return { ok: true, data, contentBytes, json: JSON.stringify(data) };
}

function searchText(query, workspaceRoot, { targetDir = '.', filePattern = '*', maxMatches = 40 } = {}) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) return { ok: false, error: 'Search query is empty.', json: toolError('Search query is empty.') };

  const norm = normalizeWorkspacePath(targetDir || '.', workspaceRoot, { allowRoot: true });
  if (!norm.path) return { ok: false, error: norm.error, json: toolError(norm.error) };

  const cap = Math.max(1, Math.min(100, Number(maxMatches) || 40));
  const fileRegex = wildcardToRegex(filePattern || '*');
  const queryLow = cleanQuery.toLowerCase();
  const absRoot = path.resolve(workspaceRoot);

  const hits = [];
  const queue = [norm.path];
  let filesChecked = 0;
  const MAX_FILES = 2000;
  const MAX_FILE_SIZE = 512 * 1024;

  while (queue.length > 0 && filesChecked < MAX_FILES && hits.length < cap) {
    const dir = queue.shift();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (_) {
      continue;
    }
    for (const ent of entries) {
      if (hits.length >= cap || filesChecked >= MAX_FILES) break;
      if (ent.isSymbolicLink()) continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (!IGNORED_DIRS.has(ent.name)) queue.push(full);
        continue;
      }
      if (!ent.isFile() || !fileRegex.test(ent.name)) continue;

      let st;
      try {
        st = fs.statSync(full);
      } catch (_) {
        continue;
      }
      if (st.size === 0 || st.size > MAX_FILE_SIZE) continue;
      filesChecked++;

      let buf;
      try {
        buf = fs.readFileSync(full);
      } catch (_) {
        continue;
      }
      if (looksBinary(buf)) continue;

      const rel = path.relative(absRoot, full).replace(/\\/g, '/');
      const lines = buf.toString('utf8').split(/\r?\n/);
      for (let i = 0; i < lines.length && hits.length < cap; i++) {
        if (lines[i].toLowerCase().includes(queryLow)) {
          hits.push({
            relative_path: rel,
            line: i + 1,
            text: lines[i].trim().slice(0, 220)
          });
        }
      }
    }
  }

  const data = {
    query: cleanQuery,
    files_checked: filesChecked,
    match_count: hits.length,
    truncated: hits.length >= cap || filesChecked >= MAX_FILES,
    matches: hits
  };
  return { ok: true, data, json: JSON.stringify(data) };
}

module.exports = {
  IGNORED_DIRS,
  getDefaultProtectedRoots,
  isProtectedPath,
  isSameOrInside,
  normalizeWorkspacePath,
  wildcardToRegex,
  formatBytes,
  toolError,
  summarizeFolder,
  listDirectory,
  getInfo,
  findFiles,
  readTextFile,
  searchText
};
