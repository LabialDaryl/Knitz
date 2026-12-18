'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {
  inferLanguageFromFilename,
  extractPartialToolJsonFields,
  isFileInputAcceptCompatible
} = require('./stream-parsing');

const PROJECT_COLORS = [
  '#5E6AD2', '#10B981', '#D97757', '#3B82F6', '#8B5CF6',
  '#EC4899', '#14B8A6', '#F59E0B', '#06B6D4', '#84CC16'
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'have', 'will', 'your',
  'what', 'when', 'where', 'which', 'into', 'make', 'like', 'just', 'also',
  'can', 'you', 'please', 'need', 'want', 'now', 'let', 'use', 'using', 'used',
  'add', 'update', 'fix', 'change', 'create', 'write', 'build', 'keep', 'more',
  'some', 'about', 'there', 'their', 'they', 'them', 'then', 'than', 'only',
  'still', 'here', 'file', 'code', 'project', 'account', 'chat', 'continue'
]);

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

function makeId(prefix = 'id') {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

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

function tokenizeForRelevance(text) {
  if (!text || typeof text !== 'string') return [];
  const rawTokens = text
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .match(/[a-z0-9_./-]{2,}/g) || [];
  const out = [];
  const seen = new Set();
  for (const tok of rawTokens) {
    const clean = tok.replace(/^[./_-]+|[./_-]+$/g, '');
    if (clean.length < 2 || STOP_WORDS.has(clean)) continue;
    if (!seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

function extractCodeSymbols(code) {
  if (!code || typeof code !== 'string') return [];
  const symbols = new Set();

  // Function, class, const/let, Python def/class, HTML id/class, CSS custom props/selectors
  const patterns = [
    /\b(?:function|class|def)\s+([A-Za-z_][A-Za-z0-9_]*)/g,
    /\b(?:const|let|var)\s+([A-Za-z_][A-Za-z0-9_]*)\s*=/g,
    /\bid=["']([A-Za-z0-9_-]{2,})["']/g,
    /\bclass=["']([^"']{2,60})["']/g,
    /^\s*\.([A-Za-z_-][A-Za-z0-9_-]{2,})\s*[,{]/gm
  ];

  for (const re of patterns) {
    let m;
    while ((m = re.exec(code)) !== null) {
      const parts = String(m[1]).split(/\s+/);
      for (const p of parts) {
        if (p.length >= 3 && p.length <= 48 && !STOP_WORDS.has(p.toLowerCase())) {
          symbols.add(p);
          if (symbols.size >= 40) return [...symbols];
        }
      }
    }
  }
  return [...symbols];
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

/**
 * Strip low-value conversational filler from assistant summaries so handoffs don't waste tokens.
 */
function stripConversationalFluff(text = '') {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/^(?:sure!?\s*|certainly!?\s*|of course!?\s*|absolutely!?\s*|great question!?\s*)/i, '')
    .replace(/^(?:i(?:'d| would) be happy to help(?: you)?(?: with that)?[.!]\s*)/i, '')
    .replace(/^(?:here(?:'s| is) (?:the|an?) [^\n]{0,60}:\s*)/i, '')
    .replace(/(?:\n|\s)+(?:let me know if you (?:need|have|want)[^\n]*|hope this helps[^\n]*|feel free to ask[^\n]*)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function summarizeTurnOneLine(role, strippedText, { artifactFilenames = [], toolNames = [], status = 'complete' } = {}) {
  const clean = stripConversationalFluff(
    String(strippedText || '').replace(/\[(?:Interrupted )?Artifact:[^\]]+\]/g, '').trim()
  );
  const snippet = clean.length > 160 ? `${clean.slice(0, 157)}...` : clean;
  const extras = [];
  if (artifactFilenames.length > 0) extras.push(`files: ${artifactFilenames.join(', ')}`);
  if (toolNames.length > 0) extras.push(`tools: ${toolNames.join(', ')}`);
  if (status === 'interrupted') extras.push('INTERRUPTED BY LIMIT');
  const suffix = extras.length > 0 ? ` (${extras.join(' | ')})` : '';
  return `${role === 'user' ? 'User' : 'AI'}: ${snippet || (role === 'user' ? '[attachment/action]' : '[generated output]')}${suffix}`;
}

/**
 * Extract durable user constraints/decisions from user prompts (e.g. "don't use emojis",
 * "use vanilla CSS", "must support dark mode", "keep sidebar 320px").
 */
function extractConstraintsFromPrompt(userText = '') {
  if (!userText || typeof userText !== 'string') return [];
  const sentences = userText
    .split(/(?<=[.!?])\s+|\r?\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 10 && s.length <= 200);

  const constraintPattern =
    /\b(?:must|never|always|do not|don't|dont|without|avoid|no emojis?|keep|make sure|ensure|only use|stick to|vanilla|typescript|python|react|tailwind|sqlite|postgres)\b/i;

  const found = [];
  for (const s of sentences) {
    if (s.endsWith('?')) continue;
    if (constraintPattern.test(s)) {
      found.push(s.replace(/^[-*•\d.)\s]+/, '').trim());
    }
  }
  return found.slice(0, 4);
}

/**
 * Infer why a user uploaded a file so handoffs know when the file has already served its purpose.
 * Categories:
 *  - persistent_reference: explicitly meant to be reused across turns/pages (brand guide, logo, base dataset)
 *  - transform_source: input to convert/fix/refactor/build an artifact from (mockup -> HTML, broken.py -> fixed)
 *  - one_off_inspect: uploaded to read, summarize, extract, OCR, debug, or answer a question about
 *  - general: uploaded without specific cues (treated as fulfilled once its turn completes cleanly)
 */
function classifyUploadedAssetIntent({ filename = '', mimeType = '', promptText = '' } = {}) {
  const prompt = String(promptText || '').trim();
  const cleanSnippet = prompt ? prompt.replace(/\s+/g, ' ').slice(0, 160) : '';
  const targetHints = tokenizeForRelevance(`${filename} ${prompt}`).slice(0, 12);

  if (!prompt) {
    return {
      intentCategory: 'general',
      intent: 'Uploaded file (awaiting prompt context)',
      targetHints
    };
  }

  const persistentRe =
    /\b(?:always\s+(?:use|follow|reference|match|include)|across\s+all|throughout\s+(?:the\s+)?(?:project|app|site)|keep\s+(?:using|referencing)|every\s+(?:page|screen|turn)|brand\s+guideline|style\s+guide|design\s+system|embed\s+(?:this|the)\s+(?:logo|image|icon|asset)|use\s+(?:this\s+)?as\s+(?:a\s+|the\s+)?(?:template|schema|base\s+dataset|ongoing\s+reference))\b/i;

  const transformRe =
    /\b(?:convert|turn\s+(?:this|it)\s+into|transform|migrate|port|refactor|rewrite|recreate|replicate|rebuild|fix|patch|update|edit|modify|implement\s+(?:this|from)|build\s+[^\n]{0,45}\bfrom\b|create\s+[^\n]{0,45}\bfrom\b|generate\s+[^\n]{0,45}\bfrom\b|based\s+on\s+(?:this|the)\s+(?:mockup|wireframe|screenshot|design|sketch|csv|json|file|image|doc|pdf))\b/i;

  const inspectRe =
    /\b(?:summari[sz]e|summary|explain|describe|what(?:'s|\s+is|\s+are|\s+does)|read|extract|ocr|transcribe|parse|review|audit|inspect|diagnose|debug\s+(?:this|the)\s+(?:error|screenshot|log|trace)|why\s+(?:is|does|am)|find\s+(?:the\s+)?(?:bug|issue|error)|look\s+at|tell\s+me\s+about|answer\s+(?:this|from)|check\s+(?:this|what))\b/i;

  const buildsFromImage =
    /^image\//i.test(mimeType || '') &&
    /\b(?:build|create|code|make|implement|design|html|css|react|page|ui|dashboard|component|app)\b/i.test(prompt) &&
    !inspectRe.test(prompt);

  if (persistentRe.test(prompt)) {
    return {
      intentCategory: 'persistent_reference',
      intent: `Persistent reference: ${cleanSnippet}`,
      targetHints
    };
  }
  if (transformRe.test(prompt) || buildsFromImage) {
    return {
      intentCategory: 'transform_source',
      intent: `Source input to build/transform: ${cleanSnippet}`,
      targetHints
    };
  }
  if (inspectRe.test(prompt)) {
    return {
      intentCategory: 'one_off_inspect',
      intent: `One-off inspection/question: ${cleanSnippet}`,
      targetHints
    };
  }

  return {
    intentCategory: 'general',
    intent: cleanSnippet,
    targetHints
  };
}

function isAssetExplicitlyReferenced(asset, promptText = '') {
  const promptLow = String(promptText || '').toLowerCase();
  if (!promptLow || !asset || !asset.filename) return false;
  const filenameLow = String(asset.filename).toLowerCase();
  if (promptLow.includes(filenameLow)) return true;

  const base = filenameLow.replace(/\.[a-z0-9]+$/, '');
  if (base.length >= 3) {
    const escaped = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(promptLow)) return true;
  }

  const backRefRe = /\b(?:original|uploaded|attached|previous|that|same)\s+(?:file|image|screenshot|mockup|wireframe|csv|pdf|document|attachment|asset)\b/i;
  if (backRefRe.test(promptLow)) {
    const isImage = /^image\//i.test(asset.mimeType || '') || /\.(?:png|jpe?g|webp|gif|svg)$/i.test(filenameLow);
    const isCsv = /csv|spreadsheet/i.test(asset.mimeType || '') || /\.csv$/i.test(filenameLow);
    const isPdf = /pdf/i.test(asset.mimeType || '') || /\.pdf$/i.test(filenameLow);
    if (isImage && /\b(?:image|screenshot|mockup|wireframe)\b/i.test(promptLow)) return true;
    if (isCsv && /\b(?:csv|spreadsheet|dataset|data)\b/i.test(promptLow)) return true;
    if (isPdf && /\b(?:pdf|document|report)\b/i.test(promptLow)) return true;
    if (/\b(?:original|uploaded)\s+(?:file|attachment)\b/i.test(promptLow)) return true;
  }
  return false;
}

function findReferencedArtifactKeys(artifact, candidateArtifacts = []) {
  if (!artifact || !artifact.content) return [];
  const sample = String(artifact.content).slice(0, 8000).toLowerCase();
  const refs = [];
  for (const other of candidateArtifacts) {
    if (!other || other.key === artifact.key) continue;
    const fname = String(other.filename || '').toLowerCase();
    const base = fname.replace(/\.[a-z0-9]+$/, '');
    if (fname && sample.includes(fname)) {
      refs.push(other.key);
    } else if (base.length >= 3 && new RegExp(`(?:from\\s+['"\`]?\\.?/?|import\\s+)${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(sample)) {
      refs.push(other.key);
    }
  }
  return refs;
}

function createEmptyContextRecord({
  id,
  type = 'project',
  name = 'Untitled Project',
  objective = '',
  color = PROJECT_COLORS[0],
  now = Date.now()
} = {}) {
  return {
    id: id || (type === 'ephemeral' ? 'ephemeral_active' : makeId('proj')),
    type, // 'project' | 'ephemeral'
    name: String(name || 'Untitled Project').trim(),
    objective: String(objective || '').trim(),
    color,
    pinnedConstraints: [],
    autoConstraints: [],
    revision: 0,
    createdAt: now,
    updatedAt: now,
    turns: [],
    artifacts: {},
    toolCalls: [],
    assets: [],
    lastInterruptedTurn: null,
    pendingHandoff: null,
    syncedViews: {}
  };
}

/**
 * Smart Context Compiler:
 * Compiles a minimal, high-signal handoff packet tailored to `userPrompt` and the target view's
 * `syncedRevision`. Avoids raw conversation dumps by:
 * 1. Sending only deltas if the target (provider, account) already participated earlier.
 * 2. Deduplicating artifacts to their latest canonical revision and scoring relevance against `userPrompt`.
 * 3. Collapsing unreferenced background files into a 1-line manifest.
 * 4. Preserving interrupted tool calls / partial Python or JS scripts verbatim so work resumes seamlessly.
 * 5. Stripping conversational filler and duplicate historical code blocks.
 */
function compileSmartHandoff(context, {
  userPrompt = '',
  targetProvider = 'claude',
  targetAccountId = '',
  inlineCharBudget = 13500,
  resumeInterrupted = false
} = {}) {
  if (!context || context.revision === 0) {
    return {
      needed: false,
      handoffText: '',
      combinedPrompt: userPrompt,
      attachments: [],
      stats: { rawChars: 0, compiledChars: 0, estimatedTokens: 0, savedPercent: 0 }
    };
  }

  const viewKey = targetProvider && targetAccountId ? `${targetProvider}::${targetAccountId}` : '';
  const rawSyncedRev = (viewKey && context.syncedViews && context.syncedViews[viewKey]) || 0;
  if (rawSyncedRev >= context.revision && !resumeInterrupted) {
    return {
      needed: false,
      handoffText: '',
      combinedPrompt: userPrompt,
      attachments: [],
      stats: { rawChars: 0, compiledChars: 0, estimatedTokens: 0, savedPercent: 0 }
    };
  }

  // If explicitly resuming an interrupted task on a view whose revision pointer already caught up,
  // re-include context files/assets so generated work from the previous account is not filtered out.
  const lastSyncedRev = (resumeInterrupted && rawSyncedRev >= context.revision) ? 0 : rawSyncedRev;
  const isDelta = lastSyncedRev > 0;
  const effectivePrompt = resumeInterrupted && !userPrompt && context.lastInterruptedTurn
    ? (context.lastInterruptedTurn.userPrompt || 'Continue and finish the interrupted task from the exact point it stopped.')
    : userPrompt;

  const queryTokens = tokenizeForRelevance(effectivePrompt);

  // Compute approximate raw unpruned transcript + code size for token-savings telemetry
  const allArtifactsList = Object.values(context.artifacts || {});
  const rawCharsEstimate =
    context.turns.reduce((sum, t) => sum + (t.rawLength || (t.text ? t.text.length : 0)), 0) +
    allArtifactsList.reduce((sum, a) => sum + (a.content ? a.content.length : 0) * Math.max(1, a.version || 1), 0) +
    (context.toolCalls || []).reduce((sum, tc) => sum + (tc.inputScript ? tc.inputScript.length : 0) + (tc.output ? tc.output.length : 0), 0);

  const sections = [];
  const attachments = [];

  // Header
  const headerTag = context.type === 'project'
    ? `Project: ${context.name}`
    : 'Active Workspace Session';
  sections.push(
    isDelta
      ? `[Context Update (${headerTag} | Revisions ${lastSyncedRev + 1}..${context.revision})]`
      : `[Shared Workspace Context (${headerTag} | Rev ${context.revision})]`
  );

  // 1. Objective & Durable Constraints (only on fresh handoff, or if constraints exist)
  if (!isDelta) {
    const objective = context.objective ||
      (context.turns.find((t) => t.role === 'user')?.rawSummary?.replace(/^User:\s*/, '') || '');
    if (objective) {
      sections.push(`Objective: ${objective}`);
    }
  }

  const constraints = [
    ...(context.pinnedConstraints || []),
    ...(context.autoConstraints || [])
  ].filter(Boolean);
  if (constraints.length > 0 && !isDelta) {
    const uniqueConstraints = [...new Set(constraints)].slice(0, 8);
    sections.push(`Key Constraints & Decisions:\n${uniqueConstraints.map((c) => `- ${c}`).join('\n')}`);
  }

  // 2. Interrupted Turn / Interrupted Tool Call (Highest Priority!)
  const interrupted = context.lastInterruptedTurn;
  const hasActiveInterruption = Boolean(interrupted && interrupted.revision > lastSyncedRev);

  if (hasActiveInterruption) {
    const intLines = [
      `INTERRUPTED STATE (Rate limit hit on ${interrupted.providerId || 'previous AI'} mid-execution):`
    ];
    if (interrupted.userPrompt) {
      intLines.push(`Triggering Prompt: "${interrupted.userPrompt}"`);
    }
    if (interrupted.partialToolCalls && interrupted.partialToolCalls.length > 0) {
      for (const tc of interrupted.partialToolCalls) {
        intLines.push(
          `Interrupted Tool Call [${tc.toolName}${tc.title ? `: ${tc.title}` : ''}]:\n` +
          '```' + (tc.language || 'python') + '\n' +
          tc.inputScript +
          '\n```' +
          (tc.output ? `\nPartial Tool Output:\n${tc.output.slice(0, 800)}` : '')
        );
      }
    }
    if (interrupted.partialText) {
      const tail = interrupted.partialText.length > 1400
        ? `...${interrupted.partialText.slice(-1400)}`
        : interrupted.partialText;
      intLines.push(`Partial Assistant Output Before Cutoff:\n${tail}`);
    }
    intLines.push('Instruction: Do NOT redo already-completed work from scratch; resume seamlessly from this state.');
    sections.push(intLines.join('\n'));
  }

  // Identify the previous/source account so newly created attachments & partial files from it get top priority
  const previousAccount = (() => {
    if (context.pendingHandoff && context.pendingHandoff.sourceAccountId) {
      return {
        providerId: context.pendingHandoff.sourceProviderId || '',
        accountId: context.pendingHandoff.sourceAccountId
      };
    }
    if (interrupted && interrupted.accountId) {
      return {
        providerId: interrupted.providerId || '',
        accountId: interrupted.accountId
      };
    }
    const otherTurn = [...(context.turns || [])].reverse().find(
      (t) => t.accountId && (t.accountId !== targetAccountId || t.providerId !== targetProvider)
    );
    if (otherTurn) return { providerId: otherTurn.providerId || '', accountId: otherTurn.accountId };
    const lastTurn = (context.turns || [])[context.turns.length - 1];
    return lastTurn && lastTurn.accountId
      ? { providerId: lastTurn.providerId || '', accountId: lastTurn.accountId }
      : null;
  })();

  const isFromPreviousAccount = (item) => Boolean(
    previousAccount &&
    previousAccount.accountId &&
    item &&
    item.accountId === previousAccount.accountId &&
    (!previousAccount.providerId || !item.providerId || item.providerId === previousAccount.providerId)
  );

  // Track uploaded files that already served their purpose so we don't carry stale inputs forward
  const allAssets = context.assets || [];
  const latestUploadedByKey = new Map();
  for (const a of allAssets) {
    if (a && a.kind === 'uploaded' && a.filename) {
      latestUploadedByKey.set(String(a.filename).toLowerCase(), a);
    }
  }
  const servedUploadKeys = new Set();
  for (const [keyLow, asset] of latestUploadedByKey.entries()) {
    if (
      (asset.purposeStatus === 'served' || asset.purposeStatus === 'superseded') &&
      !isAssetExplicitlyReferenced(asset, effectivePrompt)
    ) {
      servedUploadKeys.add(keyLow);
    }
  }

  // Revision threshold for "newly created/updated in the previous account's recent work"
  const assistantTurnRevs = (context.turns || [])
    .filter((t) => t.role === 'assistant')
    .map((t) => t.revision || 0);
  const recentAssistantCutoffRev = assistantTurnRevs.length >= 2
    ? assistantTurnRevs[assistantTurnRevs.length - 2]
    : 0;
  const recentWorkCutoffRev = Math.max(1, Math.min(recentAssistantCutoffRev || context.revision, context.revision - 4));

  // 3. Score & Select Canonical Artifacts
  const candidateArtifacts = allArtifactsList.filter((a) => {
    if (!a) return false;
    if (isDelta && a.revision <= lastSyncedRev && a.status !== 'interrupted') return false;
    // If an artifact entry was only mirrored from an uploaded file that already served its purpose, omit it
    if (a.origin === 'uploaded' && servedUploadKeys.has(String(a.key || a.filename || '').toLowerCase())) {
      return false;
    }
    return true;
  });
  const latestRev = context.revision;

  const initialScored = candidateArtifacts.map((art) => {
    let score = 0;
    const keyLow = art.key.toLowerCase();
    const fileBase = keyLow.replace(/\.[a-z0-9]+$/, '');
    const fromPrev = isFromPreviousAccount(art);
    const isNewlyCreated = art.origin !== 'uploaded' && fromPrev && art.revision >= recentWorkCutoffRev && art.revision > lastSyncedRev;

    if (art.status === 'interrupted') score += 30;
    if (isNewlyCreated) score += 8;
    if (art.revision >= latestRev - 1) score += 5;
    else if (art.revision >= latestRev - 3) score += 2;

    if (queryTokens.length > 0) {
      const promptLow = (effectivePrompt || '').toLowerCase();
      if (promptLow.includes(keyLow) || (fileBase.length >= 3 && promptLow.includes(fileBase))) {
        score += 14;
      }
      const artHaystack = `${art.key} ${(art.symbols || []).join(' ')} ${(art.content || '').slice(0, 2000)}`.toLowerCase();
      let tokenHits = 0;
      for (const qt of queryTokens) {
        if (artHaystack.includes(qt)) tokenHits++;
      }
      score += Math.min(8, tokenHits * 2);
    } else if (art.origin !== 'uploaded') {
      // No specific query keywords -> favor most recently updated generated artifacts
      score += Math.max(0, 6 - (latestRev - art.revision));
    }

    // Small project guard: don't omit core file when only 1-2 generated artifacts exist
    if (allArtifactsList.length <= 2 && art.origin !== 'uploaded') score += 4;

    return { art, score, isNewlyCreated };
  });

  // Dependency boost: if a high-scoring file imports/links another artifact, bring that dependency along
  const scoreMap = new Map(initialScored.map((item) => [item.art.key, item]));
  for (const item of initialScored) {
    if (item.score >= 8) {
      const depKeys = findReferencedArtifactKeys(item.art, candidateArtifacts);
      for (const dk of depKeys) {
        const dep = scoreMap.get(dk);
        if (dep) dep.score += 6;
      }
    }
  }

  const scoredArtifacts = initialScored.sort((a, b) =>
    (b.art.status === 'interrupted' ? 1 : 0) - (a.art.status === 'interrupted' ? 1 : 0) ||
    b.score - a.score ||
    b.art.updatedAt - a.art.updatedAt
  );

  let usedArtifactChars = 0;
  const maxInlineArtifactBudget = Math.max(3000, Math.floor(inlineCharBudget * 0.62));
  const includedArtifacts = [];
  const manifestOnlyArtifacts = [];
  const candidateAttachments = [];
  const MAX_HANDOFF_ATTACHMENTS = 15;

  for (const { art, score, isNewlyCreated } of scoredArtifacts) {
    const contentLen = (art.content || '').length;
    const isPartial = art.status === 'interrupted';
    const isRelevant = isPartial || score >= 6 || (includedArtifacts.length === 0 && score >= 2);

    if (!isRelevant) {
      manifestOnlyArtifacts.push(art);
      continue;
    }

    const partialTag = isPartial ? `, PARTIAL/INTERRUPTED at line ${art.lineCount}` : '';
    const prevCompleteNote = isPartial && art.previousComplete
      ? `; partial update to v${art.previousComplete.version} (${art.previousComplete.lineCount} lines)`
      : '';
    const partialContinuationHint = isPartial
      ? `\n[Continue ${art.filename} from line ${art.lineCount} below without rewriting already-written lines]`
      : '';

    if (contentLen > 6500) {
      // Large relevant file -> package as native file attachment + include structural preview (and cutoff tail if partial)
      candidateAttachments.push({
        filename: art.filename,
        mimeType: 'text/plain',
        content: art.content,
        partialDiskFile: art.partialDiskFile || null,
        kind: 'artifact',
        status: art.status,
        isPartial,
        alreadyInline: false,
        priorityTier: isPartial ? 1 : (isNewlyCreated ? 2 : 3),
        priority: (isPartial || isNewlyCreated) ? 'high' : 'normal',
        revision: art.revision || 0,
        timestamp: art.updatedAt || 0
      });
      const lines = art.content.split(/\r?\n/);
      const headLines = lines.slice(0, isPartial ? 20 : 25).join('\n');
      const tailLines = lines.slice(isPartial ? -45 : -20).join('\n');
      includedArtifacts.push({
        art,
        mode: 'attached-with-preview',
        rendered:
          `### ${art.filename} (v${art.version}, ${art.lineCount} lines${partialTag}${prevCompleteNote} — full file attached)${partialContinuationHint}\n` +
          '```' + art.language + '\n' +
          headLines + '\n/* ... middle lines in attached file ... */\n' + tailLines +
          '\n```'
      });
      usedArtifactChars += headLines.length + tailLines.length + 180;
    } else if (usedArtifactChars + contentLen <= maxInlineArtifactBudget) {
      // Small/medium relevant file -> inline AND attach when new/partial/full handoff so target receives natively
      const shouldAlsoAttach =
        contentLen > 0 &&
        (isPartial || isNewlyCreated || !isDelta || art.revision > lastSyncedRev);
      if (shouldAlsoAttach) {
        candidateAttachments.push({
          filename: art.filename,
          mimeType: 'text/plain',
          content: art.content,
          partialDiskFile: art.partialDiskFile || null,
          kind: 'artifact',
          status: art.status,
          isPartial,
          alreadyInline: true,
          priorityTier: isPartial ? 1 : (isNewlyCreated ? 3 : 4),
          priority: (isPartial || isNewlyCreated) ? 'high' : 'normal',
          revision: art.revision || 0,
          timestamp: art.updatedAt || 0
        });
      }
      includedArtifacts.push({
        art,
        mode: 'inline',
        rendered:
          `### ${art.filename} (v${art.version}, ${art.lineCount} lines${partialTag}${prevCompleteNote})${partialContinuationHint}\n` +
          '```' + art.language + '\n' +
          art.content +
          '\n```'
      });
      usedArtifactChars += contentLen + 90;
    } else if (contentLen > 0) {
      // Budget overflow for relevant file -> attach full file instead of dropping its contents
      candidateAttachments.push({
        filename: art.filename,
        mimeType: 'text/plain',
        content: art.content,
        partialDiskFile: art.partialDiskFile || null,
        kind: 'artifact',
        status: art.status,
        isPartial,
        alreadyInline: false,
        priorityTier: isPartial ? 1 : (isNewlyCreated ? 2 : 3),
        priority: (isPartial || isNewlyCreated) ? 'high' : 'normal',
        revision: art.revision || 0,
        timestamp: art.updatedAt || 0
      });
      includedArtifacts.push({
        art,
        mode: 'attached-overflow',
        rendered: `### ${art.filename} (${art.language}, v${art.version}, ${art.lineCount} lines${partialTag}${prevCompleteNote} — full file attached)${partialContinuationHint}`
      });
      usedArtifactChars += 120;
    } else {
      manifestOnlyArtifacts.push(art);
    }
  }

  // Also add any older un-selected project artifacts not in candidateArtifacts (for delta clarity) to manifest
  if (includedArtifacts.length > 0) {
    sections.push(`Active Project Files / Artifacts:\n${includedArtifacts.map((i) => i.rendered).join('\n\n')}`);
  }

  if (manifestOnlyArtifacts.length > 0) {
    const manifestLines = manifestOnlyArtifacts.map((a) => {
      const symPreview = (a.symbols || []).slice(0, 5).join(', ');
      return `- ${a.filename} (${a.language}, v${a.version}, ${a.lineCount} lines${symPreview ? ` | symbols: ${symPreview}` : ''})`;
    });
    sections.push(`Other Project Files (omitted to save tokens — ask if full source needed):\n${manifestLines.join('\n')}`);
  }

  // 4. Tool Calls & Scripts (exclude ones already embedded verbatim in interrupted block)
  const interruptedTcIds = new Set((interrupted?.partialToolCalls || []).map((t) => t.id));
  const relevantToolCalls = (context.toolCalls || [])
    .filter((tc) => (!isDelta || tc.revision > lastSyncedRev) && !interruptedTcIds.has(tc.id));

  if (relevantToolCalls.length > 0) {
    // Keep full script only for the most recent / relevant / errored / interrupted tool call; compact older ones to 1 line
    const tcLines = [];
    const recentIdxStart = Math.max(0, relevantToolCalls.length - 2);

    relevantToolCalls.forEach((tc, idx) => {
      const matchesQuery = queryTokens.some((qt) =>
        `${tc.title} ${tc.toolName} ${tc.inputScript}`.toLowerCase().includes(qt)
      );
      const includeScript =
        tc.status !== 'complete' ||
        idx >= recentIdxStart && (matchesQuery || tc.inputScript.length <= 1600);

      if (includeScript && tc.inputScript) {
        tcLines.push(
          `- Tool [${tc.toolName}${tc.title ? `: ${tc.title}` : ''}] (${tc.status}):\n` +
          '```' + (tc.language || 'python') + '\n' +
          (tc.inputScript.length > 2200 ? `${tc.inputScript.slice(0, 2200)}\n# ... truncated ...` : tc.inputScript) +
          '\n```' +
          (tc.output ? `\n  Output: ${tc.output.slice(0, 350).replace(/\n+/g, ' | ')}` : '')
        );
      } else {
        const outBrief = tc.output
          ? ` -> ${tc.output.slice(0, 140).replace(/\s+/g, ' ')}`
          : '';
        tcLines.push(`- Tool [${tc.toolName}${tc.title ? `: ${tc.title}` : ''}] (${tc.status})${outBrief}`);
      }
    });
    sections.push(`Tool Calls & Scripts:\n${tcLines.slice(-8).join('\n')}`);
  }

  // 5. Intelligent Asset Selection (Prioritize newly created attachments from previous account; omit served uploads)
  const lastCompletedTurnRev = (context.turns || []).reduce(
    (maxRev, t) => (t.role === 'assistant' && t.status === 'complete' ? Math.max(maxRev, t.revision || 0) : maxRev),
    0
  );
  let omittedServedAssetCount = 0;
  const selectedAssets = [];

  for (const asset of allAssets) {
    if (!asset) continue;
    const isNewFromPrev = asset.kind === 'generated' && isFromPreviousAccount(asset) && (asset.revision > lastSyncedRev || !isDelta);
    const isUnsynced = asset.revision > lastSyncedRev;

    if (asset.kind === 'generated') {
      if (isDelta && !isUnsynced && !isNewFromPrev) continue;
      const matchesQuery = queryTokens.length === 0 || isAssetExplicitlyReferenced(asset, effectivePrompt) ||
        queryTokens.some((qt) => `${asset.filename} ${asset.textPreview || ''}`.toLowerCase().includes(qt));
      if (isNewFromPrev || isUnsynced || matchesQuery || asset.revision >= latestRev - 3) {
        selectedAssets.push({ asset, isNewFromPrev, priorityTier: isNewFromPrev ? 1 : 2 });
      }
      continue;
    }

    // Uploaded asset: check intent and whether it already served its purpose
    const explicitlyReferenced = isAssetExplicitlyReferenced(asset, effectivePrompt);
    const purposeStatus = asset.purposeStatus || 'active';

    if ((purposeStatus === 'served' || purposeStatus === 'superseded') && !explicitlyReferenced) {
      omittedServedAssetCount++;
      continue;
    }

    if (isDelta && !isUnsynced && !explicitlyReferenced && purposeStatus !== 'active') {
      continue;
    }

    const unansweredOrInterrupted =
      asset.revision > lastCompletedTurnRev ||
      (hasActiveInterruption && (!asset.sourceTurnRevision || asset.sourceTurnRevision >= (interrupted?.revision ? interrupted.revision - 2 : 0)));
    const matchesQuery = queryTokens.length === 0 || explicitlyReferenced ||
      queryTokens.some((qt) => `${asset.filename} ${asset.intent || ''} ${(asset.textPreview || '').slice(0, 800)}`.toLowerCase().includes(qt));
    const isPersistentRelevant = asset.intentCategory === 'persistent_reference' && (queryTokens.length === 0 || matchesQuery || allAssets.length <= 3);

    if (explicitlyReferenced || unansweredOrInterrupted || isPersistentRelevant || (!isDelta && matchesQuery && purposeStatus === 'active')) {
      selectedAssets.push({ asset, isNewFromPrev: false, priorityTier: 3 });
    }
  }

  // Deduplicate & priority-sort attachments so newly created attachments & partial files from previous account never get dropped
  for (const { asset, isNewFromPrev, priorityTier } of selectedAssets) {
    const nameKey = String(asset.filename || '').toLowerCase();
    const existingIdx = candidateAttachments.findIndex((a) => String(a.filename || '').toLowerCase() === nameKey);
    const newEntry = {
      assetId: asset.id,
      filename: asset.filename,
      mimeType: asset.mimeType || 'application/octet-stream',
      diskFile: asset.diskFile || null,
      content: asset.textPreview || null,
      kind: asset.kind,
      alreadyInline: false,
      priorityTier,
      priority: isNewFromPrev ? 'high' : 'normal',
      isNewFromPreviousAccount: isNewFromPrev,
      intent: asset.intent || null,
      revision: asset.revision || 0,
      timestamp: asset.createdAt || 0
    };
    if (existingIdx >= 0) {
      // Prefer raw asset (diskFile/binary) over duplicate text artifact, unless artifact is an active partial/interrupted file
      if (candidateAttachments[existingIdx].kind === 'artifact' && !candidateAttachments[existingIdx].isPartial) {
        candidateAttachments.splice(existingIdx, 1, newEntry);
      }
    } else {
      candidateAttachments.push(newEntry);
    }
  }

  candidateAttachments.sort((a, b) =>
    (a.priorityTier || 4) - (b.priorityTier || 4) ||
    (b.revision || 0) - (a.revision || 0) ||
    (b.timestamp || 0) - (a.timestamp || 0)
  );

  for (const att of candidateAttachments.slice(0, MAX_HANDOFF_ATTACHMENTS)) {
    const { priorityTier: _pt, revision: _rv, timestamp: _ts, ...cleanAtt } = att;
    attachments.push(cleanAtt);
  }

  const prioritizedNewAssets = selectedAssets.filter((s) => s.isNewFromPrev);
  const regularSelectedAssets = selectedAssets.filter((s) => !s.isNewFromPrev);

  if (prioritizedNewAssets.length > 0) {
    const newLines = prioritizedNewAssets.slice(-6).map(({ asset }) =>
      `- ${asset.filename} (${asset.mimeType || 'file'}, ${Math.max(1, Math.round((asset.sizeBytes || 0) / 1024))} KB — created by previous account, attached)` +
      (asset.textPreview ? `\n  Preview: ${asset.textPreview.slice(0, 320).replace(/\s+/g, ' ')}` : '')
    );
    sections.push(`Newly Created Attachments from Previous Account (preserve & use):\n${newLines.join('\n')}`);
  }

  if (regularSelectedAssets.length > 0) {
    const assetLines = regularSelectedAssets.slice(-6).map(({ asset }) => {
      const intentNote = asset.intent ? ` | intent: ${asset.intent.slice(0, 80)}` : '';
      return (
        `- ${asset.filename} (${asset.kind}, ${asset.mimeType || 'file'}, ${Math.max(1, Math.round((asset.sizeBytes || 0) / 1024))} KB${intentNote})` +
        (asset.textPreview ? `\n  Preview: ${asset.textPreview.slice(0, 320).replace(/\s+/g, ' ')}` : '')
      );
    });
    sections.push(`Referenced Files & Assets:\n${assetLines.join('\n')}`);
  }

  // 6. Distilled Conversation Digest (Older turns -> 1-line milestones; Last 2 turns -> concise stripped text)
  const deltaTurns = context.turns.filter((t) => t.revision > lastSyncedRev);
  if (deltaTurns.length > 0) {
    const recentWindowCount = Math.min(2, deltaTurns.length);
    const olderTurns = deltaTurns.slice(0, deltaTurns.length - recentWindowCount);
    const recentTurns = deltaTurns.slice(deltaTurns.length - recentWindowCount);

    if (olderTurns.length > 0) {
      // Sample up to 8 highest-signal milestone lines (prefer turns that produced artifacts/tools or user requests)
      const prioritizedOlder = olderTurns.filter(
        (t) => t.role === 'user' || (t.artifactIds && t.artifactIds.length > 0) || (t.toolCallIds && t.toolCallIds.length > 0)
      );
      const milestonePool = prioritizedOlder.length > 0 ? prioritizedOlder : olderTurns;
      const selectedMilestones = milestonePool.slice(-8).map((t) => `- ${t.rawSummary}`);
      sections.push(`Prior Session Progress:\n${selectedMilestones.join('\n')}`);
    }

    if (recentTurns.length > 0) {
      const recentLines = recentTurns.map((t) => {
        const clean = stripConversationalFluff(t.text || t.rawSummary || '');
        const clipped = clean.length > 700 ? `${clean.slice(0, 697)}...` : clean;
        return `${t.role === 'user' ? 'User' : `Assistant (${t.providerId})`}: ${clipped}`;
      });
      sections.push(`Latest Turn Context:\n${recentLines.join('\n')}`);
    }
  }

  const handoffText = sections.join('\n\n');
  const finalUserRequest = resumeInterrupted && !userPrompt
    ? 'Continue and complete the interrupted response/script above from where it cut off, using the shared files/artifacts above without recreating already-completed work from scratch.'
    : userPrompt;

  const combinedPrompt =
    `${handoffText}\n\n---\nContinue seamlessly from the context above and respond directly to my next message:\n\n${finalUserRequest}`;

  const compiledChars = handoffText.length;
  const estimatedTokens = Math.max(1, Math.ceil(compiledChars / 4));
  const baselineRaw = Math.max(compiledChars, rawCharsEstimate);
  const savedPercent = baselineRaw > compiledChars
    ? Math.min(96, Math.round(((baselineRaw - compiledChars) / baselineRaw) * 100))
    : 0;

  return {
    needed: true,
    isDelta,
    fromRevision: lastSyncedRev,
    toRevision: context.revision,
    handoffText,
    combinedPrompt,
    attachments,
    stats: {
      rawChars: baselineRaw,
      compiledChars,
      estimatedTokens,
      savedPercent,
      includedArtifactCount: includedArtifacts.length,
      omittedArtifactCount: manifestOnlyArtifacts.length,
      includedAssetCount: selectedAssets.length,
      omittedServedAssetCount,
      partialFileCount: includedArtifacts.filter((i) => i.art.status === 'interrupted').length,
      prioritizedNewAttachmentCount: attachments.filter((a) => a.isNewFromPreviousAccount || a.isPartial).length,
      includedToolCallCount: relevantToolCalls.length,
      hasInterruptedState: hasActiveInterruption
    }
  };
}

class ContextEngine {
  constructor(storageDir) {
    this.storageDir = storageDir;
    this.stateFile = path.join(storageDir, 'projects-state.json');
    this.assetsDir = path.join(storageDir, 'assets');
    this.partialsDir = path.join(storageDir, 'partials');
    this.inFlightByView = new Map(); // "providerId::accountId" -> streaming turn draft
    this.liveSubmittedHandoffs = new Map(); // contextId -> live awaiting-reply handoff metadata (in-memory only)
    this.state = this._loadOrInit();
  }

  _defaultState() {
    return {
      version: 1,
      activeMode: 'ephemeral', // 'project' | 'ephemeral'
      activeProjectId: null,
      promptedInitialConversation: false,
      projects: [],
      ephemeralSession: createEmptyContextRecord({
        id: 'ephemeral_active',
        type: 'ephemeral',
        name: 'Current Active Session',
        color: '#71717A'
      })
    };
  }

  _loadOrInit() {
    try {
      fs.mkdirSync(this.assetsDir, { recursive: true });
      if (fs.existsSync(this.stateFile)) {
        const raw = JSON.parse(fs.readFileSync(this.stateFile, 'utf8'));
        const normalized = this._normalize(raw);
        const hadEphemeralData = Boolean(raw?.ephemeralSession && (
          (raw.ephemeralSession.turns && raw.ephemeralSession.turns.length > 0) ||
          (raw.ephemeralSession.artifacts && Object.keys(raw.ephemeralSession.artifacts).length > 0) ||
          raw.ephemeralSession.lastInterruptedTurn ||
          raw.ephemeralSession.pendingHandoff
        ));
        const recoveredProjectHandoff = Array.isArray(raw?.projects) && raw.projects.some(
          (p) => p?.pendingHandoff?.status === 'submitted'
        );
        if (hadEphemeralData || recoveredProjectHandoff) {
          this._save(normalized);
        }
        return normalized;
      }
    } catch (err) {
      console.error('Failed loading ContextEngine state, creating fresh:', err.message);
    }
    const fresh = this._defaultState();
    this._save(fresh);
    return fresh;
  }

  _normalizeContextRecord(rec, idx = 0, forceType = null) {
    const resolvedType = forceType || rec?.type || 'project';
    const base = createEmptyContextRecord({
      id: rec?.id,
      type: resolvedType,
      name: rec?.name || (forceType === 'ephemeral' ? 'Current Active Session' : `Project ${idx + 1}`),
      objective: rec?.objective || '',
      color: rec?.color || PROJECT_COLORS[idx % PROJECT_COLORS.length],
      now: rec?.createdAt || Date.now()
    });
    const syncedViews = rec?.syncedViews && typeof rec.syncedViews === 'object' ? { ...rec.syncedViews } : {};

    // Interrupted handoffs only survive app restarts for Projects, never ephemeral sessions
    let lastInterruptedTurn = resolvedType === 'project' ? (rec?.lastInterruptedTurn || null) : null;
    let pendingHandoff = null;
    if (resolvedType === 'project' && rec?.pendingHandoff && typeof rec.pendingHandoff === 'object') {
      pendingHandoff = { ...rec.pendingHandoff };
      if (pendingHandoff.status === 'submitted') {
        pendingHandoff.status = 'pending';
        pendingHandoff.submittedAt = null;
        pendingHandoff.interruptedByAppClose = true;
        if (pendingHandoff.targetProviderId && pendingHandoff.targetAccountId) {
          delete syncedViews[`${pendingHandoff.targetProviderId}::${pendingHandoff.targetAccountId}`];
        }
      }
    }

    return {
      ...base,
      ...rec,
      type: resolvedType,
      pinnedConstraints: Array.isArray(rec?.pinnedConstraints) ? rec.pinnedConstraints : [],
      autoConstraints: Array.isArray(rec?.autoConstraints) ? rec.autoConstraints : [],
      turns: Array.isArray(rec?.turns) ? rec.turns : [],
      artifacts: rec?.artifacts && typeof rec.artifacts === 'object' ? rec.artifacts : {},
      toolCalls: Array.isArray(rec?.toolCalls) ? rec.toolCalls : [],
      assets: Array.isArray(rec?.assets) ? rec.assets : [],
      lastInterruptedTurn,
      pendingHandoff,
      syncedViews
    };
  }

  _normalize(raw) {
    const base = this._defaultState();
    const projects = Array.isArray(raw?.projects)
      ? raw.projects.map((p, idx) => this._normalizeContextRecord(p, idx, 'project'))
      : [];

    // Clean up any disk asset & partial files from a previous un-saved ephemeral session
    const projectDiskFiles = new Set();
    const projectPartialFiles = new Set();
    for (const proj of projects) {
      for (const a of proj.assets || []) {
        if (a && a.diskFile) projectDiskFiles.add(a.diskFile);
      }
      for (const art of Object.values(proj.artifacts || {})) {
        if (art && art.partialDiskFile) projectPartialFiles.add(art.partialDiskFile);
      }
    }
    if (raw?.ephemeralSession && Array.isArray(raw.ephemeralSession.assets)) {
      for (const a of raw.ephemeralSession.assets) {
        if (a && a.diskFile && !projectDiskFiles.has(a.diskFile)) {
          try {
            const full = path.join(this.assetsDir, a.diskFile);
            if (fs.existsSync(full)) fs.unlinkSync(full);
          } catch (_) {}
        }
      }
    }
    if (raw?.ephemeralSession && raw.ephemeralSession.artifacts) {
      for (const art of Object.values(raw.ephemeralSession.artifacts)) {
        if (art && art.partialDiskFile && !projectPartialFiles.has(art.partialDiskFile)) {
          try {
            const full = path.join(this.partialsDir, art.partialDiskFile);
            if (fs.existsSync(full)) fs.unlinkSync(full);
          } catch (_) {}
        }
      }
    }

    // Ephemeral sessions are strictly in-memory/per-run; reopening the app always starts a clean ephemeral slot
    const ephemeralSession = createEmptyContextRecord({
      id: 'ephemeral_active',
      type: 'ephemeral',
      name: 'Current Active Session',
      color: '#71717A'
    });

    let activeMode = raw?.activeMode === 'project' ? 'project' : 'ephemeral';
    let activeProjectId = raw?.activeProjectId || null;
    if (activeMode === 'project' && !projects.some((p) => p.id === activeProjectId)) {
      activeProjectId = projects[0] ? projects[0].id : null;
      if (!activeProjectId) activeMode = 'ephemeral';
    }

    return {
      ...base,
      ...raw,
      activeMode,
      activeProjectId,
      projects,
      ephemeralSession
    };
  }

  _save(state = this.state) {
    try {
      fs.mkdirSync(this.storageDir, { recursive: true });
      const tmp = `${this.stateFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
      fs.renameSync(tmp, this.stateFile);
    } catch (err) {
      console.error('Failed saving ContextEngine state:', err.message);
    }
  }

  save() {
    this._save(this.state);
  }

  getActiveContext() {
    if (this.state.activeMode === 'project' && this.state.activeProjectId) {
      const proj = this.getProjectById(this.state.activeProjectId);
      if (proj) return proj;
    }
    return this.state.ephemeralSession;
  }

  getProjectById(projectId) {
    return this.state.projects.find((p) => p.id === projectId) || null;
  }

  getProjects() {
    return this.state.projects;
  }

  hasContextData(ctx = this.state.ephemeralSession) {
    if (!ctx) return false;
    return (
      ctx.turns.length > 0 ||
      Object.keys(ctx.artifacts || {}).length > 0 ||
      (ctx.toolCalls && ctx.toolCalls.length > 0) ||
      (ctx.assets && ctx.assets.length > 0)
    );
  }

  hasUnsavedEphemeralData() {
    return this.hasContextData(this.state.ephemeralSession);
  }

  getUnsavedEphemeralSummary() {
    const eph = this.state.ephemeralSession;
    return {
      hasData: this.hasContextData(eph),
      turnCount: eph.turns.length,
      artifactCount: Object.keys(eph.artifacts || {}).length,
      toolCallCount: (eph.toolCalls || []).length,
      assetCount: (eph.assets || []).length,
      hasInterruptedTurn: Boolean(eph.lastInterruptedTurn),
      updatedAt: eph.updatedAt
    };
  }

  createProject({ name, objective = '', color = null, adoptCurrentEphemeral = false, activate = true } = {}) {
    const idx = this.state.projects.length;
    const chosenColor = color || PROJECT_COLORS[idx % PROJECT_COLORS.length];
    const cleanName = String(name || `Project ${idx + 1}`).trim();
    const now = Date.now();

    let proj;
    if (adoptCurrentEphemeral && this.hasUnsavedEphemeralData()) {
      const eph = this.state.ephemeralSession;
      proj = {
        ...JSON.parse(JSON.stringify(eph)),
        id: makeId('proj'),
        type: 'project',
        name: cleanName,
        objective: String(objective || eph.objective || '').trim(),
        color: chosenColor,
        createdAt: now,
        updatedAt: now
      };
      // Reset ephemeral session now that its data was promoted safely to a permanent Project
      this.state.ephemeralSession = createEmptyContextRecord({
        id: 'ephemeral_active',
        type: 'ephemeral',
        name: 'Current Active Session',
        color: '#71717A',
        now
      });
    } else {
      proj = createEmptyContextRecord({
        type: 'project',
        name: cleanName,
        objective,
        color: chosenColor,
        now
      });
    }

    this.state.projects.unshift(proj);
    if (activate) {
      this.state.activeMode = 'project';
      this.state.activeProjectId = proj.id;
    }
    this.save();
    return proj;
  }

  selectProject(projectId) {
    const proj = this.getProjectById(projectId);
    if (!proj) return null;
    this.state.activeMode = 'project';
    this.state.activeProjectId = proj.id;
    this.save();
    return proj;
  }

  /**
   * Switch to or start a fresh Single Active Session (ephemeral).
   * If `resetEphemeral` is true, discards any previous unsaved ephemeral session data!
   */
  activateEphemeralSession({ resetEphemeral = false } = {}) {
    if (resetEphemeral) {
      this._deleteAssetFilesForContext(this.state.ephemeralSession);
      this.state.ephemeralSession = createEmptyContextRecord({
        id: 'ephemeral_active',
        type: 'ephemeral',
        name: 'Current Active Session',
        color: '#71717A'
      });
      this.inFlightByView.clear();
    }
    this.state.activeMode = 'ephemeral';
    this.state.activeProjectId = null;
    this.save();
    return this.state.ephemeralSession;
  }

  updateProject(projectId, patch = {}) {
    const target = projectId === 'ephemeral_active'
      ? this.state.ephemeralSession
      : this.getProjectById(projectId);
    if (!target) return null;

    if (typeof patch.name === 'string' && patch.name.trim() && target.type === 'project') {
      target.name = patch.name.trim();
    }
    if (typeof patch.objective === 'string') {
      target.objective = patch.objective.trim();
    }
    if (typeof patch.color === 'string' && patch.color.trim()) {
      target.color = patch.color.trim();
    }
    if (Array.isArray(patch.pinnedConstraints)) {
      target.pinnedConstraints = patch.pinnedConstraints.map((s) => String(s || '').trim()).filter(Boolean);
    }
    target.updatedAt = Date.now();
    this.save();
    return target;
  }

  deleteProject(projectId) {
    const idx = this.state.projects.findIndex((p) => p.id === projectId);
    if (idx === -1) return false;
    const [removed] = this.state.projects.splice(idx, 1);
    this._deleteAssetFilesForContext(removed);

    if (this.state.activeProjectId === projectId) {
      if (this.state.projects.length > 0) {
        this.state.activeProjectId = this.state.projects[0].id;
        this.state.activeMode = 'project';
      } else {
        this.state.activeProjectId = null;
        this.state.activeMode = 'ephemeral';
      }
    }
    this.save();
    return true;
  }

  removeArtifact(contextId, artifactKey) {
    const target = contextId === 'ephemeral_active'
      ? this.state.ephemeralSession
      : this.getProjectById(contextId);
    if (!target || !target.artifacts[artifactKey]) return false;
    this._deletePartialFileForArtifact(target.artifacts[artifactKey]);
    delete target.artifacts[artifactKey];
    target.revision += 1;
    target.updatedAt = Date.now();
    this.save();
    return true;
  }

  _deletePartialFileForArtifact(art) {
    if (!art || !art.partialDiskFile) return;
    try {
      const full = path.join(this.partialsDir, art.partialDiskFile);
      if (fs.existsSync(full)) fs.unlinkSync(full);
    } catch (_) {}
  }

  _persistPartialFileForArtifact(ctx, art) {
    if (!ctx || !art || !art.content) return null;
    const safeKey = sanitizeFilename(`${ctx.id}_${art.filename || art.key}`);
    try {
      fs.mkdirSync(this.partialsDir, { recursive: true });
      fs.writeFileSync(path.join(this.partialsDir, safeKey), art.content, 'utf8');
      return safeKey;
    } catch (_) {
      return null;
    }
  }

  _deleteAssetFilesForContext(ctx) {
    if (!ctx) return;
    if (Array.isArray(ctx.assets)) {
      for (const asset of ctx.assets) {
        if (asset.diskFile) {
          try {
            const full = path.join(this.assetsDir, asset.diskFile);
            if (fs.existsSync(full)) fs.unlinkSync(full);
          } catch (_) {}
        }
      }
    }
    if (ctx.artifacts && typeof ctx.artifacts === 'object') {
      for (const art of Object.values(ctx.artifacts)) {
        this._deletePartialFileForArtifact(art);
      }
    }
  }

  markViewSynced(providerId, accountId, revision = null, contextId = null) {
    const ctx = contextId
      ? (contextId === 'ephemeral_active' ? this.state.ephemeralSession : this.getProjectById(contextId))
      : this.getActiveContext();
    if (!ctx || !providerId || !accountId) return;
    const key = `${providerId}::${accountId}`;
    ctx.syncedViews[key] = revision != null ? revision : ctx.revision;
    this.save();
  }

  resetViewSync(providerId, accountId, contextId = null) {
    const ctx = contextId
      ? (contextId === 'ephemeral_active' ? this.state.ephemeralSession : this.getProjectById(contextId))
      : this.getActiveContext();
    if (!ctx || !providerId || !accountId || !ctx.syncedViews) return;
    const key = `${providerId}::${accountId}`;
    if (key in ctx.syncedViews) {
      delete ctx.syncedViews[key];
      this.save();
    }
  }

  upsertArtifactOnContext(ctx, {
    language = '',
    infoLine = '',
    title = '',
    filename = '',
    code = '',
    status = 'complete',
    origin = 'generated',
    providerId = 'claude',
    accountId = '',
    now = Date.now()
  }) {
    const cleanCode = String(code || '').trimEnd();
    if (!cleanCode) return null;
    const lines = cleanCode.split(/\r?\n/);
    // Ignore tiny 1-2 line fragments unless explicitly named or interrupted
    if (lines.length < 3 && !filename && !title && status !== 'interrupted') {
      return null;
    }

    const meta = inferCanonicalArtifactMeta({
      language,
      infoLine,
      code: cleanCode,
      explicitTitle: title,
      explicitFilename: filename
    });

    const existing = ctx.artifacts[meta.key];
    if (existing && existing.content === cleanCode && existing.status === status) {
      return existing;
    }

    const isPartial = status === 'interrupted';
    const nextVersion = existing ? (existing.version || 1) + 1 : 1;
    // Once the AI creates/updates a file, keep origin as 'generated' even if an uploaded seed existed earlier
    const resolvedOrigin = (existing && existing.origin === 'generated' && origin === 'uploaded')
      ? 'generated'
      : (origin || existing?.origin || 'generated');

    let previousComplete = null;
    if (isPartial) {
      if (existing && existing.status === 'complete' && existing.origin !== 'uploaded') {
        previousComplete = {
          version: existing.version,
          content: existing.content,
          lineCount: existing.lineCount,
          updatedAt: existing.updatedAt,
          symbols: existing.symbols || []
        };
      } else if (existing && existing.previousComplete) {
        previousComplete = existing.previousComplete;
      }
    } else if (existing && existing.partialDiskFile) {
      this._deletePartialFileForArtifact(existing);
    }

    const record = {
      id: existing ? existing.id : makeId('art'),
      key: meta.key,
      title: meta.title,
      filename: meta.filename,
      language: meta.language,
      content: cleanCode,
      lineCount: lines.length,
      byteLength: Buffer.byteLength(cleanCode, 'utf8'),
      version: nextVersion,
      revision: ctx.revision,
      status,
      origin: resolvedOrigin,
      isPartial,
      continuationLine: isPartial ? lines.length : null,
      partialTail: isPartial ? lines.slice(-8).join('\n').slice(-600) : null,
      interruptedAt: isPartial ? now : null,
      partialDiskFile: isPartial ? (existing?.partialDiskFile || null) : null,
      previousComplete,
      symbols: extractCodeSymbols(cleanCode),
      providerId,
      accountId,
      updatedAt: now
    };
    if (isPartial) {
      record.partialDiskFile = this._persistPartialFileForArtifact(ctx, record);
    }
    ctx.artifacts[meta.key] = record;
    return record;
  }

  recordToolCallOnContext(ctx, {
    id = null,
    toolName = 'script',
    language = 'python',
    title = '',
    inputScript = '',
    output = '',
    status = 'complete',
    interruptReason = null,
    providerId = 'claude',
    accountId = '',
    now = Date.now()
  }) {
    const cleanScript = String(inputScript || '').trim();
    const cleanOutput = String(output || '').trim();
    if (!cleanScript && !cleanOutput) return null;

    // Deduplicate against an identical recent tool call id or identical script in same revision
    const existingIdx = (ctx.toolCalls || []).findIndex(
      (tc) => (id && tc.externalId === id) ||
        (tc.toolName === toolName && tc.inputScript === cleanScript && now - tc.timestamp < 8000)
    );

    const record = {
      id: existingIdx >= 0 ? ctx.toolCalls[existingIdx].id : makeId('tc'),
      externalId: id || null,
      revision: ctx.revision,
      toolName,
      language: language || 'python',
      title: title || '',
      inputScript: cleanScript,
      output: cleanOutput,
      status,
      interruptReason,
      providerId,
      accountId,
      timestamp: now
    };

    if (existingIdx >= 0) {
      ctx.toolCalls[existingIdx] = record;
    } else {
      ctx.toolCalls.push(record);
      if (ctx.toolCalls.length > 60) {
        ctx.toolCalls = ctx.toolCalls.slice(-60);
      }
    }

    // If the tool call created/edited an explicit file, substantive script, or was interrupted mid-file-creation, register canonical artifact!
    const isArtifactTool = /artifact|file|editor|canmore|canvas|create|write/i.test(toolName);
    const shouldSaveArtifact = Boolean(
      cleanScript && (
        title ||
        cleanScript.split(/\r?\n/).length >= 5 ||
        (status === 'interrupted' && (isArtifactTool || cleanScript.length >= 15))
      )
    );
    if (shouldSaveArtifact && (isArtifactTool || title || status === 'interrupted')) {
      this.upsertArtifactOnContext(ctx, {
        language,
        title,
        filename: title,
        code: cleanScript,
        status,
        origin: 'generated',
        providerId,
        accountId,
        now
      });
    }

    return record;
  }

  recordAsset({
    filename,
    mimeType = 'application/octet-stream',
    base64Data = null,
    textContent = null,
    kind = 'uploaded',
    intent = null,
    intentCategory = null,
    promptText = '',
    purposeStatus = null,
    providerId = 'claude',
    accountId = '',
    now = Date.now()
  }) {
    const ctx = this.getActiveContext();
    const cleanName = sanitizeFilename(filename || 'asset.bin');

    let buf = null;
    if (typeof textContent === 'string') {
      buf = Buffer.from(textContent, 'utf8');
    } else if (typeof base64Data === 'string' && base64Data.length > 0) {
      const stripped = base64Data.replace(/^data:[^;]+;base64,/, '');
      buf = Buffer.from(stripped, 'base64');
    }

    const sizeBytes = buf ? buf.length : 0;
    // Deduplicate identical filename + size uploaded within 15 seconds
    const dup = ctx.assets.find(
      (a) => a.filename === cleanName && a.sizeBytes === sizeBytes && now - a.createdAt < 15_000
    );
    if (dup) return dup;

    // Supersede any older uploaded asset of the same canonical filename
    const cleanNameLow = cleanName.toLowerCase();
    for (const prevAsset of ctx.assets) {
      if (
        prevAsset &&
        prevAsset.kind === 'uploaded' &&
        String(prevAsset.filename || '').toLowerCase() === cleanNameLow &&
        prevAsset.purposeStatus === 'active'
      ) {
        prevAsset.purposeStatus = 'superseded';
        prevAsset.purposeReason = kind === 'generated' ? 'Superseded by generated file' : 'Replaced by newer upload';
      }
    }

    ctx.revision += 1;
    const assetId = makeId('asset');
    let diskFile = null;
    if (buf && buf.length > 0 && buf.length <= 10 * 1024 * 1024) {
      diskFile = `${assetId}_${cleanName}`;
      try {
        fs.mkdirSync(this.assetsDir, { recursive: true });
        fs.writeFileSync(path.join(this.assetsDir, diskFile), buf);
      } catch (_) {
        diskFile = null;
      }
    }

    const isTextLike =
      typeof textContent === 'string' ||
      /^(?:text\/|application\/(?:json|javascript|xml|sql|x-sh|x-python))/i.test(mimeType) ||
      /\.(?:txt|md|html|css|js|ts|jsx|tsx|py|json|csv|sql|yml|yaml|sh|xml|svg)$/i.test(cleanName);

    const textPreview = isTextLike && buf
      ? buf.toString('utf8').slice(0, 16_000)
      : '';

    const viewKey = providerId && accountId ? `${providerId}::${accountId}` : '';
    const inFlight = viewKey ? this.inFlightByView.get(viewKey) : null;
    const lastTurn = ctx.turns[ctx.turns.length - 1];
    const recentUnansweredUserTurn =
      lastTurn &&
      lastTurn.role === 'user' &&
      (!providerId || lastTurn.providerId === providerId) &&
      (!accountId || lastTurn.accountId === accountId) &&
      now - lastTurn.timestamp < 15_000
        ? lastTurn
        : null;

    let resolvedIntent = intent;
    let resolvedIntentCategory = intentCategory;
    let targetHints = [];
    let awaitingUserTurn = false;
    let sourceTurnId = null;
    let sourceTurnRevision = null;
    let sourcePromptSnippet = '';

    if (kind === 'generated') {
      resolvedIntentCategory = resolvedIntentCategory || 'generated_output';
      resolvedIntent = resolvedIntent || 'Generated output from previous account';
    } else {
      const associatedPrompt = String(
        promptText ||
        (inFlight && inFlight.userPrompt) ||
        (recentUnansweredUserTurn && recentUnansweredUserTurn.rawText) ||
        ''
      ).trim();

      if (resolvedIntent || resolvedIntentCategory) {
        const classified = classifyUploadedAssetIntent({
          filename: cleanName,
          mimeType,
          promptText: associatedPrompt
        });
        resolvedIntentCategory = resolvedIntentCategory || classified.intentCategory;
        resolvedIntent = resolvedIntent || classified.intent;
        targetHints = classified.targetHints;
      } else if (inFlight || recentUnansweredUserTurn) {
        const classified = classifyUploadedAssetIntent({
          filename: cleanName,
          mimeType,
          promptText: associatedPrompt
        });
        resolvedIntentCategory = classified.intentCategory;
        resolvedIntent = classified.intent;
        targetHints = classified.targetHints;
        sourceTurnId = recentUnansweredUserTurn ? recentUnansweredUserTurn.id : null;
        sourceTurnRevision = recentUnansweredUserTurn ? recentUnansweredUserTurn.revision : ctx.revision;
        sourcePromptSnippet = associatedPrompt.slice(0, 200);
      } else {
        const provisional = classifyUploadedAssetIntent({
          filename: cleanName,
          mimeType,
          promptText: associatedPrompt
        });
        resolvedIntentCategory = provisional.intentCategory;
        resolvedIntent = provisional.intent;
        targetHints = provisional.targetHints;
        awaitingUserTurn = true;
      }
    }

    const assetRecord = {
      id: assetId,
      revision: ctx.revision,
      filename: cleanName,
      mimeType,
      sizeBytes,
      kind,
      intent: resolvedIntent,
      intentCategory: resolvedIntentCategory,
      targetHints,
      purposeStatus: purposeStatus || 'active',
      purposeReason: kind === 'generated' ? 'Newly created attachment' : 'Pending / active for task',
      awaitingUserTurn,
      sourceTurnId,
      sourceTurnRevision,
      sourcePromptSnippet,
      servedAtRevision: null,
      producedArtifactKeys: [],
      textPreview,
      diskFile,
      providerId,
      accountId,
      createdAt: now
    };

    ctx.assets.push(assetRecord);
    if (ctx.assets.length > 50) ctx.assets = ctx.assets.slice(-50);

    // If user uploaded or AI generated a code/HTML/script file, also index it in canonical artifacts
    if (textPreview && /\.(?:html|css|js|ts|jsx|tsx|py|sql|json|sh)$/i.test(cleanName)) {
      this.upsertArtifactOnContext(ctx, {
        filename: cleanName,
        title: cleanName,
        language: inferLanguageFromFilename(cleanName),
        code: textPreview,
        status: 'complete',
        origin: kind === 'uploaded' ? 'uploaded' : 'generated',
        providerId,
        accountId,
        now
      });
    }

    if (providerId && accountId) {
      ctx.syncedViews[`${providerId}::${accountId}`] = ctx.revision;
    }
    ctx.updatedAt = now;
    this.save();
    return assetRecord;
  }

  _bindUploadedAssetsToUserTurn(ctx, turn, { providerId, accountId, promptText, now }) {
    if (!ctx || !Array.isArray(ctx.assets) || ctx.assets.length === 0) return;
    for (const asset of ctx.assets) {
      if (!asset || asset.kind !== 'uploaded') continue;
      const matchesUnbound =
        asset.awaitingUserTurn &&
        (!asset.providerId || asset.providerId === providerId) &&
        (!asset.accountId || asset.accountId === accountId) &&
        now - asset.createdAt < 600_000;
      if (!matchesUnbound) continue;

      const classified = classifyUploadedAssetIntent({
        filename: asset.filename,
        mimeType: asset.mimeType,
        promptText
      });
      asset.intentCategory = classified.intentCategory;
      asset.intent = classified.intent;
      asset.targetHints = classified.targetHints;
      asset.awaitingUserTurn = false;
      asset.sourceTurnId = turn.id;
      asset.sourceTurnRevision = turn.revision;
      asset.sourcePromptSnippet = String(promptText || '').slice(0, 200);
      asset.purposeStatus = asset.purposeStatus === 'superseded' ? 'superseded' : 'active';
      asset.purposeReason = asset.intentCategory === 'persistent_reference'
        ? 'Ongoing reference/asset'
        : 'Pending completion of triggering turn';
    }
  }

  _refreshUploadedAssetPurposes(ctx, { turn, producedFilenames = [], isInterrupted = false }) {
    if (!ctx || !Array.isArray(ctx.assets) || ctx.assets.length === 0) return;
    const turnHadInterruptedArtifact = producedFilenames.some((fn) => {
      const art = ctx.artifacts && ctx.artifacts[String(fn).toLowerCase()];
      return art && art.status === 'interrupted';
    });
    const hasGeneratedSince = (sinceRev) =>
      producedFilenames.length > 0 ||
      ctx.assets.some((ga) => ga && ga.kind === 'generated' && (ga.revision || 0) >= sinceRev);

    for (const asset of ctx.assets) {
      if (!asset || asset.kind !== 'uploaded' || asset.purposeStatus !== 'active') continue;
      const triggerRev = asset.sourceTurnRevision || asset.revision || 0;
      if (triggerRev > turn.revision) continue;

      if (isInterrupted || turnHadInterruptedArtifact) {
        asset.purposeStatus = 'active';
        asset.purposeReason = 'Turn interrupted before finishing — keep file for continuation';
        continue;
      }

      if (asset.intentCategory === 'persistent_reference') {
        asset.purposeStatus = 'active';
        asset.purposeReason = 'Persistent reference for ongoing work';
        continue;
      }

      if (asset.intentCategory === 'one_off_inspect') {
        asset.purposeStatus = 'served';
        asset.servedAtRevision = turn.revision;
        asset.purposeReason = 'Inspected and answered in completed turn';
        continue;
      }

      const producedOutput = hasGeneratedSince(triggerRev);
      if (asset.intentCategory === 'transform_source') {
        if (producedOutput) {
          asset.purposeStatus = 'served';
          asset.servedAtRevision = turn.revision;
          asset.producedArtifactKeys = producedFilenames.slice(0, 8);
          asset.purposeReason = producedFilenames.length > 0
            ? `Converted/applied to ${producedFilenames.slice(0, 3).join(', ')}`
            : 'Applied to generated output';
        }
        continue;
      }

      // General upload: once a non-interrupted turn completes cleanly after it, mark served
      asset.purposeStatus = 'served';
      asset.servedAtRevision = turn.revision;
      asset.producedArtifactKeys = producedFilenames.slice(0, 8);
      asset.purposeReason = producedFilenames.length > 0
        ? `Processed into ${producedFilenames.slice(0, 3).join(', ')}`
        : 'Processed in completed turn';
    }
  }

  /**
   * Record a user prompt turn (and begin tracking in-flight turn expectation for this view).
   */
  recordUserTurn({ providerId, accountId, text, now = Date.now() }) {
    const clean = String(text || '').trim();
    if (!clean) return null;

    // Strip our own injected Shared Workspace Context header if echoed back by DOM scraper!
    const strippedHandoff = this.stripInjectedHandoffEnvelope(clean);
    if (!strippedHandoff) return null;

    const ctx = this.getActiveContext();
    const lastTurn = ctx.turns[ctx.turns.length - 1];
    if (lastTurn && lastTurn.role === 'user' && lastTurn.rawText === strippedHandoff && now - lastTurn.timestamp < 6000) {
      return lastTurn;
    }

    ctx.revision += 1;
    const viewKey = `${providerId}::${accountId}`;

    // Auto-populate objective on very first user prompt if unset
    if (!ctx.objective && ctx.turns.length === 0) {
      ctx.objective = strippedHandoff.split(/\r?\n/)[0].slice(0, 220);
    }

    // Extract durable constraints
    const newConstraints = extractConstraintsFromPrompt(strippedHandoff);
    for (const c of newConstraints) {
      if (!ctx.autoConstraints.includes(c)) {
        ctx.autoConstraints.push(c);
      }
    }
    if (ctx.autoConstraints.length > 16) {
      ctx.autoConstraints = ctx.autoConstraints.slice(-16);
    }

    const { blocks, strippedText } = extractCodeBlocksFromMarkdown(strippedHandoff);
    const artifactIds = [];
    const artifactFilenames = [];
    for (const blk of blocks) {
      const art = this.upsertArtifactOnContext(ctx, {
        ...blk,
        providerId,
        accountId,
        now
      });
      if (art) {
        artifactIds.push(art.id);
        artifactFilenames.push(art.filename);
      }
    }

    const turn = {
      id: makeId('turn'),
      revision: ctx.revision,
      role: 'user',
      providerId,
      accountId,
      rawText: strippedHandoff,
      rawLength: strippedHandoff.length,
      text: strippedText || strippedHandoff,
      rawSummary: summarizeTurnOneLine('user', strippedText || strippedHandoff, { artifactFilenames }),
      status: 'complete',
      artifactIds,
      toolCallIds: [],
      timestamp: now
    };

    ctx.turns.push(turn);
    if (ctx.turns.length > 80) ctx.turns = ctx.turns.slice(-80);
    this._bindUploadedAssetsToUserTurn(ctx, turn, {
      providerId,
      accountId,
      promptText: strippedHandoff,
      now
    });
    ctx.syncedViews[viewKey] = ctx.revision;
    ctx.updatedAt = now;

    // Initialize in-flight expectation so if HTTP 429 immediately blocks the reply, the prompt is marked interrupted!
    this.inFlightByView.set(viewKey, {
      contextId: ctx.id,
      providerId,
      accountId,
      userPrompt: strippedHandoff,
      partialText: '',
      toolCalls: [],
      artifacts: [],
      startedAt: now,
      updatedAt: now
    });

    this.save();
    return turn;
  }

  /**
   * Update live streaming progress from SSE or DOM mutations before the response finishes.
   * Ensures mid-stream Python scripts, tool calls, and HTML artifacts survive sudden rate-limit cutoffs!
   */
  updateInFlightStream({ providerId, accountId, partialText = '', toolCalls = [], artifacts = [], now = Date.now() }) {
    const viewKey = `${providerId}::${accountId}`;
    const ctx = this.getActiveContext();
    const prev = this.inFlightByView.get(viewKey) || {
      contextId: ctx.id,
      providerId,
      accountId,
      userPrompt: ctx.turns.slice().reverse().find((t) => t.role === 'user')?.rawText || '',
      partialText: '',
      toolCalls: [],
      artifacts: [],
      startedAt: now
    };

    this.inFlightByView.set(viewKey, {
      ...prev,
      partialText: partialText || prev.partialText,
      toolCalls: Array.isArray(toolCalls) && toolCalls.length > 0 ? toolCalls : prev.toolCalls,
      artifacts: Array.isArray(artifacts) && artifacts.length > 0 ? artifacts : prev.artifacts,
      updatedAt: now
    });
  }

  /**
   * Commit a completed (or explicitly interrupted) assistant turn along with any tool calls & artifacts.
   */
  recordAssistantTurn({
    providerId,
    accountId,
    text = '',
    toolCalls = [],
    artifacts = [],
    status = 'complete',
    interruptReason = null,
    now = Date.now()
  }) {
    const viewKey = `${providerId}::${accountId}`;
    const inFlight = this.inFlightByView.get(viewKey);
    const ctx = (inFlight && inFlight.contextId === 'ephemeral_active')
      ? this.state.ephemeralSession
      : ((inFlight && this.getProjectById(inFlight.contextId)) || this.getActiveContext());
    return this._recordAssistantTurnOnContext(ctx, {
      providerId,
      accountId,
      text,
      toolCalls,
      artifacts,
      status,
      interruptReason,
      now
    });
  }

  _recordAssistantTurnOnContext(ctx, {
    providerId,
    accountId,
    text = '',
    toolCalls = [],
    artifacts = [],
    status = 'complete',
    interruptReason = null,
    now = Date.now()
  }) {
    const viewKey = `${providerId}::${accountId}`;
    const inFlight = this.inFlightByView.get(viewKey);
    const mergedText = String(text || inFlight?.partialText || '').trim();
    const mergedToolCalls = (Array.isArray(toolCalls) && toolCalls.length > 0)
      ? toolCalls
      : (inFlight?.toolCalls || []);
    const mergedArtifacts = (Array.isArray(artifacts) && artifacts.length > 0)
      ? artifacts
      : (inFlight?.artifacts || []);

    if (!mergedText && mergedToolCalls.length === 0 && mergedArtifacts.length === 0 && status !== 'interrupted') {
      return null;
    }

    const lastTurn = ctx.turns[ctx.turns.length - 1];
    if (
      status === 'complete' &&
      lastTurn &&
      lastTurn.role === 'assistant' &&
      lastTurn.rawText === mergedText &&
      mergedToolCalls.length === 0 &&
      now - lastTurn.timestamp < 6000
    ) {
      this.inFlightByView.delete(viewKey);
      return lastTurn;
    }

    ctx.revision += 1;
    const isInterrupted = status === 'interrupted';

    const { blocks, strippedText } = extractCodeBlocksFromMarkdown(mergedText, { isInterrupted });
    const artifactIds = [];
    const artifactFilenames = [];

    for (const blk of blocks) {
      const art = this.upsertArtifactOnContext(ctx, {
        ...blk,
        status: isInterrupted ? blk.status : 'complete',
        providerId,
        accountId,
        now
      });
      if (art) {
        artifactIds.push(art.id);
        artifactFilenames.push(art.filename);
      }
    }

    for (const explicitArt of mergedArtifacts) {
      const art = this.upsertArtifactOnContext(ctx, {
        language: explicitArt.language || '',
        title: explicitArt.title || '',
        filename: explicitArt.filename || '',
        code: explicitArt.content || explicitArt.code || '',
        status: explicitArt.status || status,
        providerId,
        accountId,
        now
      });
      if (art && !artifactIds.includes(art.id)) {
        artifactIds.push(art.id);
        artifactFilenames.push(art.filename);
      }
    }

    const recordedToolCalls = [];
    for (const tc of mergedToolCalls) {
      const rec = this.recordToolCallOnContext(ctx, {
        ...tc,
        status: tc.status || status,
        interruptReason: isInterrupted ? (interruptReason || 'Rate limit cutoff') : null,
        providerId,
        accountId,
        now
      });
      if (rec) recordedToolCalls.push(rec);
    }

    const turn = {
      id: makeId('turn'),
      revision: ctx.revision,
      role: 'assistant',
      providerId,
      accountId,
      rawText: mergedText,
      rawLength: mergedText.length,
      text: strippedText || mergedText,
      rawSummary: summarizeTurnOneLine('assistant', strippedText || mergedText, {
        artifactFilenames,
        toolNames: recordedToolCalls.map((t) => t.toolName),
        status
      }),
      status,
      interruptReason: isInterrupted ? (interruptReason || 'Rate limit reached') : null,
      artifactIds,
      toolCallIds: recordedToolCalls.map((t) => t.id),
      timestamp: now
    };

    // If a duplicate interrupted signal (e.g. SSE cutoff + DOM rate-limit banner) fires right after,
    // merge into the existing interrupted turn rather than pushing a duplicate turn entry.
    if (
      isInterrupted &&
      lastTurn &&
      lastTurn.role === 'assistant' &&
      lastTurn.status === 'interrupted' &&
      lastTurn.providerId === providerId &&
      lastTurn.accountId === accountId &&
      now - lastTurn.timestamp < 10_000
    ) {
      if ((mergedText || '').length >= (lastTurn.rawText || '').length) {
        lastTurn.rawText = mergedText;
        lastTurn.rawLength = mergedText.length;
        lastTurn.text = strippedText || mergedText;
      }
      lastTurn.artifactIds = [...new Set([...(lastTurn.artifactIds || []), ...artifactIds])];
      lastTurn.toolCallIds = [...new Set([...(lastTurn.toolCallIds || []), ...recordedToolCalls.map((t) => t.id)])];
      lastTurn.revision = ctx.revision;
      lastTurn.interruptReason = interruptReason || lastTurn.interruptReason;
      lastTurn.rawSummary = summarizeTurnOneLine('assistant', lastTurn.text, {
        artifactFilenames,
        toolNames: recordedToolCalls.map((t) => t.toolName),
        status: 'interrupted'
      });
    } else {
      ctx.turns.push(turn);
      if (ctx.turns.length > 80) ctx.turns = ctx.turns.slice(-80);
    }

    const activeTurn = ctx.turns[ctx.turns.length - 1];
    this._refreshUploadedAssetPurposes(ctx, {
      turn: activeTurn,
      producedFilenames: artifactFilenames,
      isInterrupted
    });

    if (isInterrupted) {
      const fallbackPrompt = 'Continue and finish the interrupted task from the exact point it stopped.';
      const rawInFlightPrompt = inFlight?.userPrompt || '';
      const triggeringUserPrompt =
        (rawInFlightPrompt && rawInFlightPrompt !== fallbackPrompt ? rawInFlightPrompt : '') ||
        ctx.lastInterruptedTurn?.userPrompt ||
        ctx.turns.slice(0, -1).reverse().find((t) => t.role === 'user' && t.rawText !== fallbackPrompt)?.rawText ||
        rawInFlightPrompt ||
        '';
      ctx.lastInterruptedTurn = {
        turnId: activeTurn.id,
        revision: ctx.revision,
        providerId,
        accountId,
        reason: interruptReason || ctx.lastInterruptedTurn?.reason || 'Rate limit reached mid-response',
        userPrompt: triggeringUserPrompt,
        partialText: activeTurn.text || strippedText || mergedText,
        partialToolCalls: recordedToolCalls.length > 0 ? recordedToolCalls : (ctx.lastInterruptedTurn?.partialToolCalls || []),
        timestamp: now
      };
      this.liveSubmittedHandoffs.delete(ctx.id);
    } else {
      // Completed turn clears stale interrupted & pending handoff state
      ctx.lastInterruptedTurn = null;
      ctx.pendingHandoff = null;
      this.liveSubmittedHandoffs.delete(ctx.id);
      ctx.syncedViews[viewKey] = ctx.revision;
    }

    this.inFlightByView.delete(viewKey);
    ctx.updatedAt = now;
    this.save();
    return turn;
  }

  /**
   * Track a pending rate-limit handoff on a Project so closing the app mid-handoff
   * lets the user resume where they left off upon reopen. (Projects only.)
   */
  beginPendingHandoff({
    sourceProviderId = null,
    sourceAccountId = null,
    targetProviderId = null,
    targetAccountId = null,
    reason = '',
    contextId = null,
    now = Date.now()
  } = {}) {
    const ctx = contextId ? this.getProjectById(contextId) : this.getActiveContext();
    if (!ctx || ctx.type !== 'project') return null;

    const prev = ctx.pendingHandoff || null;
    ctx.pendingHandoff = {
      id: prev?.id || makeId('handoff'),
      status: 'pending',
      sourceProviderId: sourceProviderId || prev?.sourceProviderId || ctx.lastInterruptedTurn?.providerId || null,
      sourceAccountId: sourceAccountId || prev?.sourceAccountId || ctx.lastInterruptedTurn?.accountId || null,
      targetProviderId: targetProviderId || prev?.targetProviderId || null,
      targetAccountId: targetAccountId || prev?.targetAccountId || null,
      reason: reason || prev?.reason || ctx.lastInterruptedTurn?.reason || 'Rate limit reached',
      interruptedByAppClose: false,
      createdAt: prev?.createdAt || now,
      updatedAt: now,
      submittedAt: null
    };
    this.liveSubmittedHandoffs.delete(ctx.id);
    ctx.updatedAt = now;
    this.save();
    return ctx.pendingHandoff;
  }

  /**
   * Record that a handoff prompt was injected & submitted on a target view.
   * For Projects, keeps `lastInterruptedTurn` and `pendingHandoff` on disk until the
   * target AI actually completes its reply (using in-memory liveSubmittedHandoffs to hide
   * the banner during active generation) so closing the app mid-reply still preserves recovery.
   */
  markHandoffSubmitted({ providerId, accountId, contextId = null, now = Date.now() } = {}) {
    const ctx = contextId
      ? (contextId === 'ephemeral_active' ? this.state.ephemeralSession : this.getProjectById(contextId))
      : this.getActiveContext();
    if (!ctx || !providerId || !accountId) return;

    const key = `${providerId}::${accountId}`;
    ctx.syncedViews[key] = ctx.revision;

    if (ctx.type !== 'project') {
      ctx.lastInterruptedTurn = null;
      this.save();
      return;
    }

    const prev = ctx.pendingHandoff || null;
    ctx.pendingHandoff = {
      id: prev?.id || makeId('handoff'),
      status: 'submitted',
      sourceProviderId: prev?.sourceProviderId || ctx.lastInterruptedTurn?.providerId || null,
      sourceAccountId: prev?.sourceAccountId || ctx.lastInterruptedTurn?.accountId || null,
      targetProviderId: providerId,
      targetAccountId: accountId,
      reason: prev?.reason || ctx.lastInterruptedTurn?.reason || 'Rate limit reached',
      interruptedByAppClose: false,
      createdAt: prev?.createdAt || now,
      updatedAt: now,
      submittedAt: now
    };
    this.liveSubmittedHandoffs.set(ctx.id, {
      targetProviderId: providerId,
      targetAccountId: accountId,
      submittedAt: now
    });
    ctx.updatedAt = now;
    this.save();
  }

  /**
   * Flush any in-flight Project handoffs or streaming replies when the app is closing.
   * Only applies to Projects; ephemeral sessions are never persisted for reopen recovery.
   */
  flushPendingHandoffsOnClose(now = Date.now()) {
    let dirty = false;

    for (const [viewKey, inFlight] of [...this.inFlightByView.entries()]) {
      const ctx = inFlight && inFlight.contextId ? this.getProjectById(inFlight.contextId) : null;
      const hasStreamOutput = Boolean(
        inFlight && (
          String(inFlight.partialText || '').trim() ||
          (Array.isArray(inFlight.toolCalls) && inFlight.toolCalls.length > 0) ||
          (Array.isArray(inFlight.artifacts) && inFlight.artifacts.length > 0)
        )
      );
      if (!ctx || (!ctx.pendingHandoff && !ctx.lastInterruptedTurn && !hasStreamOutput)) {
        this.inFlightByView.delete(viewKey);
        continue;
      }

      if (hasStreamOutput) {
        this._recordAssistantTurnOnContext(ctx, {
          providerId: inFlight.providerId,
          accountId: inFlight.accountId,
          text: inFlight.partialText,
          toolCalls: inFlight.toolCalls,
          artifacts: inFlight.artifacts,
          status: 'interrupted',
          interruptReason: ctx.pendingHandoff?.reason || ctx.lastInterruptedTurn?.reason || 'Handoff interrupted when app closed',
          now
        });
      } else {
        this.inFlightByView.delete(viewKey);
      }
      dirty = true;
    }

    for (const proj of this.state.projects) {
      this.liveSubmittedHandoffs.delete(proj.id);
      if (proj.pendingHandoff) {
        if (proj.pendingHandoff.status === 'submitted') {
          proj.pendingHandoff.status = 'pending';
          proj.pendingHandoff.submittedAt = null;
          if (proj.pendingHandoff.targetProviderId && proj.pendingHandoff.targetAccountId) {
            delete proj.syncedViews[`${proj.pendingHandoff.targetProviderId}::${proj.pendingHandoff.targetAccountId}`];
          }
        }
        proj.pendingHandoff.interruptedByAppClose = true;
        proj.pendingHandoff.updatedAt = now;
        dirty = true;
      }
    }

    if (dirty) {
      this.save();
    }
  }

  /**
   * Called automatically when HTTP 429, SSE rate_limit_error, DOM limit banner, or Alt+L occurs!
   * Persists any in-flight partial stream / Python script / tool call or unanswered user prompt.
   */
  markInFlightInterrupted({
    providerId,
    accountId,
    reason = 'Rate limit hit mid-generation',
    pendingUserPrompt = '',
    now = Date.now()
  }) {
    const viewKey = `${providerId}::${accountId}`;
    const cleanPendingPrompt = this.stripInjectedHandoffEnvelope(String(pendingUserPrompt || '').trim());
    if (cleanPendingPrompt) {
      const ctxBefore = this.getActiveContext();
      const recentUserTurn = ctxBefore.turns.slice().reverse().find((t) => t.role === 'user');
      const alreadyRecorded =
        recentUserTurn &&
        recentUserTurn.rawText === cleanPendingPrompt &&
        now - recentUserTurn.timestamp < 120_000;
      if (!alreadyRecorded && !this.inFlightByView.has(viewKey)) {
        this.recordUserTurn({ providerId, accountId, text: cleanPendingPrompt, now });
      }
    }

    const inFlight = this.inFlightByView.get(viewKey);
    const ctx = this.getActiveContext();
    this.liveSubmittedHandoffs.delete(ctx.id);

    if (inFlight) {
      const fallbackPrompt = 'Continue and finish the interrupted task from the exact point it stopped.';
      const hasStreamOutput = Boolean(
        String(inFlight.partialText || '').trim() ||
        (Array.isArray(inFlight.toolCalls) && inFlight.toolCalls.length > 0) ||
        (Array.isArray(inFlight.artifacts) && inFlight.artifacts.length > 0)
      );
      if (
        !hasStreamOutput &&
        inFlight.userPrompt === fallbackPrompt &&
        ctx.type === 'project' &&
        ctx.lastInterruptedTurn
      ) {
        this.inFlightByView.delete(viewKey);
        ctx.lastInterruptedTurn.reason = reason || ctx.lastInterruptedTurn.reason;
        this.beginPendingHandoff({
          sourceProviderId: providerId,
          sourceAccountId: accountId,
          reason,
          contextId: ctx.id,
          now
        });
        return ctx.turns[ctx.turns.length - 1] || null;
      }

      const turn = this.recordAssistantTurn({
        providerId,
        accountId,
        text: inFlight.partialText,
        toolCalls: inFlight.toolCalls,
        artifacts: inFlight.artifacts,
        status: 'interrupted',
        interruptReason: reason,
        now
      });
      if (ctx.type === 'project') {
        this.beginPendingHandoff({
          sourceProviderId: providerId,
          sourceAccountId: accountId,
          reason,
          contextId: ctx.id,
          now
        });
      }
      return turn;
    }

    // Even if stream hadn't emitted bytes before 429 rejected it, check if the latest turn was an unanswered user prompt!
    const lastTurn = ctx.turns[ctx.turns.length - 1];
    if (lastTurn && ctx.lastInterruptedTurn && ctx.lastInterruptedTurn.turnId === lastTurn.id) {
      if (reason && ctx.lastInterruptedTurn.reason !== reason) {
        ctx.lastInterruptedTurn.reason = reason;
        this.save();
      }
      if (ctx.type === 'project' && !ctx.pendingHandoff) {
        this.beginPendingHandoff({
          sourceProviderId: providerId,
          sourceAccountId: accountId,
          reason,
          contextId: ctx.id,
          now
        });
      }
      return lastTurn;
    }

    if (lastTurn && lastTurn.role === 'user' && now - lastTurn.timestamp < 3600_000) {
      ctx.revision += 1;
      ctx.lastInterruptedTurn = {
        turnId: lastTurn.id,
        revision: ctx.revision,
        providerId,
        accountId,
        reason,
        userPrompt: lastTurn.rawText || lastTurn.text,
        partialText: '',
        partialToolCalls: [],
        timestamp: now
      };
      ctx.updatedAt = now;
      this.save();
      if (ctx.type === 'project') {
        this.beginPendingHandoff({
          sourceProviderId: providerId,
          sourceAccountId: accountId,
          reason,
          contextId: ctx.id,
          now
        });
      }
      return lastTurn;
    }

    // If DOM settle timer or truncated SSE already flushed an incomplete assistant turn right before the limit banner appeared
    if (
      lastTurn &&
      lastTurn.role === 'assistant' &&
      lastTurn.providerId === providerId &&
      lastTurn.accountId === accountId &&
      (lastTurn.status === 'interrupted' || looksIncompleteAssistantText(lastTurn.rawText || lastTurn.text))
    ) {
      const triggeringUserPrompt =
        ctx.turns.slice(0, -1).reverse().find((t) => t.role === 'user')?.rawText || '';
      const relatedTools = (ctx.toolCalls || []).filter((tc) => (lastTurn.toolCallIds || []).includes(tc.id));

      // Mark any unclosed partial artifacts from that flushed turn as interrupted & persist partial files!
      const reparsed = extractCodeBlocksFromMarkdown(lastTurn.rawText || lastTurn.text || '', { isInterrupted: true });
      const unclosedKeys = new Set(reparsed.blocks.filter((b) => b.unclosed).map((b) => b.key));
      for (const art of Object.values(ctx.artifacts || {})) {
        if (!art) continue;
        const belongsToTurn = (lastTurn.artifactIds || []).includes(art.id);
        if ((belongsToTurn && unclosedKeys.has(art.key)) || (unclosedKeys.size === 0 && belongsToTurn && art.id === (lastTurn.artifactIds || []).slice(-1)[0])) {
          art.status = 'interrupted';
          art.isPartial = true;
          art.continuationLine = art.lineCount;
          art.partialTail = String(art.content || '').split(/\r?\n/).slice(-8).join('\n').slice(-600);
          art.interruptedAt = now;
          art.partialDiskFile = this._persistPartialFileForArtifact(ctx, art);
        }
      }
      this._refreshUploadedAssetPurposes(ctx, {
        turn: lastTurn,
        producedFilenames: [],
        isInterrupted: true
      });

      ctx.revision += 1;
      ctx.lastInterruptedTurn = {
        turnId: lastTurn.id,
        revision: ctx.revision,
        providerId,
        accountId,
        reason,
        userPrompt: triggeringUserPrompt,
        partialText: lastTurn.text || lastTurn.rawText || '',
        partialToolCalls: relatedTools,
        timestamp: now
      };
      ctx.updatedAt = now;
      this.save();
      if (ctx.type === 'project') {
        this.beginPendingHandoff({
          sourceProviderId: providerId,
          sourceAccountId: accountId,
          reason,
          contextId: ctx.id,
          now
        });
      }
      return lastTurn;
    }

    return null;
  }

  clearInterruptedBanner() {
    const ctx = this.getActiveContext();
    if (!ctx) return;
    this.liveSubmittedHandoffs.delete(ctx.id);
    if (ctx.lastInterruptedTurn || ctx.pendingHandoff) {
      ctx.lastInterruptedTurn = null;
      ctx.pendingHandoff = null;
      this.save();
    }
  }

  stripInjectedHandoffEnvelope(rawPrompt = '') {
    const marker = '\n\n---\nContinue seamlessly from the context above and respond directly to my next message:\n\n';
    const idx = rawPrompt.indexOf(marker);
    if (idx !== -1 && (rawPrompt.startsWith('[') || rawPrompt.includes('\n\n---\n['))) {
      return rawPrompt.slice(idx + marker.length).trim();
    }
    return rawPrompt.trim();
  }

  compileHandoffForView({ providerId, accountId, userPrompt = '', resumeInterrupted = false }) {
    const ctx = this.getActiveContext();
    const compiled = compileSmartHandoff(ctx, {
      userPrompt,
      targetProvider: providerId,
      targetAccountId: accountId,
      resumeInterrupted
    });

    // Hydrate binary/disk file attachments or partial disk mirrors if needed
    if (compiled.attachments && compiled.attachments.length > 0) {
      compiled.attachments = compiled.attachments.map((att) => {
        if (att.diskFile && !att.base64Data) {
          try {
            const fullPath = path.join(this.assetsDir, att.diskFile);
            if (fs.existsSync(fullPath)) {
              const rawBuf = fs.readFileSync(fullPath);
              att.base64Data = rawBuf.toString('base64');
              const isTextFile =
                /^(?:text\/|application\/(?:json|javascript|xml|sql|x-sh|x-python))/i.test(att.mimeType || '') ||
                /\.(?:txt|md|html|css|js|ts|jsx|tsx|py|json|csv|sql|yml|yaml|sh|xml|svg)$/i.test(att.filename || '');
              if (isTextFile && (!att.content || att.content.length <= 16_000)) {
                att.content = rawBuf.toString('utf8');
              }
            }
          } catch (_) {}
        } else if (att.partialDiskFile && !att.content) {
          try {
            const partialPath = path.join(this.partialsDir, att.partialDiskFile);
            if (fs.existsSync(partialPath)) {
              att.content = fs.readFileSync(partialPath, 'utf8');
            }
          } catch (_) {}
        }
        return att;
      });
    }

    return compiled;
  }

  _summarizeContextForSnapshot(ctx) {
    const artifactsList = Object.values(ctx.artifacts || {})
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((a) => ({
        id: a.id,
        key: a.key,
        title: a.title,
        filename: a.filename,
        language: a.language,
        lineCount: a.lineCount,
        byteLength: a.byteLength,
        version: a.version,
        revision: a.revision,
        status: a.status,
        origin: a.origin || 'generated',
        isPartial: Boolean(a.isPartial || a.status === 'interrupted'),
        continuationLine: a.continuationLine || null,
        symbols: (a.symbols || []).slice(0, 8),
        preview: (a.content || '').slice(0, 600),
        content: a.content,
        providerId: a.providerId,
        accountId: a.accountId,
        updatedAt: a.updatedAt
      }));

    const toolCallsList = (ctx.toolCalls || []).slice(-25).reverse();
    const assetsList = (ctx.assets || []).slice(-25).reverse().map((a) => ({
      id: a.id,
      filename: a.filename,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
      kind: a.kind,
      intent: a.intent || '',
      intentCategory: a.intentCategory || 'general',
      purposeStatus: a.purposeStatus || 'active',
      purposeReason: a.purposeReason || '',
      textPreview: (a.textPreview || '').slice(0, 300),
      providerId: a.providerId,
      createdAt: a.createdAt
    }));

    return {
      id: ctx.id,
      type: ctx.type,
      name: ctx.name,
      objective: ctx.objective,
      color: ctx.color,
      revision: ctx.revision,
      createdAt: ctx.createdAt,
      updatedAt: ctx.updatedAt,
      pinnedConstraints: ctx.pinnedConstraints || [],
      autoConstraints: ctx.autoConstraints || [],
      turnCount: ctx.turns.length,
      artifactCount: artifactsList.length,
      toolCallCount: (ctx.toolCalls || []).length,
      assetCount: (ctx.assets || []).length,
      recentTurns: ctx.turns.slice(-15).reverse(),
      artifacts: artifactsList,
      toolCalls: toolCallsList,
      assets: assetsList,
      lastInterruptedTurn: this.liveSubmittedHandoffs.has(ctx.id) ? null : (ctx.lastInterruptedTurn || null),
      pendingHandoff: this.liveSubmittedHandoffs.has(ctx.id) ? null : (ctx.pendingHandoff || null),
      handoffAwaitingReply: this.liveSubmittedHandoffs.has(ctx.id),
      syncedViews: { ...(ctx.syncedViews || {}) }
    };
  }

  getSnapshot() {
    const active = this.getActiveContext();
    return {
      activeMode: this.state.activeMode,
      activeProjectId: this.state.activeProjectId,
      activeContext: this._summarizeContextForSnapshot(active),
      unsavedEphemeral: this.getUnsavedEphemeralSummary(),
      projects: this.state.projects.map((p) => ({
        id: p.id,
        name: p.name,
        objective: p.objective,
        color: p.color,
        revision: p.revision,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
        turnCount: p.turns.length,
        artifactCount: Object.keys(p.artifacts || {}).length,
        toolCallCount: (p.toolCalls || []).length,
        assetCount: (p.assets || []).length,
        hasInterruptedTurn: Boolean(p.lastInterruptedTurn),
        hasPendingHandoff: Boolean(p.pendingHandoff)
      }))
    };
  }
}


module.exports = {
  PROJECT_COLORS,
  ContextEngine,
  classifyUploadedAssetIntent,
  compileSmartHandoff,
  extractCodeBlocksFromMarkdown,
  extractConstraintsFromPrompt,
  extractPartialToolJsonFields,
  inferCanonicalArtifactMeta,
  isFileInputAcceptCompatible,
  stripConversationalFluff
};
