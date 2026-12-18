'use strict';

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const {
  normalizeWorkspacePath,
  summarizeFolder,
  listDirectory,
  getInfo,
  findFiles,
  readTextFile,
  searchText,
  toolError,
  formatBytes
} = require('./workspace-tools');
const { readDocument, guessMimeType } = require('./document-tools');
const { validatePlan } = require('./plan-engine');
const { TOOLS, TOOL_DEFINITIONS } = require('./tool-schemas');
const { formatRosterForPrompt, extractFileOperationsFromReply } = require('./multi-ai-router');
const { buildSafeCommandEnv } = require('./command-safety');
const { compactToolResultForWeb, shouldStopAfterCleanPlan, isBridgeRefusalReply } = require('./token-saver');

const MAX_ATTACH_TOTAL_BYTES = 25 * 1024 * 1024; // 25 MB total upload cap per turn
const MAX_ATTACH_FILES = 8;

const MAX_TOOL_ROUNDS = 10;
const MAX_HISTORY_BYTES = 20_000;
const MAX_CMD_OUTPUT_BYTES = 16_000;

const SYSTEM_PROMPT = [
  'You are the local Multi-AI Coding Agent inside AI Account Hub (similar to Claude Code / Antigravity).',
  'Each user message includes a [Workspace] block with the project root, file list, and live availability of teammate AIs (Claude, ChatGPT, Gemini, and in beta DeepSeek, Qwen and Grok).',
  '',
  'Rules:',
  '- Minimize tool rounds and tokens. Batch read/image calls together when possible.',
  '- Use project-relative paths (e.g. "index.html", "assets/hero.png") strictly inside the project root.',
  '- When images are needed (or when the user asks Gemini/ChatGPT to create images), call generate_image FIRST so the image is saved into the project folder, then reference its saved relative_path in your code.',
  '- Use ask_provider to delegate specialized sub-tasks to another ready AI in the hub when requested or helpful.',
  '- Never edit files directly — propose all file creates/edits/moves/renames/deletes through propose_plan so they are simulated, previewed (or auto-applied safely), and backed up for Undo.',
  '- Use run_command to verify builds/tests when appropriate (the user explicitly approves every command before it runs).',
  '- Never claim a file change or command happened unless the tool returned "applied" / "saved" / exit_code 0.',
  '- If propose_plan returns validation_failed, fix the error and retry; if rejected_by_user, acknowledge and stop.',
  '- Keep final replies concise and direct.'
].join('\n');

function estimateConversationBytes(messages) {
  let bytes = 0;
  for (const m of messages) {
    if (typeof m.content === 'string') bytes += Buffer.byteLength(m.content, 'utf8');
    if (Array.isArray(m.tool_calls)) {
      for (const tc of m.tool_calls) {
        bytes += Buffer.byteLength(tc.function?.name || '', 'utf8');
        bytes += Buffer.byteLength(tc.function?.arguments || '', 'utf8');
      }
    }
  }
  return bytes;
}

function compactHistoryToBudget(messages, protectedFromIndex, maxBytes = MAX_HISTORY_BYTES) {
  if (estimateConversationBytes(messages) <= maxBytes) return 0;

  for (let i = 1; i < protectedFromIndex && i < messages.length; i++) {
    if (messages[i].role === 'tool' && typeof messages[i].content === 'string' && messages[i].content.length > 220) {
      messages[i].content = '{"compacted":true,"note":"earlier tool output omitted to stay within token budget"}';
    }
  }

  if (estimateConversationBytes(messages) <= maxBytes) return 0;

  let removed = 0;
  let prot = protectedFromIndex;
  while (estimateConversationBytes(messages) > maxBytes && prot > 1) {
    let nextTurn = 2;
    while (nextTurn < prot && messages[nextTurn].role !== 'user') {
      nextTurn++;
    }
    const count = nextTurn - 1;
    messages.splice(1, count);
    prot -= count;
    removed += count;
  }
  return removed;
}

