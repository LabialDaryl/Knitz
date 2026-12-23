// @ts-check
'use strict';

/**
 * Classifies why a Unified Chat send failed on an AI page, so the DOM issue report names the
 * step that actually broke instead of always blaming the Send button.
 *
 * Every failure maps to a coarse `stage` (one of dom-report's allowed stages), a fine-grained
 * `code` (one of SEND_FAILURE_CODES) and the selector names that are most likely stale.
 * Pure function: no DOM access, safe to unit-test in Node.
 */

/** @type {ReadonlyArray<string>} */
const SEND_FAILURE_CODES = Object.freeze([
  'composer-missing',      // no message box found
  'composer-write',        // message box found, but text could not be written into it
  'attachment-upload',     // files could not be mounted in the page's composer
  'send-button-missing',   // no Send button found and Enter/native submit did not deliver
  'send-button-disabled',  // Send button found but stayed disabled
  'submit-unverified',     // Send clicked, but no sign the message went out
  'exception'              // unexpected error thrown in the page script
]);

/**
 * @param {{
 *   editorFound?: boolean,
 *   wroteOk?: boolean,
 *   unattachedFiles?: number,
 *   sendButtonFound?: boolean,
 *   sendButtonDisabled?: boolean,
 *   submitted?: boolean,
 *   exception?: boolean
 * }} facts
 * @returns {{ stage: string, code: string, missingSelectors: string[] } | null}
 *   null when the facts describe a successful send.
 */
function classifySendFailure(facts = {}) {
  if (facts.exception) {
    return { stage: 'runtime', code: 'exception', missingSelectors: [] };
  }
  if (facts.editorFound === false) {
    return { stage: 'composer', code: 'composer-missing', missingSelectors: ['composer'] };
  }
  if (Number(facts.unattachedFiles) > 0) {
    return { stage: 'composer', code: 'attachment-upload', missingSelectors: ['composer'] };
  }
  if (facts.submitted) return null;
  if (facts.wroteOk === false) {
    return { stage: 'composer', code: 'composer-write', missingSelectors: ['composer'] };
  }
  if (!facts.sendButtonFound) {
    return { stage: 'send', code: 'send-button-missing', missingSelectors: ['sendButton'] };
  }
  if (facts.sendButtonDisabled) {
    return { stage: 'send', code: 'send-button-disabled', missingSelectors: ['sendButton'] };
  }
  // The button was found and clicked, so it is the "did it send?" signals (new user message,
  // stop button, emptied composer) that did not show up.
  return { stage: 'send', code: 'submit-unverified', missingSelectors: ['userMessage', 'stopButton'] };
}

/**
 * @param {unknown} code
 * @returns {string} the code if it is a known failure code, otherwise ''.
 */
function normalizeSendFailureCode(code) {
  const c = String(code || '').trim().toLowerCase();
  return SEND_FAILURE_CODES.includes(c) ? c : '';
}

module.exports = { SEND_FAILURE_CODES, classifySendFailure, normalizeSendFailureCode };
