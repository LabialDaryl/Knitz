// @ts-check
'use strict';

const { extractCodeBlocksFromMarkdown } = require('../context-engine');

// Automatic picks only use the AIs the agent is tested with. DeepSeek, Qwen and Grok (beta) are
// used when the user names them, e.g. "let deepseek do the coding".
const PROVIDER_ORDER_CODING = ['claude', 'gpt', 'gemini'];
const ALL_PROVIDER_IDS = ['claude', 'gpt', 'gemini', 'deepseek', 'qwen', 'grok'];
const PROVIDER_NAME_PATTERN = 'claude|chatgpt|gpt|gemini|deepseek|qwen|grok';
const PROVIDER_ORDER_IMAGE = ['gemini', 'gpt'];

/**
 * Parse natural-language routing hints from a user mission prompt, e.g.:
 * "create a landing page, use gemini for image creation or chatgpt and let claude do the coding"
 */
function parseProviderPreferencesFromPrompt(prompt = '') {
  const text = String(prompt || '').toLowerCase();
  const codingPrefs = [];
  const imagePrefs = [];

  const pushUnique = (arr, id) => {
    if (id && !arr.includes(id)) arr.push(id);
  };

  const mapToken = (tok) => {
    if (!tok) return null;
    if (tok.includes('claude')) return 'claude';
    if (tok.includes('chatgpt') || tok.includes('gpt')) return 'gpt';
    if (tok.includes('gemini')) return 'gemini';
    if (tok.includes('deepseek')) return 'deepseek';
    if (tok.includes('qwen')) return 'qwen';
    if (tok.includes('grok')) return 'grok';
    return null;
  };

  const imgKeywordRe = /\b(?:image|images|img|photo|photos|picture|pictures|visual|visuals|illustration|illustrations|banner|hero\s+image|artwork|icon|icons|logo|logos|graphic|graphics)\b/i;
  const codeKeywordRe = /\b(?:code|coding|build|implement|write|develop|program|html|css|js|javascript|typescript|react|frontend|backend|app|site|website|landing\s+page)\b/i;
  const providerTokenRe = new RegExp(`\\b(${PROVIDER_NAME_PATTERN})\\b`, 'gi');

  const extractProvidersInOrder = (segment) => {
    const out = [];
    let match;
    providerTokenRe.lastIndex = 0;
    while ((match = providerTokenRe.exec(segment)) !== null) {
      pushUnique(out, mapToken(match[1]));
    }
    return out;
  };

  // Split into clauses so a provider mentioned in one clause never bleeds across "and"/"," into the next clause.
  const clauses = text
    .split(/[\n.!?;,]+|\b(?:and|then|while|but)\b/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const genericMentions = [];

  for (const clause of clauses) {
    const providers = extractProvidersInOrder(clause);
    if (providers.length === 0) continue;

    const hasImg = imgKeywordRe.test(clause);
    const hasCode = codeKeywordRe.test(clause);

    if (hasImg && !hasCode) {
      for (const p of providers) pushUnique(imagePrefs, p);
      continue;
    }

    if (hasCode && !hasImg) {
      for (const p of providers) pushUnique(codingPrefs, p);
      continue;
    }

    if (hasImg && hasCode) {
      // Both roles appear in the same clause (e.g. "use gemini for images claude for coding"):
      // bind each provider locally without crossing another provider name.
      const nonProv = `(?:(?!\\b(?:${PROVIDER_NAME_PATTERN})\\b)[^.!?;,\\n]){0,35}`;
      const localImgFwd = new RegExp(`\\b(gemini|chatgpt|gpt)(?:\\s+(?:or|\\/)\\s*(gemini|chatgpt|gpt))?${nonProv}\\b(?:image|images|img|photo|photos|picture|visual|visuals|illustration|banner|artwork|icon|logo)\\b`, 'gi');
      const localImgRev = new RegExp(`\\b(?:image|images|photo|visual|illustration|artwork|banner|logo)${nonProv}\\b(?:with|using|via|from|in|by)\\s+(gemini|chatgpt|gpt)(?:\\s+(?:or|\\/)\\s*(gemini|chatgpt|gpt))?`, 'gi');
      const localCodeFwd = new RegExp(`\\b(${PROVIDER_NAME_PATTERN})(?:\\s+(?:or|\\/)\\s*(${PROVIDER_NAME_PATTERN}))?${nonProv}\\b(?:code|coding|build|implement|write|develop|program|html|css|js|frontend|backend)\\b`, 'gi');
      const localCodeRev = new RegExp(`\\b(?:coding|code|implement|build|write)${nonProv}\\b(?:with|using|by|in)\\s+(${PROVIDER_NAME_PATTERN})(?:\\s+(?:or|\\/)\\s*(${PROVIDER_NAME_PATTERN}))?`, 'gi');

      let m;
      while ((m = localImgFwd.exec(clause)) !== null) {
        pushUnique(imagePrefs, mapToken(m[1]));
        pushUnique(imagePrefs, mapToken(m[2]));
      }
      while ((m = localImgRev.exec(clause)) !== null) {
        pushUnique(imagePrefs, mapToken(m[1]));
        pushUnique(imagePrefs, mapToken(m[2]));
      }
      while ((m = localCodeFwd.exec(clause)) !== null) {
        pushUnique(codingPrefs, mapToken(m[1]));
        pushUnique(codingPrefs, mapToken(m[2]));
      }
      while ((m = localCodeRev.exec(clause)) !== null) {
        pushUnique(codingPrefs, mapToken(m[1]));
        pushUnique(codingPrefs, mapToken(m[2]));
      }
      continue;
    }

    for (const p of providers) pushUnique(genericMentions, p);
  }

  if (codingPrefs.length === 0 && genericMentions.length > 0) {
    for (const p of genericMentions) pushUnique(codingPrefs, p);
  }

  const explicitCoding = codingPrefs.length > 0 ? codingPrefs[0] : null;

  // Fill defaults behind explicit preferences
  for (const p of PROVIDER_ORDER_IMAGE) pushUnique(imagePrefs, p);
  for (const p of PROVIDER_ORDER_CODING) pushUnique(codingPrefs, p);

  const wantsImage =
    /\b(?:generate|create|make|design)\b[^.!?\n]{0,45}\b(?:image|images|photo|illustration|artwork|banner|hero\s+image|logo)\b/i.test(text) ||
    /\b(?:image\s+creation|image\s+generation|for\s+images?)\b/i.test(text);

  return {
    codingOrder: codingPrefs,
    imageOrder: imagePrefs,
    explicitCoding,
    wantsImage
  };
}

/**
 * Pick the highest-priority provider from `preferredOrder` that currently has at least 1 signed-in ready account.
 */
function selectReadyProvider(roster = {}, preferredOrder = PROVIDER_ORDER_CODING, { activeProvider = null } = {}) {
  const order = [];
  for (const pid of preferredOrder) {
    if (pid && !order.includes(pid)) order.push(pid);
  }
  if (activeProvider && !order.includes(activeProvider)) order.push(activeProvider);
  for (const pid of PROVIDER_ORDER_CODING) {
    if (!order.includes(pid)) order.push(pid);
  }

  const firstChoice = order[0];
  for (const pid of order) {
    const info = roster[pid];
    if (info && info.readyCount > 0) {
      const fellBackFrom = pid !== firstChoice ? firstChoice : null;
      return {
        providerId: pid,
        fellBackFrom,
        reason: fellBackFrom
          ? `${(roster[fellBackFrom] && roster[fellBackFrom].name) || fellBackFrom} has no ready accounts right now — using ${(info.name || pid)} instead.`
          : null
      };
    }
  }

  return {
    providerId: null,
    fellBackFrom: firstChoice || null,
    reason: 'No signed-in ready AI accounts are available in AI Account Hub.'
  };
}

function formatRosterForPrompt(roster = {}) {
  const lines = ['Available teammate AIs in AI Account Hub right now:'];
  for (const pid of ALL_PROVIDER_IDS) {
    const r = roster[pid];
    if (!r) continue;
    const caps = pid === 'claude'
      ? 'coding, refactoring, architecture'
      : PROVIDER_ORDER_CODING.includes(pid)
        ? 'coding, writing, image generation'
        : 'coding, writing (beta: replies may not be read reliably)';
    if (r.readyCount > 0) {
      lines.push(`- ${pid} (${r.name}): READY (${r.readyCount} account${r.readyCount === 1 ? '' : 's'} — ${caps})`);
    } else if (r.restingCount > 0) {
      lines.push(`- ${pid} (${r.name}): RESTING (out of messages — do not rely on it until reset)`);
    } else {
      lines.push(`- ${pid} (${r.name}): NOT SIGNED IN`);
    }
  }
  return lines.join('\n');
}

/**
 * Fallback recovery: if a web AI replies with normal fenced code blocks (e.g. ```html index.html ... ```)
 * instead of wrapping them in ```agent_tool propose_plan, extract write_text_file operations cleanly.
 */
function extractFileOperationsFromReply(replyText = '', domArtifacts = []) {
  const { blocks } = extractCodeBlocksFromMarkdown(String(replyText || ''));
  const byFile = new Map();

  const skipLangs = new Set(['agent_tool', 'bash', 'sh', 'shell', 'powershell', 'ps1', 'cmd', 'console', 'text', 'txt', '']);

  for (const blk of blocks) {
    if (!blk || !blk.code || blk.lineCount < 3) continue;
    if (skipLangs.has(String(blk.language || '').toLowerCase()) && blk.filename.startsWith('snippet.')) continue;
    if (blk.code.includes('"tool_calls"') && blk.code.includes('"arguments"')) continue;
    byFile.set(blk.filename.toLowerCase(), {
      op: 'write_text_file',
      target: blk.filename,
      content: blk.code
    });
  }

  if (byFile.size === 0 && Array.isArray(domArtifacts)) {
    for (const art of domArtifacts) {
      if (!art || !art.content || art.content.length < 40) continue;
      const fname = String(art.filename || '').trim();
      if (!fname) continue;
      byFile.set(fname.toLowerCase(), {
        op: 'write_text_file',
        target: fname,
        content: art.content
      });
    }
  }

  return [...byFile.values()];
}

module.exports = {
  PROVIDER_ORDER_CODING,
  PROVIDER_ORDER_IMAGE,
  parseProviderPreferencesFromPrompt,
  selectReadyProvider,
  formatRosterForPrompt,
  extractFileOperationsFromReply
};