function executeShellCommand(command, cwd, { timeoutMs = 30_000, signal = null } = {}) {
  const capTimeout = Math.max(2000, Math.min(120_000, Number(timeoutMs) || 30_000));
  return new Promise((resolve) => {
    const isWin = process.platform === 'win32';
    // Credentials (cloud tokens, API keys) are stripped so an approved command cannot read them
    const { env } = buildSafeCommandEnv(process.env);
    const child = isWin
      ? spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], { cwd, env, windowsHide: true })
      : spawn('/bin/sh', ['-c', command], { cwd, env });

    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    const finish = (exitCode) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve({
        exit_code: exitCode,
        timed_out: timedOut,
        stdout: stdout.trim(),
        stderr: stderr.trim()
      });
    };

    const appendCapped = (cur, chunk) => {
      if (cur.length >= MAX_CMD_OUTPUT_BYTES) return cur;
      const next = cur + chunk.toString('utf8');
      return next.length > MAX_CMD_OUTPUT_BYTES ? `${next.slice(0, MAX_CMD_OUTPUT_BYTES)}\n... [truncated]` : next;
    };

    child.stdout.on('data', (d) => { stdout = appendCapped(stdout, d); });
    child.stderr.on('data', (d) => { stderr = appendCapped(stderr, d); });
    child.on('error', (err) => {
      stderr = appendCapped(stderr, err.message);
      finish(-1);
    });
    child.on('close', (code) => finish(code == null ? -1 : code));

    const killChild = () => {
      try {
        if (isWin && child.pid) {
          spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
        } else {
          child.kill('SIGKILL');
        }
      } catch (_) {}
    };

    const timer = setTimeout(() => {
      timedOut = true;
      killChild();
      finish(-1);
    }, capTimeout);

    const onAbort = () => {
      killChild();
      finish(-1);
    };
    if (signal) {
      if (signal.aborted) onAbort();
      else signal.addEventListener('abort', onAbort, { once: true });
    }
  });
}

class AgentSession {
  constructor({
    client,
    workspaceRoot,
    planExecutor,
    host,
    protectedRoots = null,
    maxToolRounds = MAX_TOOL_ROUNDS,
    maxHistoryBytes = MAX_HISTORY_BYTES,
    autoApplySafeEdits = false,
    tokenSaver = false,
    runCommandImpl = executeShellCommand
  }) {
    this.client = client;
    this.workspaceRoot = workspaceRoot;
    this.planExecutor = planExecutor;
    this.host = host;
    this.protectedRoots = protectedRoots;
    this.maxToolRounds = maxToolRounds;
    this.maxHistoryBytes = maxHistoryBytes;
    this.autoApplySafeEdits = Boolean(autoApplySafeEdits);
    this.tokenSaver = Boolean(tokenSaver);
    this.runCommandImpl = runCommandImpl;
    this.messages = [];
    this._queuedWebAttachments = [];
    this.reset();
  }

  reset() {
    this.messages = [{ role: 'system', content: SYSTEM_PROMPT }];
    this._queuedWebAttachments = [];
  }

  consumeQueuedAttachments() {
    const out = [...this._queuedWebAttachments];
    this._queuedWebAttachments = [];
    return out;
  }

  _buildUserMessage(userText, { workspaceSummary = null, roster = null, fileList = [] } = {}) {
    if (this.client && this.client.isWebViewClient) {
      return userText.trim();
    }
    const lines = ['[Workspace]'];
    lines.push(`Project root: ${this.workspaceRoot}`);
    if (workspaceSummary) {
      lines.push(`Files: ${workspaceSummary.total_files} in ${workspaceSummary.total_dirs} folders (${workspaceSummary.total_size})`);
      if (workspaceSummary.stacks && workspaceSummary.stacks.length > 0) {
        lines.push(`Stack: ${workspaceSummary.stacks.join(', ')}`);
      }
    }
    if (fileList && fileList.length > 0) {
      lines.push(`Existing files: ${fileList.slice(0, 30).join(', ')}`);
    } else {
      lines.push('Existing files: (empty folder)');
    }
    if (roster) {
      lines.push('', formatRosterForPrompt(roster));
    }
    lines.push('[/Workspace]', '', userText.trim());
    return lines.join('\n');
  }

