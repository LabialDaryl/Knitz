// @ts-check
'use strict';

// Reading code blocks and artifacts out of an AI's reply: file names, languages and cut-off detection.
// Pure: no Node or Electron APIs. Moved verbatim from context-engine.js.

const { inferLanguageFromFilename } = require('../stream-parsing');

const EXT_BY_LANG = {
  html: 'html',
  htm: 'html',
  css: 'css',
  scss: 'scss',
  javascript: 'js',
  js: 'js',
  jsx: 'jsx',
  typescript: 'ts',
  ts: 'ts',
  tsx: 'tsx',
  python: 'py',
  py: 'py',
  bash: 'sh',
  sh: 'sh',
  shell: 'sh',
  zsh: 'sh',
  json: 'json',
  yaml: 'yml',
  yml: 'yml',
  sql: 'sql',
  rust: 'rs',
  go: 'go',
  java: 'java',
  c: 'c',
  cpp: 'cpp',
  markdown: 'md',
  md: 'md',
  xml: 'xml',
  svg: 'svg',
  toml: 'toml'
};

function sanitizeFilename(raw) {
  const clean = String(raw || '')
    .trim()
    .replace(/^['"`]+|['"`]+$/g, '')
    .replace(/\\/g, '/')
    .split('/')
    .filter(Boolean)
    .slice(-2)
    .join('_')
    .replace(/[^a-zA-Z0-9._-]/g, '_');
  return clean || 'artifact.txt';
}

function inferCanonicalArtifactMeta({ language = '', infoLine = '', code = '', explicitTitle = '', explicitFilename = '' }) {
  const lang = String(language || '').trim().toLowerCase() || 'txt';
  const ext = EXT_BY_LANG[lang] || (lang.match(/^[a-z0-9]{1,6}$/) ? lang : 'txt');

  if (explicitFilename) {
    const clean = sanitizeFilename(explicitFilename);
    return {
      key: clean.toLowerCase(),
      filename: clean,
      title: explicitTitle || clean,
      language: lang === 'txt' ? inferLanguageFromFilename(clean, lang) : lang
    };
  }

  // Check infoLine e.g. "python scripts/analyze.py" or "html:index.html"
  const fileMatch = String(infoLine || explicitTitle || '').match(/([A-Za-z0-9_./-]+\.[A-Za-z0-9]{1,6})\b/);
  if (fileMatch) {
    const clean = sanitizeFilename(fileMatch[1]);
    return {
      key: clean.toLowerCase(),
      filename: clean,
      title: explicitTitle || clean,
      language: lang === 'txt' ? inferLanguageFromFilename(clean, lang) : lang
    };
  }

  // Check leading comment in first 2 lines for a filename hint
  const firstLines = String(code || '').split(/\r?\n/).slice(0, 2).join('\n');
  const commentFileMatch = firstLines.match(/(?:\/\/|#|<!--|\/\*)\s*(?:file:\s*)?([A-Za-z0-9_./-]+\.[A-Za-z0-9]{1,6})\b/i);
  if (commentFileMatch) {
    const clean = sanitizeFilename(commentFileMatch[1]);
    return {
      key: clean.toLowerCase(),
      filename: clean,
      title: explicitTitle || clean,
      language: lang === 'txt' ? inferLanguageFromFilename(clean, lang) : lang
    };
  }

  if (explicitTitle) {
    const slug = sanitizeFilename(explicitTitle.toLowerCase().replace(/\s+/g, '-'));
    const filename = slug.includes('.') ? slug : `${slug}.${ext}`;
    return {
      key: filename.toLowerCase(),
      filename,
      title: explicitTitle,
      language: lang
    };
  }

  // Content-based deterministic naming so subsequent revisions of the same artifact replace older drafts
  const sample = String(code || '').slice(0, 1200);
  if (lang === 'html' || /<!doctype html>|<html[\s>]/i.test(sample)) {
    return { key: 'index.html', filename: 'index.html', title: 'index.html', language: 'html' };
  }
  if (lang === 'css' && /:root\b|\bbody\s*\{/.test(sample)) {
    return { key: 'styles.css', filename: 'styles.css', title: 'styles.css', language: 'css' };
  }

  const declMatch =
    sample.match(/\b(?:class|function|def)\s+([A-Za-z_][A-Za-z0-9_]*)/) ||
    sample.match(/\b(?:const|let)\s+([A-Za-z_][A-Za-z0-9_]*)\s*=/);
  if (declMatch) {
    const base = sanitizeFilename(declMatch[1]);
    const filename = `${base}.${ext}`;
    return { key: filename.toLowerCase(), filename, title: filename, language: lang };
  }

  const filename = `snippet.${ext}`;
  return { key: filename.toLowerCase(), filename, title: filename, language: lang };
}

function normalizeAntArtifactsToFences(markdown = '') {
  if (!markdown || !markdown.includes('<antArtifact')) return markdown;
  return markdown.replace(/<antArtifact\b([^>]*)>([\s\S]*?)(<\/antArtifact>|$)/gi, (_m, attrs, body, closeTag) => {
    const getAttr = (name) => {
      const m = String(attrs || '').match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, 'i'));
      return m ? m[1].trim() : '';
    };
    const title = getAttr('title') || getAttr('identifier');
    const explicitLang = getAttr('language').toLowerCase();
    const mimeType = getAttr('type').toLowerCase();
    let lang = explicitLang;
    if (!lang) {
      if (mimeType.includes('html')) lang = 'html';
      else if (mimeType.includes('css')) lang = 'css';
      else if (mimeType.includes('svg')) lang = 'svg';
      else if (mimeType.includes('react') || mimeType.includes('jsx')) lang = 'jsx';
      else if (mimeType.includes('markdown')) lang = 'markdown';
      else if (mimeType.includes('mermaid')) lang = 'mermaid';
      else if (title && title.includes('.')) lang = inferLanguageFromFilename(title, 'txt');
      else lang = 'txt';
    }
    const info = title ? `${lang} ${title}` : lang;
    const cleanBody = String(body || '').replace(/^\r?\n+|\r?\n+$/g, '');
    const fence = '~~~~~~';
    if (closeTag && closeTag.toLowerCase() === '</antartifact>') {
      return `\n${fence}${info}\n${cleanBody}\n${fence}\n`;
    }
    return `\n${fence}${info}\n${cleanBody}`;
  });
}

function looksIncompleteAssistantText(text = '') {
  const s = String(text || '').trim();
  if (!s) return false;
  const fenceMatches = s.match(/^\s*(?:`{3,}|~{3,})/gm);
  if (fenceMatches && fenceMatches.length % 2 === 1) return true;
  if (/[,:;\\-]\s*$|\.\.\.\s*$/.test(s)) return true;
  if (!/[.!?)"'\]}`>\n]$/.test(s) && s.length > 40) return true;
  return false;
}

/**
 * Extract fenced code blocks from markdown text (including an unclosed trailing code fence
 * when a rate limit cuts off generation mid-script or mid-HTML file!).
 */
function extractCodeBlocksFromMarkdown(markdown = '', { isInterrupted = false } = {}) {
  if (!markdown || typeof markdown !== 'string') return { blocks: [], strippedText: '' };

  const normalized = normalizeAntArtifactsToFences(markdown);
  const blocks = [];
  const lines = normalized.split(/\r?\n/);
  const strippedLines = [];

  let inFence = false;
  let fenceMarker = '';
  let fenceLang = '';
  let fenceInfo = '';
  let buf = [];

  for (const line of lines) {
    if (!inFence) {
      const openMatch = line.match(/^\s*(`{3,}|~{3,})([^\n]*)$/);
      if (openMatch) {
        inFence = true;
        fenceMarker = openMatch[1][0].repeat(openMatch[1].length);
        fenceInfo = (openMatch[2] || '').trim();
        fenceLang = (fenceInfo.split(/[\s:]+/)[0] || '').toLowerCase();
        buf = [];
        continue;
      }
      strippedLines.push(line);
    } else {
      const closeRe = new RegExp(`^\\s*${fenceMarker[0]}{${fenceMarker.length},}\\s*$`);
      if (closeRe.test(line)) {
        const code = buf.join('\n');
        const lineCount = buf.length;
        const meta = inferCanonicalArtifactMeta({
          language: fenceLang,
          infoLine: fenceInfo,
          code
        });
        blocks.push({
          ...meta,
          code,
          lineCount,
          status: 'complete'
        });
        const isNamedFile = !meta.filename.startsWith('snippet.');
        if (lineCount >= 3 || isNamedFile) {
          strippedLines.push(`[Artifact: ${meta.filename}]`);
        } else {
          strippedLines.push('```' + fenceInfo + '\n' + code + '\n```');
        }
        inFence = false;
        buf = [];
      } else {
        buf.push(line);
      }
    }
  }

  // Handle unclosed code fence (rate limit hit mid-code-block / mid-script!)
  if (inFence && buf.length > 0) {
    const code = buf.join('\n');
    const meta = inferCanonicalArtifactMeta({
      language: fenceLang,
      infoLine: fenceInfo,
      code
    });
    blocks.push({
      ...meta,
      code,
      lineCount: buf.length,
      unclosed: true,
      status: isInterrupted ? 'interrupted' : 'complete'
    });
    strippedLines.push(`[Interrupted Artifact: ${meta.filename} (${buf.length} lines captured before cutoff)]`);
  }

  return {
    blocks,
    strippedText: strippedLines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  };
}

module.exports = {
  EXT_BY_LANG,
  sanitizeFilename,
  inferCanonicalArtifactMeta,
  normalizeAntArtifactsToFences,
  looksIncompleteAssistantText,
  extractCodeBlocksFromMarkdown
};
