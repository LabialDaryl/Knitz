// @ts-check
'use strict';

/**
 * Guard rails for the agent's run_command tool.
 *
 * - assessCommandRisk(): flags commands that deserve a second look before the user approves them.
 *   It is a speed bump for the human reviewer, not a sandbox: a determined model can always phrase
 *   a harmful command so no pattern matches, which is why every command still needs approval.
 * - buildSafeCommandEnv(): strips credentials from the environment the command inherits, so an
 *   approved "npm test" cannot read a cloud token through `env` / `Get-ChildItem Env:`.
 * - CommandAuditLog: append-only JSONL record of every command the user approved or rejected.
 */

const fs = require('fs');
const path = require('path');

const LONG_COMMAND_CHARS = 400;

// Each rule: [id, regex, human-readable reason]. Matched case-insensitively against the raw command.
/** @type {Array<[string, RegExp, string]>} [id, pattern, reason shown to the user] */
const HIGH_RISK_RULES = [
  ['recursive-delete', /\brm\s+(-[a-z]*r[a-z]*f?|-[a-z]*f[a-z]*r|--recursive)\b/i, 'Deletes files recursively'],
  ['recursive-delete', /\bremove-item\b[^|;&\n]*-recurse\b/i, 'Deletes files recursively'],
  ['recursive-delete', /\b(rd|rmdir)\s+\/s\b/i, 'Deletes folders recursively'],
  ['recursive-delete', /\bdel\s+(\/[a-z]\s+)*\/s\b/i, 'Deletes files recursively'],
  ['disk', /\bformat(\.com)?\s+[a-z]:(?!\w)|\b(diskpart|mkfs(\.\w+)?|fdisk|wipefs)\b/i, 'Formats or partitions a disk'],
  ['disk', /\bdd\b[^\n]*\bof=/i, 'Writes raw data to a device or file'],
  ['remote-exec', /\b(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)\b[^\n]*\|\s*(sh|bash|zsh|pwsh|powershell|iex|invoke-expression|python3?|node)\b/i, 'Downloads a script and runs it immediately'],
  ['remote-exec', /\b(iex|invoke-expression)\b/i, 'Runs dynamically built PowerShell code'],
  ['obfuscated', /\s-(e|ec|enc|encodedcommand)\s+[a-z0-9+/=]{16,}/i, 'Runs an encoded (hidden) PowerShell command'],
  ['obfuscated', /\bbase64\s+(-d|--decode)\b[^\n]*\|\s*(sh|bash)\b/i, 'Decodes and runs hidden code'],
  ['privilege', /(^|[\s;&|(])sudo\s/i, 'Runs with administrator privileges'],
  ['privilege', /\b(start-process\b[^\n]*-verb\s+runas|runas\s+\/user)\b/i, 'Runs with administrator privileges'],
  ['system-config', /\b(reg(\.exe)?\s+(add|delete|import)|set-itemproperty\s+[^\n]*hk(lm|cu):|new-itemproperty\s+[^\n]*hk(lm|cu):)/i, 'Changes the Windows registry'],
  ['system-config', /\bset-executionpolicy\b/i, 'Changes the PowerShell script policy'],
  ['system-config', /\b(add-mppreference|set-mppreference)\b/i, 'Changes Microsoft Defender settings'],
  ['system-config', /\b(netsh\s+(advfirewall|firewall)|ufw\s+(disable|allow)|iptables)\b/i, 'Changes firewall settings'],
  ['persistence', /\b(schtasks\s+\/create|register-scheduledtask|crontab\s+(-e|-r|\S+)|launchctl\s+load)\b/i, 'Schedules a task to run later'],
  ['power', /\b(shutdown|restart-computer|stop-computer|reboot|halt|poweroff)\b/i, 'Shuts down or restarts the computer'],
  ['process-kill', /\b(taskkill\s+[^\n]*\/im|killall|pkill|stop-process\s+[^\n]*-name)\b/i, 'Stops programs by name'],
  ['permissions', /\bchmod\s+(-r\s+)?[0-7]*7{2}\b/i, 'Makes files writable by everyone'],
  ['permissions', /\b(icacls|takeown|chown\s+-r)\b/i, 'Changes file ownership or permissions'],
  ['git-history', /\bgit\s+(push\s+[^\n]*(--force|-f\b)|reset\s+--hard|clean\s+-[a-z]*f)/i, 'Rewrites or discards git history or files'],
  ['credentials', /(\.ssh[\\/]|id_rsa|id_ed25519|\.aws[\\/]credentials|\.npmrc|\.git-credentials|\.netrc|login data|cookies\.sqlite|key4\.db|\bcmdkey\b|security\s+find-generic-password)/i, 'Touches saved passwords, keys or browser data'],
  ['exfiltration', /\b(curl|wget|invoke-webrequest|iwr|invoke-restmethod|irm)\b[^\n]*(\s-(d|f|t|-data|-upload-file|-form)\b|-infile\b|-method\s+(post|put))/i, 'Uploads data to the internet']
];

/**
 * @param {string} command
 * @returns {{ level: 'normal' | 'high', reasons: string[], ruleIds: string[] }}
 */
function assessCommandRisk(command) {
  const text = String(command || '');
  const reasons = [];
  const ruleIds = [];
  for (const [id, re, reason] of HIGH_RISK_RULES) {
    if (re.test(text) && !reasons.includes(reason)) {
      reasons.push(reason);
      ruleIds.push(id);
    }
  }
  const notes = [];
  if (text.length > LONG_COMMAND_CHARS) notes.push(`Long command (${text.length} characters): read all of it`);
  if (/\r|\n/.test(text.trim())) notes.push('Runs several lines: read every line');
  return {
    level: reasons.length > 0 ? 'high' : 'normal',
    reasons: [...reasons, ...notes],
    ruleIds
  };
}

const SECRET_NAME_RE = /(TOKEN|SECRET|PASSWORD|PASSWD|PASSPHRASE|API_?KEY|ACCESS_?KEY|PRIVATE_?KEY|CREDENTIAL|COOKIE)/i;
const SECRET_PREFIXES = ['AWS_', 'AZURE_', 'ARM_CLIENT', 'GOOGLE_APPLICATION_CREDENTIALS', 'GCLOUD_', 'OPENAI_', 'ANTHROPIC_', 'GEMINI_', 'HF_', 'HUGGING', 'DOCKER_', 'NPM_CONFIG__AUTH', 'GH_', 'GITHUB_', 'GITLAB_', 'SLACK_', 'STRIPE_', 'TWILIO_', 'SENTRY_'];
// Variables that look secret-ish by name but are needed for ordinary tools to work.
const ALWAYS_KEEP = new Set(['PATH', 'PATHEXT', 'SYSTEMROOT', 'WINDIR', 'COMSPEC', 'HOME', 'USERPROFILE', 'TEMP', 'TMP', 'TMPDIR', 'SSH_AUTH_SOCK']);

/**
 * Copy of the environment without credentials. The command still sees PATH, HOME, locale, proxy
 * settings etc., so builds and tests run normally.
 * @param {NodeJS.ProcessEnv} env
 * @returns {{ env: Record<string, string>, removed: string[] }}
 */
function buildSafeCommandEnv(env = process.env) {
  /** @type {Record<string, string>} */
  const out = {};
  const removed = [];
  for (const [key, value] of Object.entries(env || {})) {
    if (value === undefined) continue;
    const upper = key.toUpperCase();
    const isSecret = !ALWAYS_KEEP.has(upper) && (
      SECRET_NAME_RE.test(upper) ||
      SECRET_PREFIXES.some((p) => upper.startsWith(p)) ||
      upper.startsWith('ELECTRON_') ||
      upper === 'NODE_OPTIONS'
    );
    if (isSecret) {
      removed.push(key);
    } else {
      out[key] = value;
    }
  }
  return { env: out, removed };
}

class CommandAuditLog {
  constructor(filePath, { maxBytes = 2 * 1024 * 1024 } = {}) {
    this.filePath = filePath;
    this.maxBytes = maxBytes;
  }

  record(entry) {
    if (!this.filePath) return;
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      try {
        if (fs.statSync(this.filePath).size > this.maxBytes) {
          fs.renameSync(this.filePath, `${this.filePath}.1`);
        }
      } catch (_) {}
      const line = JSON.stringify({ at: new Date().toISOString(), ...entry });
      fs.appendFileSync(this.filePath, `${line}\n`, 'utf8');
    } catch (err) {
      console.warn('Could not write command audit log:', err.message);
    }
  }
}

module.exports = {
  assessCommandRisk,
  buildSafeCommandEnv,
  CommandAuditLog,
  HIGH_RISK_RULES
};