  async send(userInput, { workspaceSummary = null, roster = null, fileList = [], signal = null } = {}) {
    const cleanInput = String(userInput || '').trim();
    if (!cleanInput) throw new Error('Prompt is empty.');

    const composed = this._buildUserMessage(cleanInput, { workspaceSummary, roster, fileList });
    const pendingOutgoing = [
      { kind: 'prompt', description: 'Your message', bytes: Buffer.byteLength(cleanInput, 'utf8') },
      {
        kind: 'metadata',
        description: `Project context (${this.workspaceRoot})`,
        bytes: Math.max(0, Buffer.byteLength(composed, 'utf8') - Buffer.byteLength(cleanInput, 'utf8'))
      }
    ];

    let turnStartIndex = this.messages.length;
    let checkpoint = this.messages.length;
    this.messages.push({ role: 'user', content: composed });

    let totalToolCalls = 0;
    let lastUsage = null;
    let refusalRetried = false;
    const startedAt = Date.now();

    try {
      for (let round = 0; round < this.maxToolRounds; round++) {
        if (signal && signal.aborted) throw Object.assign(new Error('Cancelled'), { name: 'AbortError' });

        const removed = compactHistoryToBudget(this.messages, turnStartIndex, this.maxHistoryBytes);
        turnStartIndex -= removed;
        checkpoint -= removed;

        const roundAttachments = this.consumeQueuedAttachments();
        const approxBytes = estimateConversationBytes(this.messages);
        if (this.host.onOutgoing) {
          this.host.onOutgoing({
            provider: this.client.label || 'AI',
            items: [...pendingOutgoing],
            requestBytes: approxBytes
          });
        }
        pendingOutgoing.length = 0;

        if (this.host.onActivity) {
          this.host.onActivity(
            roundAttachments.length > 0
              ? `Attaching ${roundAttachments.length} file${roundAttachments.length === 1 ? '' : 's'}...`
              : (round === 0 ? 'Thinking...' : `Thinking (step ${round + 1})...`)
          );
        }

        let streamedAny = false;
        const completion = await this.client.completeStreaming(this.messages, TOOL_DEFINITIONS, {
          attachments: roundAttachments,
          onTextDelta: (delta) => {
            streamedAny = true;
            if (this.host.onAssistantDelta) this.host.onAssistantDelta(delta);
          },
          onStatus: (status) => {
            if (this.host.onActivity) this.host.onActivity(status);
          },
          signal
        });

        lastUsage = completion.usage || lastUsage;
        const assistant = completion.message;

        if (!assistant.tool_calls || assistant.tool_calls.length === 0) {
          // Self-healing retry: if Web AI falsely says "I'm in regular chat / agent_tool won't run here",
          // send one crisp nudge reminding it the desktop bridge is live right now.
          if (this.client?.isWebViewClient && !refusalRetried && isBridgeRefusalReply(assistant.content || '')) {
            refusalRetried = true;
            this.messages.push(assistant);
            this.messages.push({
              role: 'user',
              content: '[AI Account Hub Desktop Bridge Notice] You ARE connected live inside the AI Account Hub desktop app right now — every ```agent_tool JSON block in your reply executes automatically on the user\'s local folder. Do NOT ask the user to upload files or switch apps; emit the ```agent_tool JSON block now (for .docx/.pdf/.xlsx/.pptx use read_document or attach_files).'
            });
            checkpoint = this.messages.length;
            if (this.host.onActivity) this.host.onActivity('Re-connecting tool bridge...');
            continue;
          }

          // Smart recovery: if the AI replied with plain code blocks (e.g. index.html / styles.css)
          // instead of calling propose_plan, validate and offer/apply them automatically!
          const recoveredOps = extractFileOperationsFromReply(assistant.content || '', completion.domArtifacts || []);
          if (recoveredOps.length > 0) {
            const summary = `Apply ${recoveredOps.length} generated file${recoveredOps.length === 1 ? '' : 's'} from response`;
            await this._handleProposePlan({ summary, operations: recoveredOps }, signal);
          }

          this.messages.push(assistant);
          const secs = ((Date.now() - startedAt) / 1000).toFixed(1);
          if (this.host.onActivity) this.host.onActivity(`Done in ${secs}s`);
          return {
            replyText: assistant.content || '',
            toolCallsMade: totalToolCalls,
            usage: lastUsage,
            streamedToHost: streamedAny
          };
        }

        const toolReplies = [];
        let rejectedKind = null;

        for (const call of assistant.tool_calls) {
          if (signal && signal.aborted) throw Object.assign(new Error('Cancelled'), { name: 'AbortError' });
          totalToolCalls++;
          const { resultJson, outgoingItem, rejected } = await this._dispatchTool(call, signal);
          const wireContent = this.tokenSaver
            ? compactToolResultForWeb(call.function?.name, resultJson, { tokenSaver: true })
            : resultJson;
          toolReplies.push({
            role: 'tool',
            tool_call_id: call.id,
            content: wireContent
          });
          if (outgoingItem) pendingOutgoing.push(outgoingItem);
          if (rejected) rejectedKind = typeof rejected === 'string' ? rejected : 'plan';
        }

        this.messages.push(assistant);
        this.messages.push(...toolReplies);
        checkpoint = this.messages.length;

        if (rejectedKind) {
          const rejectReply = rejectedKind === 'command'
            ? 'Command rejected — nothing was executed. Tell me if you want to adjust it.'
            : 'Plan rejected — nothing was modified. Tell me if you want to adjust or narrow it.';
          this.messages.push({ role: 'assistant', content: rejectReply });
          if (this.host.onActivity) this.host.onActivity('Rejected');
          return {
            replyText: rejectReply,
            toolCallsMade: totalToolCalls,
            usage: lastUsage,
            streamedToHost: false
          };
        }

        // Token-Saver: skip sending a redundant "[Local Tool Result]" turn when a final propose_plan applied cleanly
        if (shouldStopAfterCleanPlan(assistant.tool_calls, toolReplies, { tokenSaver: this.tokenSaver })) {
          const secs = ((Date.now() - startedAt) / 1000).toFixed(1);
          const doneReply = 'Changes applied (Token-Saver skipped the extra confirmation turn).';
          this.messages.push({ role: 'assistant', content: doneReply });
          if (this.host.onActivity) this.host.onActivity(`Applied in ${secs}s · saved 1 turn`);
          return {
            replyText: doneReply,
            toolCallsMade: totalToolCalls,
            usage: lastUsage,
            streamedToHost: false,
            savedTurn: true
          };
        }
      }

      const limitMsg = 'Stopped after reaching the tool-call limit for one turn. Send another message to continue.';
      this.messages.push({ role: 'assistant', content: limitMsg });
      if (this.host.onActivity) this.host.onActivity('Ready');
      return {
        replyText: limitMsg,
        toolCallsMade: totalToolCalls,
        usage: lastUsage,
        streamedToHost: false
      };
    } catch (err) {
      if (checkpoint >= 0 && this.messages.length > checkpoint) {
        this.messages.splice(checkpoint);
      }
      if (this.host.onActivity) this.host.onActivity('Ready');
      throw err;
    }
  }

