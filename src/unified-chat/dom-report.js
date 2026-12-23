// @ts-check
'use strict';

/**
 * Builds strictly sanitized diagnostic error reports emailed directly to support@hubforge.tech
 * when Knitz detects an internal/layout error or when a user reports an undetected bug from Settings.
 *
 * Privacy guarantee: auto-collected diagnostics NEVER include user prompts, assistant replies,
 * account names, email addresses, cookies, tokens, query parameters, or conversation IDs.
 */

const crypto = require('node:crypto');
const { normalizeSendFailureCode } = require('./send-failure');

const SUPPORT_EMAIL = 'support@hubforge.tech';
const EMAIL_SCRUB_RE = /[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[^\s@<>()"',;:]{2,}/g;
const LONG_ID_SEGMENT_RE = /^(?:[0-9a-f]{8}-[0-9a-f-]{27}|[A-Za-z0-9_-]{10,}|\d{4,})$/;
const ALLOWED_STAGES = new Set(['composer', 'send', 'stream', 'thinking-toggle', 'page-health', 'runtime']);
const ALLOWED_SELECTOR_NAMES = new Set([
  'composer',
  'sendButton',
  'stopButton',
  'assistantContainer',
  'assistantMessage',
  'userMessage',
  'thinkingToggle'
]);

/**
 * Convert a provider URL into a safe, anonymized origin + path pattern with query/hash stripped
 * and conversation IDs replaced with `:id`.
 * @param {string} rawUrl
 * @returns {string}
 */
function sanitizeDiagnosticUrlPattern(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '(unknown)';
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '(non-http)';
    const segments = u.pathname
      .split('/')
      .filter(Boolean)
      .slice(0, 6)
      .map((seg) => (LONG_ID_SEGMENT_RE.test(seg) ? ':id' : seg.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 24)));
    const safePath = segments.length > 0 ? `/${segments.join('/')}` : '/';
    return `${u.hostname.toLowerCase()}${safePath}`;
  } catch (_) {
    return '(invalid-url)';
  }
}

/**
 * Scrub accidental emails or overly long strings from a short diagnostic token.
 * @param {unknown} value
 * @param {number} [maxLen]
 * @returns {string}
 */
function scrubDiagnosticToken(value, maxLen = 80) {
  const clean = String(value || '')
    .replace(EMAIL_SCRUB_RE, '[redacted-email]')
    .replace(/[\r\n\t]+/g, ' ')
    .trim();
  return clean.slice(0, maxLen);
}

/**
 * Build a properly encoded `mailto:support@hubforge.tech?subject=...&body=...` link.
 * @param {string} subject
 * @param {string} body
 * @returns {string}
 */
