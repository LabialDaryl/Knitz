'use strict';

(() => {
  const PROVIDER_SVGS = {
    claude: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M3 12h18"/><path d="m5.6 5.6 12.8 12.8"/><path d="m18.4 5.6-12.8 12.8"/></svg>`,
    gpt: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a4.5 4.5 0 0 0-3.89 6.75L12 15l3.89-6.25A4.5 4.5 0 0 0 12 2Z"/><path d="M4.21 9.5a4.5 4.5 0 0 0 1.9 6.08L13.3 12 7.5 8.21a4.5 4.5 0 0 0-3.29 1.29Z"/><path d="M19.79 9.5a4.5 4.5 0 0 1-1.9 6.08L10.7 12l5.8-3.79a4.5 4.5 0 0 1 3.29 1.29Z"/><circle cx="12" cy="12" r="9"/></svg>`,
    gemini: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c.5 4.5 4.5 8.5 9 9-4.5.5-8.5 4.5-9 9-.5-4.5-4.5-8.5-9-9 4.5-.5 8.5-4.5 9-9Z"/></svg>`,
    deepseek: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13c2.5-4.5 7-6 11-5 3 .8 5 3 7 2-1 3.5-4 6-8 6-3 0-5-1.2-6.5-2.8"/><path d="M6.5 13.2 4 17"/><circle cx="15.5" cy="11" r=".6" fill="currentColor"/></svg>`,
    qwen: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11.5" cy="11.5" r="7.5"/><path d="m15.5 15.5 5 5"/></svg>`,
    grok: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="m6 18 12-12"/></svg>`
  };

  // Same order as PROVIDERS in src/store.js (and Alt+1..6)
  const PROVIDER_IDS = ['claude', 'gpt', 'gemini', 'deepseek', 'qwen', 'grok'];

  const ICONS = {
    key: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>`,
    pencil: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>`,
    trash: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>`,
    open: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" x2="8" y1="13" y2="13"/><line x1="16" x2="8" y1="17" y2="17"/></svg>`,
    check: `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`
  };

  let snapshot = null;
  let searchQuery = '';
  let activeModalId = null;
  let activeSidebarTab = 'accounts';
  let activeInspectorTab = 'artifacts';
  let browserAuthStatus = { active: false };
  let pendingLimitAlert = null;
  let browsersInfo = { browsers: [], preference: 'auto', selectedId: null };
  let addAccountBrowserId = null;
  let agentState = null;
  let agentStreamingText = '';
  let agentSplitWebView = false;
  let agentOutgoingOpen = false;
  const lastHtml = new Map();

  let rapidMode = {
    active: false,
    mode: 'stream', // 'stream' | 'walkthrough'
    queueIds: [],
    queueIndex: 0,
    currentAccountId: null
  };

  const $ = (id) => document.getElementById(id);

  const sidebarEl = $('sidebar');
  const providerListEl = $('provider-list');
  const accountsListEl = $('accounts-list');
  const searchWrapEl = $('search-wrap');
  const searchInputEl = $('account-search');
  const smartSwitchSubEl = $('smart-switch-sub');
  const limitHitBtn = $('btn-limit-hit-next');

  const topProviderDotEl = $('top-provider-dot');
  const topProviderNameEl = $('top-provider-name');
  const topAccountNameEl = $('top-account-name');
  const topUsageBadgeEl = $('top-usage-badge');
  const topSignInBtn = $('top-google-sso');
  const topProjectPillBtn = $('top-project-pill');
  const topProjectDotEl = $('top-project-dot');
  const topProjectNameEl = $('top-project-name');

  const tabBtnAccounts = $('tab-btn-accounts');
  const tabBtnProjects = $('tab-btn-projects');
  const tabBtnAgent = $('tab-btn-agent');
  const tabAccountsCountEl = $('tab-accounts-count');
  const tabProjectsCountEl = $('tab-projects-count');
  const sidebarPaneAccounts = $('sidebar-pane-accounts');
  const sidebarPaneProjects = $('sidebar-pane-projects');
  const sidebarPaneAgent = $('sidebar-pane-agent');
  const activeContextCardEl = $('active-context-card');
  const projectsSidebarListEl = $('projects-sidebar-list');

  const agentFolderCardEl = $('agent-folder-card');
  const agentEngineCardEl = $('agent-engine-card');
  const agentSidebarListEl = $('agent-sidebar-list');
  const stageSplitEl = $('stage-split');
  const agentWorkspaceEl = $('agent-workspace');
  const agentHeaderFolderEl = $('agent-header-folder');
  const agentHeaderPathEl = $('agent-header-path');
  const agentActivityBadgeEl = $('agent-activity-badge');
  const agentOutgoingToggleBtn = $('btn-agent-outgoing-toggle');
  const agentToggleSplitBtn = $('btn-agent-toggle-split');
  const agentSwitchDirectBtn = $('btn-agent-switch-direct');
  const agentFreshChatBtn = $('btn-agent-fresh-chat');
  const sidebarResizerEl = $('sidebar-resizer');
  const agentSplitResizerEl = $('agent-split-resizer');
  const agentOutgoingDrawerEl = $('agent-outgoing-drawer');
  const agentOutgoingListEl = $('agent-outgoing-list');
  const agentChatFeedEl = $('agent-chat-feed');
  const agentPlanCardEl = $('agent-plan-card');
  const agentPlanSummaryEl = $('agent-plan-summary');
  const agentPlanBadgeEl = $('agent-plan-badge');
  const agentPlanOpsEl = $('agent-plan-ops');
  const agentRosterPillsEl = $('agent-roster-pills');
  const chkAgentTokenSaver = $('chk-agent-tokensaver');
  const chkAgentAutoApply = $('chk-agent-autoapply');
  const chkAgentWatchDirect = $('chk-agent-watch-direct');
  const agentCmdCardEl = $('agent-cmd-card');
  const agentCmdReasonEl = $('agent-cmd-reason');
  const agentCmdRiskEl = $('agent-cmd-risk');
  const agentCmdCodeEl = $('agent-cmd-code');
  const agentDirectDraftBarEl = $('agent-direct-draft-bar');
  const agentDirectDraftTitleEl = $('agent-direct-draft-title');
  const agentDirectDraftFilesEl = $('agent-direct-draft-files');
  const agentPromptInputEl = $('agent-prompt-input');
  const agentComposerHintEl = $('agent-composer-hint');
  const agentSendBtn = $('btn-agent-send');
  const agentStopBtn = $('btn-agent-stop');

  const agentTopBarEl = $('agent-top-bar');
  const agentTopDotEl = $('agent-top-dot');
  const agentTopFolderBtn = $('agent-top-folder');
  const agentTopStatsEl = $('agent-top-stats');
  const agentTopActivityEl = $('agent-top-activity');
  const chkAgentTopTokenSaver = $('chk-agent-top-tokensaver');
  const chkAgentTopAutoApply = $('chk-agent-top-autoapply');
  const btnAgentTopFreshChat = $('btn-agent-top-fresh-chat');
  const btnAgentTopUndo = $('btn-agent-top-undo');
  const btnAgentTopStop = $('btn-agent-top-stop');
  const btnAgentTopToggle = $('btn-agent-top-toggle');
  const btnAgentTopSwitchLayout = $('btn-agent-top-switch-layout');

  const agentTopDockEl = $('agent-top-dock');
  const agentTopPlanEl = $('agent-top-plan');
  const agentTopPlanSummaryEl = $('agent-top-plan-summary');
  const agentTopPlanBadgeEl = $('agent-top-plan-badge');
  const agentTopPlanOpsEl = $('agent-top-plan-ops');
  const agentTopCmdEl = $('agent-top-cmd');
  const agentTopCmdReasonEl = $('agent-top-cmd-reason');
  const agentTopCmdRiskEl = $('agent-top-cmd-risk');
  const agentTopCmdCodeEl = $('agent-top-cmd-code');
  const agentTopDraftEl = $('agent-top-draft');
  const agentTopDraftTitleEl = $('agent-top-draft-title');
  const agentTopDraftFilesEl = $('agent-top-draft-files');
  const agentTopResultEl = $('agent-top-result');
  const agentTopResultBodyEl = $('agent-top-result-body');

  const interruptedBannerEl = $('interrupted-banner');
  const interruptedBannerTitleEl = $('interrupted-banner-title');
  const interruptedBannerDescEl = $('interrupted-banner-desc');
  const rapidBannerEl = $('rapid-banner');
  const rapidBannerTitleEl = $('rapid-banner-title');
  const rapidBannerDescEl = $('rapid-banner-desc');
  const rapidNextBtn = $('btn-rapid-next');
  const limitBannerEl = $('limit-banner');
  const limitBannerTitleEl = $('limit-banner-title');
  const limitBannerDescEl = $('limit-banner-desc');
  const browserAuthBannerEl = $('browser-auth-banner');
  const browserAuthTitleEl = $('browser-auth-title');
  const browserAuthPillsEl = $('browser-auth-pills');

  const ssoConnectCalloutEl = $('sso-connect-callout');
  const ssoPendingChipEl = $('sso-pending-chip');
  const ssoBatchBannerEl = $('sso-batch-banner');
  const ssoBatchTitleEl = $('sso-batch-title');
  const ssoBatchDescEl = $('sso-batch-desc');
  const ssoBatchRetryBtn = $('btn-sso-batch-retry');

  const connectivityBannerEl = $('connectivity-banner');
  const connectivityBannerTitleEl = $('connectivity-banner-title');
  const connectivityBannerDescEl = $('connectivity-banner-desc');
  const connectivityBannerCodeEl = $('connectivity-banner-code');
  const connectivityDismissBtn = $('btn-connectivity-dismiss');
  const pageHealthBannerEl = $('page-health-banner');
  const pageHealthTitleEl = $('page-health-title');
  const pageHealthDescEl = $('page-health-desc');
  let pageHealthEntries = [];
  const dismissedPageHealthKeys = new Set();

  let ssoBatchState = { active: false };
  let connectivityState = { online: navigator.onLine !== false, activeViewError: null, popupError: null };
  let dismissedConnectivityKey = '';

  const stageEl = $('webview-stage');
  const stageSpinnerEl = $('stage-spinner');
  const stageStatusTextEl = $('stage-status-text');
  const overlayBackdropEl = $('overlay-backdrop');
  const toastContainerEl = $('toast-container');

  /* ---------- helpers ---------- */

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /** Friendly wait time, updated once a minute: "4h 59m", "12 min", "under a minute" */
  function formatWait(ms) {
    if (!ms || ms <= 0) return 'now';
    const mins = Math.ceil(ms / 60000);
    if (mins <= 1) return 'under a minute';
    if (mins < 60) return `${mins} min`;
    return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
  }

  function plural(n, word) {
    return `${n} ${word}${n === 1 ? '' : 's'}`;
  }

  function getInitials(label) {
    const clean = String(label || 'A').trim();
    if (!clean) return 'A';
    const m = clean.match(/^Account\s+(\d+)$/i);
    if (m) return `A${m[1]}`;
    const parts = clean.split(/[\s@._-]+/).filter(Boolean);
    if (parts.length >= 2 && !clean.includes('@')) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  }

  /** Only touch the DOM when the markup actually changed (keeps hover states and avoids flicker) */
  function renderCommandRisk(el, risk) {
    if (!el) return;
    const reasons = risk && Array.isArray(risk.reasons) ? risk.reasons : [];
    el.classList.toggle('hidden', reasons.length === 0);
    el.classList.toggle('notice', Boolean(risk) && risk.level !== 'high');
    setHtml(el, reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join(''));
  }

  async function approvePendingCommand() {
    const cmd = agentState && agentState.pendingCommand;
    if (!cmd) return;
    let confirmedHighRisk = false;
    if (cmd.risk && cmd.risk.level === 'high') {
      const list = (cmd.risk.reasons || []).map((r) => `- ${r}`).join('\n');
      confirmedHighRisk = window.confirm(
        `This command may be dangerous:\n${list}\n\nRun it anyway?\n\n${String(cmd.command || '').slice(0, 600)}`
      );
      if (!confirmedHighRisk) return;
    }
    await window.aiHub.agentRespondCommand(cmd.cmdId, true, { confirmedHighRisk });
  }

  function setHtml(el, html) {
    if (lastHtml.get(el) === html) return;
    lastHtml.set(el, html);
    el.innerHTML = html;
  }

  function showToast(message, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    toastContainerEl.appendChild(el);
    setTimeout(() => el.classList.add('leaving'), 3600);
    setTimeout(() => el.remove(), 3900);
  }

  function getAgentWorkspaceVisibility() {
    if (!agentState) {
      return { showWorkspace: false, showWebView: true, splitMode: false, isDirectMode: true };
    }
    const isAgentTab = activeSidebarTab === 'agent';
    const isApiMode = agentState.transport === 'api';
    if (isApiMode) {
      const showWorkspace = isAgentTab;
      const showWebView = !showWorkspace || agentSplitWebView;
      return { showWorkspace, showWebView, splitMode: showWorkspace && showWebView, isDirectMode: false };
    }
    const isSplitLayout = agentState.layoutMode === 'split';
    if (isSplitLayout && (isAgentTab || Boolean(agentState.workspaceDir))) {
      const showWebView = agentSplitWebView;
      return { showWorkspace: true, showWebView, splitMode: showWebView, isDirectMode: false };
    }
    return { showWorkspace: false, showWebView: true, splitMode: false, isDirectMode: true };
  }

  function syncStageBounds() {
    const vis = getAgentWorkspaceVisibility();
    const hideWebView = Boolean(activeModalId) || !vis.showWebView;
    const rect = stageEl.getBoundingClientRect();
    window.aiHub.setLayoutMetrics({
      x: rect.left,
      y: rect.top,
      width: rect.width,
      height: rect.height,
      overlayOpen: hideWebView
    });
  }

  function openModal(modalId) {
    activeModalId = modalId;
    overlayBackdropEl.classList.remove('hidden');
    for (const card of overlayBackdropEl.querySelectorAll('.modal-card')) {
      card.classList.toggle('hidden', card.id !== modalId);
    }
    syncStageBounds();
  }

  function closeModal() {
    activeModalId = null;
    overlayBackdropEl.classList.add('hidden');
    for (const card of overlayBackdropEl.querySelectorAll('.modal-card')) {
      card.classList.add('hidden');
    }
    syncStageBounds();
  }

  function getActiveAccount(snap = snapshot) {
    if (!snap) return null;
    const activeId = snap.activeAccountByProvider[snap.activeProvider];
    return snap.accounts.find((a) => a.id === activeId) || snap.accounts[0] || null;
  }

  function providerName(pid) {
    return (snapshot && snapshot.providers[pid] && snapshot.providers[pid].name) || 'AI';
  }

  /** Live status of an account on one AI, in plain words */
  function describeAccount(acct, pid) {
    const base = acct.providerStats[pid];
    const now = Date.now();
    if (!base || !base.signedIn) {
      return { kind: 'signedout', short: 'Not signed in', long: 'Not signed in' };
    }
    if (base.status === 'cooldown' && base.resetsAt && base.resetsAt > now) {
      const wait = formatWait(base.resetsAt - now);
      if (base.cooldownSource === 'estimate') {
        // The AI did not say when messages come back: this is our guess from the usual limit window
        return {
          kind: 'cooldown',
          short: `Back in about ${wait}`,
          long: `Out of messages, back in about ${wait} (estimated: ${providerName(pid)} didn't say exactly when)`
        };
      }
      return { kind: 'cooldown', short: `Back in ${wait}`, long: `Out of messages, back in ${wait}` };
    }
    if (base.status === 'used' && base.fullyFreshAt && base.fullyFreshAt > now) {
      const pct = base.remoteUsage && base.remoteUsage.percent != null ? `${base.remoteUsage.percent}% used` : null;
      const text = pct || (base.windowCount > 0 ? `${plural(base.windowCount, 'message')} sent` : 'In use');
      return { kind: 'used', short: text, long: text };
    }
    return { kind: 'fresh', short: 'Ready', long: 'Ready' };
  }

  function summarizeProvider(pid) {
    const s = { total: 0, signedIn: 0, ready: 0, resting: 0 };
    if (!snapshot) return s;
    for (const acct of snapshot.accounts) {
      if (acct.enabledProviders && acct.enabledProviders[pid] === false) continue;
      s.total++;
      const d = describeAccount(acct, pid);
      if (d.kind === 'signedout') continue;
      s.signedIn++;
      if (d.kind === 'cooldown') s.resting++;
      else s.ready++;
    }
    return s;
  }

  /* ---------- rendering ---------- */

  function renderProviders() {
    const activePid = snapshot.activeProvider;
    const html = PROVIDER_IDS.map((pid) => {
      const p = snapshot.providers[pid];
      const sum = summarizeProvider(pid);
      let badgeClass = 'muted';
      let badgeText = 'Not signed in';
      if (sum.signedIn > 0 && sum.ready === 0) {
        badgeClass = 'none';
        badgeText = 'All out';
      } else if (sum.ready > 0) {
        badgeClass = '';
        badgeText = `${sum.ready} ready`;
      }
      const tip = sum.signedIn === 0
        ? `${p.name}: no account signed in yet`
        : `${p.name}: ${sum.ready} of ${sum.signedIn} signed-in accounts can be used now`;
      return `
        <button class="provider-card ${pid === activePid ? 'active' : ''}" data-provider-id="${pid}"
                style="--provider-color: ${p.color}" title="${escapeHtml(tip)}">
          <div class="provider-left">
            <div class="provider-icon">${PROVIDER_SVGS[pid]}</div>
            <div class="provider-meta">
              <span class="provider-name">${escapeHtml(p.name)}${p.beta ? ' <span class="provider-beta" title="New in AI Account Hub: some automatic features may not work yet">Beta</span>' : ''}</span>
              <span class="provider-window">${escapeHtml(p.maker || '')}</span>
            </div>
          </div>
          <span class="provider-badge ${badgeClass}">${badgeText}</span>
        </button>`;
    }).join('');
    setHtml(providerListEl, html);
    fitProviderListToThree();
    // Only scroll when the selected AI changes, so routine refreshes don't undo the user's scrolling
    if (activePid !== lastRevealedProviderId) {
      lastRevealedProviderId = activePid;
      revealActiveProviderCard();
    }
  }

  // The sidebar shows three AIs at a time; the others scroll, so the switch box and the
  // account list below stay in view. Heights are measured because collapsed cards are shorter.
  const VISIBLE_PROVIDER_CARDS = 3;
  let lastRevealedProviderId = null;

  function fitProviderListToThree() {
    const cards = providerListEl.querySelectorAll('.provider-card');
    if (cards.length <= VISIBLE_PROVIDER_CARDS) {
      providerListEl.style.maxHeight = '';
      updateProviderListFade();
      return;
    }
    const first = cards[0];
    const last = cards[VISIBLE_PROVIDER_CARDS - 1];
    if (!first.offsetHeight) return; // not laid out yet (hidden); the resize observer retries
    const height = last.offsetTop + last.offsetHeight - first.offsetTop;
    const next = `${Math.ceil(height)}px`;
    if (providerListEl.style.maxHeight !== next) providerListEl.style.maxHeight = next;
    updateProviderListFade();
  }

  function revealActiveProviderCard() {
    const active = providerListEl.querySelector('.provider-card.active');
    if (!active) return;
    // Scroll only the list (not the whole sidebar) so the selected AI is visible, e.g. after Alt+6
    const listTop = providerListEl.scrollTop;
    const listBottom = listTop + providerListEl.clientHeight;
    const cardTop = active.offsetTop - providerListEl.firstElementChild.offsetTop;
    const cardBottom = cardTop + active.offsetHeight;
    if (cardTop < listTop) providerListEl.scrollTop = cardTop;
    else if (cardBottom > listBottom) providerListEl.scrollTop = cardBottom - providerListEl.clientHeight;
    updateProviderListFade();
  }

  function updateProviderListFade() {
    const { scrollTop, scrollHeight, clientHeight } = providerListEl;
    providerListEl.classList.toggle('more-above', scrollTop > 1);
    providerListEl.classList.toggle('more-below', scrollTop + clientHeight < scrollHeight - 1);
  }

  providerListEl.addEventListener('scroll', updateProviderListFade, { passive: true });
  if (typeof ResizeObserver === 'function') {
    // Card sizes change when the sidebar is collapsed, resized or the window zooms
    // Resize on the next frame, not inside the observer callback (avoids a "ResizeObserver loop" warning)
    let fitFrame = 0;
    new ResizeObserver(() => {
      cancelAnimationFrame(fitFrame);
      fitFrame = requestAnimationFrame(fitProviderListToThree);
    }).observe(providerListEl.parentElement);
  }

  function renderSwitchBox() {
    const pid = snapshot.activeProvider;
    const sum = summarizeProvider(pid);
    const acct = getActiveAccount();
    const name = providerName(pid);

    if (snapshot.accounts.length < 2) {
      smartSwitchSubEl.textContent = 'Add a second account to switch';
    } else if (sum.signedIn === 0) {
      smartSwitchSubEl.textContent = `No account signed in to ${name} yet`;
    } else if (sum.ready === 0) {
      smartSwitchSubEl.textContent = 'All accounts are out of messages';
    } else {
      smartSwitchSubEl.textContent = `${sum.ready} of ${sum.signedIn} accounts ready`;
    }

    const d = acct ? describeAccount(acct, pid) : { kind: 'signedout' };
    const canMark = d.kind === 'fresh' || d.kind === 'used';
    limitHitBtn.disabled = !canMark;
    limitHitBtn.title = canMark
      ? 'Use this when the AI says you have no messages left. This account will rest, and you\'ll move to the next one (Alt+L)'
      : (d.kind === 'cooldown'
        ? 'This account is already resting'
        : 'Sign in to this account first');
  }

  function renderAccounts() {
    const pid = snapshot.activeProvider;
    const activeAcct = getActiveAccount();
    sidebarEl.style.setProperty('--active-provider-color', snapshot.providers[pid].color);
    sidebarEl.classList.toggle('collapsed', Boolean(snapshot.preferences.sidebarCollapsed));

    searchWrapEl.classList.toggle('hidden', snapshot.accounts.length < 6 && !searchQuery);
    tabAccountsCountEl.textContent = String(snapshot.accounts.length);

    // Count accounts that have Google SSO cookies ready but still need Claude or ChatGPT login
    let ssoPendingLogins = 0;
    for (const a of snapshot.accounts) {
      if (a.authStatus && a.authStatus.google) {
        if ((!a.enabledProviders || a.enabledProviders.claude !== false) && !a.authStatus.claude) ssoPendingLogins++;
        if ((!a.enabledProviders || a.enabledProviders.gpt !== false) && !a.authStatus.gpt) ssoPendingLogins++;
      }
    }
    const showSsoCallout = ssoPendingLogins > 0 && !ssoBatchState.active;
    ssoConnectCalloutEl.classList.toggle('hidden', !showSsoCallout);
    if (showSsoCallout) {
      ssoPendingChipEl.textContent = `${ssoPendingLogins} login${ssoPendingLogins === 1 ? '' : 's'}`;
    }

    const filtered = snapshot.accounts.filter((acct) => {
      if (acct.enabledProviders && acct.enabledProviders[pid] === false) return false;
      if (searchQuery) {
        const hay = `${acct.label} ${acct.email}`.toLowerCase();
        if (!hay.includes(searchQuery.toLowerCase())) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      setHtml(accountsListEl, `<div class="empty-note">No accounts match "${escapeHtml(searchQuery)}".</div>`);
      return;
    }

    const html = filtered.map((acct) => {
      const isActive = activeAcct && acct.id === activeAcct.id;
      const d = describeAccount(acct, pid);
      const showEmail = acct.email && acct.email !== acct.label;

      let inlineAction = '';
      if (d.kind === 'signedout') {
        inlineAction = `<button class="inline-action-btn attention" data-action="sign-in" data-id="${acct.id}" title="Sign in to this account">Sign in</button>`;
      } else if (d.kind === 'cooldown') {
        inlineAction = `<button class="inline-action-btn" data-action="clear-cooldown" data-id="${acct.id}" title="Already has messages again? Mark it as ready">Ready now</button>`;
      }

      return `
        <div class="account-card ${isActive ? 'active' : ''} ${d.kind}" data-account-id="${acct.id}"
             title="${escapeHtml(acct.label)}${showEmail ? ` (${escapeHtml(acct.email)})` : ''}: ${escapeHtml(d.long)}">
          <span class="acct-dot ${d.kind}" aria-hidden="true"></span>
          <span class="acct-rail-chip" aria-hidden="true">${escapeHtml(getInitials(acct.label))}</span>
          <div class="acct-main">
            <span class="acct-name">${escapeHtml(acct.label)}</span>
            <span class="status-tag ${d.kind}">${escapeHtml(d.short)}</span>
          </div>
          ${inlineAction}
          <div class="acct-actions">
            ${d.kind !== 'signedout' ? `<button class="mini-action-btn" data-action="sign-in" data-id="${acct.id}" title="Sign in again">${ICONS.key}</button>` : ''}
            <button class="mini-action-btn" data-action="edit" data-id="${acct.id}" title="Rename">${ICONS.pencil}</button>
            <button class="mini-action-btn danger" data-action="delete" data-id="${acct.id}" title="Remove this account">${ICONS.trash}</button>
          </div>
        </div>`;
    }).join('');
    setHtml(accountsListEl, html);
  }

  function renderTopBar() {
    const pid = snapshot.activeProvider;
    const prov = snapshot.providers[pid];
    const acct = getActiveAccount();

    topProviderDotEl.style.background = prov.color;
    topProviderNameEl.textContent = prov.name;
    topAccountNameEl.textContent = acct ? acct.label : 'No account';

    const d = acct ? describeAccount(acct, pid) : { kind: 'signedout', long: 'Not signed in' };
    topUsageBadgeEl.className = `top-usage-badge ${d.kind}`;
    topUsageBadgeEl.textContent = d.long;

    // Only show "Sign in" when the current account needs it
    const needsSignIn = d.kind === 'signedout' && !browserAuthStatus.active && !ssoBatchState.active;
    topSignInBtn.classList.toggle('hidden', !needsSignIn);

    const ctxSnap = snapshot.context;
    const isProject = Boolean(ctxSnap && ctxSnap.activeMode === 'project' && ctxSnap.activeContext);
    topProjectPillBtn.classList.toggle('hidden', !isProject);
    if (isProject) {
      topProjectDotEl.style.background = ctxSnap.activeContext.color || '#475569';
      topProjectNameEl.textContent = `Project: ${ctxSnap.activeContext.name}`;
    }
  }

  function renderInterruptedBanner() {
    const activeCtx = snapshot.context && snapshot.context.activeContext;
    const interrupted = activeCtx && activeCtx.lastInterruptedTurn;
    const pending = activeCtx && activeCtx.pendingHandoff;
    if (!interrupted && !pending) {
      interruptedBannerEl.classList.add('hidden');
      return;
    }
    interruptedBannerEl.classList.remove('hidden');
    const activePid = snapshot.activeProvider;
    const activeAcct = getActiveAccount();
    const provId = (interrupted && interrupted.providerId) || (pending && pending.sourceProviderId) || activePid;
    const provLabel = providerName(provId);
    const sourceAcctId = (pending && pending.sourceAccountId) || (interrupted && interrupted.accountId) || null;
    const isStillOnSourceAcct = Boolean(activeAcct && sourceAcctId === activeAcct.id && provId === activePid);
    const sum = summarizeProvider(activePid);
    const hasOtherReady = Boolean(
      isStillOnSourceAcct &&
      snapshot.accounts.some((a) => {
        if (a.id === activeAcct.id) return false;
        const d = describeAccount(a, activePid);
        return d.kind !== 'cooldown' && d.kind !== 'signedout';
      })
    );

    const resumeBtn = $('btn-resume-interrupted');
    if (pending && pending.interruptedByAppClose) {
      interruptedBannerTitleEl.textContent = `${provLabel} handoff was interrupted before finishing`;
    } else {
      interruptedBannerTitleEl.textContent = `${provLabel}'s last answer was cut off`;
    }

    if (hasOtherReady) {
      interruptedBannerDescEl.textContent = `${activeAcct.label} hit its limit. Click "Switch & continue" to resume where you left off on your next account.`;
      if (!resumeBtn.disabled) resumeBtn.textContent = 'Switch & continue';
    } else if (activeAcct && isStillOnSourceAcct && sum.ready === 0) {
      interruptedBannerDescEl.textContent = `All ${providerName(activePid)} accounts are resting. Switch to another AI above, or wait and click "Continue here".`;
      if (!resumeBtn.disabled) resumeBtn.textContent = 'Continue here';
    } else {
      interruptedBannerDescEl.textContent = `We saved what was written so far. Click "Continue here" to finish where you left off${activeAcct ? ` on ${activeAcct.label}` : ''}.`;
      if (!resumeBtn.disabled) resumeBtn.textContent = 'Continue here';
    }
  }

  function renderBrowserAuthBanner() {
    if (!browserAuthStatus || !browserAuthStatus.active) {
      browserAuthBannerEl.classList.add('hidden');
      return;
    }
    browserAuthBannerEl.classList.remove('hidden');
    const acct = snapshot && snapshot.accounts.find((a) => a.id === browserAuthStatus.accountId);
    const name = acct ? acct.label : (browserAuthStatus.accountLabel || 'your account');
    const browserName = browserAuthStatus.browserName || 'browser';
    browserAuthTitleEl.textContent = `Sign in to "${name}" in the ${browserName} window that opened`;
    const subEl = $('browser-auth-sub');
    if (browserAuthStatus.problem === 'app-bound') {
      subEl.textContent = `${browserName} keeps its logins locked, so this app can't use them. Please choose Edge, Brave or Firefox in Settings and try again.`;
    } else if (browserAuthStatus.engine === 'chromium') {
      subEl.textContent = 'When you\'re finished, close that browser window (or click Done). You\'ll be signed in here right after.';
    } else {
      subEl.textContent = 'You\'ll be signed in here automatically. Click Done when you\'re finished.';
    }

    const auth = { ...(browserAuthStatus.auth || {}), ...((acct && acct.authStatus) || {}) };
    const items = [
      { label: 'Google / Gemini', ok: Boolean(auth.google) },
      { label: 'Claude', ok: Boolean(auth.claude) },
      { label: 'ChatGPT', ok: Boolean(auth.gpt) }
    ];
    setHtml(browserAuthPillsEl, items.map((it) =>
      `<span class="sso-pill ${it.ok ? 'provider-ok' : ''}">${it.ok ? ICONS.check : ''}${it.label}</span>`
    ).join(''));
  }

  function renderRapidBanner() {
    // While the browser window is open, the sign-in banner explains what to do
    if (!rapidMode.active || browserAuthStatus.active) {
      rapidBannerEl.classList.add('hidden');
      return;
    }
    rapidBannerEl.classList.remove('hidden');
    const acct = snapshot.accounts.find((a) => a.id === rapidMode.currentAccountId) || getActiveAccount();
    const signedIn = acct && (acct.authStatus.google || acct.authStatus.claude || acct.authStatus.gpt);

    if (rapidMode.mode === 'walkthrough') {
      const total = rapidMode.queueIds.length;
      const stepNum = Math.min(total, rapidMode.queueIndex + 1);
      rapidBannerTitleEl.textContent = `Account ${stepNum} of ${total}: ${acct ? acct.label : ''}`;
      rapidBannerDescEl.textContent = signedIn ? 'Signed in. Go to the next one when you are ready.' : 'Finish signing in on the page below, then go to the next one.';
      rapidNextBtn.textContent = stepNum < total ? 'Next account' : 'Finish';
    } else {
      rapidBannerTitleEl.textContent = signedIn ? `"${acct.label}" is signed in` : `Signing in to "${acct ? acct.label : 'new account'}"`;
      rapidBannerDescEl.textContent = signedIn
        ? 'Want to add another account?'
        : 'Finish signing in on the page below. If you used your email, check your inbox for the code.';
      rapidNextBtn.textContent = 'Add another';
    }
  }

  function renderProjectsTab() {
    if (!snapshot.context) return;
    const ctxSnap = snapshot.context;
    const activeCtx = ctxSnap.activeContext;
    const projects = ctxSnap.projects || [];

    tabProjectsCountEl.textContent = String(projects.length);
    tabBtnAccounts.classList.toggle('active', activeSidebarTab === 'accounts');
    tabBtnAccounts.setAttribute('aria-selected', String(activeSidebarTab === 'accounts'));
    tabBtnProjects.classList.toggle('active', activeSidebarTab === 'projects');
    tabBtnProjects.setAttribute('aria-selected', String(activeSidebarTab === 'projects'));
    tabBtnAgent.classList.toggle('active', activeSidebarTab === 'agent');
    tabBtnAgent.setAttribute('aria-selected', String(activeSidebarTab === 'agent'));
    sidebarPaneAccounts.classList.toggle('hidden', activeSidebarTab !== 'accounts');
    sidebarPaneProjects.classList.toggle('hidden', activeSidebarTab !== 'projects');
    sidebarPaneAgent.classList.toggle('hidden', activeSidebarTab !== 'agent');

    const isProject = ctxSnap.activeMode === 'project';
    const hasUnsaved = !isProject && ctxSnap.unsavedEphemeral && ctxSnap.unsavedEphemeral.hasData;
    const metrics = [
      activeCtx.artifactCount ? plural(activeCtx.artifactCount, 'file') : null,
      plural(activeCtx.turnCount || 0, 'message')
    ].filter(Boolean).join(' · ');

    setHtml(activeContextCardEl, `
      <div class="active-ctx-top">
        <div class="active-ctx-title">
          <span class="provider-dot" style="background:${isProject ? escapeHtml(activeCtx.color || '#475569') : '#71768a'}"></span>
          <span>${escapeHtml(isProject ? activeCtx.name : 'Current chat')}</span>
        </div>
        <span class="sso-pill ${isProject ? 'provider-ok' : ''}">${isProject ? 'Open now' : 'Not saved'}</span>
      </div>
      <div class="active-ctx-metrics">${escapeHtml(metrics)}</div>
      <div class="active-ctx-actions">
        ${isProject
          ? '<button class="banner-btn" data-ctx-card-action="leave" type="button">Close project</button>'
          : (hasUnsaved ? '<button class="banner-btn primary" data-ctx-card-action="promote" type="button">Save as project</button>' : '')}
        <button class="banner-btn" data-ctx-card-action="inspect" type="button">See saved work</button>
      </div>
    `);

    if (projects.length === 0) {
      setHtml(projectsSidebarListEl, '<div class="empty-note">No projects yet.</div>');
      return;
    }

    setHtml(projectsSidebarListEl, projects.map((proj) => {
      const isActive = isProject && ctxSnap.activeProjectId === proj.id;
      const statusParts = [];
      if (proj.artifactCount) statusParts.push(plural(proj.artifactCount, 'file'));
      statusParts.push(plural(proj.turnCount || 0, 'message'));
      if (proj.hasInterruptedTurn || proj.hasPendingHandoff) statusParts.push('Resume ready');
      return `
        <div class="account-card project-card ${isActive ? 'active' : ''}" data-select-project-id="${proj.id}"
             title="${escapeHtml(proj.name)}${proj.objective ? `: ${escapeHtml(proj.objective)}` : ''}">
          <span class="acct-dot" style="background:${escapeHtml(proj.color || '#475569')}" aria-hidden="true"></span>
          <span class="acct-rail-chip" aria-hidden="true">${escapeHtml(getInitials(proj.name))}</span>
          <div class="acct-main">
            <span class="acct-name">${escapeHtml(proj.name)}</span>
            <span class="status-tag used">${escapeHtml(statusParts.join(' · '))}</span>
          </div>
          <div class="acct-actions">
            <button class="mini-action-btn" data-proj-action="inspect" data-id="${proj.id}" title="See saved work">${ICONS.open}</button>
            <button class="mini-action-btn danger" data-proj-action="delete" data-id="${proj.id}" title="Delete project">${ICONS.trash}</button>
          </div>
        </div>`;
    }).join(''));
  }

  function getActiveConnectivityBannerData() {
    const isOffline = connectivityState.online === false || navigator.onLine === false;
    if (isOffline) {
      return {
        key: 'offline',
        title: 'No internet connection',
        message: 'You appear to be offline. Pages and automatic sign-in cannot load until your Wi-Fi, Ethernet, or VPN reconnects.',
        codeLabel: 'Offline'
      };
    }
    const err = connectivityState.popupError || connectivityState.activeViewError;
    if (!err) return null;
    return {
      key: `${err.viewKey || 'popup'}::${err.timestamp || ''}::${err.codeLabel || err.kind}`,
      title: err.title || 'Connectivity issue',
      message: err.message || 'Check your internet connection or VPN and try again.',
      codeLabel: err.codeLabel || ''
    };
  }

  function renderConnectivityBanner() {
    const data = getActiveConnectivityBannerData();
    if (!data || data.key === dismissedConnectivityKey) {
      connectivityBannerEl.classList.add('hidden');
      return;
    }
    connectivityBannerEl.classList.remove('hidden');
    connectivityBannerTitleEl.textContent = data.title;
    connectivityBannerDescEl.textContent = data.message;
    if (data.codeLabel) {
      connectivityBannerCodeEl.textContent = data.codeLabel;
      connectivityBannerCodeEl.classList.remove('hidden');
    } else {
      connectivityBannerCodeEl.textContent = '';
      connectivityBannerCodeEl.classList.add('hidden');
    }
    connectivityDismissBtn.classList.toggle('hidden', data.key === 'offline');
  }

  const PAGE_HEALTH_PARTS = {
    composer: 'the message box',
    userMessage: 'the messages in this chat'
  };

  function getActivePageHealth() {
    if (!snapshot) return null;
    const acct = getActiveAccount();
    if (!acct) return null;
    const viewKey = `${snapshot.activeProvider}::${acct.id}`;
    const entry = pageHealthEntries.find((e) => e.viewKey === viewKey && !e.healthy);
    if (!entry) return null;
    return { ...entry, providerId: snapshot.activeProvider, dismissKey: `${viewKey}::${entry.missing.join(',')}` };
  }

  function renderPageHealthBanner() {
    const data = getActivePageHealth();
    if (!data || dismissedPageHealthKeys.has(data.dismissKey)) {
      pageHealthBannerEl.classList.add('hidden');
      return;
    }
    const name = providerName(data.providerId);
    const parts = data.missing.map((f) => PAGE_HEALTH_PARTS[f] || f).join(' or ');
    pageHealthTitleEl.textContent = `${name} changed its page`;
    pageHealthDescEl.textContent = `The app can't find ${parts}, so Continue here, auto-switch and Agent Mode may not work in ${name} until the app is updated. You can still chat normally.`;
    pageHealthBannerEl.classList.remove('hidden');
  }

  function renderSsoBatchBanner() {
    if (!ssoBatchState || !ssoBatchState.active) {
      ssoBatchBannerEl.classList.add('hidden');
      return;
    }
    ssoBatchBannerEl.classList.remove('hidden');
    const stepInfo = `(${ssoBatchState.stepNumber}/${ssoBatchState.totalSteps})`;
    ssoBatchRetryBtn.classList.toggle('hidden', !ssoBatchState.pausedReason);
    if (ssoBatchState.pausedReason) {
      ssoBatchTitleEl.textContent = `Sign-in paused ${stepInfo}: ${ssoBatchState.providerName} (${ssoBatchState.accountLabel})`;
      ssoBatchDescEl.textContent = `${ssoBatchState.pausedReason}. Click Retry once ready, or Queue continues automatically once signed in.`;
    } else {
      ssoBatchTitleEl.textContent = `Auto-Connecting SSO ${stepInfo}: ${ssoBatchState.providerName} (${ssoBatchState.accountLabel})`;
      ssoBatchDescEl.textContent = 'Signing in automatically with synced Google SSO...';
    }
  }

  function renderAll() {
    if (!snapshot) return;
    renderProviders();
    renderSwitchBox();
    renderAccounts();
    renderProjectsTab();
    renderAgentUi();
    renderTopBar();
    renderConnectivityBanner();
    renderPageHealthBanner();
    renderBrowserAuthBanner();
    renderSsoBatchBanner();
    renderRapidBanner();
    renderInterruptedBanner();
    if (activeModalId === 'modal-project-inspector') {
      renderProjectInspectorContent();
    }
    requestAnimationFrame(syncStageBounds);
  }

  /* ---------- sidebar actions ---------- */

  $('btn-collapse-sidebar').addEventListener('click', () => {
    if (!snapshot) return;
    window.aiHub.updatePreferences({ sidebarCollapsed: !snapshot.preferences.sidebarCollapsed });
  });

  providerListEl.addEventListener('click', (e) => {
    const card = e.target.closest('[data-provider-id]');
    if (!card || !snapshot) return;
    // Update the screen right away, the page follows
    snapshot.activeProvider = card.dataset.providerId;
    renderAll();
    window.aiHub.selectProvider(card.dataset.providerId);
  });

  function startSignIn(accountId) {
    openSignInModal({ accountId });
  }

  accountsListEl.addEventListener('click', async (e) => {
    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn) {
      e.stopPropagation();
      const action = actionBtn.dataset.action;
      const accountId = actionBtn.dataset.id;
      const acct = snapshot.accounts.find((a) => a.id === accountId);
      if (!acct) return;

      if (action === 'sign-in') {
        await startSignIn(acct.id);
      } else if (action === 'clear-cooldown') {
        await window.aiHub.clearCooldown({ accountId, providerId: snapshot.activeProvider });
        showToast(`${acct.label} is ready again`, 'success');
      } else if (action === 'edit') {
        $('edit-account-id').value = acct.id;
        $('edit-account-label').value = acct.label;
        $('edit-account-email').value = acct.email || '';
        openModal('modal-edit-account');
        setTimeout(() => $('edit-account-label').select(), 40);
      } else if (action === 'delete') {
        // Native dialog sits above the page view, so no need to hide it
        if (window.confirm(`Remove "${acct.label}"?\n\nIt will be signed out here. You can add it again later.`)) {
          await window.aiHub.removeAccount(accountId);
          showToast(`Removed ${acct.label}`, 'info');
        }
      }
      return;
    }

    const card = e.target.closest('[data-account-id]');
    if (!card || !snapshot) return;
    const id = card.dataset.accountId;
    if (snapshot.preferences.syncAccountSwitchAcrossProviders) {
      for (const pid of PROVIDER_IDS) snapshot.activeAccountByProvider[pid] = id;
    } else {
      snapshot.activeAccountByProvider[snapshot.activeProvider] = id;
    }
    renderAll();
    window.aiHub.selectAccount(id, snapshot.activeProvider);
  });

  searchInputEl.addEventListener('input', () => {
    searchQuery = searchInputEl.value.trim();
    renderAccounts();
  });

  $('btn-smart-next').addEventListener('click', () => window.aiHub.switchNextAvailable({ markCurrentLimitHit: false }));
  $('top-next-unused').addEventListener('click', () => window.aiHub.switchNextAvailable({ markCurrentLimitHit: false }));
  limitHitBtn.addEventListener('click', () => {
    window.aiHub.switchNextAvailable({ markCurrentLimitHit: true, reason: 'Out of messages (marked by you)' });
  });

  /* ---------- top bar ---------- */

  $('nav-back').addEventListener('click', () => window.aiHub.navigateView('back'));
  $('nav-forward').addEventListener('click', () => window.aiHub.navigateView('forward'));
  $('nav-reload').addEventListener('click', () => window.aiHub.navigateView('reload'));
  $('nav-new-chat').addEventListener('click', async () => {
    await window.aiHub.newChat();
  });
  topProjectPillBtn.addEventListener('click', () => openProjectInspectorModal());
  topSignInBtn.addEventListener('click', () => {
    const acct = getActiveAccount();
    if (acct) startSignIn(acct.id);
  });

  // Full-screen button: icon and tooltip follow the real window state.
  // Our own minimize/close buttons only show in full screen, where the normal title bar is hidden.
  function applyWindowState(state) {
    const isFull = Boolean(state && state.fullscreen);
    document.body.classList.toggle('is-fullscreen', isFull);
    const btn = $('win-fullscreen');
    const label = isFull ? 'Exit full screen (F11)' : 'Full screen (F11)';
    btn.title = label;
    btn.setAttribute('aria-label', label);
  }
  if (window.aiHub.onWindowState) window.aiHub.onWindowState(applyWindowState);
  window.aiHub.windowControl('state').then((isFull) => applyWindowState({ fullscreen: isFull })).catch(() => {});

  $('win-fullscreen').addEventListener('click', async () => {
    const isFull = await window.aiHub.windowControl('toggle-fullscreen');
    applyWindowState({ fullscreen: isFull });
  });
  $('win-minimize').addEventListener('click', () => window.aiHub.windowControl('minimize'));
  $('win-close').addEventListener('click', () => window.aiHub.windowControl('close'));

  $('btn-finish-browser-auth').addEventListener('click', async () => {
    const btn = $('btn-finish-browser-auth');
    btn.disabled = true;
    btn.textContent = 'Finishing...';
    try {
      await window.aiHub.finishBrowserSignIn();
    } finally {
      btn.disabled = false;
      btn.textContent = 'Done';
    }
  });

  /* ---------- add account / sign in ---------- */

  // mode 'add' creates a new account; mode 'signin' signs in an existing one
  let signInTarget = { mode: 'add', accountId: null };
  let signInMethod = 'email';

  async function loadBrowsers() {
    try {
      browsersInfo = await window.aiHub.listBrowsers();
    } catch (_) {
      browsersInfo = { browsers: [], preference: 'auto', selectedId: null };
    }
    return browsersInfo;
  }

  function renderBrowserChoices() {
    const grid = $('add-account-browsers');
    if (browsersInfo.browsers.length === 0) {
      grid.innerHTML = '<div class="empty-note left">No web browser found on this computer. Install Google Chrome, Microsoft Edge or Firefox to use Google sign-in.</div>';
      return;
    }
    grid.innerHTML = browsersInfo.browsers.map((b) => `
      <button type="button" class="browser-choice ${b.id === addAccountBrowserId ? 'selected' : ''}" data-browser-id="${b.id}">
        <span class="browser-choice-name">${escapeHtml(b.name)}</span>
        ${b.isSystemDefault ? '<span class="browser-choice-tag">Your default</span>' : ''}
      </button>
    `).join('');
  }

  function renderSignInMethod() {
    const isGemini = snapshot && snapshot.activeProvider === 'gemini';
    const emailBtn = document.querySelector('.method-choice[data-method="email"]');
    emailBtn.disabled = isGemini;
    const activeMeta = (snapshot && snapshot.providers[snapshot.activeProvider]) || {};
    const notice = activeMeta.notice ? ` ${activeMeta.notice}` : '';
    $('method-email-desc').textContent = isGemini
      ? 'Not available for Gemini. Gemini only works with a Google account.'
      : activeMeta.beta
        ? `Sign in right here on the ${providerName(snapshot.activeProvider)} page, the same way you do in your browser.${notice}`
        : `Sign in right here. Type your email on the ${providerName(snapshot.activeProvider)} page, and it sends you a code to type in.`;
    if (isGemini) signInMethod = 'google';

    document.querySelectorAll('.method-choice').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.method === signInMethod);
    });
    $('browser-picker-wrap').classList.toggle('hidden', signInMethod !== 'google');
    $('btn-confirm-add-account').disabled = signInMethod === 'google' && browsersInfo.browsers.length === 0;
  }

  async function openSignInModal({ accountId = null } = {}) {
    const acct = accountId && snapshot ? snapshot.accounts.find((a) => a.id === accountId) : null;
    signInTarget = { mode: acct ? 'signin' : 'add', accountId: acct ? acct.id : null };
    signInMethod = 'email';

    $('add-account-title').textContent = acct ? `Sign in to "${acct.label}"` : 'Add an account';
    $('add-account-subtitle').textContent = `How do you want to sign in to ${providerName(snapshot.activeProvider)}?`;
    $('add-account-name-wrap').classList.toggle('hidden', Boolean(acct));
    $('add-account-name').value = '';
    $('btn-open-firefox-import').classList.add('hidden');
    $('btn-open-bulk').classList.toggle('hidden', Boolean(acct));
    $('add-account-browsers').innerHTML = '<div class="empty-note left">Looking for browsers...</div>';
    renderSignInMethod();
    openModal('modal-add-account');
    if (!acct) setTimeout(() => $('add-account-name').focus(), 40);

    await loadBrowsers();
    addAccountBrowserId = browsersInfo.selectedId;
    renderBrowserChoices();
    renderSignInMethod();

    // Offer the Firefox shortcut only if Firefox actually has saved AI logins
    if (!acct && browsersInfo.browsers.some((b) => b.id === 'firefox')) {
      try {
        const profiles = await window.aiHub.listFirefoxProfiles();
        const hasLogins = (profiles || []).some((p) => p.auth.any || (p.containers || []).length > 0);
        $('btn-open-firefox-import').classList.toggle('hidden', !hasLogins);
      } catch (_) {}
    }
  }

  document.querySelector('.method-list').addEventListener('click', (e) => {
    const btn = e.target.closest('.method-choice');
    if (!btn || btn.disabled) return;
    signInMethod = btn.dataset.method;
    renderSignInMethod();
  });

  $('add-account-browsers').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-browser-id]');
    if (!btn) return;
    addAccountBrowserId = btn.dataset.browserId;
    renderBrowserChoices();
  });

  async function confirmSignIn() {
    const method = signInMethod;
    const browserId = addAccountBrowserId;
    if (method === 'google' && !browserId) return;
    const label = $('add-account-name').value.trim();
    closeModal();

    // A browser picked here is for this sign-in only; Settings holds the lasting choice

    let accountId = signInTarget.accountId;
    if (signInTarget.mode === 'add') {
      rapidMode = { active: true, mode: 'stream', queueIds: [], queueIndex: 0, currentAccountId: null };
      const res = await window.aiHub.addAccount({ label, source: 'rapid', openGoogleSso: false, reuseUntouchedFirst: true });
      accountId = res && res.account ? res.account.id : null;
      rapidMode.currentAccountId = accountId;
    }
    if (!accountId) return;

    if (method === 'email') {
      await window.aiHub.openLoginPage(accountId);
      showToast('Type your email on the page. Check your inbox for the code.', 'info');
    } else {
      await window.aiHub.openGoogleSignIn(accountId, { browserId });
    }
    renderAll();
  }

  $('btn-add-account').addEventListener('click', () => openSignInModal());
  $('btn-confirm-add-account').addEventListener('click', confirmSignIn);
  $('add-account-name').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') confirmSignIn();
  });

  rapidNextBtn.addEventListener('click', async () => {
    if (rapidMode.mode === 'walkthrough') {
      rapidMode.queueIndex++;
      if (rapidMode.queueIndex >= rapidMode.queueIds.length) {
        rapidMode.active = false;
        renderAll();
        showToast('All done!', 'success');
        return;
      }
      rapidMode.currentAccountId = rapidMode.queueIds[rapidMode.queueIndex];
      openSignInModal({ accountId: rapidMode.currentAccountId });
    } else {
      openSignInModal();
    }
  });

  $('btn-rapid-done').addEventListener('click', () => {
    rapidMode.active = false;
    renderAll();
  });

  /* ---------- bulk add ---------- */

  const bulkTextarea = $('bulk-textarea');
  const bulkPreviewCount = $('bulk-preview-count');

  $('btn-open-bulk').addEventListener('click', () => {
    bulkTextarea.value = '';
    bulkPreviewCount.textContent = '0 accounts';
    openModal('modal-bulk');
    setTimeout(() => bulkTextarea.focus(), 50);
  });

  bulkTextarea.addEventListener('input', () => {
    const lines = bulkTextarea.value.split(/[\r\n,;]+/).map((s) => s.trim()).filter(Boolean);
    bulkPreviewCount.textContent = plural(lines.length, 'account');
  });

  $('btn-confirm-bulk').addEventListener('click', async () => {
    const raw = bulkTextarea.value.trim();
    if (!raw) return;
    const startWalkthrough = $('chk-bulk-walkthrough').checked;
    const res = await window.aiHub.addBulkAccounts(raw);
    closeModal();

    if (res.addedCount > 0) {
      showToast(`Added ${plural(res.addedCount, 'account')}${res.skippedCount ? ` (${res.skippedCount} already existed)` : ''}`, 'success');
      if (startWalkthrough && res.added && res.added.length > 0) {
        rapidMode = {
          active: true,
          mode: 'walkthrough',
          queueIds: res.added.map((a) => a.id),
          queueIndex: 0,
          currentAccountId: res.added[0].id
        };
        renderAll();
        openSignInModal({ accountId: res.added[0].id });
      }
    } else {
      showToast('Those accounts are already added', 'warning');
    }
  });

  /* ---------- Firefox import ---------- */

  function authLabels(auth) {
    return [
      auth.google ? 'Google / Gemini' : null,
      auth.claude ? 'Claude' : null,
      auth.gpt ? 'ChatGPT' : null
    ].filter(Boolean);
  }

  async function openFirefoxImportModal() {
    const listEl = $('firefox-list');
    const confirmBtn = $('btn-confirm-firefox');
    listEl.innerHTML = '<div class="empty-note left">Reading Firefox...</div>';
    confirmBtn.disabled = true;
    openModal('modal-firefox');

    const profiles = await window.aiHub.listFirefoxProfiles();
    const rows = [];
    for (const p of profiles || []) {
      rows.push({ key: p.key, title: p.email || p.iniName, sub: p.email ? `Firefox profile "${p.iniName}"` : 'Firefox profile', auth: p.auth });
      for (const c of p.containers || []) {
        rows.push({ key: c.key, title: c.name, sub: `Container in "${p.iniName}"`, auth: c.auth });
      }
    }
    const usable = rows.filter((r) => r.auth && r.auth.any);
    if (usable.length === 0) {
      listEl.innerHTML = '<div class="empty-note left">Firefox doesn\'t have any Claude, ChatGPT or Google logins saved. Use "Add account" instead.</div>';
      return;
    }
    confirmBtn.disabled = false;
    listEl.innerHTML = usable.map((r) => `
      <label class="ff-item">
        <div class="ff-item-left">
          <input type="checkbox" class="ff-check" value="${escapeHtml(r.key)}" checked />
          <div class="ff-profile-info">
            <span class="ff-profile-name">${escapeHtml(r.title)}</span>
            <span class="ff-meta-line">${escapeHtml(r.sub)}</span>
            <div class="ff-badges">${authLabels(r.auth).map((l) => `<span class="sso-pill provider-ok">${ICONS.check}${l}</span>`).join('')}</div>
          </div>
        </div>
      </label>
    `).join('');
  }

  $('btn-open-firefox-import').addEventListener('click', openFirefoxImportModal);

  $('btn-confirm-firefox').addEventListener('click', async () => {
    const keys = [...document.querySelectorAll('.ff-check:checked')].map((el) => el.value);
    if (keys.length === 0) return;
    const btn = $('btn-confirm-firefox');
    btn.textContent = 'Adding...';
    btn.disabled = true;
    try {
      const res = await window.aiHub.importFirefoxProfilesAsAccounts(keys);
      closeModal();
      showToast(`Added ${plural(res.importedCount, 'account')} from Firefox`, 'success');
    } finally {
      btn.textContent = 'Add selected';
      btn.disabled = false;
    }
  });

  /* ---------- settings ---------- */

  $('btn-open-settings').addEventListener('click', async () => {
    if (!snapshot) return;
    $('settings-providers-grid').innerHTML = PROVIDER_IDS.map((pid) => {
      const p = snapshot.providers[pid];
      const cfg = snapshot.providerSettings[pid];
      return `
        <div class="settings-provider-box">
          <div class="settings-provider-title"><span style="color:${p.color}">${PROVIDER_SVGS[pid]}</span><span>${escapeHtml(p.name)}</span></div>
          <label class="field-label">Wait time (hours)
            <input type="number" step="0.5" min="0.5" max="720" data-setting-hours="${pid}" value="${cfg.limitHours}" />
          </label>
          <label class="field-label">About how many messages
            <input type="number" step="1" min="1" max="5000" data-setting-budget="${pid}" value="${cfg.messageBudget}" />
          </label>
        </div>`;
    }).join('');

    $('pref-autofill-email').checked = Boolean(snapshot.preferences.autoFillLoginEmail);
    $('pref-autoconnect-sso').checked = Boolean(snapshot.preferences.autoConnectSso !== false);
    $('pref-autoswitch-limit').checked = Boolean(snapshot.preferences.autoSwitchOnLimitDetected);
    $('pref-sync-providers').checked = Boolean(snapshot.preferences.syncAccountSwitchAcrossProviders);

    const select = $('pref-signin-browser');
    select.innerHTML = '<option value="auto">Loading...</option>';
    openModal('modal-settings');

    await loadBrowsers();
    const list = browsersInfo.browsers;
    if (list.length === 0) {
      select.innerHTML = '<option value="auto">No browser found</option>';
      select.disabled = true;
    } else {
      select.disabled = false;
      // Your default browser first; no separate "Automatic" entry
      const ordered = [...list].sort((a, b) => Number(b.isSystemDefault) - Number(a.isSystemDefault));
      select.innerHTML = ordered
        .map((b) => `<option value="${b.id}">${escapeHtml(b.name)}${b.isSystemDefault ? ' (your default browser)' : ''}</option>`)
        .join('');
      const saved = list.find((b) => b.id === browsersInfo.preference);
      select.value = saved ? saved.id : (browsersInfo.selectedId || ordered[0].id);
    }
    renderBrowserHint();
  });

  // One short sentence under the browser list explaining what will happen
  function renderBrowserHint() {
    const hint = $('pref-signin-browser-hint');
    const list = browsersInfo.browsers;
    const sys = browsersInfo.systemDefault || {};
    const value = $('pref-signin-browser').value;
    const picked = list.find((b) => b.id === value);
    let text = '';
    if (list.length === 0) {
      text = 'No web browser was found. Install Chrome, Edge or Firefox to sign in with Google. Email sign-in still works.';
    } else if (browsersInfo.preferredMissing) {
      text = `${browsersInfo.preferredName || 'The browser you picked before'} isn't on this computer anymore. Pick another one.`;
    } else if (picked && picked.isSystemDefault) {
      text = 'Your default browser. If you change your default later, the app will follow it.';
    } else if (!sys.installed && sys.name) {
      text = `Your default browser, ${sys.name}, can't be used for Google sign-in, so pick one of these.`;
    } else {
      text = 'Only used for Google sign-in. It opens in a separate window and doesn\'t touch your normal browsing.';
    }
    hint.textContent = text;
  }
  $('pref-signin-browser').addEventListener('change', renderBrowserHint);

  // Keeping your default browser selected means "follow my default", so a later change of default is picked up
  function browserPreferenceToSave() {
    const value = $('pref-signin-browser').value;
    const picked = browsersInfo.browsers.find((b) => b.id === value);
    if (!picked || picked.isSystemDefault) return 'auto';
    return picked.id;
  }

  $('btn-save-settings').addEventListener('click', async () => {
    for (const pid of PROVIDER_IDS) {
      const limitHours = Number(document.querySelector(`[data-setting-hours="${pid}"]`).value);
      const messageBudget = Number(document.querySelector(`[data-setting-budget="${pid}"]`).value);
      await window.aiHub.updateProviderSettings(pid, { limitHours, messageBudget });
    }
    await window.aiHub.updatePreferences({
      autoFillLoginEmail: $('pref-autofill-email').checked,
      autoConnectSso: $('pref-autoconnect-sso').checked,
      autoSwitchOnLimitDetected: $('pref-autoswitch-limit').checked,
      syncAccountSwitchAcrossProviders: $('pref-sync-providers').checked,
      signInBrowser: browserPreferenceToSave()
    });
    closeModal();
    showToast('Settings saved', 'success');
  });

  /* ---------- rename account ---------- */

  async function saveAccountEdit() {
    const accountId = $('edit-account-id').value;
    const label = $('edit-account-label').value.trim();
    const email = $('edit-account-email').value.trim();
    if (accountId) {
      await window.aiHub.updateAccount(accountId, { label, email });
      closeModal();
      showToast('Saved', 'success');
    }
  }
  $('btn-save-account-edit').addEventListener('click', saveAccountEdit);
  $('edit-account-label').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') saveAccountEdit();
  });

  /* ---------- limit / interrupted banners ---------- */

  $('btn-limit-banner-switch').addEventListener('click', () => {
    const resetText = pendingLimitAlert ? pendingLimitAlert.bannerText : null;
    limitBannerEl.classList.add('hidden');
    window.aiHub.switchNextAvailable({
      markCurrentLimitHit: true,
      resetText,
      reason: resetText || 'Out of messages'
    });
    pendingLimitAlert = null;
    requestAnimationFrame(syncStageBounds);
  });

  $('btn-limit-banner-dismiss').addEventListener('click', () => {
    limitBannerEl.classList.add('hidden');
    pendingLimitAlert = null;
    requestAnimationFrame(syncStageBounds);
  });

  const resumeInterruptedBtn = $('btn-resume-interrupted');
  resumeInterruptedBtn.addEventListener('click', async () => {
    if (resumeInterruptedBtn.disabled) return;
    const prevText = resumeInterruptedBtn.textContent;
    resumeInterruptedBtn.disabled = true;
    resumeInterruptedBtn.textContent = 'Continuing...';
    try {
      const res = await window.aiHub.resumeInterruptedTurn();
      if (res && res.ok) {
        showToast('Continuing where you left off', 'success');
      } else {
        showToast((res && res.error) || 'Open a chat first, then try again', 'warning');
      }
    } finally {
      resumeInterruptedBtn.disabled = false;
      resumeInterruptedBtn.textContent = prevText;
      renderInterruptedBanner();
    }
  });

  $('btn-dismiss-interrupted').addEventListener('click', () => window.aiHub.dismissInterruptedTurn());

  /* ---------- modals: shared close ---------- */

  document.querySelectorAll('[data-close-modal]').forEach((btn) => btn.addEventListener('click', closeModal));
  overlayBackdropEl.addEventListener('click', (e) => {
    if (e.target === overlayBackdropEl) closeModal();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeModalId) closeModal();
  });

  $('btn-auto-connect-sso').addEventListener('click', async () => {
    await window.aiHub.startSsoBatchConnect();
  });
  ssoBatchRetryBtn.addEventListener('click', async () => {
    if (window.aiHub.retrySsoBatchStep) {
      await window.aiHub.retrySsoBatchStep();
    }
  });
  $('btn-sso-batch-skip').addEventListener('click', async () => {
    await window.aiHub.skipSsoBatchStep();
  });
  $('btn-sso-batch-stop').addEventListener('click', async () => {
    await window.aiHub.stopSsoBatchConnect();
  });

  $('btn-connectivity-retry').addEventListener('click', async () => {
    dismissedConnectivityKey = '';
    if (window.aiHub.retryActiveView) {
      await window.aiHub.retryActiveView();
    }
  });
  connectivityDismissBtn.addEventListener('click', async () => {
    const data = getActiveConnectivityBannerData();
    if (data) dismissedConnectivityKey = data.key;
    connectivityBannerEl.classList.add('hidden');
    requestAnimationFrame(syncStageBounds);
    if (window.aiHub.dismissConnectivityError) {
      await window.aiHub.dismissConnectivityError();
    }
  });

  $('btn-page-health-report').addEventListener('click', () => {
    const data = getActivePageHealth();
    if (!data) return;
    const name = providerName(data.providerId);
    const title = `${name} page changed: can't find ${data.missing.join(', ')}`;
    const summary = `The app showed "${name} changed its page". Missing: ${data.missing.join(', ')}.`;
    const url = 'https://github.com/hubforge-labs/ai-account-hub/issues/new'
      + `?template=bug_report.yml&title=${encodeURIComponent(title)}&summary=${encodeURIComponent(summary)}`;
    window.open(url, '_blank');
  });
  $('btn-page-health-dismiss').addEventListener('click', () => {
    const data = getActivePageHealth();
    if (data) dismissedPageHealthKeys.add(data.dismissKey);
    pageHealthBannerEl.classList.add('hidden');
    requestAnimationFrame(syncStageBounds);
  });
  if (window.aiHub.onPageHealth) {
    window.aiHub.onPageHealth((entries) => {
      pageHealthEntries = Array.isArray(entries) ? entries : [];
      renderPageHealthBanner();
      requestAnimationFrame(syncStageBounds);
    });
    window.aiHub.getPageHealth().then((entries) => {
      pageHealthEntries = Array.isArray(entries) ? entries : [];
      renderPageHealthBanner();
    }).catch(() => {});
  }

  /* ---------- projects ---------- */

  function setSidebarTab(tab) {
    if (tab === 'projects' || tab === 'agent') activeSidebarTab = tab;
    else activeSidebarTab = 'accounts';
    renderProjectsTab();
    renderAgentUi();
    requestAnimationFrame(syncStageBounds);
  }

  tabBtnAccounts.addEventListener('click', () => setSidebarTab('accounts'));
  tabBtnProjects.addEventListener('click', () => setSidebarTab('projects'));
  tabBtnAgent.addEventListener('click', () => setSidebarTab('agent'));
  $('btn-sidebar-new-project').addEventListener('click', () => openNewProjectModal());

  /* ---------- Agent (Beta) Workspace ---------- */

  function formatBytesShort(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function renderDiffHtml(diffText) {
    return String(diffText || '')
      .split(/\r?\n/)
      .map((line) => {
        const safe = escapeHtml(line);
        if (line.startsWith('+ ')) return `<span class="agent-diff-add">${safe}</span>`;
        if (line.startsWith('- ')) return `<span class="agent-diff-del">${safe}</span>`;
        return safe;
      })
      .join('\n');
  }

  function renderAgentUi() {
    const vis = getAgentWorkspaceVisibility();
    agentWorkspaceEl.classList.toggle('hidden', !vis.showWorkspace);
    stageEl.classList.toggle('hidden', !vis.showWebView);
    stageSplitEl.classList.toggle('split-mode', vis.splitMode);
    agentSplitResizerEl.classList.toggle('hidden', !vis.splitMode);

    if (!agentState) {
      agentTopBarEl.classList.add('hidden');
      agentTopDockEl.classList.add('hidden');
      return;
    }

    const st = agentState;
    const sum = st.workspaceSummary;
    const hasDir = Boolean(st.workspaceDir);
    const isDirectMode = vis.isDirectMode;

    // 0. Direct-Chat Slim Top Bar + Drop-down Approval Dock (shown right above native Claude/ChatGPT/Gemini!)
    const showTopBar = isDirectMode && hasDir;
    agentTopBarEl.classList.toggle('hidden', !showTopBar);
    if (showTopBar) {
      const armed = st.directAgentEnabled !== false;
      agentTopDotEl.style.background = armed ? (st.busy ? '#f59e0b' : '#10b981') : '#717682';
      agentTopFolderBtn.textContent = st.workspaceName || st.workspaceDir;
      agentTopFolderBtn.title = `Open ${st.workspaceDir}`;
      agentTopStatsEl.textContent = sum ? `${plural(sum.total_files, 'file')} · ${sum.total_size}` : '';
      agentTopActivityEl.textContent = armed ? (st.activity || 'Ready') : 'Paused';
      agentTopActivityEl.classList.toggle('busy', Boolean(armed && st.busy));
      chkAgentTopTokenSaver.checked = st.tokenSaver !== false;
      chkAgentTopAutoApply.checked = Boolean(st.autoApplySafeEdits);
      const threadBytes = Number(st.activeThreadBytes) || 0;
      const showFreshBtn = threadBytes >= 1500;
      btnAgentTopFreshChat.classList.toggle('hidden', !showFreshBtn);
      btnAgentTopFreshChat.classList.toggle('warn', Boolean(st.activeThreadHeavy));
      if (showFreshBtn) {
        btnAgentTopFreshChat.textContent = st.activeThreadHeavy
          ? `Reset chat (${formatBytesShort(threadBytes)})`
          : `Fresh chat · ${formatBytesShort(threadBytes)}`;
      }
      btnAgentTopUndo.classList.toggle('hidden', !st.latestUndoableTx);
      if (st.latestUndoableTx) {
        btnAgentTopUndo.dataset.txId = st.latestUndoableTx.id;
        btnAgentTopUndo.title = `Undo: ${st.latestUndoableTx.summary}`;
      }
      btnAgentTopStop.classList.toggle('hidden', !st.busy);
      btnAgentTopToggle.textContent = armed ? 'Agent ON' : 'Paused';
      btnAgentTopToggle.classList.toggle('primary', armed);
    }

    // Drop-down dock only opens when approval, detected files, image preview, or command output is active
    const showTopPlan = isDirectMode && Boolean(st.pendingPlan);
    const showTopCmd = isDirectMode && Boolean(st.pendingCommand);
    const showTopDraft = isDirectMode && Boolean(st.detectedDirectDraft && !st.pendingPlan && !st.busy);
    const showTopResult = isDirectMode && !showTopPlan && !showTopCmd && Boolean(st.lastImagePreview || st.lastCommandOutput);
    const anyTopDock = showTopPlan || showTopCmd || showTopDraft || showTopResult;
    agentTopDockEl.classList.toggle('hidden', !anyTopDock);

    agentTopPlanEl.classList.toggle('hidden', !showTopPlan);
    if (showTopPlan) {
      agentTopPlanSummaryEl.textContent = st.pendingPlan.summary || 'Proposed changes';
      const opCount = (st.pendingPlan.operations || []).length;
      agentTopPlanBadgeEl.textContent = `${plural(opCount, 'step')}${st.pendingPlan.isDestructive ? ' · edits existing files' : ''}`;
      agentTopPlanBadgeEl.className = `sso-pill ${st.pendingPlan.isDestructive ? 'warn' : 'provider-ok'}`;
      setHtml(agentTopPlanOpsEl, (st.pendingPlan.operations || []).map((op) => `
        <div class="agent-plan-op ${op.destructive ? 'destructive' : ''}">
          <div class="agent-plan-op-label">${escapeHtml(op.label)}</div>
          ${op.diffPreview ? `<pre class="agent-diff-block">${renderDiffHtml(op.diffPreview)}</pre>` : ''}
        </div>
      `).join(''));
    }

    agentTopCmdEl.classList.toggle('hidden', !showTopCmd);
    if (showTopCmd) {
      agentTopCmdReasonEl.textContent = `${st.pendingCommand.reason || 'Run command'} · cwd: ${st.pendingCommand.cwd || ''}`;
      agentTopCmdCodeEl.textContent = st.pendingCommand.command || '';
      renderCommandRisk(agentTopCmdRiskEl, st.pendingCommand.risk);
    }

    agentTopDraftEl.classList.toggle('hidden', !showTopDraft);
    if (showTopDraft) {
      agentTopDraftTitleEl.textContent = `Detected ${plural(st.detectedDirectDraft.fileCount, 'file')} in ${st.detectedDirectDraft.providerName} chat`;
      agentTopDraftFilesEl.textContent = (st.detectedDirectDraft.files || []).join(', ');
    }

    agentTopResultEl.classList.toggle('hidden', !showTopResult);
    if (showTopResult) {
      if (st.lastImagePreview) {
        setHtml(agentTopResultBodyEl, `
          ${st.lastImagePreview.dataUrl ? `<img src="${escapeHtml(st.lastImagePreview.dataUrl)}" alt="${escapeHtml(st.lastImagePreview.relativePath || 'Image')}" />` : ''}
          <span>${escapeHtml(st.lastImagePreview.text || '')}</span>
        `);
      } else if (st.lastCommandOutput) {
        const c = st.lastCommandOutput;
        setHtml(agentTopResultBodyEl, `
          <span class="mono-num">$ ${escapeHtml(c.command || '')}</span>
          <span class="sso-pill ${c.exitCode === 0 ? 'provider-ok' : 'warn'}">${c.timedOut ? 'Timed out' : `exit ${c.exitCode}`}</span>
          ${c.output ? `<pre class="agent-diff-block">${escapeHtml(c.output.slice(0, 400))}</pre>` : ''}
        `);
      }
    }

    requestAnimationFrame(syncStageBounds);

    // 1. Sidebar: Project Folder Card
    if (!hasDir) {
      setHtml(agentFolderCardEl, `
        <div class="active-ctx-top">
          <div class="active-ctx-title">
            <span class="provider-dot" style="background:#717682"></span>
            <span>No folder selected</span>
          </div>
        </div>
        <div class="active-ctx-metrics">Pick a project folder, then chat directly inside Claude, ChatGPT, or Gemini — local edits, images &amp; Undo work automatically.</div>
        <div class="active-ctx-actions">
          <button class="banner-btn primary" data-agent-action="pick-dir" type="button">Choose folder</button>
        </div>
      `);
    } else {
      const extText = sum && sum.extensions && sum.extensions.length > 0
        ? sum.extensions.slice(0, 4).map((e) => `${e.ext} (${e.count})`).join(', ')
        : '';
      const stackText = sum && sum.stacks && sum.stacks.length > 0 ? `${sum.stacks.join(' · ')} · ` : '';
      const statsText = sum
        ? `${stackText}${plural(sum.total_files, 'file')} · ${sum.total_size}${extText ? ` · ${extText}` : ''}`
        : 'Scanning folder...';
      setHtml(agentFolderCardEl, `
        <div class="active-ctx-top">
          <div class="active-ctx-title" title="${escapeHtml(st.workspaceDir)}">
            <span class="provider-dot" style="background:#10b981"></span>
            <span>${escapeHtml(st.workspaceName || st.workspaceDir)}</span>
          </div>
          <span class="sso-pill provider-ok">Linked</span>
        </div>
        <div class="agent-dir-path" title="${escapeHtml(st.workspaceDir)}">${escapeHtml(st.workspaceDir)}</div>
        <div class="active-ctx-metrics">${escapeHtml(statsText)}</div>
        <div class="active-ctx-actions">
          <button class="banner-btn" data-agent-action="pick-dir" type="button">Change</button>
          <button class="banner-btn" data-agent-action="open-explorer" type="button">Open</button>
          <button class="banner-btn" data-agent-action="refresh" type="button">Refresh</button>
        </div>
      `);
    }

    // 2. Sidebar: Transport / Engine Card
    const liveWebLabel = (() => {
      if (!snapshot) return st.activeWebLabel || 'Direct Web AI';
      const pid = snapshot.activeProvider;
      const acct = getActiveAccount();
      return `${providerName(pid)}${acct ? ` (${acct.label})` : ''}`;
    })();
    const liveRoster = (() => {
      const out = {};
      for (const pid of PROVIDER_IDS) {
        const sum = summarizeProvider(pid);
        out[pid] = { id: pid, name: providerName(pid), readyCount: sum.ready, restingCount: sum.resting, signedInCount: sum.signedIn };
      }
      return out;
    })();
    const readyProviders = PROVIDER_IDS.filter((pid) => liveRoster[pid].readyCount > 0).map((pid) => liveRoster[pid].name);
    const presetInfo = (st.presets && st.presets[st.api.preset]) || null;
    const engineSummary = st.transport === 'api'
      ? `${presetInfo ? presetInfo.name : 'API'} · ${st.api.model || 'no model'}${presetInfo && presetInfo.requiresKey && !st.api.hasApiKey ? ' (key needed)' : ''}`
      : (st.layoutMode === 'split'
        ? (readyProviders.length > 0
          ? `Split panel · Multi-AI ready: ${readyProviders.join(', ')}`
          : `Split panel · Sign in to Claude, ChatGPT, or Gemini`)
        : (readyProviders.length > 0
          ? `Direct chat in ${readyProviders.join(', ')} — tools & Undo run automatically.`
          : `Sign in to Claude, ChatGPT, or Gemini (currently ${liveWebLabel})`));

    setHtml(agentEngineCardEl, `
      <div class="agent-transport-row">
        <button class="agent-transport-btn ${st.transport === 'webview' ? 'active' : ''}" data-agent-transport="webview" type="button">Web AI</button>
        <button class="agent-transport-btn ${st.transport === 'api' ? 'active' : ''}" data-agent-transport="api" type="button">API (BYOK)</button>
      </div>
      ${st.transport === 'webview'
        ? `<div class="agent-transport-row">
            <button class="agent-transport-btn ${st.layoutMode !== 'split' ? 'active' : ''}" data-agent-layout="direct" type="button">Direct chat</button>
            <button class="agent-transport-btn ${st.layoutMode === 'split' ? 'active' : ''}" data-agent-layout="split" type="button">Split panel</button>
          </div>`
        : ''}
      <div class="active-ctx-metrics">${escapeHtml(engineSummary)}</div>
      ${st.transport === 'api'
        ? '<div class="active-ctx-actions"><button class="banner-btn" data-agent-action="open-api-modal" type="button">Configure API</button></div>'
        : (st.layoutMode !== 'split'
          ? `<div class="active-ctx-actions">
              <button class="banner-btn ${st.directAgentEnabled !== false ? 'primary' : ''}" data-agent-action="toggle-direct" type="button">${st.directAgentEnabled !== false ? 'Agent active in chat' : 'Agent paused'}</button>
            </div>`
          : '')}
    `);

    // 3. Sidebar: Recent folders + Undo history
    const recentDirs = (st.recentDirs || []).filter((r) => r.dir !== st.workspaceDir);
    let sideHtml = '';
    if (recentDirs.length > 0) {
      sideHtml += '<div class="agent-sidebar-section-title">Recent folders</div>';
      sideHtml += recentDirs.map((r) => `
        <div class="account-card" data-agent-select-dir="${escapeHtml(r.dir)}" title="${escapeHtml(r.dir)}">
          <span class="acct-dot ${r.exists ? 'fresh' : 'signedout'}" aria-hidden="true"></span>
          <div class="acct-main">
            <span class="acct-name">${escapeHtml(r.name)}</span>
            <span class="status-tag used">${escapeHtml(r.exists ? r.dir : 'Missing folder')}</span>
          </div>
          <div class="acct-actions">
            <button class="mini-action-btn danger" data-agent-remove-dir="${escapeHtml(r.dir)}" title="Remove from recents">${ICONS.trash}</button>
          </div>
        </div>
      `).join('');
    }

    const recentTx = st.recentTransactions || [];
    if (recentTx.length > 0) {
      sideHtml += '<div class="agent-sidebar-section-title">Recent edits (Undo)</div>';
      sideHtml += recentTx.slice(0, 6).map((tx) => `
        <div class="account-card" title="${escapeHtml(tx.summary)}">
          <span class="acct-dot ${tx.undone ? 'signedout' : 'used'}" aria-hidden="true"></span>
          <div class="acct-main">
            <span class="acct-name">${escapeHtml(tx.summary)}</span>
            <span class="status-tag ${tx.undone ? 'signedout' : 'fresh'}">${tx.undone ? 'Undone' : plural(tx.doneCount, 'change')}</span>
          </div>
          ${!tx.undone ? `<button class="inline-action-btn" data-agent-undo-tx="${escapeHtml(tx.id)}" type="button">Undo</button>` : ''}
        </div>
      `).join('');
    }
    if (!sideHtml) {
      sideHtml = '<div class="empty-note">Recent folders and applied edits will appear here with one-click Undo.</div>';
    }
    setHtml(agentSidebarListEl, sideHtml);

    if (!vis.showWorkspace) return;

    // 4. Main Workspace Header (Split panel or API BYOK mode)
    agentSwitchDirectBtn.classList.toggle('hidden', st.transport === 'api');
    const splitThreadBytes = Number(st.activeThreadBytes) || 0;
    const showSplitFresh = st.transport === 'webview' && splitThreadBytes >= 1500;
    agentFreshChatBtn.classList.toggle('hidden', !showSplitFresh);
    agentFreshChatBtn.classList.toggle('warn', Boolean(st.activeThreadHeavy));
    if (showSplitFresh) {
      agentFreshChatBtn.textContent = st.activeThreadHeavy
        ? `Reset chat (${formatBytesShort(splitThreadBytes)})`
        : `Fresh chat · ${formatBytesShort(splitThreadBytes)}`;
    }
    agentHeaderFolderEl.textContent = hasDir ? (st.workspaceName || st.workspaceDir) : 'No project folder selected';
    agentHeaderPathEl.textContent = hasDir ? st.workspaceDir : '';
    agentHeaderPathEl.title = st.workspaceDir || '';
    agentActivityBadgeEl.textContent = st.activity || 'Ready';
    agentActivityBadgeEl.classList.toggle('busy', Boolean(st.busy));
    agentToggleSplitBtn.textContent = agentSplitWebView ? 'Hide AI tab' : 'Split AI tab';
    agentOutgoingToggleBtn.textContent = `Sent: ${formatBytesShort(st.totalBytesSent)}`;
    agentOutgoingDrawerEl.classList.toggle('hidden', !agentOutgoingOpen);

    // 4b. Multi-AI Roster bar + toggles
    chkAgentTokenSaver.checked = st.tokenSaver !== false;
    chkAgentAutoApply.checked = Boolean(st.autoApplySafeEdits);
    chkAgentWatchDirect.checked = st.watchDirectChat !== false;
    setHtml(agentRosterPillsEl, PROVIDER_IDS.map((pid) => {
      const r = liveRoster[pid];
      if (r.readyCount > 0) {
        return `<span class="sso-pill provider-ok">${escapeHtml(r.name)}: ${r.readyCount} ready</span>`;
      }
      if (r.restingCount > 0) {
        return `<span class="sso-pill warn">${escapeHtml(r.name)}: resting</span>`;
      }
      return `<span class="sso-pill">${escapeHtml(r.name)}: signed out</span>`;
    }).join(''));

    if (agentOutgoingOpen) {
      const logHtml = (st.outgoingLog && st.outgoingLog.length > 0)
        ? [...st.outgoingLog].reverse().map((rep) => {
          const desc = (rep.items || []).map((i) => `${i.description} (${formatBytesShort(i.bytes)})`).join(' · ') || 'Context request';
          return `<div class="agent-outgoing-row"><span><strong>${escapeHtml(rep.provider)}</strong>: ${escapeHtml(desc)}</span><span class="mono-num">${formatBytesShort(rep.requestBytes)}</span></div>`;
        }).join('')
        : '<div class="empty-note left">Nothing sent to a provider in this session yet.</div>';
      setHtml(agentOutgoingListEl, logHtml);
    }

    // 5. Chat Feed
    const msgs = st.messages || [];
    if (msgs.length === 0 && !agentStreamingText) {
      const emptyHtml = !hasDir
        ? `
          <div class="agent-empty-state">
            <h3>Project Agent (Beta)</h3>
            <p>Select a local folder on your computer. The agent can summarize code, search files, and propose validated diffs and folder cleanups that you review before anything touches disk.</p>
            <button class="banner-btn primary" data-agent-action="pick-dir" type="button">Select project folder</button>
          </div>`
        : `
          <div class="agent-empty-state">
            <h3>Ready in ${escapeHtml(st.workspaceName)}</h3>
            <p>Ask anything about this folder, or request file edits. Every edit is simulated first, shown in a preview card, and saved to an Undo journal.</p>
            <div class="agent-starter-grid">
              <button class="agent-starter-btn" data-agent-starter="Create a simple landing page for a random local business. Use Gemini for image creation (or ChatGPT if Gemini is busy) and let Claude (or the best ready AI) do the HTML/CSS/JS coding." type="button">Landing page (Multi-AI)</button>
              <button class="agent-starter-btn" data-agent-starter="Summarize this project structure and main files." type="button">Summarize project</button>
              <button class="agent-starter-btn" data-agent-starter="Find the largest files in this folder." type="button">Find largest files</button>
              <button class="agent-starter-btn" data-agent-starter="Check for dead code or obvious bugs in the main source files." type="button">Quick code audit</button>
            </div>
          </div>`;
      setHtml(agentChatFeedEl, emptyHtml);
    } else {
      let feedHtml = msgs.map((m) => {
        if (m.role === 'plan_result') {
          return `
            <div class="agent-msg plan_result">
              <span>${escapeHtml(m.text)}</span>
              ${!m.undone && m.transactionId
                ? `<button class="banner-btn small" data-agent-undo-tx="${escapeHtml(m.transactionId)}" type="button">Undo</button>`
                : '<span class="sso-pill">Undone</span>'}
            </div>`;
        }
        if (m.role === 'image_result') {
          return `
            <div class="agent-msg image_result">
              <span>${escapeHtml(m.text)}</span>
              ${m.dataUrl ? `<img class="agent-img-preview" src="${escapeHtml(m.dataUrl)}" alt="${escapeHtml(m.relativePath || 'Generated image')}" />` : ''}
            </div>`;
        }
        if (m.role === 'command_result') {
          return `
            <div class="agent-msg command_result">
              <div class="agent-cmd-head">
                <span>$ ${escapeHtml(m.command || '')}</span>
                <span class="sso-pill ${m.exitCode === 0 ? 'provider-ok' : 'warn'}">${m.timedOut ? 'Timed out' : `exit ${m.exitCode}`}</span>
              </div>
              ${m.output ? `<pre class="agent-diff-block">${escapeHtml(m.output)}</pre>` : ''}
            </div>`;
        }
        const cls = m.isError ? 'system error' : m.role;
        const metaParts = [];
        if (m.toolCallsMade) metaParts.push(plural(m.toolCallsMade, 'tool call'));
        if (m.usage && (m.usage.promptTokens || m.usage.completionTokens)) {
          metaParts.push(`${m.usage.promptTokens || 0} in / ${m.usage.completionTokens || 0} out tok`);
        }
        return `
          <div class="agent-msg ${cls}">${escapeHtml(m.text)}${metaParts.length ? `<div class="agent-msg-meta">${escapeHtml(metaParts.join(' · '))}</div>` : ''}</div>`;
      }).join('');

      if (st.busy && agentStreamingText) {
        feedHtml += `<div class="agent-msg assistant">${escapeHtml(agentStreamingText)}</div>`;
      }
      setHtml(agentChatFeedEl, feedHtml);
      agentChatFeedEl.scrollTop = agentChatFeedEl.scrollHeight;
    }

    // 6. Pending Plan Preview Card
    if (st.pendingPlan) {
      agentPlanCardEl.classList.remove('hidden');
      agentPlanSummaryEl.textContent = st.pendingPlan.summary || 'Proposed changes';
      const opCount = (st.pendingPlan.operations || []).length;
      agentPlanBadgeEl.textContent = `${plural(opCount, 'step')}${st.pendingPlan.isDestructive ? ' · edits existing files' : ''}`;
      agentPlanBadgeEl.className = `sso-pill ${st.pendingPlan.isDestructive ? 'warn' : 'provider-ok'}`;
      setHtml(agentPlanOpsEl, (st.pendingPlan.operations || []).map((op) => `
        <div class="agent-plan-op ${op.destructive ? 'destructive' : ''}">
          <div class="agent-plan-op-label">${escapeHtml(op.label)}</div>
          ${op.diffPreview ? `<pre class="agent-diff-block">${renderDiffHtml(op.diffPreview)}</pre>` : ''}
        </div>
      `).join(''));
    } else {
      agentPlanCardEl.classList.add('hidden');
    }

    // 6b. Pending Command Approval Card
    if (st.pendingCommand) {
      agentCmdCardEl.classList.remove('hidden');
      agentCmdReasonEl.textContent = `${st.pendingCommand.reason || 'Run command'} · cwd: ${st.pendingCommand.cwd || ''}`;
      agentCmdCodeEl.textContent = st.pendingCommand.command || '';
      renderCommandRisk(agentCmdRiskEl, st.pendingCommand.risk);
    } else {
      agentCmdCardEl.classList.add('hidden');
    }

    // 6c. Direct-Chat Code-Block Bridge Banner
    if (st.detectedDirectDraft && !st.pendingPlan && !st.busy) {
      agentDirectDraftBarEl.classList.remove('hidden');
      agentDirectDraftTitleEl.textContent = `Detected ${plural(st.detectedDirectDraft.fileCount, 'file')} from ${st.detectedDirectDraft.providerName} chat`;
      agentDirectDraftFilesEl.textContent = (st.detectedDirectDraft.files || []).join(', ');
    } else {
      agentDirectDraftBarEl.classList.add('hidden');
    }

    // 7. Composer controls
    agentPromptInputEl.disabled = !hasDir || Boolean(st.busy);
    agentSendBtn.disabled = !hasDir || Boolean(st.busy);
    agentStopBtn.classList.toggle('hidden', !st.busy);
    agentComposerHintEl.textContent = !hasDir
      ? 'Select a project folder on the left to start.'
      : (st.busy ? (st.activity || 'Running...') : `Enter to send · Shift+Enter for newline · ${engineSummary}`);
  }

  async function pickAgentDirectory() {
    const res = await window.aiHub.agentPickDirectory();
    if (res && !res.canceled) {
      if (res.ok && res.state) {
        agentState = res.state;
        agentStreamingText = '';
        renderAgentUi();
        showToast(`Project folder set to ${res.state.workspaceName}`, 'success');
      } else if (res.error) {
        showToast(res.error, 'warning');
      }
    }
  }

  async function sendAgentPrompt(overrideText = null) {
    const text = (overrideText != null ? overrideText : agentPromptInputEl.value).trim();
    if (!text) return;
    if (overrideText == null) agentPromptInputEl.value = '';
    agentStreamingText = '';
    const res = await window.aiHub.agentSendPrompt(text);
    if (res && res.state) agentState = res.state;
    agentStreamingText = '';
    renderAgentUi();
    if (res && !res.ok && res.error && res.error !== 'Cancelled') {
      showToast(res.error, 'warning');
    }
  }

  function openAgentApiModal() {
    if (!agentState) return;
    const api = agentState.api || {};
    $('agent-api-preset').value = api.preset || 'groq';
    $('agent-api-baseurl').value = api.baseUrl || '';
    $('agent-api-key').value = '';
    $('agent-api-model').value = api.model || '';
    $('agent-api-model-select').classList.add('hidden');
    $('agent-api-key-status').textContent = api.hasApiKey
      ? 'An encrypted API key is saved on disk. Leave blank to keep it.'
      : 'No API key saved yet.';
    $('btn-agent-clear-key').classList.toggle('hidden', !api.hasApiKey);
    openModal('modal-agent-api');
  }

  $('agent-api-preset').addEventListener('change', () => {
    const presetId = $('agent-api-preset').value;
    const presets = (agentState && agentState.presets) || {};
    const p = presets[presetId];
    if (p) {
      $('agent-api-baseurl').value = p.baseUrl;
      $('agent-api-model').value = p.defaultModel;
    }
  });

  $('btn-agent-fetch-models').addEventListener('click', async () => {
    const btn = $('btn-agent-fetch-models');
    btn.disabled = true;
    btn.textContent = 'Fetching...';
    try {
      const res = await window.aiHub.agentListModels({
        baseUrl: $('agent-api-baseurl').value.trim(),
        apiKey: $('agent-api-key').value.trim()
      });
      if (res && res.ok && Array.isArray(res.models) && res.models.length > 0) {
        const sel = $('agent-api-model-select');
        sel.innerHTML = res.models.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
        sel.classList.remove('hidden');
        if (res.models.includes($('agent-api-model').value.trim())) {
          sel.value = $('agent-api-model').value.trim();
        } else {
          $('agent-api-model').value = res.models[0];
          sel.value = res.models[0];
        }
        showToast(`Loaded ${plural(res.models.length, 'model')}`, 'success');
      } else {
        showToast((res && res.error) || 'No models returned', 'warning');
      }
    } finally {
      btn.disabled = false;
      btn.textContent = 'Fetch models';
    }
  });

  $('agent-api-model-select').addEventListener('change', () => {
    $('agent-api-model').value = $('agent-api-model-select').value;
  });

  $('btn-agent-clear-key').addEventListener('click', async () => {
    agentState = await window.aiHub.agentUpdateConfig({ api: { clearApiKey: true } });
    $('agent-api-key-status').textContent = 'Saved key cleared.';
    $('btn-agent-clear-key').classList.add('hidden');
    renderAgentUi();
  });

  $('btn-save-agent-api').addEventListener('click', async () => {
    const patch = {
      transport: 'api',
      api: {
        preset: $('agent-api-preset').value,
        baseUrl: $('agent-api-baseurl').value.trim(),
        model: $('agent-api-model').value.trim()
      }
    };
    const keyVal = $('agent-api-key').value.trim();
    if (keyVal) patch.api.apiKey = keyVal;
    agentState = await window.aiHub.agentUpdateConfig(patch);
    agentSplitWebView = false;
    closeModal();
    renderAgentUi();
    requestAnimationFrame(syncStageBounds);
    showToast('Agent API settings saved', 'success');
  });

  $('btn-agent-pick-dir').addEventListener('click', pickAgentDirectory);
  agentSendBtn.addEventListener('click', () => sendAgentPrompt());
  agentStopBtn.addEventListener('click', async () => {
    agentState = await window.aiHub.agentStopRun();
    agentStreamingText = '';
    renderAgentUi();
  });
  $('btn-agent-reset').addEventListener('click', async () => {
    agentState = await window.aiHub.agentResetChat();
    agentStreamingText = '';
    renderAgentUi();
  });
  agentToggleSplitBtn.addEventListener('click', () => {
    agentSplitWebView = !agentSplitWebView;
    renderAgentUi();
    requestAnimationFrame(syncStageBounds);
  });
  agentSwitchDirectBtn.addEventListener('click', async () => {
    agentState = await window.aiHub.agentUpdateConfig({ layoutMode: 'direct' });
    renderAgentUi();
    requestAnimationFrame(syncStageBounds);
  });
  async function handleAgentFreshChatClick() {
    const res = await window.aiHub.agentFreshChat();
    if (res && res.state) agentState = res.state;
    agentStreamingText = '';
    renderAgentUi();
    showToast('Started fresh chat — next turn re-syncs files from disk with minimal tokens', 'success');
  }
  agentFreshChatBtn.addEventListener('click', handleAgentFreshChatClick);
  btnAgentTopFreshChat.addEventListener('click', handleAgentFreshChatClick);
  btnAgentTopSwitchLayout.addEventListener('click', async () => {
    agentSplitWebView = true;
    agentState = await window.aiHub.agentUpdateConfig({ layoutMode: 'split' });
    renderAgentUi();
    requestAnimationFrame(syncStageBounds);
  });
  agentOutgoingToggleBtn.addEventListener('click', () => {
    agentOutgoingOpen = !agentOutgoingOpen;
    renderAgentUi();
  });
  $('btn-agent-plan-approve').addEventListener('click', async () => {
    if (agentState && agentState.pendingPlan) {
      await window.aiHub.agentRespondPlan(agentState.pendingPlan.planId, true);
    }
  });
  $('btn-agent-plan-reject').addEventListener('click', async () => {
    if (agentState && agentState.pendingPlan) {
      await window.aiHub.agentRespondPlan(agentState.pendingPlan.planId, false);
    }
  });
  $('btn-agent-cmd-approve').addEventListener('click', approvePendingCommand);
  $('btn-agent-cmd-reject').addEventListener('click', async () => {
    if (agentState && agentState.pendingCommand) {
      await window.aiHub.agentRespondCommand(agentState.pendingCommand.cmdId, false);
    }
  });
  $('btn-agent-apply-draft').addEventListener('click', async () => {
    const res = await window.aiHub.agentApplyDirectDraft();
    if (res && res.state) {
      agentState = res.state;
      renderAgentUi();
    }
  });
  $('btn-agent-dismiss-draft').addEventListener('click', async () => {
    agentState = await window.aiHub.agentDismissDirectDraft();
    renderAgentUi();
  });
  chkAgentTokenSaver.addEventListener('change', async () => {
    agentState = await window.aiHub.agentUpdateConfig({ tokenSaver: chkAgentTokenSaver.checked });
    renderAgentUi();
  });
  chkAgentAutoApply.addEventListener('change', async () => {
    agentState = await window.aiHub.agentUpdateConfig({ autoApplySafeEdits: chkAgentAutoApply.checked });
    renderAgentUi();
  });
  chkAgentWatchDirect.addEventListener('change', async () => {
    agentState = await window.aiHub.agentUpdateConfig({ watchDirectChat: chkAgentWatchDirect.checked });
    renderAgentUi();
  });

  // Slim Direct-Chat Top Bar & Drop-down Dock Controls
  agentTopFolderBtn.addEventListener('click', () => window.aiHub.agentOpenInExplorer());
  chkAgentTopTokenSaver.addEventListener('change', async () => {
    agentState = await window.aiHub.agentUpdateConfig({ tokenSaver: chkAgentTopTokenSaver.checked });
    renderAgentUi();
  });
  chkAgentTopAutoApply.addEventListener('change', async () => {
    agentState = await window.aiHub.agentUpdateConfig({ autoApplySafeEdits: chkAgentTopAutoApply.checked });
    renderAgentUi();
  });
  btnAgentTopToggle.addEventListener('click', async () => {
    const nextEnabled = !(agentState && agentState.directAgentEnabled !== false);
    agentState = await window.aiHub.agentUpdateConfig({ directAgentEnabled: nextEnabled });
    renderAgentUi();
    showToast(nextEnabled ? 'Local Agent active in direct chat' : 'Local Agent paused', 'info');
  });
  btnAgentTopStop.addEventListener('click', async () => {
    agentState = await window.aiHub.agentStopRun();
    agentStreamingText = '';
    renderAgentUi();
  });
  btnAgentTopUndo.addEventListener('click', async () => {
    const txId = btnAgentTopUndo.dataset.txId;
    if (!txId) return;
    const res = await window.aiHub.agentUndoTransaction(txId);
    if (res && res.state) agentState = res.state;
    renderAgentUi();
    showToast(res && res.ok ? 'Changes undone' : ((res && res.error) || 'Could not undo'), res && res.ok ? 'success' : 'warning');
  });
  $('btn-agent-top-plan-approve').addEventListener('click', async () => {
    if (agentState && agentState.pendingPlan) {
      await window.aiHub.agentRespondPlan(agentState.pendingPlan.planId, true);
    }
  });
  $('btn-agent-top-plan-reject').addEventListener('click', async () => {
    if (agentState && agentState.pendingPlan) {
      await window.aiHub.agentRespondPlan(agentState.pendingPlan.planId, false);
    }
  });
  $('btn-agent-top-cmd-approve').addEventListener('click', approvePendingCommand);
  $('btn-agent-top-cmd-reject').addEventListener('click', async () => {
    if (agentState && agentState.pendingCommand) {
      await window.aiHub.agentRespondCommand(agentState.pendingCommand.cmdId, false);
    }
  });
  $('btn-agent-top-draft-apply').addEventListener('click', async () => {
    const res = await window.aiHub.agentApplyDirectDraft();
    if (res && res.state) {
      agentState = res.state;
      renderAgentUi();
    }
  });
  $('btn-agent-top-draft-dismiss').addEventListener('click', async () => {
    agentState = await window.aiHub.agentDismissDirectDraft();
    renderAgentUi();
  });
  $('btn-agent-top-result-dismiss').addEventListener('click', async () => {
    agentState = await window.aiHub.agentDismissActivityCards();
    renderAgentUi();
  });
  agentPromptInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendAgentPrompt();
    }
  });

  async function handleAgentActionClick(e) {
    const actionEl = e.target.closest('[data-agent-action]');
    if (actionEl) {
      const act = actionEl.dataset.agentAction;
      if (act === 'pick-dir') await pickAgentDirectory();
      else if (act === 'open-explorer') await window.aiHub.agentOpenInExplorer();
      else if (act === 'refresh') {
        agentState = await window.aiHub.agentRefreshWorkspace();
        renderAgentUi();
      } else if (act === 'open-api-modal') openAgentApiModal();
      else if (act === 'toggle-direct') {
        const nextEnabled = !(agentState && agentState.directAgentEnabled !== false);
        agentState = await window.aiHub.agentUpdateConfig({ directAgentEnabled: nextEnabled });
        renderAgentUi();
        showToast(nextEnabled ? 'Local Agent active in direct chat' : 'Local Agent paused', 'info');
      }
      return;
    }

    const layoutEl = e.target.closest('[data-agent-layout]');
    if (layoutEl) {
      const nextLayout = layoutEl.dataset.agentLayout;
      if (nextLayout === 'split') agentSplitWebView = true;
      agentState = await window.aiHub.agentUpdateConfig({ layoutMode: nextLayout });
      renderAgentUi();
      requestAnimationFrame(syncStageBounds);
      return;
    }

    const transportEl = e.target.closest('[data-agent-transport]');
    if (transportEl) {
      const nextTransport = transportEl.dataset.agentTransport;
      agentState = await window.aiHub.agentUpdateConfig({ transport: nextTransport });
      agentSplitWebView = nextTransport === 'webview';
      renderAgentUi();
      requestAnimationFrame(syncStageBounds);
      return;
    }

    const undoEl = e.target.closest('[data-agent-undo-tx]');
    if (undoEl) {
      e.stopPropagation();
      const res = await window.aiHub.agentUndoTransaction(undoEl.dataset.agentUndoTx);
      if (res && res.state) agentState = res.state;
      renderAgentUi();
      showToast(res && res.ok ? 'Changes undone' : ((res && res.error) || 'Could not undo'), res && res.ok ? 'success' : 'warning');
      return;
    }

    const rmDirEl = e.target.closest('[data-agent-remove-dir]');
    if (rmDirEl) {
      e.stopPropagation();
      agentState = await window.aiHub.agentRemoveRecentDir(rmDirEl.dataset.agentRemoveDir);
      renderAgentUi();
      return;
    }

    const selDirEl = e.target.closest('[data-agent-select-dir]');
    if (selDirEl) {
      const res = await window.aiHub.agentSelectDirectory(selDirEl.dataset.agentSelectDir);
      if (res && res.ok && res.state) {
        agentState = res.state;
        agentStreamingText = '';
        renderAgentUi();
        showToast(`Switched project folder to ${res.state.workspaceName}`, 'success');
      } else if (res && res.error) {
        showToast(res.error, 'warning');
      }
      return;
    }

    const starterEl = e.target.closest('[data-agent-starter]');
    if (starterEl) {
      await sendAgentPrompt(starterEl.dataset.agentStarter);
    }
  }

  sidebarPaneAgent.addEventListener('click', handleAgentActionClick);
  agentWorkspaceEl.addEventListener('click', handleAgentActionClick);

  activeContextCardEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-ctx-card-action]');
    if (!btn) return;
    const act = btn.dataset.ctxCardAction;
    if (act === 'promote') openNewProjectModal({ adopt: true });
    else if (act === 'inspect') openProjectInspectorModal();
    else if (act === 'leave') {
      await window.aiHub.startEphemeralSession({ resetEphemeral: true, startNewChat: true });
      showToast('Project closed. You are in a normal chat now.', 'info');
    }
  });

  projectsSidebarListEl.addEventListener('click', async (e) => {
    const actionBtn = e.target.closest('[data-proj-action]');
    if (actionBtn) {
      e.stopPropagation();
      const projectId = actionBtn.dataset.id;
      const proj = (snapshot.context.projects || []).find((p) => p.id === projectId);
      if (actionBtn.dataset.projAction === 'inspect') {
        await window.aiHub.selectProject({ projectId, startNewChat: false });
        openProjectInspectorModal();
      } else if (actionBtn.dataset.projAction === 'delete') {
        if (window.confirm(`Delete the project "${proj ? proj.name : ''}"?\n\nIts saved work will be removed. This can't be undone.`)) {
          await window.aiHub.deleteProject(projectId);
          showToast('Project deleted', 'info');
        }
      }
      return;
    }

    const card = e.target.closest('[data-select-project-id]');
    if (!card) return;
    const res = await window.aiHub.selectProject({ projectId: card.dataset.selectProjectId, startNewChat: true });
    if (res && res.project) {
      showToast(`Opened "${res.project.name}". Every AI and account can see its saved work.`, 'success');
    }
  });

  function openNewProjectModal({ adopt = false } = {}) {
    if (!snapshot) return;
    const ctxSnap = snapshot.context || {};
    const unsaved = ctxSnap.activeMode !== 'project' && ctxSnap.unsavedEphemeral && ctxSnap.unsavedEphemeral.hasData;
    $('new-project-name').value = '';
    $('new-project-objective').value = '';
    $('wrap-adopt-ephemeral').classList.toggle('hidden', !unsaved);
    // Keeping the current work is the safe default (adopt is true when coming from "Save as project")
    $('chk-adopt-current-session').checked = Boolean(unsaved) || adopt;
    openModal('modal-new-project');
    setTimeout(() => $('new-project-name').focus(), 40);
  }

  async function createProjectFromModal() {
    const name = $('new-project-name').value.trim() || `Project ${(snapshot.context.projects || []).length + 1}`;
    const objective = $('new-project-objective').value.trim();
    const adoptWrapVisible = !$('wrap-adopt-ephemeral').classList.contains('hidden');
    const adoptCurrentEphemeral = adoptWrapVisible && $('chk-adopt-current-session').checked;

    const res = await window.aiHub.createProject({
      name,
      objective,
      adoptCurrentEphemeral,
      startNewChat: !adoptCurrentEphemeral
    });
    closeModal();
    setSidebarTab('projects');
    showToast(`Created "${res.project.name}"`, 'success');
  }

  $('btn-create-project').addEventListener('click', createProjectFromModal);
  $('new-project-name').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') createProjectFromModal();
  });

  function openProjectInspectorModal() {
    if (!snapshot || !snapshot.context) return;
    renderProjectInspectorContent({ populateInputs: true });
    openModal('modal-project-inspector');
  }

  function renderProjectInspectorContent({ populateInputs = false } = {}) {
    const activeCtx = snapshot && snapshot.context && snapshot.context.activeContext;
    if (!activeCtx) return;

    const isProject = activeCtx.type === 'project';
    $('inspect-context-id').value = activeCtx.id;
    $('inspector-modal-title').textContent = isProject ? `Project: ${activeCtx.name}` : 'Current chat (not saved)';
    $('inspector-modal-subtitle').textContent = isProject
      ? 'Everything saved here is shared with every AI and account, so you can switch without losing your place.'
      : 'This is remembered until you start a new chat. Save it as a project to keep it.';

    const nameEl = $('inspect-project-name');
    nameEl.disabled = !isProject;
    if (populateInputs) {
      nameEl.value = isProject ? (activeCtx.name || '') : '';
      $('inspect-project-objective').value = activeCtx.objective || '';
      $('inspect-project-constraints').value = (activeCtx.pinnedConstraints || []).join('\n');
    }
    $('btn-promote-from-inspector').classList.toggle('hidden', isProject);

    document.querySelectorAll('[data-inspector-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.inspectorTab === activeInspectorTab);
    });
    for (const tab of ['artifacts', 'tools', 'assets']) {
      $(`inspector-pane-${tab}`).classList.toggle('hidden', activeInspectorTab !== tab);
    }

    const emptyCard = (msg) => `<div class="inspector-item-card empty">${msg}</div>`;

    setHtml($('inspector-pane-artifacts'), (activeCtx.artifacts && activeCtx.artifacts.length > 0)
      ? activeCtx.artifacts.map((art) => `
        <div class="inspector-item-card">
          <div class="inspector-item-header">
            <div class="inspector-item-title">
              <strong>${escapeHtml(art.filename)}</strong>
              <span class="sso-pill">${plural(art.lineCount || 0, 'line')}</span>
              ${art.status === 'interrupted' ? '<span class="sso-pill warn">Cut off</span>' : ''}
            </div>
            <div class="inspector-item-actions">
              <button class="banner-btn small" data-copy-artifact="${escapeHtml(art.key)}" type="button">Copy</button>
              <button class="banner-btn small" data-remove-artifact="${escapeHtml(art.key)}" type="button">Remove</button>
            </div>
          </div>
          <pre class="inspector-code-block">${escapeHtml(art.content || '')}</pre>
        </div>`).join('')
      : emptyCard('Nothing yet. Code and files the AI writes will show up here.'));

    setHtml($('inspector-pane-tools'), (activeCtx.toolCalls && activeCtx.toolCalls.length > 0)
      ? activeCtx.toolCalls.map((tc) => `
        <div class="inspector-item-card">
          <div class="inspector-item-header">
            <div class="inspector-item-title">
              <strong>${escapeHtml(tc.title || tc.toolName)}</strong>
              <span class="sso-pill ${tc.status === 'complete' ? 'provider-ok' : 'warn'}">${tc.status === 'complete' ? 'Finished' : 'Cut off'}</span>
            </div>
          </div>
          ${tc.inputScript ? `<pre class="inspector-code-block">${escapeHtml(tc.inputScript)}</pre>` : ''}
          ${tc.output ? `<div class="inspector-output">Result: ${escapeHtml(tc.output.slice(0, 500))}</div>` : ''}
        </div>`).join('')
      : emptyCard('Nothing yet. Scripts the AI runs will show up here.'));

    const assetsHtml = (activeCtx.assets && activeCtx.assets.length > 0)
      ? activeCtx.assets.map((a) => {
        const statusLabel = a.kind === 'generated'
          ? '<span class="sso-pill provider-ok">Created</span>'
          : (a.purposeStatus === 'served' || a.purposeStatus === 'superseded'
            ? '<span class="sso-pill">Served</span>'
            : '<span class="sso-pill provider-ok">Active</span>');
        const reasonMeta = a.purposeReason || a.intent || '';
        return `
        <div class="inspector-item-card">
          <div class="inspector-item-header">
            <div class="inspector-item-title">
              <strong>${escapeHtml(a.filename)}</strong>
              ${statusLabel}
            </div>
            <span class="sso-pill">${Math.max(1, Math.round((a.sizeBytes || 0) / 1024))} KB</span>
          </div>
          ${reasonMeta ? `<div class="inspector-output">${escapeHtml(reasonMeta)}</div>` : ''}
          ${a.textPreview ? `<pre class="inspector-code-block">${escapeHtml(a.textPreview)}</pre>` : ''}
        </div>`;
      }).join('')
      : '';
    const turnsHtml = (activeCtx.recentTurns && activeCtx.recentTurns.length > 0)
      ? `<div class="inspector-item-card">
          <strong>Recent messages</strong>
          <div class="inspector-turns">
            ${activeCtx.recentTurns.map((t) => `<div><span class="sso-pill">${escapeHtml(providerName(t.providerId))}</span> ${escapeHtml(t.rawSummary || t.text || '')}</div>`).join('')}
          </div>
        </div>`
      : '';
    setHtml($('inspector-pane-assets'), (assetsHtml + turnsHtml) || emptyCard('Nothing yet. Files you upload and your recent messages will show up here.'));
  }

  document.querySelectorAll('[data-inspector-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeInspectorTab = btn.dataset.inspectorTab;
      renderProjectInspectorContent();
    });
  });

  $('inspector-pane-artifacts').addEventListener('click', async (e) => {
    const copyBtn = e.target.closest('[data-copy-artifact]');
    if (copyBtn) {
      const art = snapshot.context.activeContext.artifacts.find((a) => a.key === copyBtn.dataset.copyArtifact);
      if (art && art.content) {
        await navigator.clipboard.writeText(art.content);
        showToast(`Copied ${art.filename}`, 'success');
      }
      return;
    }
    const rmBtn = e.target.closest('[data-remove-artifact]');
    if (rmBtn) {
      await window.aiHub.removeContextArtifact($('inspect-context-id').value, rmBtn.dataset.removeArtifact);
      showToast('Removed', 'info');
    }
  });

  $('btn-save-project-details').addEventListener('click', async () => {
    const pinnedConstraints = $('inspect-project-constraints').value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const patch = {
      objective: $('inspect-project-objective').value.trim(),
      pinnedConstraints
    };
    const name = $('inspect-project-name').value.trim();
    if (name) patch.name = name;
    await window.aiHub.updateProject($('inspect-context-id').value, patch);
    showToast('Saved', 'success');
  });

  $('btn-promote-from-inspector').addEventListener('click', () => openNewProjectModal({ adopt: true }));

  $('btn-copy-context-brief').addEventListener('click', async () => {
    const bundle = await window.aiHub.exportProjectBundle($('inspect-context-id').value);
    if (bundle && bundle.markdownBrief) {
      await navigator.clipboard.writeText(bundle.markdownBrief);
      showToast('Summary copied. You can paste it into any chat.', 'success');
    } else {
      showToast('Nothing to copy yet', 'warning');
    }
  });

  /* ---------- events from the app ---------- */

  window.aiHub.onSnapshot((nextSnap) => {
    snapshot = nextSnap;
    renderAll();
  });

  window.aiHub.onToast((t) => showToast(t.message, t.type));

  window.aiHub.onLimitAlert((alert) => {
    pendingLimitAlert = alert;
    limitBannerTitleEl.textContent = `${alert.providerName} says "${alert.accountLabel}" is out of messages`;
    limitBannerDescEl.textContent = 'Switch to your next account and keep going. This one will rest until its messages come back.';
    limitBannerEl.classList.remove('hidden');
    requestAnimationFrame(syncStageBounds);
  });

  window.aiHub.onAuthChanged(({ accountId, previous, current }) => {
    const acct = snapshot && snapshot.accounts.find((a) => a.id === accountId);
    // Gemini rides on the Google sign-in, so it is announced as "Google"
    const announced = ['google', ...PROVIDER_IDS.filter((pid) => pid !== 'gemini')];
    const newlySignedIn = announced.filter((k) => !(previous || {})[k] && (current || {})[k]);
    if (acct && newlySignedIn.length > 0) {
      const names = newlySignedIn.map((k) => (k === 'google' ? 'Google' : providerName(k))).join(', ');
      showToast(`${acct.label}: signed in to ${names}`, 'success');
    }
  });

  window.aiHub.onBrowserAuthState((status) => {
    browserAuthStatus = status || { active: false };
    renderAll();
  });

  window.aiHub.onViewLoading((state) => {
    if (state && state.error) {
      stageSpinnerEl.classList.add('hidden');
      stageStatusTextEl.textContent = `${state.error.title}: ${state.error.message}`;
    } else if (state && state.loading) {
      stageSpinnerEl.classList.remove('hidden');
      stageStatusTextEl.textContent = connectivityState.online === false ? 'Waiting for internet connection...' : 'Opening...';
    } else {
      stageSpinnerEl.classList.remove('hidden');
      stageStatusTextEl.textContent = '';
    }
  });

  if (window.aiHub.onConnectivityState) {
    window.aiHub.onConnectivityState((state) => {
      connectivityState = state || { online: true, activeViewError: null, popupError: null };
      if (!connectivityState.activeViewError && !connectivityState.popupError && connectivityState.online) {
        dismissedConnectivityKey = '';
      }
      renderConnectivityBanner();
      requestAnimationFrame(syncStageBounds);
    });
  }

  const handleBrowserOnlineChange = () => {
    const online = navigator.onLine !== false;
    connectivityState = { ...connectivityState, online };
    if (online && dismissedConnectivityKey === 'offline') {
      dismissedConnectivityKey = '';
    }
    if (window.aiHub.reportNetworkStatus) {
      window.aiHub.reportNetworkStatus(online);
    }
    renderConnectivityBanner();
    requestAnimationFrame(syncStageBounds);
  };
  window.addEventListener('online', handleBrowserOnlineChange);
  window.addEventListener('offline', handleBrowserOnlineChange);

  if (window.aiHub.onSsoBatchState) {
    window.aiHub.onSsoBatchState((state) => {
      ssoBatchState = state || { active: false };
      renderSsoBatchBanner();
      renderAccounts();
      renderTopBar();
      requestAnimationFrame(syncStageBounds);
    });
  }

  /* ---------- Horizontal Resizable Sidebar & Split Panels ---------- */
  const DEFAULT_SIDEBAR_WIDTH = 312;
  const MIN_SIDEBAR_WIDTH = 210;
  const MAX_SIDEBAR_WIDTH = 520;
  const DEFAULT_SPLIT_PCT = 48;
  const MIN_SPLIT_PCT = 25;
  const MAX_SPLIT_PCT = 75;

  let resizeBoundsRaf = 0;
  function scheduleBoundsSync() {
    if (resizeBoundsRaf) return;
    resizeBoundsRaf = requestAnimationFrame(() => {
      resizeBoundsRaf = 0;
      syncStageBounds();
    });
  }

  function applySidebarWidth(px, persist = false) {
    const clamped = Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, Math.round(px)));
    document.documentElement.style.setProperty('--sidebar-width', `${clamped}px`);
    if (persist) {
      try { localStorage.setItem('aihub.sidebarWidth', String(clamped)); } catch (_) {}
    }
    scheduleBoundsSync();
  }

  function applyWebViewSplitPct(pct, persist = false) {
    const clamped = Math.max(MIN_SPLIT_PCT, Math.min(MAX_SPLIT_PCT, Math.round(pct * 10) / 10));
    stageSplitEl.style.setProperty('--webview-split-pct', `${clamped}%`);
    if (persist) {
      try { localStorage.setItem('aihub.webviewSplitPct', String(clamped)); } catch (_) {}
    }
    scheduleBoundsSync();
  }

  try {
    const savedSidebar = Number(localStorage.getItem('aihub.sidebarWidth'));
    if (Number.isFinite(savedSidebar) && savedSidebar >= MIN_SIDEBAR_WIDTH && savedSidebar <= MAX_SIDEBAR_WIDTH) {
      applySidebarWidth(savedSidebar, false);
    }
    const savedSplit = Number(localStorage.getItem('aihub.webviewSplitPct'));
    if (Number.isFinite(savedSplit) && savedSplit >= MIN_SPLIT_PCT && savedSplit <= MAX_SPLIT_PCT) {
      applyWebViewSplitPct(savedSplit, false);
    }
  } catch (_) {}

  function attachHorizontalResizer(handleEl, { onMove, onReset }) {
    let dragging = false;
    let activePointerId = null;

    const finishDrag = () => {
      if (!dragging) return;
      dragging = false;
      handleEl.classList.remove('active');
      sidebarEl.classList.remove('resizing');
      document.body.classList.remove('is-resizing');
      if (activePointerId !== null) {
        try { handleEl.releasePointerCapture(activePointerId); } catch (_) {}
        activePointerId = null;
      }
      requestAnimationFrame(syncStageBounds);
    };

    handleEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      dragging = true;
      activePointerId = e.pointerId;
      handleEl.classList.add('active');
      sidebarEl.classList.add('resizing');
      document.body.classList.add('is-resizing');
      try { handleEl.setPointerCapture(e.pointerId); } catch (_) {}
    });

    handleEl.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      onMove(e.clientX);
    });

    handleEl.addEventListener('pointerup', finishDrag);
    handleEl.addEventListener('pointercancel', finishDrag);
    handleEl.addEventListener('lostpointercapture', finishDrag);
    window.addEventListener('blur', finishDrag);

    handleEl.addEventListener('dblclick', () => {
      onReset();
    });
  }

  attachHorizontalResizer(sidebarResizerEl, {
    onMove: (clientX) => applySidebarWidth(clientX, true),
    onReset: () => applySidebarWidth(DEFAULT_SIDEBAR_WIDTH, true)
  });

  attachHorizontalResizer(agentSplitResizerEl, {
    onMove: (clientX) => {
      const rect = stageSplitEl.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((clientX - rect.left) / rect.width) * 100;
      applyWebViewSplitPct(pct, true);
    },
    onReset: () => applyWebViewSplitPct(DEFAULT_SPLIT_PCT, true)
  });

  // Keep the page view lined up with the window on every resize or banner change
  new ResizeObserver(syncStageBounds).observe(stageEl);
  window.addEventListener('resize', syncStageBounds);

  // Refresh countdowns. setHtml skips the DOM when nothing visible changed.
  setInterval(() => {
    if (!snapshot) return;
    renderProviders();
    renderSwitchBox();
    renderAccounts();
    renderTopBar();
  }, 5000);

  let lastAgentMsgCount = 0;
  if (window.aiHub.onAgentState) {
    window.aiHub.onAgentState((nextAgentState) => {
      const nextCount = (nextAgentState && nextAgentState.messages) ? nextAgentState.messages.length : 0;
      const prevAct = agentState && agentState.activity;
      const nextAct = nextAgentState && nextAgentState.activity;
      agentState = nextAgentState;
      if (
        !nextAgentState ||
        !nextAgentState.busy ||
        nextCount !== lastAgentMsgCount ||
        (nextAct && nextAct !== prevAct && /^(?:Receiving tool plan|Sending to|Generating image|Validating|Waiting for|Applying|Auto-applying|Running:)/.test(nextAct))
      ) {
        agentStreamingText = '';
      }
      lastAgentMsgCount = nextCount;
      renderAgentUi();
    });
  }

  if (window.aiHub.onAgentDelta) {
    window.aiHub.onAgentDelta((delta) => {
      if (typeof delta === 'string' && delta.length > 0) {
        agentStreamingText += delta;
        renderAgentUi();
      }
    });
  }

  window.aiHub.getSnapshot().then((initialSnap) => {
    snapshot = initialSnap;
    renderAll();
  });
  window.aiHub.getBrowserAuthStatus().then((status) => {
    browserAuthStatus = status || { active: false };
    renderAll();
  });
  if (window.aiHub.getConnectivityState) {
    window.aiHub.getConnectivityState().then((st) => {
      if (st) {
        connectivityState = { ...connectivityState, ...st, online: Boolean(st.online && navigator.onLine !== false) };
        renderConnectivityBanner();
        requestAnimationFrame(syncStageBounds);
      }
    }).catch(() => {});
  }
  if (window.aiHub.agentGetState) {
    window.aiHub.agentGetState().then((st) => {
      agentState = st;
      agentSplitWebView = Boolean(st && st.transport !== 'api');
      renderAgentUi();
    }).catch(() => {});
  }
})();