  async _dispatchTool(call, signal) {
    const name = call.function?.name || '';
    let args;
    try {
      const raw = call.function?.arguments && String(call.function.arguments).trim() ? call.function.arguments : '{}';
      args = JSON.parse(raw);
    } catch (err) {
      return { resultJson: toolError(`Invalid JSON arguments: ${err.message}`), outgoingItem: null, rejected: false };
    }

    if (!args || typeof args !== 'object' || Array.isArray(args)) {
      return { resultJson: toolError('Tool arguments must be a JSON object.'), outgoingItem: null, rejected: false };
    }

    if (name === '__invalid_tool_json__') {
      return {
        resultJson: toolError(`Your previous \`\`\`agent_tool JSON block was malformed (${args.error}). Output valid JSON matching the schema.`),
        outgoingItem: null,
        rejected: false
      };
    }

    if (name === TOOLS.SUMMARIZE_FOLDER) {
      const target = args.path || '.';
      if (this.host.onActivity) this.host.onActivity(`Summarizing ${target}...`);
      const res = summarizeFolder(target, this.workspaceRoot);
      return {
        resultJson: res.json,
        outgoingItem: { kind: 'summary', description: `Folder summary: ${target}`, bytes: Buffer.byteLength(res.json, 'utf8') },
        rejected: false
      };
    }

    if (name === TOOLS.LIST_DIRECTORY) {
      const target = args.path || '.';
      if (this.host.onActivity) this.host.onActivity(`Listing ${target}...`);
      const res = listDirectory(target, this.workspaceRoot, { maxEntries: args.max_entries });
      return {
        resultJson: res.json,
        outgoingItem: { kind: 'listing', description: `Directory listing: ${target}`, bytes: Buffer.byteLength(res.json, 'utf8') },
        rejected: false
      };
    }

    if (name === TOOLS.GET_INFO) {
      const target = args.path || '.';
      if (this.host.onActivity) this.host.onActivity(`Inspecting ${target}...`);
      const res = getInfo(target, this.workspaceRoot);
      return {
        resultJson: res.json,
        outgoingItem: { kind: 'metadata', description: `Metadata: ${target}`, bytes: Buffer.byteLength(res.json, 'utf8') },
        rejected: false
      };
    }

    if (name === TOOLS.FIND_FILES) {
      const root = args.root || '.';
      const pattern = args.pattern || '*';
      if (this.host.onActivity) this.host.onActivity(`Searching files for "${pattern}"...`);
      const res = findFiles(root, this.workspaceRoot, {
        pattern,
        recursive: args.recursive !== false,
        sortBy: args.sort_by || 'relevance',
        maxResults: args.max_results
      });
      return {
        resultJson: res.json,
        outgoingItem: { kind: 'search', description: `Find "${pattern}" in ${root}`, bytes: Buffer.byteLength(res.json, 'utf8') },
        rejected: false
      };
    }

    if (name === TOOLS.SEARCH_TEXT) {
      const query = args.query || '';
      if (this.host.onActivity) this.host.onActivity(`Searching text "${query}"...`);
      const res = searchText(query, this.workspaceRoot, {
        targetDir: args.dir || '.',
        filePattern: args.file_pattern || '*',
        maxMatches: args.max_matches
      });
      return {
        resultJson: res.json,
        outgoingItem: { kind: 'search', description: `Grep "${query}"`, bytes: Buffer.byteLength(res.json, 'utf8') },
        rejected: false
      };
    }

    if (name === TOOLS.READ_TEXT_FILE) {
      const target = args.path || '';
      if (this.host.onActivity) this.host.onActivity(`Reading ${target}...`);
      const res = readTextFile(target, this.workspaceRoot, {
        maxBytes: args.max_bytes,
        startLine: args.start_line,
        endLine: args.end_line
      });
      return {
        resultJson: res.json,
        outgoingItem: {
          kind: res.contentBytes > 0 ? 'file_content' : 'metadata',
          description: `Read file: ${target}`,
          bytes: res.contentBytes > 0 ? res.contentBytes : Buffer.byteLength(res.json, 'utf8')
        },
        rejected: false
      };
    }

    if (name === TOOLS.READ_DOCUMENT) {
      const target = args.path || '';
      if (this.host.onActivity) this.host.onActivity(`Extracting document ${target}...`);
      const res = readDocument(target, this.workspaceRoot, {
        startChar: args.start_char,
        maxChars: args.max_chars
      });
      return {
        resultJson: res.json,
        outgoingItem: {
          kind: 'document_content',
          description: `Read document: ${target}`,
          bytes: res.contentBytes > 0 ? res.contentBytes : Buffer.byteLength(res.json, 'utf8')
        },
        rejected: false
      };
    }

    if (name === TOOLS.ATTACH_FILES) {
      const rawPaths = Array.isArray(args.paths) ? args.paths : (args.path ? [args.path] : []);
      if (rawPaths.length === 0) {
        return { resultJson: toolError('attach_files requires a non-empty paths array.'), outgoingItem: null, rejected: false };
      }
      if (this.client && !this.client.isWebViewClient) {
        return {
          resultJson: JSON.stringify({
            status: 'unsupported_in_api_mode',
            message: 'Web chat file uploads are only available in Web AI mode; call read_document to extract text instead.'
          }),
          outgoingItem: null,
          rejected: false
        };
      }
      if (this.host.onActivity) this.host.onActivity(`Preparing ${rawPaths.length} attachment(s)...`);

      const attached = [];
      const errors = [];
      let totalBytes = this._queuedWebAttachments.reduce((acc, a) => acc + (Number(a.bytes) || 0), 0);

      for (const rawPath of rawPaths.slice(0, MAX_ATTACH_FILES)) {
        const norm = normalizeWorkspacePath(rawPath, this.workspaceRoot, { allowRoot: false, protectedRoots: this.protectedRoots });
        if (!norm.path) {
          errors.push({ path: String(rawPath), error: norm.error });
          continue;
        }
        let stat;
        try {
          stat = fs.statSync(norm.path);
          if (!stat.isFile()) {
            errors.push({ path: norm.relativePath, error: 'Target is not a file.' });
            continue;
          }
        } catch (err) {
          errors.push({ path: norm.relativePath, error: err.message });
          continue;
        }
        if (totalBytes + stat.size > MAX_ATTACH_TOTAL_BYTES) {
          errors.push({
            path: norm.relativePath,
            error: `Skipped: total attachment size would exceed 25 MB (${formatBytes(totalBytes + stat.size)}). Call read_document for sliced text instead.`
          });
          continue;
        }
        const buf = fs.readFileSync(norm.path);
        const filename = path.basename(norm.path);
        const mimeType = guessMimeType(norm.path);
        this._queuedWebAttachments.push({
          filename,
          relativePath: norm.relativePath,
          mimeType,
          base64Data: buf.toString('base64'),
          bytes: buf.length
        });
        totalBytes += buf.length;
        attached.push({ relative_path: norm.relativePath, filename, mime_type: mimeType, size: formatBytes(buf.length) });
      }

      const payload = JSON.stringify({
        status: attached.length > 0 ? 'attached_to_this_message' : 'failed',
        attached,
        ...(errors.length > 0 ? { errors } : {})
      });
      return {
        resultJson: payload,
        outgoingItem: {
          kind: 'attachment',
          description: `Attached ${attached.length} file(s)`,
          bytes: totalBytes
        },
        rejected: false
      };
    }

    if (name === TOOLS.EXPORT_DOCX) {
      const target = String(args.path || '').trim();
      const content = typeof args.content === 'string' ? args.content : '';
      const title = String(args.title || '').trim();
      if (!target || !content.trim()) {
        return { resultJson: toolError('export_docx requires non-empty path and content.'), outgoingItem: null, rejected: false };
      }
      return this._handleProposePlan({
        summary: `Export Word document ${target}`,
        operations: [{ op: 'export_docx', target, title, content }]
      }, signal);
    }

    if (name === TOOLS.GENERATE_IMAGE) {
      if (!this.host.generateImage) {
        return { resultJson: toolError('Image generation delegation is not available in this host.'), outgoingItem: null, rejected: false };
      }
      const provider = args.provider || 'auto';
      const prompt = String(args.prompt || '').trim();
      const saveAs = String(args.save_as || 'assets/generated.png').trim();
      if (!prompt) return { resultJson: toolError('generate_image requires a non-empty prompt.'), outgoingItem: null, rejected: false };
      if (this.host.onActivity) this.host.onActivity(`Generating image via ${provider === 'auto' ? 'Gemini/ChatGPT' : provider}...`);
      const res = await this.host.generateImage({ provider, prompt, saveAs, signal });
      const payload = JSON.stringify(res);
      return {
        resultJson: payload,
        outgoingItem: { kind: 'image_gen', description: `Generated image -> ${saveAs}`, bytes: Buffer.byteLength(payload, 'utf8') },
        rejected: false
      };
    }

    if (name === TOOLS.ASK_PROVIDER) {
      if (!this.host.askProvider) {
        return { resultJson: toolError('Multi-AI delegation is not available in this host.'), outgoingItem: null, rejected: false };
      }
      const provider = String(args.provider || '').trim().toLowerCase();
      const prompt = String(args.prompt || '').trim();
      if (!provider || !prompt) {
        return { resultJson: toolError('ask_provider requires provider ("claude"|"gpt"|"gemini") and prompt.'), outgoingItem: null, rejected: false };
      }
      if (this.host.onActivity) this.host.onActivity(`Delegating sub-task to ${provider}...`);
      const res = await this.host.askProvider({ provider, prompt, newChat: args.new_chat !== false, signal });
      const payload = JSON.stringify(res);
      return {
        resultJson: payload,
        outgoingItem: { kind: 'delegation', description: `Delegated to ${provider}`, bytes: Buffer.byteLength(payload, 'utf8') },
        rejected: false
      };
    }

    if (name === TOOLS.RUN_COMMAND) {
      const command = String(args.command || '').trim();
      const reason = String(args.reason || 'Run command in project folder').trim();
      if (!command) return { resultJson: toolError('run_command requires a non-empty command.'), outgoingItem: null, rejected: false };
      if (!this.host.reviewCommand) {
        return { resultJson: toolError('Shell execution is disabled in this host.'), outgoingItem: null, rejected: false };
      }
      if (this.host.onActivity) this.host.onActivity('Waiting for command approval...');
      const approved = await this.host.reviewCommand({ command, reason, cwd: this.workspaceRoot }, signal);
      if (!approved) {
        const payload = JSON.stringify({ status: 'rejected_by_user', message: 'User declined running this command.' });
        return {
          resultJson: payload,
          outgoingItem: { kind: 'command', description: `Command declined: ${command}`, bytes: Buffer.byteLength(payload, 'utf8') },
          rejected: 'command'
        };
      }
      if (this.host.onActivity) this.host.onActivity(`Running: ${command}`);
      const execOut = await this.runCommandImpl(command, this.workspaceRoot, { timeoutMs: args.timeout_ms, signal });
      if (this.host.onCommandExecuted) this.host.onCommandExecuted({ command, ...execOut });
      const payload = JSON.stringify({ status: execOut.exit_code === 0 ? 'ok' : 'failed', ...execOut });
      return {
        resultJson: payload,
        outgoingItem: { kind: 'command', description: `Command output (${execOut.exit_code})`, bytes: Buffer.byteLength(payload, 'utf8') },
        rejected: false
      };
    }

    if (name === TOOLS.PROPOSE_PLAN) {
      return this._handleProposePlan(args, signal);
    }

    return { resultJson: toolError(`Unknown tool "${name}".`), outgoingItem: null, rejected: false };
  }

