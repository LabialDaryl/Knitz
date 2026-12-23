// @ts-check
'use strict';

// First-run tutorial: the steps, their words, and small helpers for moving between them.
// The renderer (src/ui/renderer.js) draws the tour; this file has no DOM code, so
// test/onboarding.test.js can check the steps and the wording directly.
//
// Writing rules (the tests check them): plain words a non-technical person knows, the same
// labels the screen shows, button names in **bold**, short titles and short bodies.
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root && root.document) root.KnitzOnboarding = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  /**
   * @typedef {Object} TourStep
   * @property {string} id
   * @property {string} title
   * @property {string} body       Text with **bold** button names.
   * @property {string} [tip]      Optional extra, such as a keyboard shortcut.
   * @property {string|null} sidebarTab  Sidebar tab to open for this step, or null to leave it.
   * @property {string[]} targets  Element ids to point at, in order of preference. The first
   *                               visible one wins; none visible means a centered card.
   */

  /** @type {ReadonlyArray<TourStep>} */
  const STEPS = Object.freeze([
    {
      id: 'pick-ai',
      title: 'Pick an AI',
      body: 'Click here to choose which AI you want to talk to, like Claude, ChatGPT or Gemini.',
      tip: 'Tip: Alt + 1 to 6 opens each AI.',
      sidebarTab: null,
      targets: ['provider-picker-summary', 'btn-rail-model']
    },
    {
      id: 'add-account',
      title: 'Add your accounts',
      body: 'Click **Add account** to sign in. Have more than one account? Add them all, so when one runs out of messages, you can keep going on another.',
      sidebarTab: null,
      targets: ['btn-add-account', 'btn-accounts-tab-add']
    },
    {
      id: 'status',
      title: 'See which accounts you can use',
      body: '"Ready" means you can use the account now. "Back in 2h 14m" means it ran out of messages. Wait for the timer, then it\'s ready again.',
      sidebarTab: 'accounts',
      targets: ['accounts-list']
    },
    {
      id: 'switch',
      title: 'Out of messages? Switch',
      body: 'Click **Out of messages? Rest & switch**. The app moves you to your next account that still has messages.',
      tip: 'Tip: Ctrl + Tab also switches.',
      sidebarTab: 'accounts',
      targets: ['btn-limit-hit-next', 'btn-rail-switch']
    },
    {
      id: 'projects',
      title: 'Keep your work going',
      body: 'A project is like a folder for one job. Open **Projects** to start one. If you run out of messages, you can continue on another account or AI without explaining everything again.',
      sidebarTab: 'projects',
      targets: ['tab-btn-projects']
    },
    {
      id: 'agent',
      title: 'Let the AI edit your files',
      body: 'In **Agent**, the AI can change files in a folder you choose. You see every change first, and you can undo it.',
      // Opening the Agent tab starts an Agent chat, so the tour only points at its button
      sidebarTab: null,
      targets: ['tab-btn-agent']
    },
    {
      id: 'done',
      title: 'You\'re all set',
      body: 'That\'s it! You can see this tour again anytime in **Settings**, under **Help**.',
      sidebarTab: null,
      targets: []
    }
  ]);

  // Words that confuse people who don't build apps. Say what the screen says instead.
  const AVOID_WORDS = Object.freeze([
    'cooldown', 'cool-down', 'resting', 'handoff', 'hand-off', 'provider', 'session', 'sso',
    'token', 'sync', 'rotate', 'rotation', 'llm', 'context', 'toggle', 'quota', 'rate limit',
    'api', 'model', 'webview', 'onboarding', 'workspace', 'config'
  ]);

  const LIMITS = Object.freeze({ titleWords: 6, bodyWords: 35, bodySentences: 3, tipWords: 12 });

  /**
   * Show the tour on launch unless it was already shown.
   * @param {{ onboardingCompleted?: boolean } | null | undefined} preferences
   */
  function shouldShowOnLaunch(preferences) {
    return Boolean(preferences) && preferences.onboardingCompleted !== true;
  }

  /** @param {number} index @param {number} [length] */
  function nextIndex(index, length = STEPS.length) {
    return Math.min(Math.max(index + 1, 0), Math.max(length - 1, 0));
  }

  /** @param {number} index */
  function prevIndex(index) {
    return Math.max(index - 1, 0);
  }

  /** @param {number} index @param {number} [length] */
  function isLastStep(index, length = STEPS.length) {
    return index >= length - 1;
  }

  /** @param {number} index @param {number} [length] */
  function stepLabel(index, length = STEPS.length) {
    return `Step ${index + 1} of ${length}`;
  }

  /**
   * The id to point at: the first target that is visible now, or null for a centered card.
   * @param {TourStep} step
   * @param {(id: string) => boolean} isVisible
   */
  function resolveTarget(step, isVisible) {
    for (const id of (step && step.targets) || []) {
      if (isVisible(id)) return id;
    }
    return null;
  }

  /**
   * What a key press does while the tour is open.
   * @param {string} key
   * @returns {'skip' | 'next' | 'back' | null}
   */
  function actionForKey(key) {
    if (key === 'Escape') return 'skip';
    if (key === 'ArrowRight' || key === 'Enter') return 'next';
    if (key === 'ArrowLeft') return 'back';
    return null;
  }

  /**
   * Split text on **bold** markers, so the renderer can build it without innerHTML.
   * @param {string} text
   * @returns {Array<{ text: string, bold: boolean }>}
   */
  function splitBold(text) {
    const source = String(text || '');
    const parts = [];
    const re = /\*\*(.+?)\*\*/g;
    let last = 0;
    let m;
    while ((m = re.exec(source)) !== null) {
      if (m.index > last) parts.push({ text: source.slice(last, m.index), bold: false });
      parts.push({ text: m[1], bold: true });
      last = m.index + m[0].length;
    }
    if (last < source.length) parts.push({ text: source.slice(last), bold: false });
    return parts;
  }

  return {
    STEPS,
    AVOID_WORDS,
    LIMITS,
    shouldShowOnLaunch,
    nextIndex,
    prevIndex,
    isLastStep,
    stepLabel,
    resolveTarget,
    actionForKey,
    splitBold
  };
});
