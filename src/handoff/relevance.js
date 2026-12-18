// @ts-check
'use strict';

// What a prompt or turn is about: relevance tokens, rules the user gave, which files and uploads it refers to.
// Pure: no Node or Electron APIs. Moved verbatim from context-engine.js.

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'have', 'will', 'your',
  'what', 'when', 'where', 'which', 'into', 'make', 'like', 'just', 'also',
  'can', 'you', 'please', 'need', 'want', 'now', 'let', 'use', 'using', 'used',
  'add', 'update', 'fix', 'change', 'create', 'write', 'build', 'keep', 'more',
  'some', 'about', 'there', 'their', 'they', 'them', 'then', 'than', 'only',
  'still', 'here', 'file', 'code', 'project', 'account', 'chat', 'continue'
]);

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

module.exports = {
  STOP_WORDS,
  tokenizeForRelevance,
  extractCodeSymbols,
  stripConversationalFluff,
  summarizeTurnOneLine,
  extractConstraintsFromPrompt,
  classifyUploadedAssetIntent,
  isAssetExplicitlyReferenced,
  findReferencedArtifactKeys
};
