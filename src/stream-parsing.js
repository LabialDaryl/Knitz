// @ts-check
'use strict';

/**
 * Pure helpers shared by the main process (context-engine.js) and the AI-view preload.
 *
 * This file must not require Node built-ins (fs, path, crypto, ...): preload-ai.js is bundled
 * and runs in Chromium's sandbox, where the only module available is a subset of electron.
 */

/**
 * Language for a file name from its extension, e.g. "app.py" -> "python".
 * Same result as using path.extname, without depending on the path module.
 */
function inferLanguageFromFilename(filename, fallback = 'txt') {
  if (!filename) return fallback;
  const base = String(filename).split(/[\\/]/).pop() || '';
  const dot = base.lastIndexOf('.');
  const ext = dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
  if (!ext) return fallback;
  const map = {
    js: 'javascript',
    jsx: 'jsx',
    ts: 'typescript',
    tsx: 'tsx',
    py: 'python',
    sh: 'bash',
    yml: 'yaml',
    md: 'markdown',
    rs: 'rust'
  };
  return map[ext] || ext;
}

/**
 * Parse complete OR mid-stream truncated tool_use JSON payloads (e.g. when Claude or ChatGPT
 * gets cut off by a rate limit in the middle of writing a Python script or HTML artifact).
 */
function unescapePartialJsonString(raw) {
  if (!raw) return '';
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (next === 'n') { out += '\n'; i++; continue; }
      if (next === 'r') { out += '\r'; i++; continue; }
      if (next === 't') { out += '\t'; i++; continue; }
      if (next === '"') { out += '"'; i++; continue; }
      if (next === '\\') { out += '\\'; i++; continue; }
      if (next === '/') { out += '/'; i++; continue; }
      if (next === 'u' && i + 5 < raw.length) {
        const hex = raw.slice(i + 2, i + 6);
        if (/^[0-9a-fA-F]{4}$/.test(hex)) {
          out += String.fromCharCode(parseInt(hex, 16));
          i += 5;
          continue;
        }
      }
    }
    out += ch;
  }
  return out;
}

function extractPartialJsonStringField(rawJson, fieldNames) {
  for (const field of fieldNames) {
    const re = new RegExp(`"${field}"\\s*:\\s*"`, 'i');
    const m = re.exec(rawJson);
    if (!m) continue;
    const start = m.index + m[0].length;
    let end = start;
    let escaped = false;
    let closedCleanly = false;
    while (end < rawJson.length) {
      const c = rawJson[end];
      if (escaped) {
        escaped = false;
      } else if (c === '\\') {
        escaped = true;
      } else if (c === '"') {
        closedCleanly = true;
        break;
      }
      end++;
    }
    const rawSlice = rawJson.slice(start, end);
    return {
      field,
      value: unescapePartialJsonString(rawSlice),
      closedCleanly
    };
  }
  return null;
}

function resolveToolLanguage(rawType, title, toolName) {
  const t = String(rawType || '').toLowerCase();
  if (t.includes('html')) return 'html';
  if (t.includes('css')) return 'css';
  if (t.includes('javascript') || t.includes('js') || t.includes('react')) return 'javascript';
  if (t.includes('typescript') || t.includes('ts')) return 'typescript';
  if (t.includes('svg')) return 'svg';
  if (t.includes('markdown') || t.includes('md')) return 'markdown';
  if (t.includes('json')) return 'json';
  if (t.includes('sql')) return 'sql';
  if (t.includes('yaml') || t.includes('yml')) return 'yaml';
  if (t.includes('bash') || t.includes('sh') || toolName === 'bash') return 'bash';
  if (title && title.includes('.')) return inferLanguageFromFilename(title, 'python');
  if (t && !t.includes('/')) return t;
  return 'python';
}

function extractPartialToolJsonFields(rawJson = '', toolName = 'script') {
  const str = String(rawJson || '').trim();
  if (!str) return null;

  try {
    const parsed = JSON.parse(str);
    if (parsed && typeof parsed === 'object') {
      const script =
        parsed.code ??
        parsed.content ??
        parsed.file_text ??
        parsed.new_str ??
        parsed.text ??
        parsed.body ??
        parsed.script ??
        parsed.python ??
        (typeof parsed.command === 'string' && parsed.command.length > 12 ? parsed.command : '') ??
        '';
      const title =
        parsed.path ||
        parsed.file_path ||
        parsed.filename ||
        parsed.title ||
        parsed.name ||
        parsed.id ||
        '';
      const language = resolveToolLanguage(parsed.language || parsed.type || '', title, toolName);

      return {
        toolName,
        title: String(title || ''),
        language,
        inputScript: String(script || ''),
        isTruncatedJson: false
      };
    }
  } catch (_) {
    // Truncated mid-stream JSON — recover fields progressively!
  }

  const titleField = extractPartialJsonStringField(str, ['path', 'file_path', 'filename', 'title', 'name', 'id']);
  const langField = extractPartialJsonStringField(str, ['language', 'type']);
  const codeField = extractPartialJsonStringField(str, ['code', 'content', 'file_text', 'new_str', 'text', 'body', 'script', 'python', 'command']);

  const title = titleField ? titleField.value : '';
  const language = resolveToolLanguage(langField ? langField.value : '', title, toolName);

  return {
    toolName,
    title,
    language,
    inputScript: codeField ? codeField.value : str,
    isTruncatedJson: true
  };
}

/**
 * Check whether an <input type="file" accept="..."> element can accept all given files.
 * Prevents attaching code/text handoff files into image-only file inputs (e.g. accept="image/*").
 */
function isFileInputAcceptCompatible(acceptAttr, files = []) {
  const raw = String(acceptAttr || '').trim().toLowerCase();
  if (!raw || raw === '*/*' || raw === '*') return true;
  if (!Array.isArray(files) || files.length === 0) return true;

  const tokens = raw.split(',').map((t) => t.trim()).filter(Boolean);
  if (tokens.length === 0) return true;

  return files.every((file) => {
    const mime = String((file && (file.type || file.mimeType)) || '').toLowerCase();
    const name = String((file && (file.name || file.filename)) || '').toLowerCase();
    const ext = name.includes('.') ? `.${name.split('.').pop()}` : '';

    return tokens.some((tok) => {
      if (tok === '*/*' || tok === '*') return true;
      if (tok.endsWith('/*')) {
        const prefix = tok.slice(0, -1);
        return mime.startsWith(prefix);
      }
      if (tok.startsWith('.')) {
        return ext === tok;
      }
      return mime === tok;
    });
  });
}

module.exports = {
  inferLanguageFromFilename,
  extractPartialToolJsonFields,
  isFileInputAcceptCompatible
};