function buildSupportMailtoUrl(subject, body) {
  const safeSubject = String(subject || 'Knitz Error Report').replace(/[\r\n]+/g, ' ').trim().slice(0, 180);
  const safeBody = String(body || '').replace(/\r\n/g, '\n').trim().slice(0, 3200);
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(safeSubject)}&body=${encodeURIComponent(safeBody)}`;
}

/**
 * Construct a safe, user-inspectable DOM / app error report addressed to support@hubforge.tech.
 * @param {{
 *   providerId?: string,
 *   providerName?: string,
 *   appVersion?: string,
 *   platform?: string,
 *   arch?: string,
 *   stage?: string,
 *   missingSelectors?: string[],
 *   failureCode?: string,
 *   rawUrl?: string,
 *   now?: number
 * }} input
 */
function buildDomIssueReport(input = {}) {
  const providerId = scrubDiagnosticToken(input.providerId || 'unknown', 24).toLowerCase() || 'unknown';
  const providerName = scrubDiagnosticToken(input.providerName || providerId, 32) || 'AI Provider';
  const appVersion = scrubDiagnosticToken(input.appVersion || '0.0.0', 24);
  const platform = scrubDiagnosticToken(input.platform || process.platform, 20);
  const arch = scrubDiagnosticToken(input.arch || process.arch, 16);
  const rawStage = scrubDiagnosticToken(input.stage || 'page-health', 24).toLowerCase();
  const stage = ALLOWED_STAGES.has(rawStage) ? rawStage : 'page-health';
  // Allowlisted only, so nothing page-supplied can reach the report text.
  const failureCode = normalizeSendFailureCode(input.failureCode);
  const pagePattern = sanitizeDiagnosticUrlPattern(input.rawUrl || '');
  const createdAt = Number.isFinite(input.now) ? Number(input.now) : Date.now();
  const isoDate = new Date(createdAt).toISOString().slice(0, 10);

  const rawMissing = Array.isArray(input.missingSelectors) ? input.missingSelectors : [];
  const missingSelectors = [...new Set(
    rawMissing
      .map((s) => String(s || '').trim())
      .filter((s) => ALLOWED_SELECTOR_NAMES.has(s))
  )];
  if (missingSelectors.length === 0) {
    if (stage === 'composer') missingSelectors.push('composer');
    else if (stage === 'send') missingSelectors.push('sendButton');
    else if (stage === 'stream') missingSelectors.push('assistantMessage');
    else if (stage === 'thinking-toggle') missingSelectors.push('thinkingToggle');
  }

  const missingLabel = missingSelectors.length > 0 ? missingSelectors.join(', ') : 'layout selectors';
  const title = `[Knitz Error Report] ${providerName} layout mismatch (${missingLabel})`;

  const diagnosticsLines = [
    `Provider: ${providerName} (${providerId})`,
    `Knitz version: v${appVersion.replace(/^v/i, '')}`,
    `OS: ${platform} (${arch})`,
    `Failed step: ${stage}`,
    ...(failureCode ? [`Failure detail: ${failureCode}`] : []),
    `Missing elements: ${missingLabel}`,
    `Page pattern: ${pagePattern}`,
    `Detected on: ${isoDate}`
  ];
  const diagnosticsBlock = diagnosticsLines.join('\n');

  const emailBody = [
    'Hi Knitz Support,',
    '',
    `Knitz detected an error while interacting with ${providerName}: could not locate ${missingLabel} during ${stage}.`,
    '',
    'Additional notes (optional):',
    '',
    '--- Safe technical diagnostics (no chat text, emails, or account data) ---',
    diagnosticsBlock
  ].join('\n');

  const mailtoUrl = buildSupportMailtoUrl(title, emailBody);

  const whatFailed =
    failureCode === 'submit-unverified' ? "couldn't confirm your message was sent"
      : failureCode === 'send-button-disabled' ? 'found the Send button, but it stayed disabled'
        : failureCode === 'composer-write' ? "couldn't type into the message box"
          : failureCode === 'attachment-upload' ? "couldn't attach your files"
            : failureCode === 'exception' ? 'hit an unexpected error on the page'
              : `couldn't find the ${
                stage === 'composer' ? 'message box'
                  : stage === 'send' ? 'Send button'
                    : stage === 'stream' ? 'reply area'
                      : 'page controls'
              }`;
  const summaryText = `${providerName} changed its website layout or returned an unexpected error, so Knitz ${whatFailed}. You can open a helper window right away to continue chatting, or email this safe report directly to ${SUPPORT_EMAIL} so we can fix it.`;

  return {
    id: `domrep_${crypto.randomBytes(4).toString('hex')}`,
    supportEmail: SUPPORT_EMAIL,
    providerId,
    providerName,
    appVersion,
    platform,
    arch,
    stage,
    failureCode,
    missingSelectors,
    pagePattern,
    title,
    summaryText,
    diagnosticsBlock,
    emailSubject: title,
    emailBody,
    mailtoUrl,
    createdAt
  };
}

/**
 * Construct a user-initiated error report (e.g. from Settings -> Report an error) addressed to
 * support@hubforge.tech with safe auto-filled technical diagnostics.
 * @param {{
 *   category?: string,
 *   summary?: string,
 *   details?: string,
 *   lastError?: string,
 *   appVersion?: string,
 *   platform?: string,
 *   arch?: string,
 *   activeModel?: string,
 *   now?: number
 * }} input
 */
function buildUserErrorReport(input = {}) {
  const category = scrubDiagnosticToken(input.category || 'General / UI Bug', 48) || 'General / UI Bug';
  const summary = String(input.summary || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 140);
  const details = String(input.details || '').replace(/\r\n/g, '\n').trim().slice(0, 1800);
  const lastError = scrubDiagnosticToken(input.lastError || '', 200);
  const appVersion = scrubDiagnosticToken(input.appVersion || '0.0.0', 24);
  const platform = scrubDiagnosticToken(input.platform || process.platform, 20);
  const arch = scrubDiagnosticToken(input.arch || process.arch, 16);
  const activeModel = scrubDiagnosticToken(input.activeModel || 'unknown', 32);
  const createdAt = Number.isFinite(input.now) ? Number(input.now) : Date.now();
  const isoDate = new Date(createdAt).toISOString().slice(0, 10);

  const emailSubject = summary
    ? `[Knitz Bug Report] ${category}: ${summary}`
    : `[Knitz Bug Report] ${category}`;

  const diagnosticsLines = [
    `Category: ${category}`,
    `Knitz version: v${appVersion.replace(/^v/i, '')}`,
    `OS: ${platform} (${arch})`,
    `Active model: ${activeModel}`,
    `Reported on: ${isoDate}`
  ];
  if (lastError) {
    diagnosticsLines.push(`Recent error: ${lastError}`);
  }
  const diagnosticsBlock = diagnosticsLines.join('\n');

  const emailBody = [
    'Hi Knitz Support,',
    '',
    'Summary:',
    summary || '(Describe what happened)',
    '',
    'Steps / details:',
    details || '(What were you doing when the issue occurred?)',
    '',
    '--- Safe technical diagnostics (no chat text, emails, or account data) ---',
    diagnosticsBlock
  ].join('\n');

  const mailtoUrl = buildSupportMailtoUrl(emailSubject, emailBody);

  return {
    supportEmail: SUPPORT_EMAIL,
    category,
    emailSubject,
    emailBody,
    diagnosticsBlock,
    mailtoUrl,
    createdAt
  };
}

module.exports = {
  SUPPORT_EMAIL,
  sanitizeDiagnosticUrlPattern,
  scrubDiagnosticToken,
  buildSupportMailtoUrl,
  buildDomIssueReport,
  buildUserErrorReport,
  ALLOWED_SELECTOR_NAMES,
  ALLOWED_STAGES
};
