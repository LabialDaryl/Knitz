// @ts-check
'use strict';

// Builds the text pasted into the next AI when you switch accounts or AIs (the "handoff").
// Pure: no Node or Electron APIs. Moved verbatim from context-engine.js.

const {
  tokenizeForRelevance,
  stripConversationalFluff,
  isAssetExplicitlyReferenced,
  findReferencedArtifactKeys
} = require('./relevance');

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
  /** @type {any[]} */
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
  /** @type {any[]} artifacts and uploads, each with its own extra fields */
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

module.exports = {
  compileSmartHandoff
};