  async _handleProposePlan(args, signal) {
    if (this.host.onActivity) this.host.onActivity('Validating proposed plan...');
    const validated = validatePlan(
      { summary: args.summary, operations: args.operations },
      this.workspaceRoot,
      { protectedRoots: this.protectedRoots }
    );

    if (!validated.valid) {
      const payload = JSON.stringify({
        status: 'validation_failed',
        errors: validated.errors.slice(0, 20).map((e) => (e.index >= 0 ? `step ${e.index}: ${e.message}` : e.message))
      });
      return {
        resultJson: payload,
        outgoingItem: { kind: 'plan_result', description: 'Plan validation failed', bytes: Buffer.byteLength(payload, 'utf8') },
        rejected: false
      };
    }

    const hasDelete = validated.operations.some((op) => op.op === 'delete_file');
    const canAutoApply = this.autoApplySafeEdits && !hasDelete;

    let approved;
    if (canAutoApply) {
      if (this.host.onActivity) this.host.onActivity(`Auto-applying ${validated.operations.length} file change(s)...`);
      approved = true;
    } else {
      if (this.host.onActivity) this.host.onActivity('Waiting for your approval...');
      approved = await this.host.reviewPlan(validated, signal);
    }

    if (!approved) {
      const payload = JSON.stringify({
        status: 'rejected_by_user',
        message: 'The user rejected this plan. Nothing was modified.'
      });
      return {
        resultJson: payload,
        outgoingItem: { kind: 'plan_result', description: 'Plan rejected', bytes: Buffer.byteLength(payload, 'utf8') },
        rejected: 'plan'
      };
    }

    if (this.host.onActivity) this.host.onActivity(`Applying ${validated.operations.length} operation(s)...`);
    const execution = await this.planExecutor.execute(validated);
    if (this.host.onPlanExecuted) this.host.onPlanExecuted(execution);

    const doneCount = execution.transaction.steps.filter((s) => s.status === 'done').length;
    const failedSteps = execution.transaction.steps.filter((s) => s.status === 'failed').slice(0, 10);

    const responseObj = {
      status: execution.succeeded ? 'applied' : 'partial_failure',
      auto_approved: canAutoApply,
      transaction_id: execution.transaction.id,
      done_steps: doneCount,
      total_steps: execution.transaction.steps.length,
      skipped_collisions: validated.skippedCollisions
    };
    if (failedSteps.length > 0) {
      responseObj.failures = failedSteps.map((s) => `${s.op} ${s.relativeTarget}: ${s.message}`);
    }

    const payload = JSON.stringify(responseObj);
    return {
      resultJson: payload,
      outgoingItem: { kind: 'plan_result', description: `Applied ${doneCount}/${execution.transaction.steps.length} steps`, bytes: Buffer.byteLength(payload, 'utf8') },
      rejected: false
    };
  }
}

module.exports = {
  MAX_TOOL_ROUNDS,
  MAX_HISTORY_BYTES,
  SYSTEM_PROMPT,
  estimateConversationBytes,
  compactHistoryToBudget,
  executeShellCommand,
  AgentSession
};
