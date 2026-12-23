'use strict';

(() => {
  // Real brand marks, one colour (currentColor), from @lobehub/icons-static-svg 1.107.0
  // (MIT, Copyright (c) 2023 LobeHub). The logos belong to their companies.
  const PROVIDER_SVGS = {
    claude: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z"/></svg>`,
    gpt: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z"/></svg>`,
    gemini: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z"/></svg>`,
    deepseek: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="M23.748 4.482c-.254-.124-.364.113-.512.234-.051.039-.094.09-.137.136-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.156-.708-.311-.955-.65-.172-.241-.219-.51-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.093.172.187.129.323-.082.28-.18.552-.266.833-.055.179-.137.217-.329.14a5.526 5.526 0 01-1.736-1.18c-.857-.828-1.631-1.742-2.597-2.458a11.365 11.365 0 00-.689-.471c-.985-.957.13-1.743.388-1.836.27-.098.093-.432-.779-.428-.872.004-1.67.295-2.687.684a3.055 3.055 0 01-.465.137 9.597 9.597 0 00-2.883-.102c-1.885.21-3.39 1.102-4.497 2.623C.082 8.606-.231 10.684.152 12.85c.403 2.284 1.569 4.175 3.36 5.653 1.858 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.133-.284 4.994-1.86.47.234.962.327 1.78.397.63.059 1.236-.03 1.705-.128.735-.156.684-.837.419-.961-2.155-1.004-1.682-.595-2.113-.926 1.096-1.296 2.746-2.642 3.392-7.003.05-.347.007-.565 0-.845-.004-.17.035-.237.23-.256a4.173 4.173 0 001.545-.475c1.396-.763 1.96-2.015 2.093-3.517.02-.23-.004-.467-.247-.588zM11.581 18c-2.089-1.642-3.102-2.183-3.52-2.16-.392.024-.321.471-.235.763.09.288.207.486.371.739.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.167-1.361-.802-2.5-1.86-3.301-3.307-.774-1.393-1.224-2.887-1.298-4.482-.02-.386.093-.522.477-.592a4.696 4.696 0 011.529-.039c2.132.312 3.946 1.265 5.468 2.774.868.86 1.525 1.887 2.202 2.891.72 1.066 1.494 2.082 2.48 2.914.348.292.625.514.891.677-.802.09-2.14.11-3.054-.614zm1-6.44a.306.306 0 01.415-.287.302.302 0 01.2.288.306.306 0 01-.31.307.303.303 0 01-.304-.308zm3.11 1.596c-.2.081-.399.151-.59.16a1.245 1.245 0 01-.798-.254c-.274-.23-.47-.358-.552-.758a1.73 1.73 0 01.016-.588c.07-.327-.008-.537-.239-.727-.187-.156-.426-.199-.688-.199a.559.559 0 01-.254-.078c-.11-.054-.2-.19-.114-.358.028-.054.16-.186.192-.21.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.391.451.462.576.685.914.176.265.336.537.445.848.067.195-.019.354-.25.452z"/></svg>`,
    qwen: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="M19.713 2.825h-5.907c0-.251-.066-.503-.196-.728L12.819.728A1.46 1.46 0 0 0 11.559 0h-1.58c-.52 0-1 .275-1.26.728l-2.42 4.19a1.45 1.45 0 0 0 0 1.453l.791 1.37c.26.448.74.727 1.26.727h11.36c.52 0 1-.275 1.26-.728l.79-1.37a1.45 1.45 0 0 0 0-1.451l-.79-1.37a1.46 1.46 0 0 0-1.26-.728zM.195 9.905l2.951 5.115a1.46 1.46 0 0 0-.531.531l-.791 1.37a1.45 1.45 0 0 0 0 1.452l.79 1.37c.26.448.74.727 1.26.727h4.84c.52 0 1-.275 1.26-.728l.79-1.37a1.45 1.45 0 0 0 0-1.451L5.086 7.083a1.46 1.46 0 0 0-1.26-.728h-1.58c-.52 0-1 .276-1.26.728l-.79 1.37a1.45 1.45 0 0 0 0 1.452m15.888 13.367 2.951-5.115c.217.125.469.196.728.196h1.582c.52 0 1-.275 1.26-.728l.79-1.37a1.45 1.45 0 0 0 0-1.451l-2.42-4.191a1.46 1.46 0 0 0-1.259-.728h-1.582c-.52 0-1 .276-1.259.728l-5.678 9.838a1.45 1.45 0 0 0 0 1.452l.79 1.37c.26.448.74.727 1.26.727h1.582c.52 0 1-.275 1.26-.728z"/></svg>`,
    grok: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="M9.27 15.29l7.978-5.897c.391-.29.95-.177 1.137.272.98 2.369.542 5.215-1.41 7.169-1.951 1.954-4.667 2.382-7.149 1.406l-2.711 1.257c3.889 2.661 8.611 2.003 11.562-.953 2.341-2.344 3.066-5.539 2.388-8.42l.006.007c-.983-4.232.242-5.924 2.75-9.383.06-.082.12-.164.179-.248l-3.301 3.305v-.01L9.267 15.292M7.623 16.723c-2.792-2.67-2.31-6.801.071-9.184 1.761-1.763 4.647-2.483 7.166-1.425l2.705-1.25a7.808 7.808 0 00-1.829-1A8.975 8.975 0 005.984 5.83c-2.533 2.536-3.33 6.436-1.962 9.764 1.022 2.487-.653 4.246-2.34 6.022-.599.63-1.199 1.259-1.682 1.925l7.62-6.815"/></svg>`
  };

  // Same order as PROVIDERS in src/store.js (and Alt+1..6)
  const PROVIDER_IDS = ['claude', 'gpt', 'gemini', 'deepseek', 'qwen', 'grok'];

  const ICONS = {
    key: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>`,
    pencil: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>`,
    trash: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>`,
    open: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" x2="8" y1="13" y2="13"/><line x1="16" x2="8" y1="17" y2="17"/></svg>`,
    check: `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`,
    folder: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>`,
    folderOpen: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/></svg>`,
    dotsVertical: `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.65"/><circle cx="12" cy="12" r="1.65"/><circle cx="12" cy="19" r="1.65"/></svg>`,
    plus: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg>`,
    refresh: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>`,
  };

  let snapshot = null;
  let searchQuery = '';
  let activeModalId = null;
  let modalReturnFocusEl = null;
  // First-run tutorial is open (declared early: syncStageBounds reads it from the start)
  let tourActive = false;
  const modalStack = [];
  let confirmModalResolver = null;
  let promptModalResolver = null;
  let activeSidebarTab = (() => {
    try {
      const saved = sessionStorage.getItem('knitz.activeSidebarTab');
      if (saved === 'chat' || saved === 'history' || saved === 'accounts' || saved === 'projects' || saved === 'agent') {
        return saved;
      }
      return 'chat';
    } catch (_) {
      return 'chat';
    }
  })();
  let agentStateLoaded = false;
  let activeInspectorTab = 'artifacts';
  let browserAuthStatus = { active: false };
  let pendingLimitAlert = null;
  let connectServicesAccountId = null;
  let browsersInfo = { browsers: [], preference: 'auto', selectedId: null };
  let addAccountBrowserId = null;
  let agentState = null;
  let agentStreamingText = '';
  let agentConsoleOpen = false;
  let agentRecentFoldersOpen = false;
  let agentRecentEditsOpen = false;
  let agentSidebarSearch = '';
  let agentPinnedSort = (() => {
    try { return localStorage.getItem('knitz.agentPinnedSort') === 'alpha' ? 'alpha' : 'recent'; } catch (_) { return 'recent'; }
  })();
  let agentSplitWebView = false;
  let agentDurationTimer = null;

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
  const providerPickerEl = $('provider-picker');
  const providerPickerSummaryEl = $('provider-picker-summary');
  const providerListEl = $('provider-list');
  const accountsListEl = $('accounts-list');
  const searchWrapEl = $('search-wrap');
  const searchInputEl = $('account-search');
  const smartSwitchSubEl = $('smart-switch-sub');
  const limitHitBtn = $('btn-limit-hit-next');

  const topProviderNameEl = $('top-provider-name');
  const topAccountNameEl = $('top-account-name');
  const agentChatModeToggleBtn = $('btn-agent-chat-mode-toggle');
  const topUsageBadgeEl = $('top-usage-badge');
  const topSignInBtn = $('top-google-sso');
  const appUpdateBtn = $('top-app-update');
  const railUpdateBtn = $('btn-rail-update');
  const topProjectPillBtn = $('top-project-pill');
  const topProjectNameEl = $('top-project-name');
  const topProjectBadgeEl = $('top-project-badge');

  const tabBtnChat = $('tab-btn-chat');
  const tabBtnAccounts = $('tab-btn-accounts');
  const tabBtnHistory = $('tab-btn-history');
  const tabBtnProjects = $('tab-btn-projects');
  const tabBtnAgent = $('tab-btn-agent');
  const tabAccountsCountEl = $('tab-accounts-count');
  const tabHistoryCountEl = $('tab-history-count');
  const tabProjectsCountEl = $('tab-projects-count');
  const sidebarModelSectionEl = $('sidebar-model-section');
  const sidebarPaneChat = $('sidebar-pane-chat');
  const sidebarPaneAccounts = $('sidebar-pane-accounts');
  const sidebarPaneHistory = $('sidebar-pane-history');
  const sidebarPaneProjects = $('sidebar-pane-projects');
  const sidebarPaneAgent = $('sidebar-pane-agent');
  const unifiedChatSidebarListEl = $('unified-chat-sidebar-list');
  const activeContextCardEl = $('active-context-card');
  const projectsSidebarListEl = $('projects-sidebar-list');

  const agentSidebarListEl = $('agent-sidebar-list');
  const stageSplitEl = $('stage-split');
  const agentWorkspaceEl = $('agent-workspace');
  const agentOutgoingToggleBtn = $('btn-agent-outgoing-toggle');
  const agentToggleSplitBtn = $('btn-agent-toggle-split');
  const agentOpenCmds = new Set();
  const cmdCardKey = (m) => `${m.command || ''}|${m.exitCode}|${(m.output || '').length}`;
  const agentSwitchDirectBtn = $('btn-agent-switch-direct');
  const sidebarResizerEl = $('sidebar-resizer');
  const agentSplitResizerEl = $('agent-split-resizer');
  const agentOutgoingDrawerEl = $('agent-outgoing-drawer');
  const agentOutgoingListEl = $('agent-outgoing-list');
  const agentChatFeedEl = $('agent-chat-feed');
  const agentFeedScrollEl = agentChatFeedEl.parentElement;
  const agentScrollBottomBtn = $('btn-agent-scroll-bottom');
  const agentDiffPanelEl = $('agent-diff-panel');
  const agentDiffPanelTitleEl = $('agent-diff-panel-title');
  const agentDiffPanelStatsEl = $('agent-diff-panel-stats');
  const agentDiffPanelTabsEl = $('agent-diff-panel-tabs');
  const agentDiffPanelBodyEl = $('agent-diff-panel-body');
  const agentDiffUndoBtn = $('btn-agent-diff-undo');
  const agentDiffCloseBtn = $('btn-agent-diff-close');
  let agentStickToBottom = true;
  let agentDiffState = null; // { txId, summary, undone, linesAdded, linesRemoved, files, activeFile, loading, error }
  let agentPreviewState = null; // { relativePath, filename, kind, mimeType, bytes, dataUrl, content, truncated, note, zoom, loading, error }
  let editingUserMsg = null; // { key, messageId, userOrdinal, draft, saving }
  let lastDiffConvId = null;
  const returnedFilePreviewCache = new Map();
  const fileContextMenuEl = $('file-context-menu');
  let fileContextTarget = null; // { relativePath, isImage, previewSrc }
  agentSidebarListEl.addEventListener('toggle', (e) => {
    const group = e.target;
    if (!group || !group.matches || !group.matches('details[data-agent-sidebar-group]')) return;
    if (group.dataset.agentSidebarGroup === 'folders') agentRecentFoldersOpen = group.open;
    if (group.dataset.agentSidebarGroup === 'edits') agentRecentEditsOpen = group.open;
  }, true);
  agentChatFeedEl.addEventListener('click', async (ev) => {
    const stopBtn = ev.target.closest('[data-agent-console-stop]');
    if (stopBtn) {
      ev.stopPropagation();
      stopBtn.disabled = true;
      try {
        agentState = await window.knitz.agentStopRun();
        agentStreamingText = '';
        renderAgentUi();
      } catch (err) {
        stopBtn.disabled = false;
        const message = err instanceof Error ? err.message : String(err);
        showToast(`Could not stop the Agent run: ${message}`, 'warning');
      }
      return;
    }
    const btn = ev.target.closest('[data-agent-console-toggle]');
    if (!btn) return;
    agentConsoleOpen = !agentConsoleOpen;
    const box = btn.closest('.agent-console');
    if (box) {
      box.classList.toggle('collapsed', !agentConsoleOpen);
      btn.setAttribute('aria-expanded', String(agentConsoleOpen));
    }
  });
  const agentPlanCardEl = $('agent-plan-card');
  const agentPlanSummaryEl = $('agent-plan-summary');
  const agentPlanBadgeEl = $('agent-plan-badge');
  const agentPlanOpsEl = $('agent-plan-ops');
  const chkAgentTokenSaver = $('chk-agent-tokensaver');
  const chkAgentWatchDirect = $('chk-agent-watch-direct');
  const agentCmdCardEl = $('agent-cmd-card');
  const agentCmdReasonEl = $('agent-cmd-reason');
  const agentCmdRiskEl = $('agent-cmd-risk');
  const agentCmdCodeEl = $('agent-cmd-code');
  const agentDirectDraftBarEl = $('agent-direct-draft-bar');
  const agentDirectDraftTitleEl = $('agent-direct-draft-title');
  const agentDirectDraftFilesEl = $('agent-direct-draft-files');
  const agentPromptInputEl = $('agent-prompt-input');
  const agentComposerTrayEl = $('agent-composer-tray');
  const agentQueueCardEl = $('agent-queue-card');
  const agentQueueCountEl = $('agent-queue-count');
  const agentQueueListEl = $('agent-queue-list');
  const agentAttachmentListEl = $('agent-attachment-list');
  const agentContextMenuEl = $('agent-context-menu');
  const agentAttachBtn = $('btn-agent-attach');
  const agentCtxFilesBtn = $('btn-agent-ctx-files');
  const agentComposerPermWrapEl = $('agent-composer-perm-wrap');
  const agentComposerPermMenuEl = $('agent-composer-perm-menu');
  const agentComposerPermTriggerEl = $('agent-composer-perm-trigger');
  const agentComposerPermIconEl = $('agent-composer-perm-icon');
  const agentComposerPermissionSelect = $('sel-agent-composer-permission');
  const agentComposerBusyDotEl = $('agent-composer-busy-dot');
  const btnAgentUseWebAi = $('btn-agent-use-web-ai');
  const agentTopApiProviderIndicatorEl = $('agent-top-api-provider-indicator');
  const agentComposerHintEl = $('agent-composer-hint');
  const agentSendBtn = $('btn-agent-send');
  const agentStopBtn = $('btn-agent-stop');
  const agentAttachmentPreviewImageEl = $('agent-attachment-preview-image');
  const agentAttachmentPreviewTextEl = $('agent-attachment-preview-text');
  const agentAttachmentPreviewTableWrapEl = $('agent-attachment-preview-table-wrap');
  const agentAttachmentPreviewPdfEl = $('agent-attachment-preview-pdf');
  const agentAttachmentPreviewAudioEl = $('agent-attachment-preview-audio');
  const agentAttachmentPreviewVideoEl = $('agent-attachment-preview-video');
  const agentAttachmentPreviewFileEl = $('agent-attachment-preview-file');
  const agentAttachmentPreviewDetailsEl = $('agent-attachment-preview-details');
  const attachmentPreviewCopyBtn = $('btn-attachment-preview-copy');
  let activeAttachmentPreviewRemoveHandler = null;
  let activeAttachmentPreviewCopyText = '';

  const SUPPORT_EMAIL = 'support@hubforge.tech';
  let lastCapturedRuntimeError = '';
  const scrubUiErrorText = (raw) => String(raw || '')
    .replace(/[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[^\s@<>()"',;:]{2,}/g, '[redacted-email]')
    .replace(/(?:[A-Za-z]:\\|\/(?:home|Users|var|tmp)\/)[^\s:)'"]+/g, '[path]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);

  window.addEventListener('error', (ev) => {
    const msg = (ev && (ev.message || (ev.error && ev.error.message))) || '';
    if (msg) lastCapturedRuntimeError = scrubUiErrorText(msg);
  });
  window.addEventListener('unhandledrejection', (ev) => {
    const reason = ev && ev.reason;
    const msg = (reason && reason.message) || (typeof reason === 'string' ? reason : '');
    if (msg) lastCapturedRuntimeError = scrubUiErrorText(msg);
  });
  const agentAttachmentPreviewRemoveBtn = $('btn-agent-preview-remove');

  const navReloadBtn = $('nav-reload');
  const agentTopStatusEl = $('agent-top-status');
  const agentTopStatusPillEl = $('agent-top-status-pill');
  const agentTopApiProviderEl = $('agent-top-api-provider');
  const agentTopToggleLabelEl = $('agent-top-toggle-label');
  const agentSwitchDirectLabelEl = $('agent-switch-direct-label');
  const agentToggleSplitLabelEl = $('agent-toggle-split-label');
  const agentTopFolderBtn = $('agent-top-folder');
  const agentTopFolderLabelEl = $('agent-top-folder-label');
  const agentTopStatsEl = $('agent-top-stats');
  const selAgentTopPermission = $('sel-agent-top-permission');
  const agentTopPermWrapEl = $('agent-top-perm-wrap');
  const agentTopPermMenuEl = $('agent-top-perm-menu');
  const agentTopPermTriggerEl = $('agent-top-perm-trigger');
  const agentTopPermIconEl = $('agent-top-perm-icon');
  const agentTopSettingsMenuEl = $('agent-top-settings-menu');
  const btnAgentTopUndo = $('btn-agent-top-undo');
  const btnAgentTopStop = $('btn-agent-top-stop');
  const btnAgentTopToggle = $('btn-agent-top-toggle');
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
  let handoffState = { active: false, title: '', detail: '', providerId: null, accountId: null, hideWebView: false };

  const stageEl = $('webview-stage');
  const stageSpinnerEl = $('stage-spinner');
  const stageStatusTextEl = $('stage-status-text');
  const topHandoffPillEl = $('top-handoff-pill');
  const topHandoffLabelEl = $('top-handoff-label');
  const stageHandoffOverlayEl = $('stage-handoff-overlay');
  const stageHandoffTitleEl = $('stage-handoff-title');
  const stageHandoffDetailEl = $('stage-handoff-detail');
  const overlayBackdropEl = $('overlay-backdrop');
  const toastContainerEl = $('toast-container');

  /* ---------- helpers ---------- */

  function highlightCode(code, lang) {
  const hashLangs = /^(py|python|sh|bash|shell|powershell|ps1|yaml|yml|toml)$/i;
  const isJson = /json/i.test(lang || '') || lang === 'agent_tool';
  const re = hashLangs.test(lang || '')
    ? /(#[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)/g
    : /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)/g;
  const kw = /^(?:const|let|var|function|return|if|else|for|while|do|await|async|new|class|extends|import|export|from|require|def|try|catch|finally|throw|switch|case|break|continue|in|of|true|false|null|undefined|this|typeof)$/;
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(code))) {
    out += escapeHtml(code.slice(last, m.index));
    const t = escapeHtml(m[0]);
    if (m[1]) out += `<span class="tok-c">${t}</span>`;
    else if (m[2]) {
      const isKey = isJson && /^\s*:/.test(code.slice(re.lastIndex, re.lastIndex + 3));
      out += `<span class="${isKey ? 'tok-k' : 'tok-s'}">${t}</span>`;
    }
    else if (m[3]) out += `<span class="tok-n">${t}</span>`;
    else if (m[4] && kw.test(m[4])) out += `<span class="tok-kw">${t}</span>`;
    else out += t;
    last = re.lastIndex;
  }
  out += escapeHtml(code.slice(last));
  return out;
}

function highlightShellCommand(code) {
  const src = String(code || '');
  const re = /(#[^\n]*)|("(?:\\.|""|[^"\\\n])*"|'(?:''|[^'\n])*')|(\[[A-Za-z_][\w.]*(?:\[\])?\])|(\$[A-Za-z_][\w:]*|\$\{[^}]+\})|((?:^|[\s(|;&])--?[A-Za-z][\w-]*)|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z][\w-]*\b)/g;
  const kw = /^(?:if|else|elseif|for|foreach|while|do|switch|try|catch|finally|throw|return|exit|break|continue|function|param|in|and|or|not|true|false|null|cd|ls|dir|cat|echo|Write-Output|Write-Host|Write-Error|Resolve-Path|Get-Content|Set-Content|Select-String|Get-ChildItem|Test-Path|Remove-Item|Move-Item|Copy-Item|New-Item|Start-Process|npm|node|npx|git|python|py|bash|sh|pwsh|powershell)$/i;
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(src))) {
    out += escapeHtml(src.slice(last, m.index));
    const raw = m[0];
    if (m[1]) {
      out += `<span class="tok-c">${escapeHtml(raw)}</span>`;
    } else if (m[2]) {
      out += `<span class="tok-s">${escapeHtml(raw)}</span>`;
    } else if (m[3]) {
      out += `<span class="tok-type">${escapeHtml(raw)}</span>`;
    } else if (m[4]) {
      out += `<span class="tok-var">${escapeHtml(raw)}</span>`;
    } else if (m[5]) {
      const leadMatch = /^([\s(|;&]*)(--?[\w-]+)$/.exec(raw);
      out += leadMatch
        ? `${escapeHtml(leadMatch[1])}<span class="tok-flag">${escapeHtml(leadMatch[2])}</span>`
        : `<span class="tok-flag">${escapeHtml(raw)}</span>`;
    } else if (m[6]) {
      out += `<span class="tok-n">${escapeHtml(raw)}</span>`;
    } else if (m[7] && kw.test(m[7])) {
      out += `<span class="tok-kw">${escapeHtml(raw)}</span>`;
    } else {
      out += escapeHtml(raw);
    }
    last = re.lastIndex;
  }
  out += escapeHtml(src.slice(last));
  return out;
}

function highlightCommandOutput(output) {
  return String(output || '')
    .split('\n')
    .map((line) => {
      const safe = escapeHtml(line);
      if (/^@@\s.*@@/.test(line)) return `<span class="out-hunk">${safe}</span>`;
      if (/^\+(?!\+\+)/.test(line)) return `<span class="out-add">${safe}</span>`;
      if (/^-(?!--)/.test(line)) return `<span class="out-del">${safe}</span>`;
      if (/(?:^|\s)(?:error|err!|failed|fail|exception|abort|traceback|syntaxerror|typeerror|referenceerror)\b|\bexit\s+[1-9]\d*\b/i.test(line)) {
        return `<span class="out-err">${safe}</span>`;
      }
      if (/(?:^|\s)(?:warn|warning)\b/i.test(line)) {
        return `<span class="out-warn">${safe}</span>`;
      }
      if (/(?:^|\s)(?:passed|pass|applied|ok|success|succeeded|done|created|updated|verified|clean)\b|^[✔✓]|\bexit\s+0\b/i.test(line)) {
        return `<span class="out-ok">${safe}</span>`;
      }
      return safe;
    })
    .join('\n');
}

function fileBadgeHtml(label) {
  const clean = String(label || '').trim();
  if (!clean || /\s/.test(clean) || clean.length > 96) return '';
  const m = /\.([a-z0-9]{1,5})(?:#L\d+(?:-L?\d+)?)?$/i.exec(clean);
  if (!m) return '';
  const ext = m[1].toLowerCase();
  const badges = {
    html: { text: '</>', cls: 'html' },
    htm: { text: '</>', cls: 'html' },
    js: { text: 'JS', cls: 'js' },
    mjs: { text: 'JS', cls: 'js' },
    cjs: { text: 'JS', cls: 'js' },
    jsx: { text: 'JS', cls: 'js' },
    ts: { text: 'TS', cls: 'ts' },
    tsx: { text: 'TS', cls: 'ts' },
    css: { text: '{}', cls: 'css' },
    scss: { text: '{}', cls: 'css' },
    json: { text: '{}', cls: 'json' },
    py: { text: 'PY', cls: 'py' },
    md: { text: 'MD', cls: 'md' },
    ps1: { text: 'PS', cls: 'sh' },
    sh: { text: 'SH', cls: 'sh' }
  };
  const b = badges[ext];
  if (!b) return '';
  return `<span class="md-file-badge md-file-${b.cls}" aria-hidden="true">${escapeHtml(b.text)}</span>`;
}

function renderInlineMd(raw) {
  const tokens = [];
  const stash = (html) => `\u0002${tokens.push(html) - 1}\u0003`;
  let s = escapeHtml(raw);
  // Markdown links [label](url) — allow only file/http(s) labels styled nicely
  s = s.replace(/\[([^\]]+)\]\(((?:https?|file):\/\/[^)\s]+)\)/gi, (_, label) => {
    const badge = fileBadgeHtml(label);
    return stash(`<span class="md-file-ref">${badge}<span>${label}</span></span>`);
  });
  // Backtick inline code (with optional file badge if it's a bare filename)
  s = s.replace(/`([^`\n]+)`/g, (_, code) => {
    const plain = code.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"');
    const badge = fileBadgeHtml(plain);
    return stash(badge
      ? `<span class="md-file-ref">${badge}<code class="inline-code">${code}</code></span>`
      : `<code class="inline-code">${code}</code>`);
  });
  s = s.replace(/\*\*([^*\n]+)\*\*/g, (_, a) => `<strong>${a}</strong>`);
  return s.replace(/\u0002(\d+)\u0003/g, (_, idx) => tokens[Number(idx)] || '');
}

function renderRichText(s) {
  const src = String(s || '').replace(/^\n+|\n+$/g, '');
  if (!src) return '';
  const ALERT_RE = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i;
  let html = '';
  let para = [];
  let quoteLines = [];
  let listStack = []; // [{ tag, indent }]
  let openLi = [];

  const flushPara = () => {
    if (para.length) {
      html += `<p>${para.map(renderInlineMd).join('<br>')}</p>`;
      para = [];
    }
  };
  const closeListTo = (targetIndent) => {
    while (listStack.length > 0 && (targetIndent < 0 || listStack[listStack.length - 1].indent > targetIndent)) {
      if (openLi.pop()) html += '</li>';
      html += `</${listStack.pop().tag}>`;
    }
  };
  const flushQuote = () => {
    if (!quoteLines.length) return;
    const first = quoteLines[0].trim();
    const alertMatch = ALERT_RE.exec(first);
    if (alertMatch) {
      const kind = alertMatch[1].toLowerCase();
      const bodyLines = [];
      if (alertMatch[2]) bodyLines.push(alertMatch[2]);
      bodyLines.push(...quoteLines.slice(1));
      const bodyHtml = bodyLines.filter((l) => l.trim()).map(renderInlineMd).join('<br>');
      html += `<div class="md-alert md-alert-${kind}" role="note"><div class="md-alert-title">${escapeHtml(alertMatch[1].toUpperCase())}</div>${bodyHtml ? `<div class="md-alert-body">${bodyHtml}</div>` : ''}</div>`;
    } else {
      html += `<blockquote class="md-quote">${quoteLines.map(renderInlineMd).join('<br>')}</blockquote>`;
    }
    quoteLines = [];
  };

  const lines = src.split('\n');
  const isRow = (l) => /^\|.*\|$/.test(String(l || '').trim());
  const isDivider = (l) => isRow(l) && /^[|:\- ]+$/.test(l.trim()) && l.includes('-');
  const cellsOf = (l) => l.trim().slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
  const rowHtml = (l, tag) => `<tr>${cellsOf(l).map((c) => `<${tag}>${renderInlineMd(c)}</${tag}>`).join('')}</tr>`;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    let m;
    if (isRow(line) && isDivider(lines[i + 1])) {
      flushPara();
      flushQuote();
      closeListTo(-1);
      let body = '';
      for (i += 2; i < lines.length && isRow(lines[i]); i++) body += rowHtml(lines[i], 'td');
      i--;
      html += `<div class="md-table-wrap"><table class="md-table"><thead>${rowHtml(line, 'th')}</thead><tbody>${body}</tbody></table></div>`;
      continue;
    }
    if (!trimmed) {
      flushPara();
      flushQuote();
      closeListTo(-1);
      continue;
    }
    if ((m = /^>\s?(.*)$/.exec(trimmed))) {
      flushPara();
      closeListTo(-1);
      quoteLines.push(m[1]);
      continue;
    }
    flushQuote();

    if ((m = /^(#{1,6})\s+(.+)$/.exec(trimmed))) {
      flushPara();
      closeListTo(-1);
      const lv = Math.min(4, m[1].length);
      html += `<div class="md-h md-h${lv}">${renderInlineMd(m[2])}</div>`;
    } else if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      flushPara();
      closeListTo(-1);
      html += '<hr>';
    } else if ((m = /^(\s*)(?:([-*\u2022])|(\d+)[.)])\s+(.+)$/.exec(line))) {
      flushPara();
      const indent = m[1].replace(/\t/g, '  ').length;
      const tag = m[3] ? 'ol' : 'ul';
      const content = m[4];
      if (listStack.length === 0) {
        html += `<${tag}><li>${renderInlineMd(content)}`;
        listStack.push({ tag, indent });
        openLi.push(true);
      } else {
        const top = listStack[listStack.length - 1];
        if (indent > top.indent) {
          html += `<${tag}><li>${renderInlineMd(content)}`;
          listStack.push({ tag, indent });
          openLi.push(true);
        } else {
          if (indent < top.indent) closeListTo(indent);
          const cur = listStack[listStack.length - 1];
          if (!cur || cur.tag !== tag) {
            if (cur) {
              if (openLi.pop()) html += '</li>';
              html += `</${listStack.pop().tag}>`;
            }
            html += `<${tag}><li>${renderInlineMd(content)}`;
            listStack.push({ tag, indent });
            openLi.push(true);
          } else {
            if (openLi[openLi.length - 1]) html += '</li>';
            html += `<li>${renderInlineMd(content)}`;
            openLi[openLi.length - 1] = true;
          }
        }
      }
    } else {
      closeListTo(-1);
      para.push(trimmed);
    }
  }
  flushPara();
  flushQuote();
  closeListTo(-1);
  return `<div class="rich-text">${html}</div>`;
}

function renderRichTextLegacy(s) {
  const trimmed = String(s || '').replace(/^\n+|\n+$/g, '');
  if (!trimmed) return '';
  const html = escapeHtml(trimmed)
    .replace(/`([^`\n]+)`/g, (_, a) => `<code class="inline-code">${a}</code>`)
    .replace(/\*\*([^*\n]+)\*\*/g, (_, a) => `<strong>${a}</strong>`);
  return `<div class="rich-text">${html}</div>`;
}

function renderCodeBlock(lang, code, streaming) {
  if (!String(code || '').trim()) return '';
  if (lang === 'agent_tool') {
    let label = streaming ? 'Agent tool call · writing…' : 'Agent tool call';
    let pretty = code;
    try {
      const obj = JSON.parse(code);
      const names = (obj.tool_calls || []).map((c) => c.name).filter(Boolean);
      if (names.length) label = `Agent tool call · ${names.join(', ')}`;
      pretty = JSON.stringify(obj, null, 2);
    } catch (e) { /* partial or invalid JSON: show raw */ }
    return `<details class="code-box tool-box"><summary><span class="code-title">${escapeHtml(label)}</span><span class="code-size">${code.length} chars</span></summary><pre class="code-pre"><code>${highlightCode(pretty, 'json')}</code></pre></details>`;
  }
  return `<div class="code-box"><div class="code-head"><span class="code-lang">${escapeHtml(lang || 'text')}</span><button type="button" class="code-copy" data-code-copy>Copy</button></div><pre class="code-pre"><code>${highlightCode(code, lang)}</code></pre></div>`;
}

function renderRichMessage(text, streaming) {
  const src = String(text || '');
  const re = /```([\w+-]*)[^\n]*\n([\s\S]*?)(?:```|$)/g;
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(src))) {
    out += renderRichText(src.slice(last, m.index));
    out += renderCodeBlock(m[1], m[2].replace(/\n$/, ''), streaming);
    last = re.lastIndex;
    if (m[0].length === 0) re.lastIndex++;
  }
  out += renderRichText(src.slice(last));
  return out;
}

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
      const list = (cmd.risk.reasons || []).map((r) => `• ${r}`).join('\n');
      confirmedHighRisk = await confirmModal({
        title: 'Run high-risk command?',
        subtitle: 'Review carefully before allowing this command.',
        message: `This command was flagged as potentially dangerous:\n${list}`,
        code: String(cmd.command || '').slice(0, 600),
        confirmLabel: 'Run anyway',
        danger: true
      });
      if (!confirmedHighRisk) return;
    }
    await window.knitz.agentRespondCommand(cmd.cmdId, true, { confirmedHighRisk });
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
    if (isSplitLayout && isAgentTab) {
      const showWebView = agentSplitWebView;
      return { showWorkspace: true, showWebView, splitMode: showWebView, isDirectMode: false };
    }
    return { showWorkspace: false, showWebView: true, splitMode: false, isDirectMode: true };
  }

  function renderHandoffOverlay() {
    const active = Boolean(handoffState && handoffState.active);
    const showStageOverlay = active && Boolean(handoffState.hideWebView);
    const title = (handoffState && handoffState.title) || 'Continuing conversation...';
    const detail = (handoffState && handoffState.detail) || '';

    topHandoffPillEl.classList.toggle('hidden', !active);
    if (active) {
      topHandoffLabelEl.textContent = detail || title;
      topHandoffPillEl.title = detail ? `${title} — ${detail}` : title;
    }

    stageHandoffOverlayEl.classList.toggle('hidden', !showStageOverlay);
    if (showStageOverlay) {
      stageHandoffTitleEl.textContent = title;
      stageHandoffDetailEl.textContent = detail;
      stageHandoffDetailEl.classList.toggle('hidden', !detail);
    }
  }

  function setHandoffState(nextState) {
    handoffState = nextState && nextState.active
      ? {
          active: true,
          title: nextState.title || 'Continuing conversation...',
          detail: nextState.detail || '',
          providerId: nextState.providerId || null,
          accountId: nextState.accountId || null,
          hideWebView: Boolean(nextState.hideWebView)
        }
      : { active: false, title: '', detail: '', providerId: null, accountId: null, hideWebView: false };
    renderHandoffOverlay();
    syncStageBounds();
  }

  let unifiedState = null;
  let unifiedStreamingDelta = null;
  // The user's own Knitz Chat messages: inline edit draft, and a delete that asks once more first.
  let unifiedEditingMsg = null; // { messageId, draft, saving }
  let unifiedDeleteArmedId = null;
  let unifiedDeleteArmTimer = null;
  let unifiedAttachments = [];
  let unifiedInterruptionState = { active: false };
  let activeDomIssueReport = null;
  let pendingUnifiedDisclosureAction = null;

  function isUnifiedChatModeEnabled() {
    return Boolean(snapshot && snapshot.preferences && snapshot.preferences.unifiedChatEnabled !== false);
  }

  function isUnifiedWorkspaceVisible() {
    if (!isUnifiedChatModeEnabled()) return false;
    if (activeSidebarTab === 'agent') return false;
    if (unifiedState && unifiedState.showWebViewFallback) return false;
    return true;
  }

  function syncUnifiedArtifactBounds() {
    if (!window.knitz.unifiedSetArtifactBounds) return;
    const previewStageEl = $('unified-artifact-preview-stage');
    const drawer = unifiedState && unifiedState.artifactDrawer;
    const moreMenuOpen = Boolean($('unified-more-menu') && $('unified-more-menu').open);
    const showPreviewView = Boolean(
      isUnifiedWorkspaceVisible() &&
      !activeModalId &&
      !moreMenuOpen &&
      drawer &&
      drawer.open &&
      drawer.mode === 'preview' &&
      drawer.status === 'ready' &&
      previewStageEl
    );
    if (!showPreviewView || !previewStageEl) {
      window.knitz.unifiedSetArtifactBounds({ x: 0, y: 0, width: 0, height: 0, visible: false });
      return;
    }
    const r = previewStageEl.getBoundingClientRect();
    window.knitz.unifiedSetArtifactBounds({
      x: Math.round(r.left),
      y: Math.round(r.top),
      width: Math.round(r.width),
      height: Math.round(r.height),
      visible: r.width >= 80 && r.height >= 80
    });
  }

  function syncStageBounds() {
    const vis = getAgentWorkspaceVisibility();
    const waitForAgent = Boolean(window.knitz.agentGetState) && !agentStateLoaded;
    const isAgentMode = activeSidebarTab === 'agent';
    const unifiedVisible = isUnifiedWorkspaceVisible();
    const isWebviewMode = !isAgentMode && !unifiedVisible;
    const unifiedWorkspaceEl = $('unified-workspace');
    const unifiedArtifactPaneEl = $('unified-artifact-pane');
    const topUnifiedToggleBtn = $('btn-top-unified-toggle');
    const topbarEl = $('topbar');
    const unifiedChatPickerEl = $('unified-chat-picker');
    const topbarLiveStatusEl = $('topbar-live-status');
    const unifiedMoreMenuEl = $('unified-more-menu');

    if (topbarEl) {
      topbarEl.classList.toggle('unified-mode', unifiedVisible);
      topbarEl.classList.toggle('agent-mode', isAgentMode);
      topbarEl.classList.toggle('webview-mode', isWebviewMode);
    }
    if (navReloadBtn) {
      const showReload = isWebviewMode || (isAgentMode && vis.showWebView);
      navReloadBtn.classList.toggle('hidden', !showReload);
    }
    if (unifiedChatPickerEl) {
      unifiedChatPickerEl.classList.toggle('hidden', !unifiedVisible);
      if (!unifiedVisible) unifiedChatPickerEl.open = false;
    }
    if (topbarLiveStatusEl) {
      topbarLiveStatusEl.classList.toggle('hidden', !unifiedVisible);
    }
    if (unifiedMoreMenuEl) {
      unifiedMoreMenuEl.classList.toggle('hidden', !unifiedVisible);
      if (!unifiedVisible) unifiedMoreMenuEl.open = false;
    }
    if (!isAgentMode) {
      if (agentTopPermMenuEl && agentTopPermMenuEl.open) agentTopPermMenuEl.open = false;
      if (agentTopSettingsMenuEl && agentTopSettingsMenuEl.open) agentTopSettingsMenuEl.open = false;
    }
    if (unifiedWorkspaceEl) {
      unifiedWorkspaceEl.classList.toggle('hidden', !unifiedVisible);
    }
    if (unifiedArtifactPaneEl) {
      const drawerOpen = Boolean(unifiedVisible && unifiedState && unifiedState.artifactDrawer && unifiedState.artifactDrawer.open);
      unifiedArtifactPaneEl.classList.toggle('hidden', !drawerOpen);
    }
    if (stageEl) {
      stageEl.classList.toggle('hidden', unifiedVisible || !vis.showWebView);
    }
    if (topUnifiedToggleBtn) {
      const showReturnBtn = Boolean(
        isUnifiedChatModeEnabled() &&
        !isAgentMode &&
        unifiedState &&
        unifiedState.showWebViewFallback
      );
      topUnifiedToggleBtn.classList.toggle('hidden', !showReturnBtn);
    }

    // The AI page is drawn above this HTML, so it hides while a dialog or the tutorial is open
    const hideWebView = Boolean(activeModalId) || tourActive || waitForAgent || unifiedVisible || !vis.showWebView ||
      Boolean(handoffState && handoffState.active && handoffState.hideWebView);
    const rect = stageEl.getBoundingClientRect();
    let stageWidth = rect.width;
    if (vis.splitMode && agentSplitResizerEl) {
      const splitLimit = agentSplitResizerEl.getBoundingClientRect().left;
      if (splitLimit > rect.left) stageWidth = Math.min(stageWidth, splitLimit - rect.left);
    }
    window.knitz.setLayoutMetrics({
      x: rect.left,
      y: rect.top,
      width: stageWidth,
      height: rect.height,
      overlayOpen: hideWebView
    });
    syncUnifiedArtifactBounds();
  }

  function openModal(modalId, { stack = false } = {}) {
    if (!activeModalId) {
      modalReturnFocusEl = document.activeElement;
    } else if (stack && activeModalId !== modalId) {
      modalStack.push(activeModalId);
    } else if (!stack) {
      modalStack.length = 0;
    }
    activeModalId = modalId;
    overlayBackdropEl.classList.remove('hidden');
    for (const card of overlayBackdropEl.querySelectorAll('.modal-card')) {
      card.classList.toggle('hidden', card.id !== modalId);
    }
    syncStageBounds();
    requestAnimationFrame(() => {
      const card = $(modalId);
      if (!card) return;
      const preferred = card.querySelector('[data-modal-initial-focus]:not([disabled]), input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])');
      (preferred || card).focus();
    });
  }

  function resetAttachmentPreviewMedia() {
    activeAttachmentPreviewRemoveHandler = null;
    activeAttachmentPreviewCopyText = '';
    if (agentAttachmentPreviewImageEl) {
      agentAttachmentPreviewImageEl.classList.remove('is-zoomed');
      agentAttachmentPreviewImageEl.src = '';
    }
    if (agentAttachmentPreviewPdfEl) agentAttachmentPreviewPdfEl.src = 'about:blank';
    if (agentAttachmentPreviewAudioEl) {
      try { agentAttachmentPreviewAudioEl.pause(); } catch (_) {}
      agentAttachmentPreviewAudioEl.removeAttribute('src');
    }
    if (agentAttachmentPreviewVideoEl) {
      try { agentAttachmentPreviewVideoEl.pause(); } catch (_) {}
      agentAttachmentPreviewVideoEl.removeAttribute('src');
    }
  }

  function closeModal({ forceAll = false } = {}) {
    const closingId = activeModalId;
    if (closingId === 'modal-agent-attachment-preview') {
      resetAttachmentPreviewMedia();
    }
    if (closingId === 'modal-confirm' && confirmModalResolver) {
      const resolve = confirmModalResolver;
      confirmModalResolver = null;
      resolve(false);
    } else if (closingId === 'modal-prompt' && promptModalResolver) {
      const resolve = promptModalResolver;
      promptModalResolver = null;
      resolve(null);
    }

    if (!forceAll && modalStack.length > 0) {
      const prevId = modalStack.pop();
      activeModalId = prevId;
      for (const card of overlayBackdropEl.querySelectorAll('.modal-card')) {
        card.classList.toggle('hidden', card.id !== prevId);
      }
      syncStageBounds();
      requestAnimationFrame(() => {
        const card = $(prevId);
        if (!card) return;
        const firstFocusable = card.querySelector('button:not([disabled]), input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])');
        (firstFocusable || card).focus();
      });
      return;
    }

    modalStack.length = 0;
    activeModalId = null;
    overlayBackdropEl.classList.add('hidden');
    for (const card of overlayBackdropEl.querySelectorAll('.modal-card')) {
      card.classList.add('hidden');
    }
    syncStageBounds();
    const returnFocus = modalReturnFocusEl;
    modalReturnFocusEl = null;
    if (returnFocus && returnFocus.isConnected && typeof returnFocus.focus === 'function') returnFocus.focus();
    if (pendingAutoUpdatePrompt) {
      pendingAutoUpdatePrompt = false;
      requestAnimationFrame(() => maybeAutoOpenUpdateModal(latestAppUpdateStatus));
    }
  }

  function confirmModal({
    title = 'Confirm action',
    subtitle = '',
    message = '',
    code = '',
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    danger = true
  } = {}) {
    if (confirmModalResolver) {
      const prev = confirmModalResolver;
      confirmModalResolver = null;
      prev(false);
    }
    return new Promise((resolve) => {
      confirmModalResolver = resolve;
      $('modal-confirm-title').textContent = title;
      const subEl = $('modal-confirm-subtitle');
      subEl.textContent = subtitle || '';
      subEl.classList.toggle('hidden', !subtitle);
      $('modal-confirm-message').textContent = message || '';
      const codeEl = $('modal-confirm-code');
      codeEl.textContent = code || '';
      codeEl.classList.toggle('hidden', !code);
      const cancelBtn = $('btn-confirm-cancel');
      const okBtn = $('btn-confirm-ok');
      cancelBtn.textContent = cancelLabel;
      okBtn.textContent = confirmLabel;
      okBtn.className = `banner-btn ${danger ? 'danger' : 'primary'}`;
      cancelBtn.setAttribute('data-modal-initial-focus', 'true');
      okBtn.removeAttribute('data-modal-initial-focus');
      openModal('modal-confirm', { stack: Boolean(activeModalId && activeModalId !== 'modal-confirm') });
    });
  }

  function finishConfirmModal(accepted) {
    const resolve = confirmModalResolver;
    confirmModalResolver = null;
    closeModal();
    if (resolve) resolve(Boolean(accepted));
  }

  $('btn-confirm-ok').addEventListener('click', () => finishConfirmModal(true));
  $('btn-confirm-cancel').addEventListener('click', () => finishConfirmModal(false));
  $('btn-confirm-close').addEventListener('click', () => finishConfirmModal(false));

  function promptModal({
    title = 'Rename',
    subtitle = '',
    label = 'Name',
    initialValue = '',
    placeholder = '',
    confirmLabel = 'Save'
  } = {}) {
    if (promptModalResolver) {
      const prev = promptModalResolver;
      promptModalResolver = null;
      prev(null);
    }
    return new Promise((resolve) => {
      promptModalResolver = resolve;
      $('modal-prompt-title').textContent = title;
      const subEl = $('modal-prompt-subtitle');
      subEl.textContent = subtitle || '';
      subEl.classList.toggle('hidden', !subtitle);
      $('modal-prompt-label').textContent = label;
      const inputEl = $('modal-prompt-input');
      inputEl.value = initialValue || '';
      inputEl.placeholder = placeholder || '';
      $('btn-prompt-ok').textContent = confirmLabel;
      openModal('modal-prompt', { stack: Boolean(activeModalId && activeModalId !== 'modal-prompt') });
      requestAnimationFrame(() => {
        inputEl.focus();
        inputEl.select();
      });
    });
  }

  function finishPromptModal(submitted) {
    const resolve = promptModalResolver;
    promptModalResolver = null;
    const value = submitted ? $('modal-prompt-input').value : null;
    closeModal();
    if (resolve) resolve(value);
  }

  $('btn-prompt-ok').addEventListener('click', () => finishPromptModal(true));
  $('btn-prompt-cancel').addEventListener('click', () => finishPromptModal(false));
  $('btn-prompt-close').addEventListener('click', () => finishPromptModal(false));
  $('modal-prompt-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      finishPromptModal(true);
    }
  });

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

  function getProviderAvailability(pid) {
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
    return { p, sum, badgeClass, badgeText, tip };
  }

  /* ---------- rendering ---------- */

  const KNITZ_V1_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 4 7l8 5 8-5-8-5Z"/><path d="m4 12 8 5 8-5"/><path d="m4 17 8 5 8-5"/></svg>';
  const KNITZ_V1_POOL_IDS = ['claude', 'gemini', 'gpt'];
  const STANDALONE_MODEL_IDS = ['deepseek', 'qwen', 'grok'];

  function renderProviders() {
    const useUnified = isUnifiedChatModeEnabled();
    const selectedModel = useUnified && unifiedState ? unifiedState.selectedModel : snapshot.activeProvider;

    if (useUnified) {
      const poolReady = KNITZ_V1_POOL_IDS.reduce((sum, pid) => sum + summarizeProvider(pid).ready, 0);
      const poolSignedIn = KNITZ_V1_POOL_IDS.reduce((sum, pid) => sum + summarizeProvider(pid).signedIn, 0);
      const poolBadgeClass = poolSignedIn === 0 ? 'muted' : (poolReady === 0 ? 'none' : '');
      const poolBadgeText = poolSignedIn === 0 ? 'Not signed in' : (poolReady === 0 ? 'All out' : `${poolReady} ready`);

      const railModelIconEl = $('rail-model-icon');
      const railModelBtnEl = $('btn-rail-model');

      if (selectedModel === 'knitz-v1') {
        setHtml(providerPickerSummaryEl, `
          <span class="provider-picker-icon" style="--provider-color:#60a5fa">${KNITZ_V1_SVG}</span>
          <span class="provider-picker-copy">
            <span class="provider-picker-name">Knitz-V1</span>
            <span class="provider-picker-status muted">Claude, Gemini, ChatGPT</span>
          </span>
          <span class="provider-picker-chevron" aria-hidden="true"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></span>
        `);
        providerPickerSummaryEl.setAttribute('aria-label', 'Choose AI model, currently Knitz-V1');
        providerPickerSummaryEl.title = 'Knitz-V1 automatically routes Claude → Gemini → ChatGPT';
        if (railModelIconEl && railModelBtnEl) {
          setHtml(railModelIconEl, KNITZ_V1_SVG);
          railModelBtnEl.style.setProperty('--rail-model-color', '#60a5fa');
          railModelBtnEl.title = `Model: Knitz-V1 (${poolBadgeText})`;
        }
      } else {
        const activePid = PROVIDER_IDS.includes(selectedModel) ? selectedModel : snapshot.activeProvider;
        const active = getProviderAvailability(activePid);
        setHtml(providerPickerSummaryEl, `
          <span class="provider-picker-icon" style="--provider-color:${active.p.color}">${PROVIDER_SVGS[activePid]}</span>
          <span class="provider-picker-copy">
            <span class="provider-picker-name">${escapeHtml(active.p.name)}${active.p.beta ? ' <span class="provider-beta">Beta</span>' : ''}</span>
            <span class="provider-picker-status muted">${escapeHtml(active.p.maker || 'Web AI')}</span>
          </span>
          <span class="provider-picker-chevron" aria-hidden="true"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></span>
        `);
        providerPickerSummaryEl.setAttribute('aria-label', `Choose AI model, currently ${active.p.name}`);
        providerPickerSummaryEl.title = active.tip;
        if (railModelIconEl && railModelBtnEl) {
          setHtml(railModelIconEl, PROVIDER_SVGS[activePid]);
          railModelBtnEl.style.setProperty('--rail-model-color', active.p.color);
          railModelBtnEl.title = `Model: ${active.p.name} (${active.badgeText})`;
        }
      }

      const renderCard = (pid) => {
        const { p, badgeClass, badgeText, tip } = getProviderAvailability(pid);
        const isAct = selectedModel === pid;
        return `
          <button class="provider-card ${isAct ? 'active' : ''}" data-provider-id="${pid}" data-unified-model="${pid}" type="button"
                  aria-pressed="${isAct}" style="--provider-color: ${p.color}" title="${escapeHtml(tip)}">
            <div class="provider-left">
              <div class="provider-icon">${PROVIDER_SVGS[pid]}</div>
              <div class="provider-meta">
                <span class="provider-name">${escapeHtml(p.name)}${p.beta ? ' <span class="provider-beta" title="Standalone model outside Knitz-V1">beta</span>' : ''}</span>
                <span class="provider-window">${escapeHtml(p.maker || '')}</span>
              </div>
            </div>
            ${isAct ? '' : `<span class="provider-badge ${badgeClass}">${badgeText}</span>`}
          </button>`;
      };

      const isKnitzV1 = selectedModel === 'knitz-v1';
      const html = [
        `<button class="provider-card knitz-v1-card ${isKnitzV1 ? 'active' : ''}" data-unified-model="knitz-v1" type="button"
                 aria-pressed="${isKnitzV1}" style="--provider-color: #60a5fa"
                 title="Auto-switches Claude → Gemini → ChatGPT when an account runs out of messages">
          <div class="provider-left">
            <div class="provider-icon">${KNITZ_V1_SVG}</div>
            <div class="provider-meta">
              <span class="provider-name">Knitz-V1</span>
              <span class="provider-window">Claude, Gemini, ChatGPT</span>
            </div>
          </div>
          ${isKnitzV1 ? '' : `<span class="provider-badge ${poolBadgeClass}">${poolBadgeText}</span>`}
        </button>`,
        '<div class="provider-group-heading">Single AI (Direct)</div>',
        ...KNITZ_V1_POOL_IDS.map(renderCard),
        '<div class="provider-group-heading">Third-Party Standalone Models</div>',
        ...STANDALONE_MODEL_IDS.map(renderCard)
      ].join('');

      setHtml(providerListEl, html);
      if (providerPickerEl.open) revealActiveProviderCard();
      updateProviderListFade();
      return;
    }

    const activePid = snapshot.activeProvider;
    const active = getProviderAvailability(activePid);
    setHtml(providerPickerSummaryEl, `
      <span class="provider-picker-icon" style="--provider-color:${active.p.color}">${PROVIDER_SVGS[activePid]}</span>
      <span class="provider-picker-copy">
        <span class="provider-picker-name">${escapeHtml(active.p.name)}${active.p.beta ? ' <span class="provider-beta">Beta</span>' : ''}</span>
        <span class="provider-picker-status muted">${escapeHtml(active.p.maker || 'Web AI')}</span>
      </span>
      <span class="provider-picker-chevron" aria-hidden="true"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></span>
    `);
    providerPickerSummaryEl.setAttribute('aria-label', `Choose AI model, currently ${active.p.name}`);
    providerPickerSummaryEl.title = active.tip;
    const railModelIconEl = $('rail-model-icon');
    const railModelBtnEl = $('btn-rail-model');
    if (railModelIconEl && railModelBtnEl) {
      setHtml(railModelIconEl, PROVIDER_SVGS[activePid]);
      railModelBtnEl.style.setProperty('--rail-model-color', active.p.color);
      railModelBtnEl.title = `Model: ${active.p.name} (${active.badgeText})`;
    }
    const html = PROVIDER_IDS.map((pid) => {
      const { p, badgeClass, badgeText, tip } = getProviderAvailability(pid);
      return `
        <button class="provider-card ${pid === activePid ? 'active' : ''}" data-provider-id="${pid}" type="button"
                aria-pressed="${pid === activePid}"
                style="--provider-color: ${p.color}" title="${escapeHtml(tip)}">
          <div class="provider-left">
            <div class="provider-icon">${PROVIDER_SVGS[pid]}</div>
            <div class="provider-meta">
              <span class="provider-name">${escapeHtml(p.name)}${p.beta ? ' <span class="provider-beta" title="New in Knitz: some automatic features may not work yet">beta</span>' : ''}</span>
              <span class="provider-window">${escapeHtml(p.maker || '')}</span>
            </div>
          </div>
          ${pid === activePid ? '' : `<span class="provider-badge ${badgeClass}">${badgeText}</span>`}
        </button>`;
    }).join('');
    setHtml(providerListEl, html);
    if (providerPickerEl.open) revealActiveProviderCard();
    updateProviderListFade();
  }

  function revealActiveProviderCard() {
    const active = providerListEl.querySelector('.provider-card.active');
    if (!active) return;
    // Keep the active model in view when the dropdown menu opens.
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
  providerPickerEl.addEventListener('toggle', () => {
    if (providerPickerEl.open) {
      revealActiveProviderCard();
      updateProviderListFade();
    }
  });
  document.addEventListener('click', (e) => {
    if (providerPickerEl.open && !providerPickerEl.contains(e.target)) providerPickerEl.open = false;
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && providerPickerEl.open && providerPickerEl.contains(e.target)) {
      providerPickerEl.open = false;
      providerPickerSummaryEl.focus();
    }
  });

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
    tabAccountsCountEl.dataset.empty = String(snapshot.accounts.length <= 0);

    // Count accounts that have Google SSO cookies ready but still need Claude or ChatGPT login
    let ssoPendingLogins = 0;
    for (const a of snapshot.accounts) {
      if (a.authStatus && a.authStatus.google) {
        if ((!a.enabledProviders || a.enabledProviders.claude !== false) && !a.authStatus.claude) ssoPendingLogins++;
        if ((!a.enabledProviders || a.enabledProviders.gpt !== false) && !a.authStatus.gpt) ssoPendingLogins++;
      }
    }
    const enabledProviders = activeAcct
      ? PROVIDER_IDS.filter((providerId) => !activeAcct.enabledProviders || activeAcct.enabledProviders[providerId] !== false)
      : [];
    const connectedProviderCount = activeAcct
      ? enabledProviders.filter((providerId) => describeAccount(activeAcct, providerId).kind !== 'signedout').length
      : 0;
    const showConnectServices = connectedProviderCount > 0 && connectedProviderCount < enabledProviders.length;
    const showSsoCallout = ssoPendingLogins > 0 && !ssoBatchState.active;
    const hideSetupCallout = Boolean(snapshot.preferences && snapshot.preferences.hideSetupCallout);
    // One prompt at a time: the setup reminder waits until the tutorial is closed
    ssoConnectCalloutEl.classList.toggle('hidden', hideSetupCallout || tourActive || (!showConnectServices && !showSsoCallout));
    $('sso-connect-title').textContent = showConnectServices
      ? `Finish setting up ${activeAcct.label}`
      : 'Google sign-in ready';
    ssoPendingChipEl.textContent = showConnectServices
      ? `${connectedProviderCount}/${enabledProviders.length} connected`
      : `${ssoPendingLogins} login${ssoPendingLogins === 1 ? '' : 's'}`;
    $('btn-connect-services').classList.toggle('hidden', !showConnectServices);
    $('btn-auto-connect-sso').classList.toggle('hidden', !showSsoCallout);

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
          <span class="acct-rail-chip" aria-hidden="true">${escapeHtml(getInitials(acct.label))}</span>
          <div class="acct-meta-actions">
            <div class="acct-main">
              <span class="acct-name">${escapeHtml(acct.label)}</span>
              <span class="status-tag ${d.kind}">${escapeHtml(d.short)}</span>
            </div>
            <div class="acct-actions">
              ${d.kind !== 'signedout' ? `<button class="mini-action-btn" data-action="sign-in" data-id="${acct.id}" title="Sign in again">${ICONS.key}</button>` : ''}
              <button class="mini-action-btn" data-action="edit" data-id="${acct.id}" title="Rename">${ICONS.pencil}</button>
              <button class="mini-action-btn danger" data-action="delete" data-id="${acct.id}" title="Remove this account">${ICONS.trash}</button>
            </div>
          </div>
          ${inlineAction}
        </div>`;
    }).join('');
    setHtml(accountsListEl, html);
  }

  function renderTopBar() {
    const pid = snapshot.activeProvider;
    const prov = snapshot.providers[pid];
    const acct = getActiveAccount();

    topProviderNameEl.textContent = prov.name;
    topAccountNameEl.textContent = acct ? acct.label : 'No account';

    const d = acct ? describeAccount(acct, pid) : { kind: 'signedout', long: 'Not signed in' };
    topUsageBadgeEl.className = `top-usage-badge ${d.kind}`;
    topUsageBadgeEl.textContent = d.long;

    // Only show "Sign in" when the current account needs it
    const needsSignIn = d.kind === 'signedout' && !browserAuthStatus.active && !ssoBatchState.active;
    topSignInBtn.classList.toggle('hidden', !needsSignIn);

    const ctxSnap = snapshot.context;
    const activeCtx = ctxSnap && ctxSnap.activeContext;
    const isProject = Boolean(ctxSnap && ctxSnap.activeMode === 'project' && activeCtx);
    const projectsList = (ctxSnap && ctxSnap.projects) || [];
    const totalSavedItems = activeCtx
      ? (activeCtx.artifactCount || 0) + (activeCtx.toolCallCount || 0) + (activeCtx.assetCount || 0)
      : 0;
    const hasUnsavedWork = Boolean(!isProject && ctxSnap && ctxSnap.unsavedEphemeral && ctxSnap.unsavedEphemeral.hasData);

    topProjectPillBtn.classList.remove('hidden');
    topProjectPillBtn.classList.toggle('is-active-project', isProject);
    if (isProject) {
      const pColor = activeCtx.color || '#5e6ad2';
      topProjectPillBtn.style.setProperty('--project-pill-color', pColor);
      topProjectNameEl.textContent = activeCtx.name;
      const viewKey = acct ? `${pid}::${acct.id}` : '';
      const hasSyncedKey = Boolean(viewKey && activeCtx.syncedViews && Object.prototype.hasOwnProperty.call(activeCtx.syncedViews, viewKey));
      const syncedRev = hasSyncedKey ? (activeCtx.syncedViews[viewKey] || 0) : -1;
      const needsSync = (activeCtx.revision > 0 && syncedRev < activeCtx.revision) ||
        (activeCtx.revision === 0 && !hasSyncedKey && Boolean(activeCtx.customHandoffText || activeCtx.objective || (activeCtx.pinnedConstraints && activeCtx.pinnedConstraints.length > 0)));
      const badgeText = activeCtx.customHandoffText
        ? 'Edited prompt'
        : (totalSavedItems > 0 ? `${totalSavedItems}` : (needsSync ? 'Ready' : ''));
      topProjectBadgeEl.textContent = badgeText;
      topProjectBadgeEl.classList.toggle('hidden', !badgeText);
      topProjectPillBtn.title = `Open "${activeCtx.name}" — files, programs, uploads and notes`;
    } else if (hasUnsavedWork) {
      topProjectNameEl.textContent = 'Current chat';
      const count = totalSavedItems || (activeCtx ? activeCtx.turnCount || 0 : 0);
      topProjectBadgeEl.textContent = count > 0 ? `${count}` : '';
      topProjectBadgeEl.classList.toggle('hidden', count <= 0);
      topProjectPillBtn.title = 'Inspect or save work from the current chat as a project';
    } else if (projectsList.length > 0) {
      topProjectNameEl.textContent = 'Projects';
      topProjectBadgeEl.textContent = `${projectsList.length}`;
      topProjectBadgeEl.classList.remove('hidden');
      topProjectPillBtn.title = 'Switch to a saved project or inspect current chat';
    } else {
      topProjectNameEl.textContent = '+ Project';
      topProjectBadgeEl.classList.add('hidden');
      topProjectPillBtn.title = 'Create a project so every AI can use the same files and notes';
    }
  }

  function renderInterruptedBanner() {
    const ctxSnap = snapshot.context;
    const isProject = Boolean(ctxSnap && ctxSnap.activeMode === 'project');
    const activeCtx = isProject ? ctxSnap.activeContext : null;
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
    const ctxSnap = snapshot && snapshot.context;
    const projects = ctxSnap && Array.isArray(ctxSnap.projects) ? ctxSnap.projects : [];
    tabProjectsCountEl.textContent = String(projects.length);
    tabProjectsCountEl.dataset.empty = String(projects.length <= 0);
    const drawerTitleEl = $('sidebar-drawer-title');
    if (drawerTitleEl) {
      const titles = { chat: 'Knitz Chat', history: 'History', accounts: 'Accounts', projects: 'Projects', agent: 'Agent' };
      drawerTitleEl.textContent = titles[activeSidebarTab] || 'Knitz Chat';
    }
    if (sidebarModelSectionEl) {
      sidebarModelSectionEl.classList.toggle('hidden', activeSidebarTab !== 'chat' && activeSidebarTab !== 'accounts');
    }
    if (tabBtnChat) {
      tabBtnChat.classList.toggle('active', activeSidebarTab === 'chat');
      tabBtnChat.setAttribute('aria-selected', String(activeSidebarTab === 'chat'));
      tabBtnChat.tabIndex = activeSidebarTab === 'chat' ? 0 : -1;
    }
    tabBtnAccounts.classList.toggle('active', activeSidebarTab === 'accounts');
    tabBtnAccounts.setAttribute('aria-selected', String(activeSidebarTab === 'accounts'));
    tabBtnAccounts.tabIndex = activeSidebarTab === 'accounts' ? 0 : -1;
    if (tabBtnHistory) {
      tabBtnHistory.classList.toggle('active', activeSidebarTab === 'history');
      tabBtnHistory.setAttribute('aria-selected', String(activeSidebarTab === 'history'));
      tabBtnHistory.tabIndex = activeSidebarTab === 'history' ? 0 : -1;
    }
    tabBtnProjects.classList.toggle('active', activeSidebarTab === 'projects');
    tabBtnProjects.setAttribute('aria-selected', String(activeSidebarTab === 'projects'));
    tabBtnProjects.tabIndex = activeSidebarTab === 'projects' ? 0 : -1;
    tabBtnAgent.classList.toggle('active', activeSidebarTab === 'agent');
    tabBtnAgent.setAttribute('aria-selected', String(activeSidebarTab === 'agent'));
    tabBtnAgent.tabIndex = activeSidebarTab === 'agent' ? 0 : -1;
    if (sidebarPaneChat) {
      sidebarPaneChat.classList.toggle('hidden', activeSidebarTab !== 'chat');
    }
    sidebarPaneAccounts.classList.toggle('hidden', activeSidebarTab !== 'accounts');
    if (sidebarPaneHistory) {
      sidebarPaneHistory.classList.toggle('hidden', activeSidebarTab !== 'history');
    }
    sidebarPaneProjects.classList.toggle('hidden', activeSidebarTab !== 'projects');
    sidebarPaneAgent.classList.toggle('hidden', activeSidebarTab !== 'agent');

    if (!ctxSnap) return;
    const activeCtx = ctxSnap.activeContext;
    const isProject = ctxSnap.activeMode === 'project';
    const hasUnsaved = !isProject && ctxSnap.unsavedEphemeral && ctxSnap.unsavedEphemeral.hasData;
    const metrics = [
      activeCtx.artifactCount ? plural(activeCtx.artifactCount, 'file') : null,
      plural(activeCtx.turnCount || 0, 'message')
    ].filter(Boolean).join(' · ');

    const showActiveCard = isProject || hasUnsaved;
    activeContextCardEl.classList.toggle('hidden', !showActiveCard);
    if (showActiveCard) {
      setHtml(activeContextCardEl, `
        <div class="agent-conversation-heading">
          <span>${isProject ? 'Active project' : 'Current chat (unsaved)'}</span>
        </div>
        <div class="agent-projects-tree">
          <div class="agent-project-conversation active">
            <button type="button" class="agent-conversation-row active" data-ctx-card-action="inspect" title="${escapeHtml(isProject ? activeCtx.name : 'Current chat')}">
              <span class="agent-project-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>
              </span>
              <span class="agent-conversation-title">${escapeHtml(isProject ? activeCtx.name : 'Current chat')}</span>
              <span class="agent-conv-age mono-num">${escapeHtml(metrics)}</span>
            </button>
            <div class="agent-row-actions">
              <button type="button" class="agent-row-icon-btn" data-ctx-card-action="inspect" title="See saved work" aria-label="See saved work">${ICONS.open}</button>
              ${isProject
                ? `<button type="button" class="agent-row-icon-btn" data-ctx-card-action="leave" title="Close project" aria-label="Close project"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>`
                : (hasUnsaved ? `<button type="button" class="agent-row-icon-btn" data-ctx-card-action="promote" title="Save as project" aria-label="Save as project"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button>` : '')}
            </div>
          </div>
        </div>
      `);
    } else {
      setHtml(activeContextCardEl, '');
    }

    const otherProjects = projects.filter((proj) => !(isProject && ctxSnap.activeProjectId === proj.id));
    if (otherProjects.length === 0) {
      setHtml(projectsSidebarListEl, isProject
        ? '<div class="agent-conversations-empty">No other projects yet.</div>'
        : '<div class="agent-conversations-empty">No projects yet. Create one to carry files and context across AIs.</div>');
      return;
    }

    setHtml(projectsSidebarListEl, otherProjects.map((proj) => {
      const isActive = isProject && ctxSnap.activeProjectId === proj.id;
      const statusParts = [];
      if (proj.artifactCount) statusParts.push(plural(proj.artifactCount, 'file'));
      statusParts.push(plural(proj.turnCount || 0, 'msg'));
      if (proj.hasInterruptedTurn || proj.hasPendingHandoff) statusParts.push('Resume');
      return `
        <div class="agent-project-conversation ${isActive ? 'active' : ''}" data-select-project-id="${proj.id}"
             title="${escapeHtml(proj.name)}${proj.objective ? `: ${escapeHtml(proj.objective)}` : ''}">
          <button type="button" class="agent-conversation-row ${isActive ? 'active' : ''}">
            <span class="agent-project-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>
            </span>
            <span class="agent-conversation-title">${escapeHtml(proj.name)}</span>
            <span class="agent-conv-age mono-num">${escapeHtml(statusParts.join(' · '))}</span>
          </button>
          <div class="agent-row-actions">
            <button type="button" class="agent-row-icon-btn" data-proj-action="inspect" data-id="${proj.id}" title="See saved work" aria-label="See saved work">${ICONS.open}</button>
            <button type="button" class="agent-row-icon-btn" data-proj-action="delete" data-id="${proj.id}" title="Delete project" aria-label="Delete project">${ICONS.trash}</button>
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
      ssoBatchTitleEl.textContent = `Signing you in ${stepInfo}: ${ssoBatchState.providerName} (${ssoBatchState.accountLabel})`;
      ssoBatchDescEl.textContent = 'Using your Google sign-in...';
    }
  }

  function renderAll() {
    if (!snapshot) return;
    renderProviders();
    renderSwitchBox();
    renderAccounts();
    renderProjectsTab();
    renderAgentUi();
    renderUnifiedChatUi();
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
    if (activeModalId === 'modal-connect-services') {
      renderConnectServicesModal();
    }
    requestAnimationFrame(syncStageBounds);
  }

  /* ---------- sidebar actions ---------- */

  function toggleSidebarCollapsed(forceState = null) {
    if (!snapshot) return;
    const next = forceState === null ? !snapshot.preferences.sidebarCollapsed : Boolean(forceState);
    if (Boolean(snapshot.preferences.sidebarCollapsed) === next) return;
    snapshot.preferences.sidebarCollapsed = next;
    sidebarEl.classList.toggle('collapsed', next);
    window.knitz.updatePreferences({ sidebarCollapsed: next });
    requestAnimationFrame(syncStageBounds);
  }

  function expandSidebarIfCollapsed() {
    if (snapshot && snapshot.preferences && snapshot.preferences.sidebarCollapsed) {
      toggleSidebarCollapsed(false);
      return true;
    }
    return false;
  }

  $('btn-collapse-sidebar').addEventListener('click', () => toggleSidebarCollapsed(true));
  $('btn-rail-expand').addEventListener('click', () => toggleSidebarCollapsed(false));
  $('btn-sidebar-brand').addEventListener('click', () => toggleSidebarCollapsed());

  async function triggerQuickFreshChat() {
    if (isUnifiedChatModeEnabled() && activeSidebarTab !== 'agent' && window.knitz.unifiedNewChat) {
      if (unifiedState && unifiedState.showWebViewFallback && window.knitz.unifiedSetWebViewFallback) {
        await window.knitz.unifiedSetWebViewFallback(false);
      }
      const st = await window.knitz.unifiedNewChat();
      if (st) {
        unifiedState = st;
        unifiedStreamingDelta = null;
        renderUnifiedChatUi();
        $('unified-prompt-input').focus();
      }
      return;
    }
    if (activeSidebarTab === 'agent') {
      $('btn-agent-new-conversation').click();
      return;
    }
    $('nav-new-chat').click();
  }

  document.querySelectorAll('.js-new-chat').forEach((btn) => btn.addEventListener('click', triggerQuickFreshChat));
  $('btn-rail-switch').addEventListener('click', () => {
    $('btn-smart-next').click();
  });
  $('btn-rail-model').addEventListener('click', () => {
    const wasCollapsed = expandSidebarIfCollapsed();
    if (activeSidebarTab !== 'chat' && activeSidebarTab !== 'accounts') {
      setSidebarTab('chat');
    }
    setTimeout(() => {
      providerPickerEl.open = !providerPickerEl.open || wasCollapsed;
      if (providerPickerEl.open) {
        revealActiveProviderCard();
        updateProviderListFade();
      }
    }, wasCollapsed ? 185 : 0);
  });

  providerListEl.addEventListener('click', async (e) => {
    const unifiedCard = e.target.closest('[data-unified-model]');
    if (unifiedCard && isUnifiedChatModeEnabled() && window.knitz.unifiedSetModel) {
      const modelId = unifiedCard.dataset.unifiedModel;
      if (PROVIDER_IDS.includes(modelId) && snapshot) {
        snapshot.activeProvider = modelId;
      }
      providerPickerEl.open = false;
      if (activeSidebarTab === 'chat' && unifiedState && unifiedState.showWebViewFallback && window.knitz.unifiedSetWebViewFallback) {
        await window.knitz.unifiedSetWebViewFallback(false);
      }
      const st = await window.knitz.unifiedSetModel(modelId);
      if (st) unifiedState = st;
      renderAll();
      return;
    }
    const card = e.target.closest('[data-provider-id]');
    if (!card || !snapshot) return;
    snapshot.activeProvider = card.dataset.providerId;
    providerPickerEl.open = false;
    renderAll();
    window.knitz.selectProvider(card.dataset.providerId);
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
        await window.knitz.clearCooldown({ accountId, providerId: snapshot.activeProvider });
        // An "out of messages" banner for this same account would now be out of date
        if (pendingLimitAlert && pendingLimitAlert.accountId === accountId && pendingLimitAlert.providerId === snapshot.activeProvider) {
          limitBannerEl.classList.add('hidden');
          pendingLimitAlert = null;
          requestAnimationFrame(syncStageBounds);
        }
        showToast(`${acct.label} is ready again`, 'success');
      } else if (action === 'edit') {
        $('edit-account-id').value = acct.id;
        $('edit-account-label').value = acct.label;
        $('edit-account-email').value = acct.email || '';
        openModal('modal-edit-account');
        setTimeout(() => $('edit-account-label').select(), 40);
      } else if (action === 'delete') {
        const ok = await confirmModal({
          title: 'Remove account?',
          subtitle: acct.label,
          message: `Remove "${acct.label}" from Knitz?\n\nIt will be signed out on this device. You can add it again anytime.`,
          confirmLabel: 'Remove account',
          danger: true
        });
        if (ok) {
          await window.knitz.removeAccount(accountId);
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
    window.knitz.selectAccount(id, snapshot.activeProvider);
  });

  searchInputEl.addEventListener('input', () => {
    searchQuery = searchInputEl.value.trim();
    renderAccounts();
  });

  $('btn-smart-next').addEventListener('click', () => window.knitz.switchNextAvailable({ markCurrentLimitHit: false }));
  limitHitBtn.addEventListener('click', () => {
    window.knitz.switchNextAvailable({ markCurrentLimitHit: true, reason: 'Out of messages (marked by you)' });
  });

  /* ---------- top bar ---------- */

  if (navReloadBtn) {
    navReloadBtn.addEventListener('click', () => window.knitz.navigateView('reload'));
  }
  $('nav-new-chat').addEventListener('click', async () => {
    if (isUnifiedWorkspaceVisible() && window.knitz.unifiedNewChat) {
      const st = await window.knitz.unifiedNewChat();
      if (st) {
        unifiedState = st;
        unifiedStreamingDelta = null;
        renderUnifiedChatUi();
      }
      return;
    }
    await window.knitz.newChat();
  });
  topProjectPillBtn.addEventListener('click', () => {
    const ctxSnap = snapshot && snapshot.context;
    const isProject = Boolean(ctxSnap && ctxSnap.activeMode === 'project');
    const hasUnsaved = Boolean(ctxSnap && ctxSnap.unsavedEphemeral && ctxSnap.unsavedEphemeral.hasData);
    const hasProjects = Boolean(ctxSnap && Array.isArray(ctxSnap.projects) && ctxSnap.projects.length > 0);
    if (!isProject && !hasUnsaved && !hasProjects) {
      openNewProjectModal();
      return;
    }
    openProjectInspectorModal();
  });
  topSignInBtn.addEventListener('click', () => {
    const acct = getActiveAccount();
    if (acct) startSignIn(acct.id);
  });
  let latestAppUpdateStatus = { available: false, state: 'hidden' };
  const promptedUpdateKeysThisSession = new Set();
  let pendingAutoUpdatePrompt = false;

  function formatVersionLabel(ver, fallback = '') {
    const raw = String(ver || '').trim();
    if (!raw) return fallback;
    if (/^main@|^latest\s+main$/i.test(raw)) return fallback;
    if (/^\d+\.\d+\.\d+/.test(raw)) return `v${raw}`;
    return raw;
  }

  function formatUpdateReleaseDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return `Released ${d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}`;
  }

  function formatFriendlyUpdateError(rawMessage) {
    const raw = String(rawMessage || '').trim();
    if (!raw) return 'Something went wrong while downloading the update. Please try again.';
    if (/ENOTFOUND|EAI_AGAIN|ERR_INTERNET_DISCONNECTED|ERR_NETWORK|network|offline|fetch failed|ETIMEDOUT|timeout|abort/i.test(raw)) {
      return 'Could not connect to download the update. Check your internet connection and try again.';
    }
    if (/HTTP\s*5\d\d|status\s*5\d\d|HTTP\s*404|status\s*404|HttpError|api\.github\.com|github\.com/i.test(raw)) {
      return 'The update service is temporarily unavailable. Please try again in a few minutes.';
    }
    if (/sha512|checksum|signature|corrupt|ENOSPC|EACCES|EPERM/i.test(raw)) {
      return 'The update could not be saved safely on your computer. Check your free disk space and try again.';
    }
    return 'Something went wrong while updating Knitz. Please try again in a moment.';
  }

  function buildUpdateSummaryLine(notesMd, releaseName) {
    const cleanTitle = String(releaseName || '').trim();
    if (cleanTitle && !/\bcommits?\s+on\b/i.test(cleanTitle)) {
      return cleanTitle;
    }
    const lines = String(notesMd || '').replace(/\r\n?/g, '\n').split('\n');
    // If the notes already open with a plain intro paragraph, don't duplicate a summary line above it
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (!/^#{1,6}\s+/.test(trimmed) && !/^[-*•]\s+/.test(trimmed)) return '';
      break;
    }
    let section = '';
    const counts = { new: 0, improvement: 0, fix: 0 };
    for (const line of lines) {
      const trimmed = line.trim();
      const h = /^#{1,6}\s+(.+)$/.exec(trimmed);
      if (h) {
        const title = h[1].trim();
        if (/what'?s\s+new|new\s+feature|highlight/i.test(title)) section = 'new';
        else if (/bug\s*fix|fix|security/i.test(title)) section = 'fix';
        else if (/improv|enhance/i.test(title)) section = 'improvement';
        else section = '';
        continue;
      }
      if (/^[-*•]\s+/.test(trimmed) && section) {
        counts[section] += 1;
      }
    }
    const parts = [];
    if (counts.new > 0) parts.push(`${counts.new} new ${counts.new === 1 ? 'feature' : 'features'}`);
    if (counts.improvement > 0) parts.push(`${counts.improvement} ${counts.improvement === 1 ? 'improvement' : 'improvements'}`);
    if (counts.fix > 0) parts.push(`${counts.fix} bug ${counts.fix === 1 ? 'fix' : 'fixes'}`);
    if (parts.length === 0) return '';
    const list = parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
    return `This update includes ${list}.`;
  }

  function updateSettingsSummaryText(status = latestAppUpdateStatus) {
    const summaryEl = $('settings-update-summary');
    if (!summaryEl) return;
    const cur = formatVersionLabel(status.currentVersion, 'current');
    if (status.available && status.state !== 'hidden') {
      const target = formatVersionLabel(status.version, 'a newer version');
      summaryEl.textContent = status.state === 'downloading'
        ? `You have ${cur}. Downloading ${target} (${Number(status.percent) || 0}%)…`
        : `You have ${cur}. ${target === 'a newer version' ? 'A new update' : target} is ready to install.`;
    } else {
      summaryEl.textContent = `You have ${cur}. Knitz checks for new versions by itself.`;
    }
  }

  function renderAppUpdateModal(status = latestAppUpdateStatus) {
    const titleEl = $('modal-app-update-title');
    const subtitleEl = $('modal-app-update-subtitle');
    const currentVerEl = $('app-update-current-ver');
    const targetVerEl = $('app-update-target-ver');
    const dateEl = $('app-update-date');
    const summaryBannerEl = $('app-update-summary');
    const progressWrapEl = $('app-update-progress-wrap');
    const progressLabelEl = $('app-update-progress-label');
    const progressPctEl = $('app-update-progress-pct');
    const progressFillEl = $('app-update-progress-fill');
    const errorEl = $('app-update-error');
    const notesEl = $('app-update-notes');
    const releaseLinkEl = $('app-update-release-link');
    const modeHintEl = $('app-update-mode-hint');
    const confirmBtn = $('btn-app-update-confirm');
    const skipBtn = $('btn-app-update-skip');
    if (!titleEl || !confirmBtn || !notesEl) return;

    const targetVer = formatVersionLabel(status.version);
    const targetLabel = targetVer || 'Latest';
    const currentLabel = formatVersionLabel(status.currentVersion, 'Current');
    currentVerEl.textContent = currentLabel;
    targetVerEl.textContent = targetLabel;

    const formattedDate = formatUpdateReleaseDate(status.releaseDate);
    dateEl.textContent = formattedDate || (status.state === 'downloaded' ? 'Ready to install' : '');
    dateEl.classList.toggle('hidden', !dateEl.textContent);

    const verTitleSuffix = targetVer ? ` — ${targetVer}` : '';
    if (status.state === 'downloaded') {
      titleEl.textContent = `Update Ready${verTitleSuffix}`;
      subtitleEl.textContent = 'The newest version of Knitz is downloaded and ready. Review what changed below, then restart whenever you are ready.';
    } else if (status.state === 'downloading') {
      titleEl.textContent = `Downloading Update${verTitleSuffix}`;
      subtitleEl.textContent = 'Downloading in the background — you can keep working while it finishes.';
    } else if (status.mode === 'manual') {
      titleEl.textContent = `New Version Available${verTitleSuffix}`;
      subtitleEl.textContent = 'A newer version of Knitz is ready. See what changed below, then download the update.';
    } else {
      titleEl.textContent = `Update Available${verTitleSuffix}`;
      subtitleEl.textContent = 'See what\'s new and improved before you update.';
    }

    const isDownloading = status.state === 'downloading';
    const pct = Math.max(0, Math.min(100, Number(status.percent) || 0));
    progressWrapEl.classList.toggle('hidden', !isDownloading);
    if (isDownloading) {
      progressLabelEl.textContent = 'Downloading update in the background…';
      progressPctEl.textContent = `${pct}%`;
      progressFillEl.style.width = `${pct}%`;
    }

    const hasError = status.state === 'error' && Boolean(status.message);
    errorEl.classList.toggle('hidden', !hasError);
    errorEl.textContent = hasError ? formatFriendlyUpdateError(status.message) : '';

    const rawReleaseUrl = typeof status.releaseUrl === 'string' ? status.releaseUrl.trim() : '';
    const showReleaseLink = /^https:\/\//i.test(rawReleaseUrl) && !/\/commits\//i.test(rawReleaseUrl);
    if (releaseLinkEl) {
      releaseLinkEl.classList.toggle('hidden', !showReleaseLink);
      if (showReleaseLink) releaseLinkEl.href = rawReleaseUrl;
    }

    const notesMd = String(status.releaseNotes || '').trim();
    if (summaryBannerEl) {
      const summaryLine = buildUpdateSummaryLine(notesMd, status.releaseName);
      summaryBannerEl.textContent = summaryLine;
      summaryBannerEl.classList.toggle('hidden', !summaryLine);
    }

    if (notesMd) {
      notesEl.innerHTML = renderRichText(notesMd);
    } else {
      notesEl.innerHTML = '<p class="update-notes-empty">This update includes reliability improvements and bug fixes to keep Knitz running smoothly.</p>';
    }

    if (status.mode === 'source') {
      modeHintEl.textContent = 'Your accounts, chats, and projects stay safe. Knitz will apply the update and restart automatically — it only takes a few seconds.';
    } else if (status.canInstallInPlace === false || status.mode === 'manual') {
      modeHintEl.textContent = 'Your accounts, chats, and projects stay safe. Clicking Download Update opens the newest installer in your web browser. Tip: Using the standard installer lets future updates finish in one click inside Knitz.';
    } else {
      modeHintEl.textContent = 'Your accounts, chats, and projects stay safe. Knitz will close briefly to install the update and reopen automatically. If you choose Later, it will finish updating the next time you close the app.';
    }

    const busy = ['checking', 'downloading', 'installing', 'restarting', 'updating'].includes(status.state);
    confirmBtn.disabled = busy;
    if (status.state === 'downloading') {
      confirmBtn.textContent = `Downloading (${pct}%)…`;
    } else if (['installing', 'restarting', 'updating'].includes(status.state)) {
      confirmBtn.textContent = 'Restarting…';
    } else if (status.state === 'error') {
      confirmBtn.textContent = 'Try Again';
    } else if (status.canInstallInPlace === false || status.mode === 'manual') {
      confirmBtn.textContent = 'Download Update';
    } else if (status.mode === 'source') {
      confirmBtn.textContent = 'Update & Restart';
    } else {
      confirmBtn.textContent = 'Restart & Update';
    }

    if (skipBtn) {
      skipBtn.classList.toggle('hidden', Boolean(status.skipped) || busy);
    }
  }

  function openAppUpdateModal() {
    renderAppUpdateModal(latestAppUpdateStatus);
    openModal('modal-app-update');
  }

  function shouldAutoPromptForUpdate(status) {
    if (!status || !status.available || status.skipped) return false;
    if (status.isSilentPatch === true || status.updateImpact === 'patch') return false;
    return ['downloaded', 'available', 'manual'].includes(status.state);
  }

  function maybeAutoOpenUpdateModal(status) {
    if (!shouldAutoPromptForUpdate(status)) return;
    const key = String(status.promptKey || status.version || 'available');
    if (promptedUpdateKeysThisSession.has(key)) return;
    if (tourActive || (activeModalId && activeModalId !== 'modal-app-update')) {
      pendingAutoUpdatePrompt = true;
      return;
    }
    promptedUpdateKeysThisSession.add(key);
    openAppUpdateModal();
  }

  function renderAppUpdateStatus(status = {}) {
    latestAppUpdateStatus = status || { available: false, state: 'hidden' };
    const show = Boolean(status.available) && status.state !== 'hidden';
    appUpdateBtn.classList.toggle('hidden', !show);
    const busyRestarting = ['installing', 'restarting', 'updating'].includes(status.state);
    appUpdateBtn.disabled = busyRestarting;
    const targetVer = formatVersionLabel(status.version);
    const verSuffix = targetVer ? ` · ${targetVer}` : '';
    const pct = Math.max(0, Math.min(100, Number(status.percent) || 0));
    const labels = {
      downloading: `Updating${verSuffix} (${pct}%)`,
      available: `Update available${verSuffix}`,
      downloaded: `Update ready${verSuffix}`,
      manual: `Update available${verSuffix}`,
      installing: 'Restarting…',
      restarting: 'Restarting…',
      updating: 'Restarting…',
      error: `Update retry${verSuffix}`
    };
    const label = labels[status.state] || `Update ready${verSuffix}`;
    const span = appUpdateBtn.querySelector('span');
    if (span) span.textContent = label;
    appUpdateBtn.setAttribute('aria-label', label);
    appUpdateBtn.title = status.state === 'error'
      ? 'Update encountered an issue. Click to view details and retry.'
      : `See what's new${targetVer ? ` in ${targetVer}` : ''} and update Knitz`;
    if (railUpdateBtn) {
      railUpdateBtn.classList.toggle('hidden', !show);
      railUpdateBtn.disabled = busyRestarting;
      railUpdateBtn.title = appUpdateBtn.title;
      railUpdateBtn.setAttribute('aria-label', label);
    }

    updateSettingsSummaryText(latestAppUpdateStatus);
    if (activeModalId === 'modal-app-update') {
      renderAppUpdateModal(latestAppUpdateStatus);
    }
    maybeAutoOpenUpdateModal(latestAppUpdateStatus);
  }

  async function executeAppUpdateAction() {
    const confirmBtn = $('btn-app-update-confirm');
    if (confirmBtn) confirmBtn.disabled = true;
    try {
      const result = await window.knitz.runAppUpdate();
      if (!result || !result.ok) {
        showToast((result && result.error) || 'Could not update Knitz.', 'warning');
        return;
      }
      if (result.openedExternal) {
        closeModal();
        showToast('Opened the update download in your browser.', 'info');
      } else if (result.updated || result.installing) {
        showToast('Applying update and restarting Knitz…', 'success');
      } else if (!result.downloading && !result.checking && result.updated === false) {
        closeModal();
        showToast('Knitz is already up to date.', 'info');
      }
    } catch (err) {
      showToast(`Could not update Knitz: ${err instanceof Error ? err.message : String(err)}`, 'warning');
    } finally {
      const status = await window.knitz.getAppUpdateStatus().catch(() => null);
      if (status) renderAppUpdateStatus(status);
      else if (confirmBtn) confirmBtn.disabled = false;
    }
  }

  appUpdateBtn.addEventListener('click', () => {
    openAppUpdateModal();
  });
  if (railUpdateBtn) {
    railUpdateBtn.addEventListener('click', () => {
      openAppUpdateModal();
    });
  }
  $('btn-app-update-confirm').addEventListener('click', executeAppUpdateAction);
  $('btn-app-update-skip').addEventListener('click', async () => {
    const key = latestAppUpdateStatus.promptKey || latestAppUpdateStatus.version || '';
    if (window.knitz.skipAppUpdateVersion) {
      await window.knitz.skipAppUpdateVersion(key).catch(() => {});
    }
    closeModal();
    showToast('Skipped this version. You can still check for updates anytime in Settings.', 'info');
  });
  {
  const status = (text) => { $('mcp-status').textContent = text; };
  const button = (label, onClick) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'banner-btn';
    el.textContent = label;
    el.addEventListener('click', onClick);
    return el;
  };
  let editing = null;
  const fields = ['mcp-name', 'mcp-command', 'mcp-args', 'mcp-env'];
  const form = document.querySelector('.mcp-custom');
  const formTitle = form.querySelector('summary');
  const addTitle = formTitle.textContent;
  const stopEditing = () => {
    if (editing === null) return;
    editing = null;
    fields.forEach((id) => { $(id).value = ''; });
    formTitle.textContent = addTitle;
    $('mcp-add').textContent = 'Add server';
    $('mcp-cancel').style.display = 'none';
    form.open = false;
  };
  const startEditing = async (name, focusId) => {
    const res = await window.knitz.mcpGet(name);
    if (!res.ok) return status(res.error);
    const s = res.server;
    editing = s.name;
    $('mcp-name').value = s.name;
    $('mcp-command').value = s.command;
    $('mcp-args').value = s.args.join('\n');
    $('mcp-env').value = s.envKeys.map((k) => k + '=').join('\n');
    formTitle.textContent = 'Editing ' + s.name;
    $('mcp-add').textContent = 'Save changes';
    $('mcp-cancel').style.display = '';
    form.open = true;
    status(s.envKeys.length ? 'Leave a value after = empty to keep the saved one.' : '');
    $(focusId).focus();
  };
  const show = (res, done = '') => {
    if (!res.ok) return status(res.error);
    status(done);
    $('mcp-presets').replaceChildren(...res.presets.map((p) => {
      const short = { 'Project files': 'Files', 'Sequential thinking': 'Thinking', 'Browser (Playwright)': 'Browser' }[p.label] || p.label;
      const el = button(`+ ${short}`, async () => show(await window.knitz.mcpAdd({ name: p.id, command: p.command, args: p.args }), `Added ${p.label}.`));
      el.disabled = res.servers.some((s) => s.name === p.id);
      return el;
    }));
    $('mcp-list').replaceChildren(...res.servers.map((s) => {
      const row = document.createElement('div');
      row.className = 'mcp-row';
      const dot = document.createElement('span');
      dot.className = 'mcp-dot';
      const state = document.createElement('span');
      state.className = 'mcp-state';
      state.textContent = 'Not tested';
      const info = document.createElement('div');
      info.className = 'mcp-info';
      const title = document.createElement('strong');
      title.textContent = s.name;
      const launch = document.createElement('p');
      const url = String(s.launch).match(/https?:\/\/([^\/\s]+)/);
      launch.textContent = url ? url[1] : s.launch;
      launch.title = s.launch;
      const result = document.createElement('p');
      result.setAttribute('role', 'status');
      info.append(title, launch, result);
      const actions = document.createElement('details');
      actions.className = 'mcp-menu';
      const more = document.createElement('summary');
      more.textContent = '⋯';
      more.setAttribute('aria-label', `Actions for ${s.name}`);
      const menu = document.createElement('div');
      menu.className = 'mcp-menu-pop';
      actions.append(more, menu);
      menu.append(
        button('Test', async () => {
          actions.open = false;
          state.textContent = 'Connecting...';
          result.textContent = '';
          const r = await window.knitz.mcpTest(s.name);
          const signIn = !r.ok && /401|unauthori[sz]ed|oauth|sign.?in|log.?in|auth/i.test(r.error);
          state.textContent = r.ok ? 'Connected' : signIn ? 'Sign in needed' : 'Failed';
          state.title = r.ok ? `${r.toolCount} tools` : r.error;
          result.textContent = r.ok ? '' : r.error;
          row.classList.toggle('attention', !r.ok);
        }),
        button('Rename', () => { actions.open = false; startEditing(s.name, 'mcp-name'); }),
        button('Edit config', () => { actions.open = false; startEditing(s.name, 'mcp-command'); }),
        button('Remove', async () => {
          actions.open = false;
          const ok = await confirmModal({
            title: 'Remove this tool?',
            subtitle: s.name,
            message: `Remove "${s.name}" from your tools? You can add it again later.`,
            confirmLabel: 'Remove',
            danger: true
          });
          if (!ok) return;
          show(await window.knitz.mcpRemove(s.name), `Removed ${s.name}.`);
        })
      );
      row.append(dot, info, state, actions);
      return row;
    }));
  };
  const lines = (id) => $(id).value.split('\n').map((l) => l.trim()).filter(Boolean);
  $('btn-agent-top-mcp').addEventListener('click', async () => {
    openModal('modal-mcp');
    stopEditing();
    show(await window.knitz.mcpList());
  });
  $('mcp-cancel').addEventListener('click', () => { stopEditing(); status(''); });
  $('mcp-add').addEventListener('click', async () => {
    const env = Object.fromEntries(lines('mcp-env').filter((l) => l.indexOf('=') > 0).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
    const server = { name: $('mcp-name').value, command: $('mcp-command').value, args: lines('mcp-args'), env };
    const original = editing;
    const res = original === null ? await window.knitz.mcpAdd(server) : await window.knitz.mcpUpdate(original, server);
    if (res.ok && original !== null) stopEditing();
    else if (res.ok) fields.forEach((id) => { $(id).value = ''; });
    show(res, original === null ? 'Server added. Open the menu and press Test to check it.' : 'Changes saved. Press Test to check the server.');
  });
}

$('btn-settings-check-updates').addEventListener('click', async () => {
    const btn = $('btn-settings-check-updates');
    if (!window.knitz.checkAppUpdates) return;
    btn.disabled = true;
    const prevText = btn.textContent;
    btn.textContent = 'Checking…';
    try {
      const status = await window.knitz.checkAppUpdates();
      if (status) renderAppUpdateStatus(status);
      if (status && status.available && status.state !== 'hidden') {
        openAppUpdateModal();
      } else if (status && status.checkError) {
        showToast(status.checkError, 'warning');
      } else {
        const ver = formatVersionLabel(status && status.currentVersion, 'the latest version');
        showToast(`Knitz is up to date (${ver}).`, 'success');
      }
    } catch (err) {
      showToast(`Could not check for updates: ${err instanceof Error ? err.message : String(err)}`, 'warning');
    } finally {
      btn.disabled = false;
      btn.textContent = prevText;
    }
  });
  window.knitz.onAppUpdateStatus(renderAppUpdateStatus);
  window.knitz.getAppUpdateStatus().then(renderAppUpdateStatus).catch((err) => {
    console.warn('Could not read app update status:', err);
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
  if (window.knitz.onWindowState) window.knitz.onWindowState(applyWindowState);
  window.knitz.windowControl('state').then((isFull) => applyWindowState({ fullscreen: isFull })).catch(() => {});

  $('win-fullscreen').addEventListener('click', async () => {
    const isFull = await window.knitz.windowControl('toggle-fullscreen');
    applyWindowState({ fullscreen: isFull });
  });
  $('win-minimize').addEventListener('click', () => window.knitz.windowControl('minimize'));
  $('win-close').addEventListener('click', () => window.knitz.windowControl('close'));

  $('btn-finish-browser-auth').addEventListener('click', async () => {
    const btn = $('btn-finish-browser-auth');
    btn.disabled = true;
    btn.textContent = 'Finishing...';
    try {
      await window.knitz.finishBrowserSignIn();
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
      browsersInfo = await window.knitz.listBrowsers();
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
    const googleBtn = document.querySelector('.method-choice[data-method="google"]');
    const supportsGoogleSignIn = ['claude', 'gpt', 'gemini'].includes(snapshot && snapshot.activeProvider);
    googleBtn.classList.toggle('hidden', !supportsGoogleSignIn);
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
    if (!supportsGoogleSignIn && signInMethod === 'google') signInMethod = 'email';
    $('method-google-desc').textContent = isGemini
      ? 'Gemini requires Google. You can connect Claude and ChatGPT afterward.'
      : `Opens your browser to sign in to ${providerName(snapshot.activeProvider)} with Google. You can connect other AIs afterward.`;

    document.querySelectorAll('.method-choice').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.method === signInMethod);
    });
    $('browser-picker-wrap').classList.toggle('hidden', signInMethod !== 'google');
    $('btn-confirm-add-account').disabled = signInMethod === 'google' && browsersInfo.browsers.length === 0;
  }

  function renderConnectServicesModal() {
    if (!snapshot) return;
    const acct = snapshot.accounts.find((a) => a.id === connectServicesAccountId);
    if (!acct) {
      $('connect-services-title').textContent = 'Connect AI services';
      $('connect-services-subtitle').textContent = 'This account is no longer available.';
      $('connect-services-list').innerHTML = '<div class="empty-note left">Choose another account and try again.</div>';
      return;
    }

    $('connect-services-title').textContent = `Connect services for "${acct.label}"`;
    $('connect-services-subtitle').textContent = 'Sign in once to each AI you want to use.';
    $('connect-services-list').innerHTML = PROVIDER_IDS.map((providerId) => {
      const provider = snapshot.providers[providerId];
      const enabled = !acct.enabledProviders || acct.enabledProviders[providerId] !== false;
      const connected = describeAccount(acct, providerId).kind !== 'signedout';
      const state = connected ? 'Connected' : (enabled ? 'Needs sign-in' : 'Disabled');
      const action = connected || !enabled
        ? `<span class="provider-connect-status ${connected ? 'connected' : ''}">${state}</span>`
        : `<button class="banner-btn primary small" data-connect-provider="${providerId}" data-account-id="${acct.id}" type="button">Connect</button>`;
      return `
        <div class="provider-connect-row">
          <span class="provider-connect-icon" style="color:${provider.color}">${PROVIDER_SVGS[providerId]}</span>
          <div class="provider-connect-info">
            <strong>${escapeHtml(provider.name)}</strong>
            <span>${state}</span>
          </div>
          ${action}
        </div>`;
    }).join('');
  }

  function openConnectServicesModal() {
    const acct = getActiveAccount();
    if (!acct) return;
    connectServicesAccountId = acct.id;
    renderConnectServicesModal();
    openModal('modal-connect-services');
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
        const profiles = await window.knitz.listFirefoxProfiles();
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
      const res = await window.knitz.addAccount({ label, source: 'rapid', openGoogleSso: false, reuseUntouchedFirst: true });
      accountId = res && res.account ? res.account.id : null;
      rapidMode.currentAccountId = accountId;
    }
    if (!accountId) return;

    if (method === 'email') {
      await window.knitz.openLoginPage(accountId);
      showToast('Type your email on the page. Check your inbox for the code.', 'info');
    } else {
      await window.knitz.openGoogleSignIn(accountId, { browserId, mode: 'single' });
    }
    renderAll();
  }

  $('btn-add-account').addEventListener('click', () => openSignInModal());
  $('btn-confirm-add-account').addEventListener('click', confirmSignIn);
  $('btn-connect-services').addEventListener('click', openConnectServicesModal);
  $('btn-skip-setup-callout').addEventListener('click', () => {
    window.knitz.updatePreferences({ hideSetupCallout: true });
  });
  $('connect-services-list').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-connect-provider]');
    if (!btn) return;
    const providerId = btn.dataset.connectProvider;
    const accountId = btn.dataset.accountId;
    const acct = snapshot.accounts.find((a) => a.id === accountId);
    if (!acct || !PROVIDER_IDS.includes(providerId)) return;

    closeModal();
    try {
      await window.knitz.selectProvider(providerId);
      if (providerId === 'gemini') {
        await window.knitz.openGoogleSignIn(accountId, { mode: 'single' });
      } else {
        await window.knitz.openLoginPage(accountId);
        showToast(`Opened ${providerName(providerId)} sign-in for "${acct.label}".`, 'info');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      showToast(`Could not open ${providerName(providerId)} sign-in: ${message}`, 'warning');
    }
  });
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
    const res = await window.knitz.addBulkAccounts(raw);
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

    const profiles = await window.knitz.listFirefoxProfiles();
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
      const res = await window.knitz.importFirefoxProfilesAsAccounts(keys);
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
          <label class="field-label">Hours to wait
            <input type="number" step="0.5" min="0.5" max="720" data-setting-hours="${pid}" value="${cfg.limitHours}" />
          </label>
          <label class="field-label">Messages you get
            <input type="number" step="1" min="1" max="5000" data-setting-budget="${pid}" value="${cfg.messageBudget}" />
          </label>
        </div>`;
    }).join('');

    $('pref-autofill-email').checked = Boolean(snapshot.preferences.autoFillLoginEmail);
    $('pref-autoconnect-sso').checked = Boolean(snapshot.preferences.autoConnectSso !== false);
    $('pref-autoswitch-limit').checked = Boolean(snapshot.preferences.autoSwitchOnLimitDetected);
    $('pref-sync-providers').checked = Boolean(snapshot.preferences.syncAccountSwitchAcrossProviders);
    $('pref-collapse-ai-sidebar').checked = Boolean(snapshot.preferences.collapseAiSidebarByDefault !== false);
    $('pref-collapse-no-memory').checked = Boolean(snapshot.preferences.disableAiMemory !== false);
    $('pref-collapse-app-sidebar').checked = Boolean(snapshot.preferences.sidebarCollapsed);
    $('pref-unified-chat').checked = Boolean(snapshot.preferences.unifiedChatEnabled !== false);
    $('pref-writing-style-preset').value = (snapshot.preferences && snapshot.preferences.writingStylePreset) || 'knitz-default';
    $('pref-writing-style-custom').value = (snapshot.preferences && snapshot.preferences.writingStyleCustom) || '';
    renderWritingStyleHint();
    const styleExtra = $('pref-writing-style-custom-wrap');
    styleExtra.open = styleExtra.open && !styleExtra.classList.contains('hidden');
    if ($('pref-writing-style-custom').value) styleExtra.open = true;
    selectSettingsTab('general');
    const customArtDir = (snapshot.preferences && snapshot.preferences.artifactsDir) || '';
    $('settings-artifacts-path').textContent = customArtDir || (unifiedState && unifiedState.artifactsDir) || 'Default app folder';
    updateSettingsMemorySummary();
    updateSettingsSummaryText(latestAppUpdateStatus);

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

  function selectSettingsTab(name) {
    for (const tab of document.querySelectorAll('[data-settings-tab]')) {
      const active = tab.dataset.settingsTab === name;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      $('settings-pane-' + tab.dataset.settingsTab).classList.toggle('hidden', !active);
    }
    document.querySelector('#modal-settings .modal-body').scrollTop = 0;
  }
  for (const tab of document.querySelectorAll('[data-settings-tab]')) {
    tab.addEventListener('click', () => selectSettingsTab(tab.dataset.settingsTab));
  }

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
      text = 'This is your usual browser.';
    } else if (!sys.installed && sys.name) {
      text = `Your default browser, ${sys.name}, can't be used for Google sign-in, so pick one of these.`;
    } else {
      text = 'It opens in a separate window and doesn\'t touch your normal browsing.';
    }
    hint.textContent = text;
  }
  $('pref-signin-browser').addEventListener('change', renderBrowserHint);

  const WRITING_STYLE_HINTS = {
    'knitz-default': 'Plain, calm answers without filler or emojis.',
    concise: 'Gets straight to the answer.',
    natural: 'Warm answers written in full sentences.',
    jolly: 'Upbeat and encouraging.',
    academic: 'Serious and well organised, with exact words.',
    researcher: 'Explains the evidence, and what is still uncertain.',
    technical: 'Exact terms and clean code.',
    custom: 'The AI follows only what you write below.',
    off: 'Each AI answers the way it normally does.'
  };

  function renderWritingStyleHint() {
    const preset = $('pref-writing-style-preset').value || 'knitz-default';
    $('pref-writing-style-hint').textContent = WRITING_STYLE_HINTS[preset] || WRITING_STYLE_HINTS['knitz-default'];
    const customWrap = $('pref-writing-style-custom-wrap');
    if (customWrap) {
      customWrap.classList.toggle('hidden', preset === 'off');
      if (preset === 'custom') customWrap.open = true;
    }
    const customInput = $('pref-writing-style-custom');
    if (customInput) {
      customInput.placeholder = preset === 'custom'
        ? 'Describe how you want the AI to write'
        : 'For example: Explain things simply';
    }
  }
  $('pref-writing-style-preset').addEventListener('change', renderWritingStyleHint);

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
      await window.knitz.updateProviderSettings(pid, { limitHours, messageBudget });
    }
    await window.knitz.updatePreferences({
      autoFillLoginEmail: $('pref-autofill-email').checked,
      autoConnectSso: $('pref-autoconnect-sso').checked,
      autoSwitchOnLimitDetected: $('pref-autoswitch-limit').checked,
      syncAccountSwitchAcrossProviders: $('pref-sync-providers').checked,
      collapseAiSidebarByDefault: $('pref-collapse-ai-sidebar').checked,
      disableAiMemory: $('pref-collapse-no-memory').checked,
      sidebarCollapsed: $('pref-collapse-app-sidebar').checked,
      unifiedChatEnabled: $('pref-unified-chat').checked,
      writingStylePreset: $('pref-writing-style-preset').value || 'knitz-default',
      writingStyleCustom: ($('pref-writing-style-custom').value || '').trim().slice(0, 1200),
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
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showToast('That email address doesn\'t look right. Check it, or leave it empty.', 'warning');
        $('edit-account-email').focus();
        return;
      }
      const owner = email && snapshot
        ? snapshot.accounts.find((a) => a.id !== accountId && (a.email || '').toLowerCase() === email.toLowerCase())
        : null;
      if (owner) {
        showToast(`${owner.label} already uses ${email}. Each account needs its own email.`, 'warning');
        $('edit-account-email').focus();
        return;
      }
      await window.knitz.updateAccount(accountId, { label, email });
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
    const alert = pendingLimitAlert;
    const resetText = alert ? alert.bannerText : null;
    limitBannerEl.classList.add('hidden');
    const activeId = snapshot && alert ? snapshot.activeAccountByProvider[alert.providerId] : null;
    const alertIsForOpenAccount = !alert || (alert.providerId === snapshot.activeProvider && alert.accountId === activeId);
    if (alertIsForOpenAccount) {
      window.knitz.switchNextAvailable({
        providerId: alert ? alert.providerId : undefined,
        markCurrentLimitHit: true,
        resetText,
        reason: resetText || 'Out of messages'
      });
    } else {
      // The alert came from an account that isn't open now: rest that one, and stay where you are
      window.knitz.markCooldown({
        accountId: alert.accountId,
        providerId: alert.providerId,
        resetText,
        reason: resetText || 'Out of messages'
      });
      showToast(`${alert.accountLabel} will rest until its ${alert.providerName} messages come back`, 'info');
    }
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
    setHandoffState({
      active: true,
      title: 'Continuing where you left off...',
      detail: 'Preparing target account and context...',
      hideWebView: true
    });
    try {
      const res = await window.knitz.resumeInterruptedTurn();
      if (res && res.ok) {
        showToast('Continuing where you left off', 'success');
      } else {
        showToast((res && res.error) || 'Open a chat first, then try again', 'warning');
      }
    } finally {
      setHandoffState({ active: false });
      resumeInterruptedBtn.disabled = false;
      resumeInterruptedBtn.textContent = prevText;
      renderInterruptedBanner();
    }
  });

  $('btn-dismiss-interrupted').addEventListener('click', () => window.knitz.dismissInterruptedTurn());

  /* ---------- modals: shared close ---------- */

  document.querySelectorAll('[data-close-modal]').forEach((btn) => btn.addEventListener('click', closeModal));
  overlayBackdropEl.addEventListener('click', (e) => {
    if (e.target === overlayBackdropEl) closeModal();
  });
  window.addEventListener('keydown', (e) => {
    if (!activeModalId) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeModal();
      return;
    }
    if (e.key !== 'Tab') return;
    const modal = $(activeModalId);
    if (!modal) return;
    const focusable = [...modal.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')]
      .filter((el) => !el.closest('.hidden') && el.getAttribute('aria-hidden') !== 'true');
    if (focusable.length === 0) {
      e.preventDefault();
      modal.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) {
      e.preventDefault();
      first.focus();
    }
  });

  document.querySelectorAll('[role="tablist"]').forEach((tablist) => {
    tablist.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      const tabs = [...tablist.querySelectorAll('[role="tab"]')].filter((tab) => !tab.closest('.hidden'));
      if (!tabs.length) return;
      const current = tabs.indexOf(document.activeElement);
      if (current < 0) return;
      e.preventDefault();
      const next = e.key === 'Home' ? 0
        : e.key === 'End' ? tabs.length - 1
          : (current + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[next].focus();
      tabs[next].click();
    });
  });

  $('btn-auto-connect-sso').addEventListener('click', async () => {
    await window.knitz.startSsoBatchConnect();
  });
  ssoBatchRetryBtn.addEventListener('click', async () => {
    if (window.knitz.retrySsoBatchStep) {
      await window.knitz.retrySsoBatchStep();
    }
  });
  $('btn-sso-batch-skip').addEventListener('click', async () => {
    await window.knitz.skipSsoBatchStep();
  });
  $('btn-sso-batch-stop').addEventListener('click', async () => {
    await window.knitz.stopSsoBatchConnect();
  });

  $('btn-connectivity-retry').addEventListener('click', async () => {
    dismissedConnectivityKey = '';
    if (window.knitz.retryActiveView) {
      await window.knitz.retryActiveView();
    }
  });
  connectivityDismissBtn.addEventListener('click', async () => {
    const data = getActiveConnectivityBannerData();
    if (data) dismissedConnectivityKey = data.key;
    connectivityBannerEl.classList.add('hidden');
    requestAnimationFrame(syncStageBounds);
    if (window.knitz.dismissConnectivityError) {
      await window.knitz.dismissConnectivityError();
    }
  });

  $('btn-page-health-report').addEventListener('click', () => {
    const data = getActivePageHealth();
    if (!data) return;
    const name = providerName(data.providerId);
    openUserErrorReportModal({
      category: 'AI Website Layout Change',
      summary: `${name} page changed: could not find ${data.missing.join(', ')}`,
      details: `Knitz showed the "${name} changed its page" banner.\nMissing controls: ${data.missing.join(', ')}.`,
      stack: false
    });
  });
  $('btn-page-health-dismiss').addEventListener('click', () => {
    const data = getActivePageHealth();
    if (data) dismissedPageHealthKeys.add(data.dismissKey);
    pageHealthBannerEl.classList.add('hidden');
    requestAnimationFrame(syncStageBounds);
  });
  if (window.knitz.onPageHealth) {
    window.knitz.onPageHealth((entries) => {
      pageHealthEntries = Array.isArray(entries) ? entries : [];
      renderPageHealthBanner();
      requestAnimationFrame(syncStageBounds);
    });
    window.knitz.getPageHealth().then((entries) => {
      pageHealthEntries = Array.isArray(entries) ? entries : [];
      renderPageHealthBanner();
    }).catch(() => {});
  }

  /* ---------- projects ---------- */

  function switchToAgentChat() {
    agentSplitWebView = false;
    if (!agentState || agentState.transport === 'api') return;
    if (agentState.layoutMode !== 'split') {
      agentState = { ...agentState, layoutMode: 'split' };
      window.knitz.agentUpdateConfig({ layoutMode: 'split' }).then((st) => {
        if (st) {
          agentState = st;
          renderAgentUi();
          requestAnimationFrame(syncStageBounds);
        }
      }).catch(() => {});
    }
  }

  function setSidebarTab(tab) {
    const prevTab = activeSidebarTab;
    if (tab === 'chat' || tab === 'history' || tab === 'accounts' || tab === 'projects' || tab === 'agent') {
      activeSidebarTab = tab;
    } else {
      activeSidebarTab = 'chat';
    }
    try { sessionStorage.setItem('knitz.activeSidebarTab', activeSidebarTab); } catch (_) {}
    if (typeof hideHistoryFlavorTooltip === 'function') hideHistoryFlavorTooltip();
    if (
      activeSidebarTab === 'chat' &&
      isUnifiedChatModeEnabled() &&
      unifiedState &&
      unifiedState.showWebViewFallback &&
      window.knitz.unifiedSetWebViewFallback
    ) {
      window.knitz.unifiedSetWebViewFallback(false).then((st) => {
        if (st) unifiedState = st;
        renderAll();
      }).catch(() => {});
    }
    if (
      activeSidebarTab === 'agent' &&
      snapshot &&
      snapshot.context &&
      snapshot.context.activeMode === 'project'
    ) {
      window.knitz.startEphemeralSession({ resetEphemeral: false, startNewChat: false }).catch(() => {});
    }
    if (activeSidebarTab === 'agent' && prevTab !== 'agent') {
      switchToAgentChat();
    }
    renderProjectsTab();
    renderUnifiedHistoryTab();
    renderAgentUi();
    requestAnimationFrame(syncStageBounds);
  }

  function handleRailTabClick(tab) {
    const isCollapsed = Boolean(snapshot && snapshot.preferences && snapshot.preferences.sidebarCollapsed);
    if (!isCollapsed && activeSidebarTab === tab) {
      // VS Code Activity Bar behavior: clicking the already-active rail icon collapses the drawer!
      toggleSidebarCollapsed(true);
      return;
    }
    if (isCollapsed) toggleSidebarCollapsed(false);
    setSidebarTab(tab);
  }

  if (tabBtnChat) tabBtnChat.addEventListener('click', () => handleRailTabClick('chat'));
  tabBtnAccounts.addEventListener('click', () => handleRailTabClick('accounts'));
  if (tabBtnHistory) tabBtnHistory.addEventListener('click', () => handleRailTabClick('history'));
  tabBtnProjects.addEventListener('click', () => handleRailTabClick('projects'));
  tabBtnAgent.addEventListener('click', () => handleRailTabClick('agent'));
  $('btn-sidebar-new-project').addEventListener('click', () => openNewProjectModal());
  const projectsHeadingNewBtn = $('btn-projects-heading-new');
  if (projectsHeadingNewBtn) {
    projectsHeadingNewBtn.addEventListener('click', () => openNewProjectModal());
  }
  const accountsTabAddBtn = $('btn-accounts-tab-add');
  if (accountsTabAddBtn) {
    accountsTabAddBtn.addEventListener('click', () => {
      const topAddBtn = $('btn-add-account');
      if (topAddBtn) topAddBtn.click();
    });
  }

  /* ---------- Agent Workspace ---------- */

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

  // Commands run in PowerShell on Windows and in sh elsewhere; show the prompt people know
  const SHELL_PROMPT = /^Win/i.test(navigator.platform || '') ? 'PS&gt;' : '$';

  function renderCommandResultHtml(result, { compact = false, outputLimit = 2500 } = {}) {
    const output = typeof result.output === 'string' ? result.output : '';
    const command = typeof result.command === 'string' ? result.command : '';
    const exitCode = result.exitCode;
    const status = result.timedOut ? 'Took too long' : (exitCode === 0 ? 'Done' : `Failed (code ${exitCode})`);
    const statusClass = !result.timedOut && exitCode === 0 ? 'provider-ok' : 'warn';
    const visibleOutput = output.slice(0, outputLimit);
    return `<div class="agent-command-result${compact ? ' compact' : ''}">
      <div class="agent-command-input">
        <span class="agent-command-label">Input</span>
        <pre class="agent-command-line"><span class="agent-command-prompt">${SHELL_PROMPT}</span> ${escapeHtml(command)}</pre>
      </div>
      <div class="agent-command-output">
        <div class="agent-command-output-head">
          <span class="agent-command-label">Output</span>
          <span class="sso-pill ${statusClass}">${escapeHtml(status)}</span>
        </div>
        ${visibleOutput ? `<pre class="agent-command-output-text">${escapeHtml(visibleOutput)}</pre>` : '<div class="agent-command-no-output">No output</div>'}
      </div>
    </div>`;
  }

  function renderAgentConsoleHtml(st) {
    const log = Array.isArray(st.activityLog) ? st.activityLog : [];
    const busy = Boolean(st.busy);
    const hasActivity = log.some((entry) => !['Ready', 'Fresh chat ready'].includes(entry.text));
    if (!busy && !hasActivity) return '';
    const messages = Array.isArray(st.messages) ? st.messages : [];
    let taskMessage = null;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i] && messages[i].role === 'user' && messages[i].text) {
        taskMessage = messages[i];
        break;
      }
    }
    let runLog = taskMessage && Number.isFinite(Number(taskMessage.timestamp))
      ? log.filter((entry) => Number(entry.t) >= Number(taskMessage.timestamp))
      : [];
    if (runLog.length === 0) runLog = log.slice(-40);
    const visibleLog = runLog;
    const startedAt = Number((runLog[0] && runLog[0].t) || Date.now());
    const endedAt = busy ? Date.now() : Number((log[log.length - 1] && log[log.length - 1].t) || startedAt);
    const seconds = (Math.max(0, endedAt - startedAt) / 1000).toFixed(1);
    const durationAttrs = `data-agent-duration-start="${startedAt}" data-agent-duration-end="${endedAt}" data-agent-duration-running="${busy}"`;

    let status = st.activity || 'Working...';
    if (!busy) {
      for (let i = log.length - 1; i >= 0; i--) {
        if (!['Ready', 'Fresh chat ready'].includes(log[i].text)) {
          status = log[i].text;
          break;
        }
      }
    }
    let fileCount = (Array.isArray(st.queuedAttachments) ? st.queuedAttachments.length : 0);
    for (const entry of runLog) {
      const match = String(entry.text || '').match(/(?:Attached|Pre-loaded)\s+(\d+)\s+files?/i);
      if (match) fileCount = Math.max(fileCount, Number(match[1]) || 0);
    }
    const activeProvider = snapshot && snapshot.activeProvider;
    const account = getActiveAccount();
    const isApiTransport = st.transport === 'api';
    const apiInfo = st.api || {};
    const apiPreset = (st.presets && st.presets[apiInfo.preset]) || null;
    const providerLabel = isApiTransport
      ? ((apiPreset && (apiPreset.label || apiPreset.name)) || apiInfo.preset || 'API')
      : (activeProvider ? providerName(activeProvider) : (st.activeWebLabel || 'AI'));
    const accountLabel = isApiTransport
      ? (apiInfo.model || '')
      : (account ? (account.label || account.email || '') : '');
    const taskSummary = taskMessage ? taskMessage.text : '';
    const renderActivityRow = (entry, idx) => {
      const live = busy && idx === visibleLog.length - 1;
      const text = idx === 0 && entry.text === 'Starting...' ? 'Started' : entry.text;
      const eventSeconds = (Math.max(0, Number(entry.t) - startedAt) / 1000).toFixed(1);
      return `<div class="agent-log-row ${entry.level || 'info'}${live ? ' live' : ''}"><span class="agent-log-glyph" aria-hidden="true">${entry.level === 'error' ? '!' : ''}</span><span class="agent-log-text">${escapeHtml(text)}</span><span class="agent-log-time">${eventSeconds}s</span></div>`;
    };
    const groups = window.KnitzActivityGroups.groupActivityEntries(visibleLog);
    let rowOffset = 0;
    const rows = groups.map((group) => {
      const start = rowOffset;
      const groupRows = group.entries.map((entry, index) => renderActivityRow(entry, start + index)).join('');
      rowOffset += group.entries.length;
      if (group.entries.length < 2) return groupRows;
      const latest = group.entries[group.entries.length - 1];
      const current = busy && start + group.entries.length === visibleLog.length;
      return `<details class="agent-log-group"${current ? ' open' : ''}>
        <summary><span>${escapeHtml(group.label)}</span><span class="agent-log-group-count">${plural(group.entries.length, 'step')}</span><span class="agent-log-group-latest">${escapeHtml(latest.text)}</span></summary>
        <div class="agent-log-group-steps">${groupRows}</div>
      </details>`;
    }).join('');
    const files = fileCount > 0 ? `<span class="agent-console-files">${plural(fileCount, 'file')}</span>` : '';
    const displayStatus = status.replace(/\s*\.{3}$/, '');
    const statusMarkup = `<span class="agent-console-status" title="${escapeHtml(status)}"><span class="agent-console-status-text">${escapeHtml(displayStatus)}</span>${busy ? '<span class="agent-console-status-dots" aria-hidden="true">...</span>' : ''}</span>`;
    return `<div class="agent-console ${agentConsoleOpen ? '' : 'collapsed'}">
      <div class="agent-console-head">
        <button class="agent-console-toggle" data-agent-console-toggle aria-expanded="${agentConsoleOpen}" aria-controls="agent-console-body" type="button">
          <span class="agent-thinking-mark ${busy ? 'active' : ''}" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
          <span class="agent-console-collapsed-summary">
            ${statusMarkup}
            ${files}
            <span class="agent-console-duration" ${durationAttrs}>${seconds}s</span>
            <span class="agent-console-chevron" aria-hidden="true"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></span>
          </span>
          <span class="agent-console-expanded-summary">
            ${statusMarkup}
            <span class="agent-console-provider">${escapeHtml(providerLabel)}</span>
            ${accountLabel ? `<span class="agent-console-account">${escapeHtml(accountLabel)}</span>` : ''}
            <span class="agent-console-duration" ${durationAttrs}>${seconds}s</span>
            <span class="agent-console-chevron" aria-hidden="true"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg></span>
          </span>
        </button>
        ${busy ? '<button class="agent-console-stop" data-agent-console-stop type="button">Stop</button>' : ''}
      </div>
      <div class="agent-console-body" id="agent-console-body">
        <div class="agent-console-task-summary">${escapeHtml(taskSummary || 'Working on your request')}</div>
        <div class="agent-console-timeline">${rows}</div>
      </div>
    </div>`;
  }

  function updateAgentConsoleDurations() {
    const now = Date.now();
    agentChatFeedEl.querySelectorAll('[data-agent-duration-start]').forEach((el) => {
      const start = Number(el.dataset.agentDurationStart);
      const end = el.dataset.agentDurationRunning === 'true' ? now : Number(el.dataset.agentDurationEnd);
      if (Number.isFinite(start) && Number.isFinite(end)) {
        el.textContent = `${(Math.max(0, end - start) / 1000).toFixed(1)}s`;
      }
    });
  }

  const AGENT_PERM_META = {
    supervised: {
      label: 'Ask first',
      title: 'Ask first: asks before any change or command. Click to change.',
      icon: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-3z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>'
    },
    allow_some: {
      label: 'Auto-edit',
      title: 'Auto-edit: edits files, asks before most commands. Click to change.',
      icon: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-3z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="m9 12 2 2 4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    },
    turbo: {
      label: 'Full auto',
      title: 'Full auto: runs alone, asks before risky steps. Click to change.',
      icon: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-3z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 9v3.5M12 15h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    }
  };

  function syncPermissionMenuUi(mode, { wrapEl, iconEl, triggerEl, menuEl, attrName }) {
    const meta = AGENT_PERM_META[mode] || AGENT_PERM_META.supervised;
    if (wrapEl) wrapEl.dataset.mode = mode;
    if (iconEl) setHtml(iconEl, meta.icon);
    if (triggerEl) {
      triggerEl.title = meta.title;
      triggerEl.setAttribute('aria-label', `What the Agent may do: ${meta.label}`);
      const labelEl = triggerEl.querySelector('.agent-perm-label');
      if (labelEl) labelEl.textContent = meta.label;
    }
    if (menuEl) {
      menuEl.querySelectorAll(`[data-${attrName}]`).forEach((btn) => {
        const isCurrent = btn.getAttribute(`data-${attrName}`) === mode;
        btn.classList.toggle('is-selected', isCurrent);
        btn.setAttribute('aria-checked', String(isCurrent));
      });
    }
  }

  let lastStageVisKey = '';
  // Each Agent chat keeps its own unsent text, so a draft never follows you into another folder or chat
  const agentDrafts = new Map();
  let agentDraftKey = null;
  function syncAgentDraft(st) {
    const key = st && st.workspaceDir && st.conversationId ? `${st.workspaceDir}::${st.conversationId}` : null;
    if (key === agentDraftKey) return;
    if (agentDraftKey) {
      const text = agentPromptInputEl.value;
      if (text.trim()) agentDrafts.set(agentDraftKey, text);
      else agentDrafts.delete(agentDraftKey);
    }
    agentDraftKey = key;
    agentPromptInputEl.value = key ? (agentDrafts.get(key) || '') : '';
    agentPromptInputEl.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function formatFileSizeShort(bytes) {
    const n = Number(bytes) || 0;
    if (n <= 0) return '';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }

  function closeAgentDiffPanel() {
    agentDiffState = null;
    agentPreviewState = null;
    if (agentDiffPanelEl) agentDiffPanelEl.classList.add('hidden');
    requestAnimationFrame(syncStageBounds);
  }

  function renderAgentFilePreviewPanel() {
    const ps = agentPreviewState;
    if (!agentDiffPanelEl || !ps) return;
    agentDiffPanelEl.classList.remove('hidden');
    const title = ps.filename || (ps.relativePath ? ps.relativePath.split(/[\\/]/).pop() : 'Preview');
    agentDiffPanelTitleEl.textContent = title || 'Preview';
    agentDiffPanelTitleEl.title = ps.relativePath || title || 'Preview';
    setHtml(agentDiffPanelStatsEl, ps.bytes ? `<span class="agent-file-sub mono-num">${escapeHtml(formatFileSizeShort(ps.bytes))}</span>` : '');
    if (agentDiffUndoBtn) agentDiffUndoBtn.classList.add('hidden');
    if (agentDiffPanelTabsEl) agentDiffPanelTabsEl.classList.add('hidden');

    if (ps.loading) {
      setHtml(agentDiffPanelBodyEl, '<div class="agent-diff-empty">Loading preview…</div>');
      return;
    }
    if (ps.error) {
      setHtml(agentDiffPanelBodyEl, `<div class="agent-diff-empty">${escapeHtml(ps.error)}</div>`);
      return;
    }

    const isImage = ps.kind === 'image' && Boolean(ps.dataUrl);
    const leftControls = isImage
      ? ''
      : `<div class="agent-preview-toolbar-group"><span class="agent-preview-meta">${escapeHtml(ps.mimeType || ps.kind || 'file')}</span></div>`;
    const toolbar = `
      <div class="agent-preview-toolbar">
        ${leftControls}
        <span class="agent-preview-meta mono-num">${escapeHtml(ps.relativePath || '')}</span>
        <button class="agent-preview-btn" type="button" data-preview-action="more" title="More actions" aria-label="More actions" aria-haspopup="menu" style="margin-left:auto">⋯</button>
      </div>`;

    if (ps.kind === 'image' && ps.dataUrl) {
      const style = ps.zoom != null ? ` style="width:${Math.max(48, Math.round((ps.naturalWidth || 640) * ps.zoom))}px;height:auto;"` : '';
      setHtml(
        agentDiffPanelBodyEl,
        `${toolbar}<div class="agent-preview-stage" data-preview-context="1"><img class="agent-preview-img ${ps.zoom != null ? 'is-zoomed' : ''}" src="${escapeHtml(ps.dataUrl)}" alt="${escapeHtml(ps.relativePath || title)}"${style} /></div>`
      );
      return;
    }
    if ((ps.kind === 'document' || ps.kind === 'text') && typeof ps.content === 'string') {
      const truncNote = ps.truncated ? `<div class="agent-diff-note">Preview truncated (${Math.max(0, Number(ps.totalChars) || ps.content.length)} characters total). Download or open in folder to view all.</div>` : '';
      setHtml(
        agentDiffPanelBodyEl,
        `${toolbar}${truncNote}<pre class="agent-preview-text" data-preview-context="1">${escapeHtml(ps.content || '(Empty file)')}</pre>`
      );
      return;
    }
    setHtml(
      agentDiffPanelBodyEl,
      `${toolbar}<div class="agent-preview-binary" data-preview-context="1"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(ps.note || 'Inline preview is not available for this file type.')}</span><span>Right-click or use the buttons above to download or show it in Explorer.</span></div>`
    );
  }

  function renderAgentDiffPanel() {
    if (!agentDiffPanelEl) return;
    if (agentPreviewState) {
      renderAgentFilePreviewPanel();
      return;
    }
    if (!agentDiffState) {
      agentDiffPanelEl.classList.add('hidden');
      return;
    }
    const ds = agentDiffState;
    agentDiffPanelEl.classList.remove('hidden');
    agentDiffPanelTitleEl.textContent = ds.summary || 'Changes';
    agentDiffPanelTitleEl.title = ds.summary || 'Changes';
    const ta = Math.max(0, Number(ds.linesAdded) || 0);
    const tr = Math.max(0, Number(ds.linesRemoved) || 0);
    setHtml(
      agentDiffPanelStatsEl,
      (ta > 0 || tr > 0)
        ? `<span class="agent-diff-add-count">+${ta}</span> <span class="agent-diff-del-count">-${tr}</span>`
        : ''
    );
    if (agentDiffUndoBtn) {
      agentDiffUndoBtn.classList.toggle('hidden', Boolean(ds.undone) || !ds.txId);
      agentDiffUndoBtn.dataset.txId = ds.txId || '';
    }

    const files = Array.isArray(ds.files) ? ds.files : [];
    if (agentDiffPanelTabsEl) {
      agentDiffPanelTabsEl.classList.toggle('hidden', files.length <= 1);
      setHtml(agentDiffPanelTabsEl, files.map((f) => {
        const active = f.relativePath === ds.activeFile;
        const base = f.relativePath.split('/').pop() || f.relativePath;
        return `<button class="agent-diff-tab ${active ? 'active' : ''}" type="button" role="tab" aria-selected="${active}" data-diff-file="${escapeHtml(f.relativePath)}" title="${escapeHtml(f.relativePath)}">${fileBadgeHtml(f.relativePath)}<span>${escapeHtml(base)}</span></button>`;
      }).join(''));
    }

    const shownFiles = ds.activeFile
      ? files.filter((f) => f.relativePath === ds.activeFile)
      : files;
    if (ds.loading) {
      setHtml(agentDiffPanelBodyEl, '<div class="agent-diff-empty">Loading diff…</div>');
      return;
    }
    if (ds.error) {
      setHtml(agentDiffPanelBodyEl, `<div class="agent-diff-empty">${escapeHtml(ds.error)}</div>`);
      return;
    }
    if (shownFiles.length === 0) {
      setHtml(agentDiffPanelBodyEl, '<div class="agent-diff-empty">No file diffs recorded for this edit.</div>');
      return;
    }

    const sectionsHtml = shownFiles.map((f) => {
      const fa = Math.max(0, Number(f.linesAdded) || 0);
      const fr = Math.max(0, Number(f.linesRemoved) || 0);
      const fStats = (fa > 0 || fr > 0)
        ? `<span class="agent-diff-stats mono-num"><span class="agent-diff-add-count">+${fa}</span> <span class="agent-diff-del-count">-${fr}</span></span>`
        : '';
      const noteHtml = f.note
        ? `<div class="agent-diff-note">${escapeHtml(f.note)}</div>`
        : '';
      const rowsHtml = Array.isArray(f.rows) && f.rows.length > 0
        ? `<div class="agent-udiff-table">${f.rows.map((row) => {
          if (row.kind === 'hunk') {
            return `<div class="agent-udiff-row hunk"><span class="agent-udiff-ln"></span><span class="agent-udiff-ln"></span><span class="agent-udiff-sign"></span><span class="agent-udiff-code">${escapeHtml(row.text)}</span></div>`;
          }
          const sign = row.kind === 'add' ? '+' : (row.kind === 'del' ? '-' : ' ');
          return `<div class="agent-udiff-row ${row.kind}"><span class="agent-udiff-ln">${row.oldLine != null ? row.oldLine : ''}</span><span class="agent-udiff-ln">${row.newLine != null ? row.newLine : ''}</span><span class="agent-udiff-sign">${sign}</span><span class="agent-udiff-code">${escapeHtml(row.text)}</span></div>`;
        }).join('')}${f.truncated ? '<div class="agent-diff-note">Diff truncated for readability.</div>' : ''}</div>`
        : (!f.note ? '<div class="agent-diff-empty">No line differences.</div>' : '');
      return `
        <section class="agent-udiff-file">
          <div class="agent-udiff-file-head">
            ${fileBadgeHtml(f.relativePath)}
            <span class="agent-udiff-file-path" title="${escapeHtml(f.relativePath)}">${escapeHtml(f.relativePath)}</span>
            ${fStats}
          </div>
          ${noteHtml}
          ${rowsHtml}
        </section>`;
    }).join('');
    setHtml(agentDiffPanelBodyEl, sectionsHtml);
  }

  async function confirmAgentUndo(txId) {
    if (!txId) return false;
    const tx = agentState && Array.isArray(agentState.recentTransactions)
      ? agentState.recentTransactions.find((item) => item.id === txId)
      : null;
    const summary = tx && tx.summary
      ? tx.summary
      : (agentDiffState && agentDiffState.txId === txId ? agentDiffState.summary : 'this Agent change');
    const operationCount = tx ? Number(tx.doneCount) || 0 : 0;
    const details = operationCount > 0
      ? `This will reverse ${operationCount} completed operation${operationCount === 1 ? '' : 's'}.`
      : 'This may restore previous files or remove files created by the change.';
    return await confirmModal({
      title: 'Undo Agent changes?',
      subtitle: summary,
      message: `${details}\n\nFiles may be restored or removed. Continue?`,
      confirmLabel: 'Undo changes',
      danger: true
    });
  }

  async function requestAgentUndo(txId) {
    if (!txId || !(await confirmAgentUndo(txId))) return null;
    const res = await window.knitz.agentUndoTransaction(txId);
    if (res && res.state) agentState = res.state;
    renderAgentUi();
    showToast(res && res.ok ? 'Changes undone' : ((res && res.error) || 'Could not undo'), res && res.ok ? 'success' : 'warning');
    return res;
  }

  async function openAgentDiffPanel(txId, focusFile = null) {
    if (!txId || !window.knitz.agentGetTxDiff) return;
    agentPreviewState = null;
    agentDiffState = {
      txId,
      summary: 'Changes',
      undone: false,
      linesAdded: 0,
      linesRemoved: 0,
      files: [],
      activeFile: focusFile,
      loading: true,
      error: null
    };
    renderAgentDiffPanel();
    requestAnimationFrame(syncStageBounds);
    try {
      const res = await window.knitz.agentGetTxDiff(txId);
      if (!agentDiffState || agentDiffState.txId !== txId) return;
      if (!res || !res.ok) {
        agentDiffState = { ...agentDiffState, loading: false, error: (res && res.error) || 'Could not load diff.' };
      } else {
        const files = Array.isArray(res.files) ? res.files : [];
        const pickedFile = focusFile && files.some((f) => f.relativePath === focusFile)
          ? focusFile
          : (files[0] ? files[0].relativePath : null);
        agentDiffState = {
          txId: res.txId || txId,
          summary: res.summary || 'Changes',
          undone: Boolean(res.undone),
          linesAdded: Number(res.linesAdded) || 0,
          linesRemoved: Number(res.linesRemoved) || 0,
          files,
          activeFile: pickedFile,
          loading: false,
          error: null
        };
      }
      renderAgentDiffPanel();
    } catch (err) {
      if (!agentDiffState || agentDiffState.txId !== txId) return;
      const rawMsg = err instanceof Error ? err.message : String(err);
      const errorMsg = /No handler registered for 'agent:get-tx-diff'/i.test(rawMsg)
        ? 'Diff preview needs a full app restart to load the new backend handler. Close Knitz and run npm start again.'
        : rawMsg;
      agentDiffState = { ...agentDiffState, loading: false, error: errorMsg };
      renderAgentDiffPanel();
    }
  }

  function renderAgentUi() {
    const vis = getAgentWorkspaceVisibility();
    const curConvId = agentState ? (agentState.conversationId || null) : null;
    if (!vis.showWorkspace || (lastDiffConvId !== null && curConvId !== lastDiffConvId)) {
      if (agentDiffState || agentPreviewState) closeAgentDiffPanel();
      if (editingUserMsg) editingUserMsg = null;
    }
    lastDiffConvId = curConvId;
    agentWorkspaceEl.classList.toggle('hidden', !vis.showWorkspace);
    stageEl.classList.toggle('hidden', !vis.showWebView);
    stageSplitEl.classList.toggle('split-mode', vis.splitMode);
    agentSplitResizerEl.classList.toggle('hidden', !vis.splitMode);
    const stageVisKey = String(vis.splitMode) + '|' + String(vis.showWebView);
    if (stageVisKey !== lastStageVisKey) {
      lastStageVisKey = stageVisKey;
      requestAnimationFrame(syncStageBounds);
    }

    const isAgentTab = activeSidebarTab === 'agent';
    const showDirectModeControls = Boolean(agentState)
      && isAgentTab
      && agentState.transport !== 'api'
      && !vis.showWorkspace;
    const showWorkspaceControls = Boolean(agentState) && isAgentTab && vis.showWorkspace;

    agentChatModeToggleBtn.classList.toggle('hidden', !showDirectModeControls);
    btnAgentTopToggle.classList.toggle('hidden', !showDirectModeControls);
    agentSwitchDirectBtn.classList.toggle('hidden', !showWorkspaceControls || (agentState && agentState.transport === 'api'));
    agentToggleSplitBtn.classList.toggle('hidden', !showWorkspaceControls);
    if (agentTopSettingsMenuEl) agentTopSettingsMenuEl.classList.toggle('hidden', !isAgentTab);
    if (agentTopFolderBtn) agentTopFolderBtn.classList.toggle('hidden', !isAgentTab);
    if (agentTopStatusPillEl) agentTopStatusPillEl.classList.toggle('hidden', !isAgentTab);

    const isDirectAgentEnabled = Boolean(agentState && agentState.directAgentEnabled !== false);
    btnAgentTopToggle.classList.toggle('is-active', isDirectAgentEnabled);
    btnAgentTopToggle.setAttribute('aria-pressed', String(isDirectAgentEnabled));
    btnAgentTopToggle.title = isDirectAgentEnabled
      ? 'The Agent can read and change files in your folder from this chat. Click to pause it.'
      : 'The Agent is paused: this chat cannot touch your folder. Click to turn it back on.';
    agentTopToggleLabelEl.textContent = isDirectAgentEnabled ? 'Agent on' : 'Agent paused';

    if (!agentState) {
      if (agentDurationTimer) clearInterval(agentDurationTimer);
      agentDurationTimer = null;
      if (agentTopStatsEl) agentTopStatsEl.classList.add('hidden');
      if (agentTopApiProviderEl) agentTopApiProviderEl.classList.add('hidden');
      if (agentTopPermWrapEl) agentTopPermWrapEl.classList.add('hidden');
      btnAgentTopUndo.classList.add('hidden');
      btnAgentTopStop.classList.add('hidden');
      agentTopDockEl.classList.add('hidden');
      return;
    }

    const st = agentState;
    if (st.busy && !agentDurationTimer) {
      agentDurationTimer = setInterval(updateAgentConsoleDurations, 1000);
    } else if (!st.busy && agentDurationTimer) {
      clearInterval(agentDurationTimer);
      agentDurationTimer = null;
    }
    const sum = st.workspaceSummary;
    const hasDir = Boolean(st.workspaceDir);
    const isDirectMode = vis.isDirectMode;

    // 0. Combined Agent Topbar (lives directly inside #topbar when in Agent mode)
    const directAgentEnabled = st.directAgentEnabled !== false;
    const permissionMode = st.permissionMode || (st.autoApplySafeEdits ? 'allow_some' : 'supervised');
    const isApiMode = st.transport === 'api';
    const webProviderName = (snapshot && snapshot.providers && snapshot.providers[snapshot.activeProvider] && snapshot.providers[snapshot.activeProvider].name) || 'website';

    if (isAgentTab) {
      if (agentTopFolderLabelEl) {
        agentTopFolderLabelEl.textContent = hasDir ? (st.workspaceName || st.workspaceDir) : 'Choose folder';
      }
      agentTopFolderBtn.title = hasDir ? `Open ${st.workspaceDir}` : 'Choose a project folder';
      const statsText = hasDir && sum ? `${plural(sum.total_files, 'file')} · ${sum.total_size}` : '';
      agentTopStatsEl.textContent = statsText;
      agentTopStatsEl.classList.toggle('hidden', !statsText);

      const statusText = (isDirectMode && !directAgentEnabled)
        ? 'Paused'
        : (st.busy ? (st.activity || 'Working…') : (hasDir ? 'Ready' : 'No folder'));
      const statusState = (isDirectMode && !directAgentEnabled)
        ? 'paused'
        : (st.busy ? 'busy' : 'ready');
      agentTopStatusEl.textContent = statusText;
      if (agentTopStatusPillEl) {
        agentTopStatusPillEl.dataset.state = statusState;
        agentTopStatusPillEl.title = statusText;
      }

      if (agentTopApiProviderEl) {
        if (isApiMode && st.api && st.api.preset) {
          const preset = st.api.preset;
          const presetInfo = (st.presets || {})[preset] || {};
          const presetName = presetInfo.name || preset;
          agentTopApiProviderEl.textContent = `via ${presetName}`;
          agentTopApiProviderEl.classList.remove('hidden');
        } else {
          agentTopApiProviderEl.textContent = '';
          agentTopApiProviderEl.classList.add('hidden');
        }
      }

      btnAgentTopUndo.classList.toggle('hidden', !st.latestUndoableTx);
      btnAgentTopUndo.dataset.txId = st.latestUndoableTx ? st.latestUndoableTx.id : '';
      btnAgentTopStop.classList.toggle('hidden', !st.busy);

      const showTopPerm = hasDir && isDirectMode;
      if (agentTopPermWrapEl) agentTopPermWrapEl.classList.toggle('hidden', !showTopPerm);
      if (showTopPerm) {
        syncPermissionMenuUi(permissionMode, {
          wrapEl: agentTopPermWrapEl,
          iconEl: agentTopPermIconEl,
          triggerEl: agentTopPermTriggerEl,
          menuEl: agentTopPermMenuEl,
          attrName: 'top-perm'
        });
      }

      btnAgentTopToggle.classList.toggle('is-active', directAgentEnabled);
      btnAgentTopToggle.setAttribute('aria-pressed', String(directAgentEnabled));
      btnAgentTopToggle.title = directAgentEnabled
        ? `The Agent can read and change files in ${st.workspaceName || 'this folder'} from this chat. Click to pause it.`
        : 'The Agent is paused: this chat cannot touch your folder. Click to turn it back on.';

      chkAgentTokenSaver.checked = st.tokenSaver !== false;
      chkAgentWatchDirect.checked = st.watchDirectChat !== false;
      selAgentTopPermission.value = permissionMode;

      agentSwitchDirectBtn.classList.toggle('seg-active', st.layoutMode !== 'split');
      agentSwitchDirectLabelEl.textContent = `Back to ${webProviderName}`;
      agentToggleSplitLabelEl.textContent = agentSplitWebView ? `Hide ${webProviderName}` : `Show ${webProviderName}`;
      agentToggleSplitBtn.title = agentSplitWebView ? `Hide the ${webProviderName} website` : `Show the ${webProviderName} website next to this chat`;
      agentToggleSplitBtn.setAttribute('aria-pressed', String(Boolean(agentSplitWebView)));

      agentOutgoingToggleBtn.textContent = `Sent: ${formatBytesShort(st.totalBytesSent)}`;
      agentOutgoingToggleBtn.classList.toggle('hidden', !vis.showWorkspace || (!st.totalBytesSent && !agentOutgoingOpen));
    } else {
      agentTopStatsEl.classList.add('hidden');
      if (agentTopApiProviderEl) agentTopApiProviderEl.classList.add('hidden');
      if (agentTopPermWrapEl) agentTopPermWrapEl.classList.add('hidden');
      btnAgentTopUndo.classList.add('hidden');
      btnAgentTopStop.classList.add('hidden');
    }

    const directArmed = isAgentTab && isDirectMode && hasDir && st.directAgentEnabled !== false;
    const showTopPlan = directArmed && Boolean(st.pendingPlan);
    const showTopCmd = directArmed && Boolean(st.pendingCommand);
    const showTopDraft = directArmed && Boolean(st.detectedDirectDraft && !st.pendingPlan && !st.busy);
    const showTopResult = directArmed && !showTopPlan && !showTopCmd && Boolean(st.lastImagePreview || st.lastCommandOutput);
    const anyTopDock = showTopPlan || showTopCmd || showTopDraft || showTopResult;
    const prevDockHidden = agentTopDockEl.classList.contains('hidden');
    agentTopDockEl.classList.toggle('hidden', !anyTopDock);
    if (prevDockHidden !== !anyTopDock) {
      requestAnimationFrame(syncStageBounds);
    }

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
      agentTopCmdReasonEl.textContent = `${st.pendingCommand.reason || 'Run command'} · In folder: ${st.pendingCommand.cwd || ''}`;
      setHtml(agentTopCmdCodeEl, highlightShellCommand(st.pendingCommand.command || ''));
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
        setHtml(agentTopResultBodyEl, renderCommandResultHtml(c, { compact: true, outputLimit: 400 }));
      }
    }

    requestAnimationFrame(syncStageBounds);

    if (btnAgentUseWebAi) {
      const isApiMode = st.transport === 'api';
      btnAgentUseWebAi.classList.toggle('hidden', !isApiMode);
      if (agentTopApiProviderIndicatorEl) {
        const isApiMode = st.transport === 'api';
        agentTopApiProviderIndicatorEl.classList.toggle('hidden', !isApiMode);
        if (isApiMode && st.api && st.api.preset) {
          const preset = st.api.preset;
          const presetInfo = (st.presets || {})[preset] || {};
          const presetName = presetInfo.name || preset;
          agentTopApiProviderIndicatorEl.textContent = `via ${presetName}`;
        } else {
          agentTopApiProviderIndicatorEl.textContent = '';
        }
      }
    }

    // 3. Sidebar: Recent folders + Undo history
    const recentDirs = []; // replaced by the collapsible project tree
    let sideHtml = '';
    if (recentDirs.length > 0) {
      sideHtml += `<details class="agent-sidebar-group" data-agent-sidebar-group="folders" ${agentRecentFoldersOpen ? 'open' : ''}>
        <summary class="agent-sidebar-group-head"><span>Recent folders</span><span class="agent-sidebar-group-count">${recentDirs.length}</span><span class="agent-sidebar-group-chevron" aria-hidden="true">▾</span></summary>
        <div class="agent-sidebar-group-body">${recentDirs.map((r) => `
          <div class="account-card" data-agent-select-dir="${escapeHtml(r.dir)}" title="${escapeHtml(r.dir)}">
            <div class="acct-main">
              <span class="acct-name">${escapeHtml(r.name)}</span>
              ${r.exists ? '' : '<span class="status-tag signedout">Missing</span>'}
            </div>
            <div class="acct-actions">
              <button class="mini-action-btn danger" data-agent-remove-dir="${escapeHtml(r.dir)}" title="Remove from recents">${ICONS.trash}</button>
            </div>
          </div>
        `).join('')}</div>
      </details>`;
    }

    const recentTx = st.recentTransactions || [];
    if (recentTx.length > 0) {
      const shownTransactions = recentTx.slice(0, 3);
      sideHtml += `<details class="agent-sidebar-group" data-agent-sidebar-group="edits" ${agentRecentEditsOpen ? 'open' : ''}>
        <summary class="agent-sidebar-group-head"><span>Recent edits</span><span class="agent-sidebar-group-count">${shownTransactions.length}</span><span class="agent-sidebar-group-chevron" aria-hidden="true">▾</span></summary>
        <div class="agent-sidebar-group-body">${shownTransactions.map((tx) => `
          <div class="account-card" title="${escapeHtml(tx.summary)}">
            <div class="acct-main">
              <span class="acct-name">${escapeHtml(tx.summary)}</span>
              <span class="status-tag ${tx.undone ? 'signedout' : 'fresh'}">${tx.undone ? 'Undone' : plural(tx.doneCount, 'change')}</span>
            </div>
            ${!tx.undone ? `<button class="inline-action-btn" data-agent-undo-tx="${escapeHtml(tx.id)}" type="button">Undo</button>` : ''}
          </div>
        `).join('')}</div>
      </details>`;
    }
    if (!sideHtml) {
      sideHtml = '';
    }
    setHtml(agentSidebarListEl, sideHtml);
    agentSidebarListEl.classList.toggle('hidden', !sideHtml);
    renderAgentSidebarProjects(st);

    if (!vis.showWorkspace) return;

    // 4. Outgoing drawer in Agent Workspace
    agentOutgoingDrawerEl.classList.toggle('hidden', !agentOutgoingOpen);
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
            <h3>Work on a folder with AI</h3>
            <p>Choose a folder on your computer. The AI can read the files in it and suggest changes. You see every change first, and you can undo it.</p>
            <button class="banner-btn primary" data-agent-action="pick-dir" type="button">Choose a folder</button>
          </div>`
        : `
          <div class="agent-empty-state">
            <h3>Ready to work</h3>
            <div class="agent-empty-folder" title="${escapeHtml(st.workspaceName)}"><svg class="agent-empty-folder-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg><span>${escapeHtml(st.workspaceName)}</span></div>
            <p>Ask questions about this folder or request edits. Every change is previewed first and can be undone.</p>
            <div class="agent-starter-grid">
              <button class="agent-starter-btn" data-agent-starter="Create a simple landing page for a random local business. Use Gemini for image creation (or ChatGPT if Gemini is busy) and let Claude (or the best ready AI) do the HTML/CSS/JS coding." type="button"><span class="agent-starter-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/></svg></span><span class="agent-starter-title">Landing page (Multi-AI)</span><span class="agent-starter-desc">Gemini for images, Claude for code</span></button>
              <button class="agent-starter-btn" data-agent-starter="Summarize this project structure and main files." type="button"><span class="agent-starter-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg></span><span class="agent-starter-title">Summarize project</span><span class="agent-starter-desc">Map the structure and key files</span></button>
              <button class="agent-starter-btn" data-agent-starter="Find the largest files in this folder." type="button"><span class="agent-starter-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></span><span class="agent-starter-title">Find largest files</span><span class="agent-starter-desc">Spot what is taking up space</span></button>
              <button class="agent-starter-btn" data-agent-starter="Check for dead code or obvious bugs in the main source files." type="button"><span class="agent-starter-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg></span><span class="agent-starter-title">Quick code audit</span><span class="agent-starter-desc">Look for dead code and obvious bugs</span></button>
            </div>
          </div>`;
      setHtml(agentChatFeedEl, emptyHtml);
    } else {
      const orderedMsgs = [];
      let deferredSummaries = [];
      for (const m of msgs) {
        if (m.role === 'user') {
          if (deferredSummaries.length) {
            orderedMsgs.push(...deferredSummaries);
            deferredSummaries = [];
          }
          orderedMsgs.push(m);
        } else if (m.role === 'plan_result') {
          deferredSummaries.push(m);
        } else {
          orderedMsgs.push(m);
        }
      }
      if (deferredSummaries.length) orderedMsgs.push(...deferredSummaries);

      let userOrdinalCounter = 0;
      let feedHtml = orderedMsgs.map((m) => {
        if (m.role === 'user') {
          const userOrdinal = userOrdinalCounter++;
          const msgId = typeof m.id === 'string' ? m.id : '';
          const editKey = msgId || `ord_${userOrdinal}`;
          const isEditing = Boolean(editingUserMsg && editingUserMsg.key === editKey);
          if (isEditing) {
            return `
              <div class="agent-user-turn is-editing" data-user-turn-key="${escapeHtml(editKey)}">
                <div class="agent-user-edit-box">
                  <textarea class="agent-user-edit-input" data-user-edit-input rows="1" aria-label="Edit prompt">${escapeHtml(editingUserMsg.draft)}</textarea>
                  <div class="agent-user-edit-foot">
                    <span class="agent-user-edit-hint">Ctrl+Enter to send · Esc to cancel</span>
                    <span class="agent-user-edit-btns">
                      <button class="agent-user-edit-cancel" type="button" data-user-edit-cancel>Cancel</button>
                      <button class="agent-user-edit-save" type="button" data-user-edit-save ${editingUserMsg.saving || st.busy ? 'disabled' : ''}>Save &amp; Send</button>
                    </span>
                  </div>
                </div>
              </div>`;
          }
          const atts = Array.isArray(m.attachments) ? m.attachments : [];
          const attHtml = atts.length > 0
            ? `<div class="agent-user-attachments">${atts.map((att) => {
                const name = String(att && att.filename || 'attachment');
                const relPath = String(att && att.relativePath || '');
                const isImg = /^image\//i.test(String(att && att.mimeType || '')) ||
                  Boolean(att && att.previewDataUrl) ||
                  /\.(?:png|jpe?g|gif|webp|bmp|svg)$/i.test(name);
                const cached = relPath ? returnedFilePreviewCache.get(relPath) : null;
                const src = (att && att.previewDataUrl) || (cached && cached.dataUrl) || '';
                if (isImg && src) {
                  return `<button class="agent-user-att-thumb-btn" type="button" data-file-preview="${escapeHtml(relPath)}" data-preview-src="${escapeHtml(src)}" data-file-is-image="1" title="${escapeHtml(name)} — Click to preview · Right-click for options"><img class="agent-user-att-thumb" src="${escapeHtml(src)}" alt="${escapeHtml(name)}" /></button>`;
                }
                if (relPath) {
                  return `<button class="agent-user-att-chip is-clickable" type="button" data-file-preview="${escapeHtml(relPath)}" data-preview-src="" data-file-is-image="${isImg ? '1' : '0'}" ${isImg ? `data-user-att-path="${escapeHtml(relPath)}" data-user-att-image="1"` : ''} title="${escapeHtml(relPath)} — Click to preview · Right-click for options">${escapeHtml(name)}</button>`;
                }
                return `<span class="agent-user-att-chip" title="${escapeHtml(relPath || name)}">${escapeHtml(name)}</span>`;
              }).join('')}</div>`
            : '';
          const copyBtn = `<button class="agent-msg-copy-btn" type="button" data-msg-copy="${escapeHtml(m.text || '')}" title="Copy prompt" aria-label="Copy prompt"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" stroke="currentColor" stroke-width="1.8"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" stroke="currentColor" stroke-width="1.8"/></svg></button>`;
          const editBtn = `<button class="agent-msg-edit-btn" type="button" data-user-edit-btn data-user-msg-id="${escapeHtml(msgId)}" data-user-ordinal="${userOrdinal}" data-user-msg-text="${escapeHtml(m.text || '')}" title="${st.busy ? 'Wait for the current response to finish' : 'Edit prompt'}" aria-label="Edit prompt" ${st.busy ? 'disabled' : ''}><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 20h9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></button>`;
          return `<div class="agent-user-turn">${attHtml}<div class="agent-msg user">${escapeHtml(m.text)}</div><div class="agent-user-actions">${copyBtn}${editBtn}</div></div>`;
        }
        if (m.role === 'plan_result') {
          const added = Math.max(0, Number(m.linesAdded) || 0);
          const removed = Math.max(0, Number(m.linesRemoved) || 0);
          const hasLineStats = added > 0 || removed > 0;
          const files = Array.isArray(m.files) ? m.files : [];
          const statsHtml = hasLineStats
            ? `<span class="agent-diff-stats mono-num"><span class="agent-diff-add-count">+${added}</span> <span class="agent-diff-del-count">-${removed}</span></span>`
            : '';
          const headingText = files.length > 0
            ? `${plural(files.length, 'file')} changed`
            : m.text;
          const actionHtml = `<span class="agent-summary-actions">${!m.undone && m.transactionId ? `<button class="agent-summary-action" data-agent-undo-tx="${escapeHtml(m.transactionId)}" type="button">Undo</button>` : '<span class="agent-summary-pill">Undone</span>'}${files.length > 0 && m.transactionId ? `<button class="agent-summary-review" data-agent-review-tx="${escapeHtml(m.transactionId)}" type="button"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M14 2v6h6M9 14h6M12 11v6M9 18h6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg><span>Review</span></button>` : ''}</span>`;
          if (files.length > 0) {
            const fileRowsHtml = files.map((f) => {
              const fa = Math.max(0, Number(f.linesAdded) || 0);
              const fr = Math.max(0, Number(f.linesRemoved) || 0);
              const fStats = (fa > 0 || fr > 0)
                ? `<span class="agent-diff-stats mono-num"><span class="agent-diff-add-count">+${fa}</span> <span class="agent-diff-del-count">-${fr}</span></span>`
                : `<span class="agent-summary-op">${escapeHtml(String(f.op || '').replace(/_/g, ' '))}</span>`;
              return `<button class="agent-summary-file-row" type="button" data-agent-review-tx="${escapeHtml(m.transactionId || '')}" data-agent-review-file="${escapeHtml(f.relativePath)}" title="Preview changes in ${escapeHtml(f.relativePath)}">${fileBadgeHtml(f.relativePath)}<span class="agent-summary-file-path">${escapeHtml(f.relativePath)}</span>${fStats}</button>`;
            }).join('');
            return `<details class="agent-msg plan_result agent-summary-card ${m.undone ? 'is-undone' : ''}"><summary class="agent-summary-bar"><span class="agent-summary-text" title="${escapeHtml(m.text)}">${escapeHtml(headingText)}</span>${statsHtml}<svg class="agent-summary-chevron" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m9 18 6-6-6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>${actionHtml}</summary><div class="agent-summary-files">${fileRowsHtml}</div></details>`;
          }
          return `<div class="agent-msg plan_result agent-summary-bar ${m.undone ? 'is-undone' : ''}"><span class="agent-summary-text">${escapeHtml(headingText)}</span>${statsHtml}${actionHtml}</div>`;
        }
        if (m.role === 'image_result') {
          const relPath = String(m.relativePath || '');
          const isImg = /^image\//i.test(String(m.mimeType || '')) ||
            Boolean(m.dataUrl) ||
            /\.(?:png|jpe?g|gif|webp|bmp|svg)$/i.test(relPath);
          const cached = relPath ? returnedFilePreviewCache.get(relPath) : null;
          const previewSrc = m.dataUrl || (cached && cached.dataUrl) || '';
          const sizeTxt = formatFileSizeShort(m.bytes);
          const headHtml = `<div class="agent-file-head">${relPath ? fileBadgeHtml(relPath) : ''}<span class="agent-file-label">${escapeHtml(m.text)}</span>${sizeTxt ? `<span class="agent-file-sub mono-num">${escapeHtml(sizeTxt)}</span>` : ''}</div>`;
          const bodyHtml = isImg && previewSrc
            ? `<img class="agent-img-preview" src="${escapeHtml(previewSrc)}" alt="${escapeHtml(relPath || 'Returned image')}" />`
            : (!isImg ? `<span class="agent-file-sub">Click to preview · Right-click for options</span>` : '');
          return `
            <div class="agent-msg image_result" role="button" tabindex="0" data-file-preview="${escapeHtml(relPath)}" data-preview-src="${escapeHtml(previewSrc)}" data-returned-path="${escapeHtml(relPath)}" data-returned-is-image="${isImg ? '1' : '0'}" data-file-is-image="${isImg ? '1' : '0'}" title="Click to preview in right sidebar · Right-click for options">
              ${headHtml}
              ${bodyHtml}
            </div>`;
        }
        if (m.role === 'command_result') {
          const ck = cmdCardKey(m);
          const cmdText = String(m.command || '').trim();
          const cmdLines = cmdText.split(/\r?\n/).filter((l) => l.trim());
          const firstLine = (cmdLines[0] || '').replace(/\s+/g, ' ').trim();
          const shortCmd = firstLine.length > 80 ? `${firstLine.slice(0, 79)}…` : firstLine;
          const moreTag = cmdLines.length > 1 ? `<span class="agent-cmd-more">+${cmdLines.length - 1} lines</span>` : '';
          const exitPill = `<span class="sso-pill ${m.exitCode === 0 ? 'provider-ok' : 'warn'}">${m.timedOut ? 'Took too long' : (m.exitCode === 0 ? 'Done' : `Failed (code ${m.exitCode})`)}</span>`;
          const showFull = cmdLines.length > 1 || firstLine.length > 80;
          return `
            <details class="agent-msg command_result agent-cmd-box" data-cmd-key="${escapeHtml(ck)}" ${agentOpenCmds.has(ck) ? 'open' : ''}>
              <summary class="agent-cmd-head">
                <svg class="agent-cmd-chevron" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"></path></svg>
                <span class="agent-cmd-prompt">${SHELL_PROMPT}</span>
                <span class="agent-cmd-text">${highlightShellCommand(shortCmd)}</span>
                ${moreTag}
                <button class="agent-cmd-copy-btn" type="button" data-cmd-copy="${escapeHtml(cmdText)}" title="Copy command" aria-label="Copy command">
                  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" stroke="currentColor" stroke-width="1.8"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" stroke="currentColor" stroke-width="1.8"/></svg>
                </button>
                ${exitPill}
              </summary>
              ${showFull ? `<pre class="agent-cmd-full">${highlightShellCommand(cmdText)}</pre>` : ''}
              ${m.output ? `<pre class="agent-diff-block agent-cmd-out">${highlightCommandOutput(m.output)}</pre>` : '<div class="agent-cmd-empty">No output</div>'}
            </details>`;
        }
        const cls = m.isError ? 'system error' : m.role;
        const metaParts = [];
        if (m.toolCallsMade) metaParts.push(plural(m.toolCallsMade, 'tool call'));
        if (m.usage && (m.usage.promptTokens || m.usage.completionTokens)) {
          metaParts.push(`${m.usage.promptTokens || 0} in / ${m.usage.completionTokens || 0} out tok`);
        }
        const isAssistantReply = m.role === 'assistant' && !m.isError;
        const footerHtml = (metaParts.length || isAssistantReply)
          ? `<div class="agent-msg-foot">${metaParts.length ? `<span class="agent-msg-meta">${escapeHtml(metaParts.join(' · '))}</span>` : ''}${isAssistantReply ? `<button class="agent-msg-copy-btn" type="button" data-msg-copy="${escapeHtml(m.text || '')}" title="Copy message" aria-label="Copy message"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" stroke="currentColor" stroke-width="1.8"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" stroke="currentColor" stroke-width="1.8"/></svg></button>` : ''}</div>`
          : '';
        return `
          <div class="agent-msg ${cls}">${isAssistantReply ? renderRichMessage(m.text, false) : escapeHtml(m.text)}${footerHtml}</div>`;
      }).join('');

      if (st.busy && agentStreamingText) {
        feedHtml += `<div class="agent-msg assistant">${renderRichMessage(agentStreamingText, true)}</div>`;
      }
      feedHtml += renderAgentConsoleHtml(st);
      const wasNearBottom = agentStickToBottom || (agentFeedScrollEl.scrollHeight - agentFeedScrollEl.scrollTop - agentFeedScrollEl.clientHeight) <= 80;
      const activeEditEl = agentChatFeedEl.querySelector('[data-user-edit-input]');
      const hadEditFocus = Boolean(activeEditEl && document.activeElement === activeEditEl);
      const savedSelStart = hadEditFocus ? activeEditEl.selectionStart : null;
      const savedSelEnd = hadEditFocus ? activeEditEl.selectionEnd : null;
      setHtml(agentChatFeedEl, feedHtml);
      hydrateReturnedImagePreviews();
      if (editingUserMsg) {
        const nextEditEl = agentChatFeedEl.querySelector('[data-user-edit-input]');
        if (nextEditEl) {
          nextEditEl.style.height = 'auto';
          nextEditEl.style.height = `${Math.min(220, Math.max(44, nextEditEl.scrollHeight))}px`;
          if (hadEditFocus) {
            nextEditEl.focus();
            if (savedSelStart != null && savedSelEnd != null) {
              try { nextEditEl.setSelectionRange(savedSelStart, savedSelEnd); } catch (_) {}
            }
          }
        }
      }
      if (wasNearBottom) {
        agentFeedScrollEl.scrollTop = agentFeedScrollEl.scrollHeight;
        agentStickToBottom = true;
      }
      if (agentScrollBottomBtn) {
        const distFromBottom = agentFeedScrollEl.scrollHeight - agentFeedScrollEl.scrollTop - agentFeedScrollEl.clientHeight;
        agentScrollBottomBtn.classList.toggle('hidden', distFromBottom <= 80);
      }
      const consoleBodyEl = agentChatFeedEl.querySelector('.agent-console-body');
      if (consoleBodyEl && wasNearBottom) consoleBodyEl.scrollTop = consoleBodyEl.scrollHeight;
    }

    // 6. Pending Plan Preview Card
    if (st.pendingPlan) {
      agentPlanCardEl.classList.remove('hidden');
      agentPlanSummaryEl.textContent = st.pendingPlan.summary || 'Proposed changes';
      const opCount = (st.pendingPlan.operations || []).length;
      const planAdded = Math.max(0, Number(st.pendingPlan.linesAdded) || 0);
      const planRemoved = Math.max(0, Number(st.pendingPlan.linesRemoved) || 0);
      const planDiffTxt = (planAdded > 0 || planRemoved > 0) ? ` · +${planAdded} -${planRemoved}` : '';
      agentPlanBadgeEl.textContent = `${plural(opCount, 'step')}${planDiffTxt}${st.pendingPlan.isDestructive ? ' · edits existing files' : ''}`;
      agentPlanBadgeEl.className = `sso-pill ${st.pendingPlan.isDestructive ? 'warn' : 'provider-ok'}`;
      setHtml(agentPlanOpsEl, (st.pendingPlan.operations || []).map((op) => {
        const oa = Math.max(0, Number(op.linesAdded) || 0);
        const or = Math.max(0, Number(op.linesRemoved) || 0);
        const oStats = (oa > 0 || or > 0)
          ? ` <span class="agent-diff-stats mono-num"><span class="agent-diff-add-count">+${oa}</span> <span class="agent-diff-del-count">-${or}</span></span>`
          : '';
        return `
        <div class="agent-plan-op ${op.destructive ? 'destructive' : ''}">
          <div class="agent-plan-op-label">${escapeHtml(op.label)}${oStats}</div>
          ${op.diffPreview ? `<pre class="agent-diff-block">${renderDiffHtml(op.diffPreview)}</pre>` : ''}
        </div>`;
      }).join(''));
    } else {
      agentPlanCardEl.classList.add('hidden');
    }

    // 6b. Pending Command Approval Card
    if (st.pendingCommand) {
      agentCmdCardEl.classList.remove('hidden');
      agentCmdReasonEl.textContent = `${st.pendingCommand.reason || 'Run command'} · In folder: ${st.pendingCommand.cwd || ''}`;
      setHtml(agentCmdCodeEl, highlightShellCommand(st.pendingCommand.command || ''));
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
    const queuedAttachments = Array.isArray(st.queuedAttachments) ? st.queuedAttachments : [];
    const hasConversation = Boolean(st.conversationId);
    agentComposerPermissionSelect.value = permissionMode;
    syncPermissionMenuUi(permissionMode, {
      wrapEl: agentComposerPermWrapEl,
      iconEl: agentComposerPermIconEl,
      triggerEl: agentComposerPermTriggerEl,
      menuEl: agentComposerPermMenuEl,
      attrName: 'composer-perm'
    });
    if (!editingUserMsg) syncAgentDraft(st);
    agentPromptInputEl.disabled = !hasDir || !hasConversation; // stays enabled while busy so follow-ups can be queued
    agentPromptInputEl.placeholder = !hasDir
      ? 'Choose a folder on the left to start...'
      : (!hasConversation
        ? 'Click "New chat" on the left to start...'
        : (st.busy ? 'Queue a follow-up message...' : `Ask anything about ${st.workspaceName || 'this project'}...`));
    const canAttachFiles = hasDir && hasConversation && !st.busy && st.transport !== 'api';
    if (agentCtxFilesBtn) {
      agentCtxFilesBtn.disabled = !canAttachFiles;
      agentCtxFilesBtn.title = st.transport === 'api'
        ? 'File uploads are available in Web AI mode'
        : 'Attach files or paste images';
    }
    agentAttachBtn.title = 'Add context';
    agentAttachmentListEl.classList.toggle('hidden', queuedAttachments.length === 0);
    setHtml(agentAttachmentListEl, queuedAttachments.map((item) => {
      const sizeLabel = formatBytesShort(item.bytes);
      const label = `${item.filename} (${sizeLabel})`;
      if (item.previewDataUrl) {
        return `
          <div class="agent-attachment-thumb" title="${escapeHtml(label)}">
            <button class="agent-attachment-preview" type="button" data-agent-preview-attachment="${escapeHtml(item.id)}" aria-label="Preview ${escapeHtml(label)}">
              <img src="${escapeHtml(item.previewDataUrl)}" alt="${escapeHtml(item.filename)}" />
            </button>
            <button class="agent-attachment-thumb-remove" type="button" data-agent-remove-attachment="${escapeHtml(item.id)}" aria-label="Remove ${escapeHtml(item.filename)}" title="Remove"${st.busy ? ' disabled' : ''}>
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>
            </button>
          </div>`;
      }
      return `
        <div class="agent-attachment-pill" title="${escapeHtml(label)}">
          <button class="agent-attachment-pill-open" type="button" data-agent-preview-attachment="${escapeHtml(item.id)}" aria-label="Preview ${escapeHtml(label)}">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 3.75h8l4 4v12.5H6z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M14 4v4h4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
            <span class="agent-attachment-name">${escapeHtml(item.filename)}</span>
          </button>
          <button class="agent-attachment-remove" type="button" data-agent-remove-attachment="${escapeHtml(item.id)}" aria-label="Remove ${escapeHtml(item.filename)}" title="Remove"${st.busy ? ' disabled' : ''}>
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></svg>
          </button>
        </div>`;
    }).join(''));
    agentSendBtn.title = st.busy ? 'Queue message' : 'Send message';
    agentSendBtn.setAttribute('aria-label', st.busy ? 'Queue message' : 'Send message');
    agentStopBtn.classList.toggle('hidden', !st.busy);
    const queuedMessages = Array.isArray(st.queuedMessages) ? st.queuedMessages : [];
    if (agentQueueCardEl) {
      agentQueueCardEl.classList.toggle('hidden', queuedMessages.length === 0);
    }
    if (agentQueueCountEl) {
      agentQueueCountEl.textContent = String(queuedMessages.length);
    }
    setHtml(agentQueueListEl, queuedMessages.map((item) => `
      <div class="agent-queue-row" title="${escapeHtml(item.text)}">
        <span class="agent-queue-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none"><path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </span>
        <span class="agent-queue-text">${escapeHtml(String(item.text || ''))}</span>
        <div class="agent-queue-actions">
          <button class="agent-queue-icon-btn" type="button" data-agent-edit-queued="${escapeHtml(item.id)}" aria-label="Edit queued message" title="Edit in composer">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/><path d="m15 5 4 4" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/></svg>
          </button>
          <button class="agent-queue-icon-btn" type="button" data-agent-remove-queued="${escapeHtml(item.id)}" aria-label="Delete queued message" title="Delete from queue">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
        </div>
      </div>
    `).join(''));
    if (agentComposerTrayEl) {
      agentComposerTrayEl.classList.toggle('hidden', queuedAttachments.length === 0);
    }
    if (agentComposerBusyDotEl) {
      agentComposerBusyDotEl.classList.toggle('hidden', !st.busy);
    }
    agentComposerHintEl.textContent = !hasDir
      ? 'Choose a folder first'
      : (!hasConversation
        ? 'Click New chat first'
        : (st.busy ? (st.activity || 'Working...') : 'Enter to send'));
    syncComposerSendState();
  }

  function syncComposerSendState() {
    const hasDir = Boolean(agentState && agentState.workspaceDir);
    const hasConversation = Boolean(agentState && agentState.conversationId);
    const hasAttachments = Boolean(agentState && Array.isArray(agentState.queuedAttachments) && agentState.queuedAttachments.length > 0);
    const hasText = Boolean(agentPromptInputEl && agentPromptInputEl.value.trim().length > 0);
    const ready = hasDir && hasConversation && (hasText || hasAttachments);
    agentSendBtn.disabled = !ready;
    agentSendBtn.classList.toggle('is-ready', ready);
  }

  function formatRelativeAge(timestamp, now = Date.now()) {
    const ts = Number(timestamp);
    if (!Number.isFinite(ts) || ts <= 0) return '';
    const diffSec = Math.max(0, Math.floor((now - ts) / 1000));
    if (diffSec < 60) return 'now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 30) return `${diffDay}d`;
    const diffMo = Math.floor(diffDay / 30);
    if (diffMo < 12) return `${diffMo}mo`;
    return `${Math.floor(diffDay / 365)}y`;
  }

  function closeAgentRowMenus(exceptEl = null) {
    if (!sidebarPaneAgent) return;
    sidebarPaneAgent.querySelectorAll('details.agent-conversation-menu[open]').forEach((menu) => {
      if (menu !== exceptEl) menu.open = false;
    });
  }

  function renderAgentConversationRowHtml(c, p, st, { showProjectInTitle = false } = {}) {
    const isActive = Boolean(p.active && c.id === st.conversationId);
    // Saved chats still carry the old default title; show it as the button says
    const title = c.title && c.title !== 'New conversation' ? c.title : 'New chat';
    const isPinned = Boolean(c.pinned);
    const count = Number(c.messageCount) || 0;
    const age = formatRelativeAge(c.updatedAt);
    const tooltip = [
      title,
      showProjectInTitle ? p.name : '',
      count ? plural(count, 'message') : 'No messages yet'
    ].filter(Boolean).join(' · ');
    const badgeHtml = isActive
      ? ''
      : (age ? `<span class="agent-conv-age mono-num">${escapeHtml(age)}</span>` : '');
    return `
      <div class="agent-project-conversation ${isActive ? 'active' : ''}">
        <button class="agent-conversation-row ${isActive ? 'active' : ''}" data-agent-open-conversation="${escapeHtml(c.id)}" data-agent-conversation-dir="${escapeHtml(p.dir)}" type="button" title="${escapeHtml(tooltip)}" aria-current="${isActive ? 'page' : 'false'}" ${st.busy || !p.exists ? 'disabled' : ''}>
          <span class="agent-conversation-title">${escapeHtml(title)}</span>
          ${badgeHtml}
        </button>
        <div class="agent-row-actions">
          <details class="agent-conversation-menu">
            <summary class="agent-row-icon-btn" title="Chat options" aria-label="Chat options">${ICONS.dotsVertical}</summary>
            <div class="agent-conversation-menu-items">
              <button type="button" data-agent-pin-conversation="${escapeHtml(c.id)}" data-agent-conversation-dir="${escapeHtml(p.dir)}" data-agent-pin-next="${isPinned ? '0' : '1'}">${isPinned ? 'Unpin' : 'Pin'}</button>
              <button type="button" data-agent-rename-conversation="${escapeHtml(c.id)}" data-agent-conversation-dir="${escapeHtml(p.dir)}" data-agent-conversation-title="${escapeHtml(title)}" ${st.busy ? 'disabled' : ''}>Rename</button>
              <button class="danger" type="button" data-agent-delete-conversation="${escapeHtml(c.id)}" data-agent-conversation-dir="${escapeHtml(p.dir)}" data-agent-conversation-title="${escapeHtml(title)}" ${st.busy ? 'disabled' : ''}>Delete</button>
            </div>
          </details>
        </div>
      </div>`;
  }

  function getCollapsedProjects() {
    try { return new Set(JSON.parse(localStorage.getItem('knitz.collapsedProjects') || '[]')); } catch (_) { return new Set(); }
  }

  function saveCollapsedProjects(set) {
    try { localStorage.setItem('knitz.collapsedProjects', JSON.stringify([...set])); } catch (_) {}
  }

  let agentFolderDialogOpen = false;
  function renderAgentSidebarProjects(st) {
    // The engine card is an empty bar in plain direct mode, so hide it unless it has controls
    const treeEl = $('agent-projects-tree');
    const pinnedSectionEl = $('agent-pinned-section');
    const pinnedListEl = $('agent-pinned-list');
    const pinnedSortBtn = $('btn-agent-pinned-sort');
    if (!treeEl) return;

    const projects = Array.isArray(st.projects) ? st.projects : [];
    const query = agentSidebarSearch.trim().toLowerCase();

    if (pinnedSortBtn) {
      pinnedSortBtn.title = agentPinnedSort === 'alpha' ? 'Sort pinned: A–Z (click for Recent)' : 'Sort pinned: Recent (click for A–Z)';
    }

    // Pinned section across all projects
    if (pinnedSectionEl && pinnedListEl) {
      const pinnedItems = [];
      for (const p of projects) {
        for (const c of (p.conversations || [])) {
          if (!c.pinned) continue;
          if (query) {
            const hay = `${c.title || ''} ${p.name || ''}`.toLowerCase();
            if (!hay.includes(query)) continue;
          }
          pinnedItems.push({ c, p });
        }
      }
      if (agentPinnedSort === 'alpha') {
        pinnedItems.sort((a, b) => String(a.c.title || '').localeCompare(String(b.c.title || '')));
      } else {
        pinnedItems.sort((a, b) => (Number(b.c.updatedAt) || 0) - (Number(a.c.updatedAt) || 0));
      }
      pinnedSectionEl.classList.toggle('hidden', pinnedItems.length === 0);
      setHtml(
        pinnedListEl,
        pinnedItems.map(({ c, p }) => renderAgentConversationRowHtml(c, p, st, { showProjectInTitle: true })).join('')
      );
    }

    if (projects.length === 0) {
      setHtml(treeEl, '<div class="agent-conversations-empty">No folders yet.<button class="banner-btn primary small agent-empty-pick" data-agent-action="pick-dir" type="button">Choose a folder</button></div>');
      return;
    }

    const collapsed = getCollapsedProjects();
    const filteredProjects = query
      ? projects.map((p) => {
        const nameMatch = String(p.name || '').toLowerCase().includes(query);
        const matchingConvs = (p.conversations || []).filter((c) => String(c.title || '').toLowerCase().includes(query));
        if (!nameMatch && matchingConvs.length === 0) return null;
        return { ...p, _visibleConvs: nameMatch ? (p.conversations || []) : matchingConvs, _forceOpen: true };
      }).filter(Boolean)
      : projects.map((p) => ({ ...p, _visibleConvs: p.conversations || [], _forceOpen: false }));

    if (filteredProjects.length === 0) {
      setHtml(treeEl, '<div class="agent-conversations-empty">No matching projects or conversations.</div>');
      return;
    }

    setHtml(treeEl, filteredProjects.map((p) => {
      const isOpen = p._forceOpen || !collapsed.has(p.dir);
      const visibleConvs = p._visibleConvs;
      const rows = visibleConvs.length === 0
        ? '<div class="agent-conversations-empty agent-conversations-empty-indent">No conversations yet.</div>'
        : visibleConvs.map((c) => renderAgentConversationRowHtml(c, p, st)).join('');
      return `
        <div class="agent-project ${isOpen ? 'open' : ''} ${p.active ? 'active' : ''}">
          <div class="agent-project-head">
            <button class="agent-project-toggle" data-agent-toggle-project="${escapeHtml(p.dir)}" type="button" aria-expanded="${isOpen}" title="${escapeHtml(p.dir)}">
              <span class="agent-project-icon" aria-hidden="true">${isOpen ? ICONS.folderOpen : ICONS.folder}</span>
              <span class="agent-project-name">${escapeHtml(p.name)}</span>
              ${p.exists ? '' : '<span class="status-tag signedout">Missing</span>'}
            </button>
            <div class="agent-row-actions">
              <details class="agent-conversation-menu">
                <summary class="agent-row-icon-btn" title="Folder options" aria-label="Folder options">${ICONS.dotsVertical}</summary>
                <div class="agent-conversation-menu-items">
                  <button type="button" data-agent-project-new="${escapeHtml(p.dir)}" ${st.busy || !p.exists ? 'disabled' : ''}>New chat</button>
                  ${p.active && p.exists ? '<button type="button" data-agent-action="open-explorer">Open folder</button>' : ''}
                  ${p.active ? '<button type="button" data-agent-action="refresh">Look for new files</button><button type="button" data-agent-action="close-dir">Close folder</button>' : ''}
                  <button class="danger" type="button" data-agent-remove-dir="${escapeHtml(p.dir)}">Remove from list</button>
                </div>
              </details>
              <button class="agent-row-icon-btn" data-agent-project-new="${escapeHtml(p.dir)}" type="button" title="New chat in ${escapeHtml(p.name)}" aria-label="New chat in ${escapeHtml(p.name)}" ${st.busy || !p.exists ? 'disabled' : ''}>${ICONS.plus}</button>
            </div>
          </div>
          <div class="agent-project-body">${rows}</div>
        </div>`;
    }).join(''));
  }

  // Consistent in-app prompt modal (replaces window.prompt and legacy dialog)
  function promptDialog(title, initialValue = '', options = {}) {
    return promptModal({
      title,
      initialValue,
      label: options.label || 'Name',
      subtitle: options.subtitle || '',
      placeholder: options.placeholder || '',
      confirmLabel: options.confirmLabel || 'Save'
    });
  }

  async function handleProjectTreeClick(e) {
    const toggleEl = e.target.closest('[data-agent-toggle-project]');
    if (toggleEl) {
      const dir = toggleEl.dataset.agentToggleProject;
      const collapsed = getCollapsedProjects();
      if (collapsed.has(dir)) collapsed.delete(dir); else collapsed.add(dir);
      saveCollapsedProjects(collapsed);
      if (agentState) renderAgentSidebarProjects(agentState);
      return true;
    }

    const pinEl = e.target.closest('[data-agent-pin-conversation]');
    if (pinEl) {
      e.preventDefault();
      e.stopPropagation();
      closeAgentRowMenus();
      const nextPinned = pinEl.dataset.agentPinNext === '1';
      const res = await window.knitz.agentPinConversation(
        pinEl.dataset.agentPinConversation,
        pinEl.dataset.agentConversationDir,
        nextPinned
      );
      if (res && res.state) agentState = res.state;
      renderAgentUi();
      showToast(
        res && res.ok ? (nextPinned ? 'Conversation pinned' : 'Conversation unpinned') : ((res && res.error) || 'Could not update pin state.'),
        res && res.ok ? 'success' : 'warning'
      );
      return true;
    }

    const renameEl = e.target.closest('[data-agent-rename-conversation]');
    if (renameEl) {
      e.preventDefault();
      e.stopPropagation();
      closeAgentRowMenus();
      if (renameEl.disabled) return true;
      const currentTitle = renameEl.dataset.agentConversationTitle || '';
      const title = await promptDialog('Rename conversation', currentTitle);
      if (title === null) return true;
      const res = await window.knitz.agentRenameConversation(
        renameEl.dataset.agentRenameConversation,
        renameEl.dataset.agentConversationDir,
        title
      );
      if (res && res.state) agentState = res.state;
      renderAgentUi();
      if (!(res && res.ok)) showToast((res && res.error) || 'Could not rename conversation.', 'warning');
      return true;
    }

    const deleteEl = e.target.closest('[data-agent-delete-conversation]');
    if (deleteEl) {
      e.preventDefault();
      e.stopPropagation();
      closeAgentRowMenus();
      if (deleteEl.disabled) return true;
      const title = deleteEl.dataset.agentConversationTitle || 'this conversation';
      const ok = await confirmModal({
        title: 'Delete conversation?',
        subtitle: title,
        message: `Delete "${title}"? Its messages will be permanently removed. This cannot be undone.`,
        confirmLabel: 'Delete',
        danger: true
      });
      if (!ok) return true;
      const res = await window.knitz.agentDeleteConversation(
        deleteEl.dataset.agentDeleteConversation,
        deleteEl.dataset.agentConversationDir
      );
      if (res && res.state) agentState = res.state;
      agentStreamingText = '';
      renderAgentUi();
      if (!(res && res.ok)) showToast((res && res.error) || 'Could not delete conversation.', 'warning');
      return true;
    }

    const newEl = e.target.closest('[data-agent-project-new]');
    const openEl = newEl ? null : e.target.closest('[data-agent-open-conversation]');
    if (!newEl && !openEl) return false;
    closeAgentRowMenus();
    if ((newEl || openEl).disabled) return true;
    const dir = newEl ? newEl.dataset.agentProjectNew : openEl.dataset.agentConversationDir;
    if (newEl) {
      const collapsed = getCollapsedProjects();
      collapsed.delete(dir);
      saveCollapsedProjects(collapsed);
    }
    try {
      const res = newEl
        ? await window.knitz.agentNewConversation(dir)
        : await window.knitz.agentSelectConversation(openEl.dataset.agentOpenConversation, dir);
      if (res && res.state) agentState = res.state;
      agentStreamingText = '';
      renderAgentUi();
      if (!res || !res.ok) {
        showToast((res && res.error) || 'Could not open that project conversation.', 'warning');
      } else if (res.warning) {
        showToast(res.warning, 'warning');
      } else if (newEl) {
        agentPromptInputEl.focus();
      }
    } catch (err) {
      showToast(`Could not switch conversation: ${err instanceof Error ? err.message : String(err)}`, 'warning');
    }
    return true;
  }

  async function pickAgentDirectory() {
    if (agentFolderDialogOpen) return;
    agentFolderDialogOpen = true;
    const importButton = $('btn-agent-pick-dir');
    if (importButton) importButton.disabled = true;
    try {
      const res = await window.knitz.agentPickDirectory();
      if (!res || res.canceled) return;
      if (res.ok && res.state) {
        agentState = res.state;
        agentStreamingText = '';
        renderAgentUi();
        if (res.warning) showToast(res.warning, 'warning');
      } else {
        showToast((res && res.error) || 'Could not open that folder.', 'warning');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      showToast(`Could not open that folder: ${message}`, 'warning');
    } finally {
      agentFolderDialogOpen = false;
      if (importButton) importButton.disabled = false;
    }
  }

  function readBlobAsDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error || new Error('Could not read the pasted image.'));
      reader.readAsDataURL(blob);
    });
  }

  function createPastedImagePreview(dataUrl) {
    return new Promise((resolve) => {
      const image = new Image();
      image.onload = () => {
        try {
          const maxBytes = 512 * 1024;
          let scale = Math.min(1, 960 / image.naturalWidth, 720 / image.naturalHeight);
          const canvas = document.createElement('canvas');
          const context = canvas.getContext('2d');
          if (!context || !image.naturalWidth || !image.naturalHeight) {
            resolve(null);
            return;
          }
          for (let attempt = 0; attempt < 4; attempt++) {
            canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
            canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
            context.clearRect(0, 0, canvas.width, canvas.height);
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            const pngUrl = canvas.toDataURL('image/png');
            if (pngUrl.length <= maxBytes) {
              resolve(pngUrl);
              return;
            }
            const jpegUrl = canvas.toDataURL('image/jpeg', attempt === 0 ? 0.84 : 0.72);
            if (jpegUrl.length <= maxBytes) {
              resolve(jpegUrl);
              return;
            }
            scale *= 0.72;
          }
          resolve(null);
        } catch (err) {
          console.warn(`[Agent] Could not create a pasted image preview: ${err.message}`);
          resolve(null);
        }
      };
      image.onerror = () => resolve(null);
      image.src = dataUrl;
    });
  }

  function resizeComposerInput() {
    if (!agentPromptInputEl) return;
    agentPromptInputEl.style.height = 'auto';
    const next = Math.min(160, Math.max(44, agentPromptInputEl.scrollHeight));
    agentPromptInputEl.style.height = `${next}px`;
  }

  async function sendAgentPrompt(overrideText = null) {
    const queuedAttachments = (agentState && Array.isArray(agentState.queuedAttachments))
      ? agentState.queuedAttachments
      : [];
    const draft = (overrideText != null ? overrideText : agentPromptInputEl.value).trim();
    const text = draft || (queuedAttachments.length > 0
      ? `Please review the attached file${queuedAttachments.length === 1 ? '' : 's'}: ${queuedAttachments.map((item) => item.filename).join(', ')}.`
      : '');
    if (!text) return;
    if (overrideText == null) {
      agentPromptInputEl.value = '';
      resizeComposerInput();
      syncComposerSendState();
    }
    agentStickToBottom = true;
    agentStreamingText = '';
    const res = await window.knitz.agentSendPrompt(text);
    if (res && res.state) agentState = res.state;
    agentStreamingText = '';
    renderAgentUi();
    if (res && res.queued) showToast('Queued - it will send when the agent finishes.', 'info');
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
      const res = await window.knitz.agentListModels({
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

  $('btn-test-agent-api').addEventListener('click', async () => {
    const btn = $('btn-test-agent-api');
    btn.disabled = true;
    btn.textContent = 'Testing...';
    try {
      const res = await window.knitz.agentListModels({
        baseUrl: $('agent-api-baseurl').value.trim(),
        apiKey: $('agent-api-key').value.trim()
      });
      if (res && res.ok) {
        showToast('Connection successful!', 'success');
      } else {
        showToast((res && res.error) || 'Connection failed', 'warning');
      }
    } finally {
      btn.disabled = false;
      btn.textContent = 'Test connection';
    }
  });

  $('agent-api-model-select').addEventListener('change', () => {
    $('agent-api-model').value = $('agent-api-model-select').value;
  });

  $('btn-agent-clear-key').addEventListener('click', async () => {
    const ok = await confirmModal({
      title: 'Clear saved API key?',
      message: 'Remove your saved API key from this device? You can paste a new key anytime.',
      confirmLabel: 'Clear key',
      danger: true
    });
    if (!ok) return;
    agentState = await window.knitz.agentUpdateConfig({ api: { clearApiKey: true } });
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
    agentState = await window.knitz.agentUpdateConfig(patch);
    agentSplitWebView = false;
    closeModal();
    renderAgentUi();
    requestAnimationFrame(syncStageBounds);
    showToast('Agent API settings saved', 'success');
  });

  $('btn-agent-pick-dir').addEventListener('click', pickAgentDirectory);
  $('btn-agent-configure-api').addEventListener('click', openAgentApiModal);

  // The Settings modal can be opened without ever visiting the Agent tab, so make sure the
  // agent state (with the presets and the saved API config) is loaded before opening the API modal
  $('btn-settings-configure-api').addEventListener('click', async () => {
    if (window.knitz.agentGetState && !agentState) {
      agentState = await window.knitz.agentGetState();
    }
    openAgentApiModal();
  });
  btnAgentUseWebAi.addEventListener('click', async () => {
    agentState = await window.knitz.agentUpdateConfig({ transport: 'webview' });
    agentSplitWebView = true;
    renderAgentUi();
    requestAnimationFrame(syncStageBounds);
  });

  $('btn-agent-new-conversation').addEventListener('click', async () => {
    closeAgentRowMenus();
    const projects = agentState && Array.isArray(agentState.projects) ? agentState.projects : [];
    const target = projects.find((p) => p.active && p.exists) || projects.find((p) => p.exists) || null;
    if (!target) {
      await pickAgentDirectory();
      return;
    }
    if (agentState && agentState.busy) {
      showToast('Wait for the current conversation to finish first.', 'info');
      return;
    }
    const collapsed = getCollapsedProjects();
    collapsed.delete(target.dir);
    saveCollapsedProjects(collapsed);
    try {
      const res = await window.knitz.agentNewConversation(target.dir);
      if (res && res.state) agentState = res.state;
      agentStreamingText = '';
      renderAgentUi();
      if (!res || !res.ok) {
        showToast((res && res.error) || 'Could not start a new conversation.', 'warning');
      } else {
        if (res.warning) showToast(res.warning, 'warning');
        agentPromptInputEl.focus();
      }
    } catch (err) {
      showToast(`Could not start conversation: ${err instanceof Error ? err.message : String(err)}`, 'warning');
    }
  });

  const agentSearchToggleBtn = $('btn-agent-search-toggle');
  const agentSearchWrapEl = $('agent-sidebar-search-wrap');
  const agentSearchInputEl = $('agent-sidebar-search');
  if (agentSearchToggleBtn && agentSearchWrapEl && agentSearchInputEl) {
    agentSearchToggleBtn.addEventListener('click', () => {
      const opening = agentSearchWrapEl.classList.contains('hidden');
      agentSearchWrapEl.classList.toggle('hidden', !opening);
      agentSearchToggleBtn.setAttribute('aria-expanded', String(opening));
      agentSearchToggleBtn.classList.toggle('active', opening);
      if (opening) {
        agentSearchInputEl.focus();
      } else if (agentSidebarSearch) {
        agentSidebarSearch = '';
        agentSearchInputEl.value = '';
        if (agentState) renderAgentSidebarProjects(agentState);
      }
    });
    agentSearchInputEl.addEventListener('input', () => {
      agentSidebarSearch = agentSearchInputEl.value;
      if (agentState) renderAgentSidebarProjects(agentState);
    });
    agentSearchInputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        agentSidebarSearch = '';
        agentSearchInputEl.value = '';
        agentSearchWrapEl.classList.add('hidden');
        agentSearchToggleBtn.setAttribute('aria-expanded', 'false');
        agentSearchToggleBtn.classList.remove('active');
        if (agentState) renderAgentSidebarProjects(agentState);
        agentSearchToggleBtn.focus();
      }
    });
  }

  $('btn-agent-pinned-sort').addEventListener('click', () => {
    agentPinnedSort = agentPinnedSort === 'recent' ? 'alpha' : 'recent';
    try { localStorage.setItem('knitz.agentPinnedSort', agentPinnedSort); } catch (_) {}
    if (agentState) renderAgentSidebarProjects(agentState);
  });

  $('btn-agent-open-settings').addEventListener('click', () => {
    $('btn-open-settings').click();
  });

  sidebarPaneAgent.addEventListener('toggle', (e) => {
    const target = e.target;
    if (target && target.matches && target.matches('details.agent-conversation-menu') && target.open) {
      closeAgentRowMenus(target);
    }
  }, true);

  document.addEventListener('click', (e) => {
    if (!e.target.closest('details.agent-conversation-menu')) closeAgentRowMenus();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAgentRowMenus();
  });
  if (agentContextMenuEl) {
    agentContextMenuEl.addEventListener('toggle', () => {
      if (agentContextMenuEl.open && agentComposerPermMenuEl) agentComposerPermMenuEl.open = false;
    });
    agentContextMenuEl.addEventListener('click', async (event) => {
      const actionBtn = event.target.closest('[data-context-action]');
      if (!actionBtn || actionBtn.disabled) return;
      const action = actionBtn.dataset.contextAction;
      agentContextMenuEl.open = false;
      if (action === 'files') {
        const res = await window.knitz.agentPickAttachments();
        if (res && res.state) agentState = res.state;
        renderAgentUi();
        if (res && !res.canceled && !res.ok && res.error) showToast(res.error, 'warning');
      } else if (action === 'folder') {
        await pickAgentDirectory();
      }
    });
    document.addEventListener('click', (e) => {
      if (agentContextMenuEl.open && !e.target.closest('#agent-context-menu')) {
        agentContextMenuEl.open = false;
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && agentContextMenuEl.open) {
        agentContextMenuEl.open = false;
      }
    });
  }
  function getAttachmentExtension(filename = '') {
    const base = String(filename || '').split(/[\\/]/).pop() || '';
    const dot = base.lastIndexOf('.');
    return dot > 0 ? base.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6) : '';
  }

  function decodeBase64ToUtf8(b64) {
    try {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    } catch (_) {
      return '';
    }
  }

  function isTextLikeAttachment(filename, mimeType) {
    const mime = String(mimeType || '').toLowerCase();
    const ext = getAttachmentExtension(filename);
    if (mime.startsWith('text/')) return true;
    if (/json|xml|javascript|typescript|yaml|x-sh|x-python|csv|tsv|sql|markdown/i.test(mime)) return true;
    return [
      'txt', 'md', 'markdown', 'json', 'csv', 'tsv', 'xml', 'html', 'htm', 'css', 'scss',
      'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'rb', 'go', 'rs', 'java', 'c', 'h',
      'cpp', 'hpp', 'cs', 'php', 'sh', 'bash', 'zsh', 'ps1', 'yaml', 'yml', 'toml',
      'ini', 'cfg', 'conf', 'env', 'sql', 'log', 'svg', 'graphql', 'dockerfile', 'makefile'
    ].includes(ext);
  }

  function parseDelimitedPreviewRows(text, delimiter = ',') {
    const rows = [];
    const lines = String(text || '').replace(/\r\n/g, '\n').split('\n').filter((l) => l.length > 0).slice(0, 100);
    for (const line of lines) {
      const cells = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === delimiter && !inQuotes) {
          cells.push(cur);
          cur = '';
        } else {
          cur += ch;
        }
      }
      cells.push(cur);
      rows.push(cells);
    }
    return rows;
  }

  function openUniversalAttachmentPreview(att, { onRemove = null, disableRemove = false } = {}) {
    if (!att) return;
    resetAttachmentPreviewMedia();
    const filename = String(att.filename || 'Attachment');
    const mimeType = String(att.mimeType || 'application/octet-stream').toLowerCase();
    const ext = getAttachmentExtension(filename);
    const bytes = Number(att.byteLength || att.bytes || 0);
    const metaParts = [filename];
    if (bytes > 0) metaParts.push(formatBytesShort(bytes));
    if (mimeType && mimeType !== 'application/octet-stream') metaParts.push(mimeType);

    $('agent-attachment-preview-title').textContent = filename;
    agentAttachmentPreviewDetailsEl.textContent = metaParts.join(' · ');

    const hideAll = () => {
      agentAttachmentPreviewImageEl.classList.add('hidden');
      agentAttachmentPreviewTextEl.classList.add('hidden');
      agentAttachmentPreviewTableWrapEl.classList.add('hidden');
      agentAttachmentPreviewPdfEl.classList.add('hidden');
      agentAttachmentPreviewAudioEl.classList.add('hidden');
      agentAttachmentPreviewVideoEl.classList.add('hidden');
      agentAttachmentPreviewFileEl.classList.add('hidden');
      attachmentPreviewCopyBtn.classList.add('hidden');
    };
    hideAll();

    const dataUrl = att.previewDataUrl
      || (att.dataB64 ? `data:${mimeType || 'application/octet-stream'};base64,${att.dataB64}` : '');
    const isImage = mimeType.startsWith('image/') && Boolean(dataUrl);
    const isPdf = (mimeType === 'application/pdf' || ext === 'pdf') && Boolean(att.dataB64);
    const isAudio = mimeType.startsWith('audio/') && Boolean(att.dataB64);
    const isVideo = mimeType.startsWith('video/') && Boolean(att.dataB64);
    const textContent = typeof att.previewText === 'string' && att.previewText.length > 0
      ? att.previewText
      : (!isImage && !isPdf && !isAudio && !isVideo && att.dataB64 && isTextLikeAttachment(filename, mimeType)
        ? decodeBase64ToUtf8(att.dataB64)
        : '');

    if (isImage) {
      agentAttachmentPreviewImageEl.classList.remove('hidden');
      agentAttachmentPreviewImageEl.src = dataUrl;
      agentAttachmentPreviewImageEl.onload = () => {
        if (agentAttachmentPreviewImageEl.naturalWidth > 0) {
          const dims = `${agentAttachmentPreviewImageEl.naturalWidth}×${agentAttachmentPreviewImageEl.naturalHeight}`;
          agentAttachmentPreviewDetailsEl.textContent = [...metaParts, dims].join(' · ');
        }
      };
    } else if (textContent && (ext === 'csv' || ext === 'tsv' || mimeType === 'text/csv' || mimeType === 'text/tab-separated-values')) {
      const delim = (ext === 'tsv' || mimeType === 'text/tab-separated-values') ? '\t' : ',';
      const rows = parseDelimitedPreviewRows(textContent, delim);
      if (rows.length > 0) {
        const header = rows[0];
        const bodyRows = rows.slice(1);
        const tableHtml = `
          <table class="attachment-preview-table">
            <thead><tr>${header.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>
            <tbody>${bodyRows.map((r) => `<tr>${header.map((_, ci) => `<td>${escapeHtml(r[ci] || '')}</td>`).join('')}</tr>`).join('')}</tbody>
          </table>`;
        setHtml(agentAttachmentPreviewTableWrapEl, tableHtml);
        agentAttachmentPreviewTableWrapEl.classList.remove('hidden');
      } else {
        agentAttachmentPreviewTextEl.textContent = textContent;
        agentAttachmentPreviewTextEl.classList.remove('hidden');
      }
      activeAttachmentPreviewCopyText = textContent;
      attachmentPreviewCopyBtn.classList.remove('hidden');
    } else if (textContent) {
      let display = textContent;
      if (ext === 'json' || mimeType === 'application/json') {
        try {
          display = JSON.stringify(JSON.parse(textContent), null, 2);
        } catch (_) {}
      }
      const clipped = display.length > 80_000 ? `${display.slice(0, 80_000)}\n\n… (preview truncated at 80 KB)` : display;
      const lineCount = display.split(/\r?\n/).length;
      agentAttachmentPreviewDetailsEl.textContent = [...metaParts, `${lineCount} line${lineCount === 1 ? '' : 's'}`].join(' · ');
      agentAttachmentPreviewTextEl.textContent = clipped;
      agentAttachmentPreviewTextEl.classList.remove('hidden');
      activeAttachmentPreviewCopyText = display;
      attachmentPreviewCopyBtn.classList.remove('hidden');
    } else if (isPdf) {
      agentAttachmentPreviewPdfEl.src = dataUrl;
      agentAttachmentPreviewPdfEl.classList.remove('hidden');
    } else if (isAudio) {
      agentAttachmentPreviewAudioEl.src = dataUrl;
      agentAttachmentPreviewAudioEl.classList.remove('hidden');
    } else if (isVideo) {
      agentAttachmentPreviewVideoEl.src = dataUrl;
      agentAttachmentPreviewVideoEl.classList.remove('hidden');
    } else {
      const badge = (ext || 'FILE').toUpperCase();
      setHtml(agentAttachmentPreviewFileEl, `
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 3.75h8l4 4v12.5H6z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M14 4v4h4M9 13h6M9 16h6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
        <span class="att-ext-badge">${escapeHtml(badge)}</span>
        <div class="attachment-preview-file-name">${escapeHtml(filename)}</div>
        <div class="attachment-preview-file-meta">${escapeHtml(bytes > 0 ? `${formatBytesShort(bytes)} · ${mimeType}` : mimeType)}</div>
        <div class="attachment-preview-file-meta">Binary document attached and ready to send.</div>
      `);
      agentAttachmentPreviewFileEl.classList.remove('hidden');
    }

    activeAttachmentPreviewRemoveHandler = typeof onRemove === 'function' ? onRemove : null;
    agentAttachmentPreviewRemoveBtn.classList.toggle('hidden', !activeAttachmentPreviewRemoveHandler);
    agentAttachmentPreviewRemoveBtn.disabled = Boolean(disableRemove);
    openModal('modal-agent-attachment-preview');
  }

  agentAttachmentPreviewImageEl.addEventListener('click', () => {
    agentAttachmentPreviewImageEl.classList.toggle('is-zoomed');
  });
  attachmentPreviewCopyBtn.addEventListener('click', async () => {
    if (!activeAttachmentPreviewCopyText) return;
    try {
      await navigator.clipboard.writeText(activeAttachmentPreviewCopyText);
      showToast('Copied file contents to clipboard', 'success');
    } catch (_) {}
  });

  agentAttachmentListEl.addEventListener('click', async (event) => {
    const previewBtn = event.target.closest('[data-agent-preview-attachment]');
    if (previewBtn) {
      const attachment = (agentState && agentState.queuedAttachments || [])
        .find((item) => item.id === previewBtn.dataset.agentPreviewAttachment);
      if (!attachment) return;
      openUniversalAttachmentPreview(attachment, {
        disableRemove: Boolean(agentState.busy),
        onRemove: async () => {
          const res = await window.knitz.agentRemoveAttachment(attachment.id);
          if (res && res.state) agentState = res.state;
          renderAgentUi();
        }
      });
      return;
    }
    const removeBtn = event.target.closest('[data-agent-remove-attachment]');
    if (!removeBtn) return;
    const res = await window.knitz.agentRemoveAttachment(removeBtn.dataset.agentRemoveAttachment);
    if (res && res.state) agentState = res.state;
    renderAgentUi();
  });
  agentAttachmentPreviewRemoveBtn.addEventListener('click', async () => {
    const handler = activeAttachmentPreviewRemoveHandler;
    closeModal();
    if (handler) await handler();
  });
  async function attachImageFiles(images) {
    if (!images || images.length === 0) return;
    if (!agentState || !agentState.workspaceDir) {
      showToast('Choose a folder first, then attach files.', 'warning');
      return;
    }
    if (agentState.transport === 'api') {
      showToast('File uploads are available in Web AI mode.', 'warning');
      return;
    }
    if (images.length > 8 || images.reduce((sum, image) => sum + image.size, 0) > 25 * 1024 * 1024) {
      showToast('Attach up to 8 files with a combined size of 25 MB or less.', 'warning');
      return;
    }

    try {
      const imagePayloads = await Promise.all(images.map(async (image) => {
        const dataUrl = await readBlobAsDataUrl(image);
        const match = dataUrl.match(/^data:[^,]*;base64,(.+)$/i);
        if (!match) throw new Error(`Could not read "${image.name || 'a file'}". Empty files and folders cannot be attached.`);
        const mimeType = String(image.type || '').toLowerCase();
        return {
          filename: image.name || '',
          mimeType,
          base64Data: match[1],
          previewDataUrl: mimeType.startsWith('image/') ? await createPastedImagePreview(dataUrl) : null
        };
      }));
      const res = await window.knitz.agentQueuePastedImages(imagePayloads);
      if (res && res.state) agentState = res.state;
      renderAgentUi();
      if (res && !res.ok && res.error) showToast(res.error, 'warning');
      if (res && res.ok) {
        const queuedImages = (agentState && agentState.queuedAttachments || []).slice(-imagePayloads.length);
        if (queuedImages.some((item) => String(item.mimeType).startsWith('image/') && !item.previewDataUrl)) {
          showToast('Image attached, but its preview could not be generated.', 'warning');
        }
      }
    } catch (err) {
      showToast(err.message || 'Could not attach the file.', 'warning');
    }
  }

  agentPromptInputEl.addEventListener('paste', async (event) => {
    const items = Array.from((event.clipboardData && event.clipboardData.items) || []);
    let images = items
      .filter((item) => item.kind === 'file')
      .map((item) => item.getAsFile())
      .filter(Boolean);
    if (images.length === 0 && event.clipboardData && event.clipboardData.files) {
      images = Array.from(event.clipboardData.files).filter(Boolean);
    }
    if (images.length === 0) return;

    event.preventDefault();
    await attachImageFiles(images);
  });

  const agentComposerBoxEl = document.querySelector('.agent-composer-box');
  if (agentComposerBoxEl) {
    let dragDepth = 0;
    const hasFiles = (e) => Boolean(e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files'));
    agentComposerBoxEl.addEventListener('dragenter', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth += 1;
      agentComposerBoxEl.classList.add('is-dragover');
    });
    agentComposerBoxEl.addEventListener('dragover', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      agentComposerBoxEl.classList.add('is-dragover');
    });
    agentComposerBoxEl.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) agentComposerBoxEl.classList.remove('is-dragover');
    });
    agentComposerBoxEl.addEventListener('drop', async (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth = 0;
      agentComposerBoxEl.classList.remove('is-dragover');
      const dropped = Array.from((e.dataTransfer && e.dataTransfer.files) || []);
      await attachImageFiles(dropped.filter(Boolean));
    });
  }
  agentSendBtn.addEventListener('click', () => sendAgentPrompt());
  agentStopBtn.addEventListener('click', async () => {
    agentState = await window.knitz.agentStopRun();
    agentStreamingText = '';
    renderAgentUi();
  });
  agentChatFeedEl.addEventListener('toggle', (e) => {
    const d = e.target;
    if (!d || !d.classList || !d.classList.contains('agent-cmd-box')) return;
    const k = d.getAttribute('data-cmd-key');
    if (d.open) agentOpenCmds.add(k); else agentOpenCmds.delete(k);
  }, true);
  agentFeedScrollEl.addEventListener('scroll', () => {
    const dist = agentFeedScrollEl.scrollHeight - agentFeedScrollEl.scrollTop - agentFeedScrollEl.clientHeight;
    agentStickToBottom = dist <= 80;
    if (agentScrollBottomBtn) {
      agentScrollBottomBtn.classList.toggle('hidden', agentStickToBottom);
    }
  });
  if (agentScrollBottomBtn) {
    agentScrollBottomBtn.addEventListener('click', () => {
      agentStickToBottom = true;
      agentFeedScrollEl.scrollTop = agentFeedScrollEl.scrollHeight;
      agentScrollBottomBtn.classList.add('hidden');
    });
  }
  async function submitEditedUserPrompt() {
    if (!editingUserMsg || editingUserMsg.saving) return;
    if (!window.knitz.agentEditMessage) return;
    const text = String(editingUserMsg.draft || '').trim();
    if (!text) {
      showToast('Prompt cannot be empty', 'warning');
      return;
    }
    const target = {
      messageId: editingUserMsg.messageId || null,
      userOrdinal: editingUserMsg.userOrdinal,
      text
    };
    editingUserMsg = { ...editingUserMsg, saving: true };
    renderAgentUi();
    agentStickToBottom = true;
    agentStreamingText = '';
    try {
      const res = await window.knitz.agentEditMessage(target);
      if (res && res.state) agentState = res.state;
      if (res && res.ok) {
        editingUserMsg = null;
      } else {
        editingUserMsg = editingUserMsg ? { ...editingUserMsg, saving: false } : null;
        const rawErr = res && res.error ? res.error : 'Could not edit prompt.';
        const errMsg = /No handler registered for 'agent:edit-message'/i.test(rawErr)
          ? 'Editing prompts needs a full app restart (close and run npm start).'
          : rawErr;
        showToast(errMsg, 'warning');
      }
    } catch (err) {
      editingUserMsg = editingUserMsg ? { ...editingUserMsg, saving: false } : null;
      const rawErr = err instanceof Error ? err.message : String(err);
      const errMsg = /No handler registered for 'agent:edit-message'/i.test(rawErr)
        ? 'Editing prompts needs a full app restart (close and run npm start).'
        : rawErr;
      showToast(errMsg, 'warning');
    }
    renderAgentUi();
  }

  agentChatFeedEl.addEventListener('input', (e) => {
    const editInput = e.target.closest('[data-user-edit-input]');
    if (!editInput || !editingUserMsg) return;
    editingUserMsg.draft = editInput.value;
    editInput.style.height = 'auto';
    editInput.style.height = `${Math.min(220, Math.max(44, editInput.scrollHeight))}px`;
  });
  agentChatFeedEl.addEventListener('keydown', (e) => {
    const editInput = e.target.closest('[data-user-edit-input]');
    if (!editInput || !editingUserMsg) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      editingUserMsg = null;
      renderAgentUi();
      return;
    }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      e.stopPropagation();
      submitEditedUserPrompt();
    }
  });
  function hideFileContextMenu() {
    if (fileContextMenuEl) fileContextMenuEl.classList.add('hidden');
    fileContextTarget = null;
  }

  function showFileContextMenu(x, y, target) {
    if (!fileContextMenuEl || !target || !target.relativePath) return;
    fileContextTarget = target;
    const items = [
      ...(target.inPreview ? [] : [`<button class="file-context-menu-item" type="button" role="menuitem" data-ctx-action="preview">Preview in sidebar</button>`]),
      ...(target.isImage ? [`<button class="file-context-menu-item" type="button" role="menuitem" data-ctx-action="copy-image">Copy image</button>`] : []),
      `<button class="file-context-menu-item" type="button" role="menuitem" data-ctx-action="copy-path">Copy path</button>`,
      `<div class="file-context-menu-sep" role="separator"></div>`,
      `<button class="file-context-menu-item" type="button" role="menuitem" data-ctx-action="download">Download…</button>`,
      `<button class="file-context-menu-item" type="button" role="menuitem" data-ctx-action="reveal">Show in folder</button>`
    ];
    setHtml(fileContextMenuEl, items.join(''));
    fileContextMenuEl.classList.remove('hidden');
    const rect = fileContextMenuEl.getBoundingClientRect();
    const clampedX = Math.max(8, Math.min(x, window.innerWidth - rect.width - 8));
    const clampedY = Math.max(8, Math.min(y, window.innerHeight - rect.height - 8));
    fileContextMenuEl.style.left = `${clampedX}px`;
    fileContextMenuEl.style.top = `${clampedY}px`;
  }

  async function openAgentFilePreview(relativePath, inlineSrc = '') {
    if (!relativePath && !inlineSrc) return;
    hideFileContextMenu();
    agentDiffState = null;
    const filename = relativePath ? relativePath.split(/[\\/]/).pop() : 'Preview';
    const isLikelyImg = Boolean(inlineSrc) || /\.(?:png|jpe?g|gif|webp|bmp|svg)$/i.test(relativePath || '');
    agentPreviewState = {
      relativePath: relativePath || '',
      filename,
      kind: isLikelyImg ? 'image' : 'text',
      mimeType: '',
      bytes: 0,
      dataUrl: inlineSrc || null,
      content: null,
      truncated: false,
      totalChars: 0,
      note: '',
      zoom: null,
      naturalWidth: 0,
      loading: Boolean(relativePath && !inlineSrc),
      error: null
    };
    renderAgentDiffPanel();
    requestAnimationFrame(syncStageBounds);

    if (!relativePath || !window.knitz.agentReadReturnedFile) return;
    try {
      const res = await window.knitz.agentReadReturnedFile(relativePath);
      if (!agentPreviewState || agentPreviewState.relativePath !== relativePath) return;
      if (!res || !res.ok) {
        if (inlineSrc) {
          agentPreviewState = { ...agentPreviewState, loading: false, error: null };
        } else {
          agentPreviewState = { ...agentPreviewState, loading: false, error: (res && res.error) || 'Could not load preview.' };
        }
      } else {
        if (res.isImage && res.dataUrl) {
          returnedFilePreviewCache.set(relativePath, { dataUrl: res.dataUrl, mimeType: res.mimeType });
        }
        agentPreviewState = {
          relativePath: res.relativePath || relativePath,
          filename: res.filename || filename,
          kind: res.kind || (res.isImage ? 'image' : 'binary'),
          mimeType: res.mimeType || '',
          bytes: Number(res.bytes) || 0,
          dataUrl: res.dataUrl || inlineSrc || null,
          content: typeof res.content === 'string' ? res.content : null,
          truncated: Boolean(res.truncated),
          totalChars: Number(res.totalChars) || 0,
          note: res.note || '',
          zoom: null,
          naturalWidth: 0,
          loading: false,
          error: null
        };
      }
      renderAgentDiffPanel();
      if (agentPreviewState && agentPreviewState.kind === 'image') {
        const imgEl = agentDiffPanelBodyEl && agentDiffPanelBodyEl.querySelector('.agent-preview-img');
        if (imgEl && imgEl.naturalWidth) {
          agentPreviewState.naturalWidth = imgEl.naturalWidth;
        } else if (imgEl) {
          imgEl.addEventListener('load', () => {
            if (agentPreviewState && agentPreviewState.relativePath === relativePath) {
              agentPreviewState.naturalWidth = imgEl.naturalWidth || 0;
            }
          }, { once: true });
        }
      }
    } catch (err) {
      if (!agentPreviewState || agentPreviewState.relativePath !== relativePath) return;
      agentPreviewState = { ...agentPreviewState, loading: false, error: (err && err.message) || 'Could not load preview.' };
      renderAgentDiffPanel();
    }
  }

  function hydrateReturnedImagePreviews() {
    if (!window.knitz.agentReadReturnedFile) return;
    const toLoad = [];
    for (const card of agentChatFeedEl.querySelectorAll('.agent-msg.image_result[data-returned-is-image="1"]')) {
      const relPath = card.getAttribute('data-returned-path') || '';
      if (relPath && !card.querySelector('.agent-img-preview') && !returnedFilePreviewCache.has(relPath)) {
        toLoad.push(relPath);
      }
    }
    for (const chip of agentChatFeedEl.querySelectorAll('[data-user-att-image="1"][data-user-att-path]')) {
      const relPath = chip.getAttribute('data-user-att-path') || '';
      if (relPath && !returnedFilePreviewCache.has(relPath)) {
        toLoad.push(relPath);
      }
    }
    for (const relPath of toLoad) {
      if (returnedFilePreviewCache.has(relPath)) continue;
      returnedFilePreviewCache.set(relPath, { loading: true, dataUrl: '' });
      window.knitz.agentReadReturnedFile(relPath).then((res) => {
        if (res && res.ok && res.dataUrl) {
          returnedFilePreviewCache.set(relPath, { dataUrl: res.dataUrl, mimeType: res.mimeType });
          renderAgentUi();
        } else {
          returnedFilePreviewCache.set(relPath, { missing: true, dataUrl: '' });
        }
      }).catch(() => {
        returnedFilePreviewCache.set(relPath, { missing: true, dataUrl: '' });
      });
    }
  }

  async function copyReturnedImageToClipboard(relPath) {
    if (!relPath || !window.knitz.agentCopyReturnedImage) return;
    const res = await window.knitz.agentCopyReturnedImage(relPath);
    if (res && res.ok) showToast('Image copied to clipboard.', 'success');
    else showToast((res && res.error) || 'Could not copy image.', 'warning');
  }

  async function downloadReturnedFile(relPath) {
    if (!relPath || !window.knitz.agentSaveReturnedFile) return;
    const res = await window.knitz.agentSaveReturnedFile(relPath);
    if (res && res.ok) showToast(`Saved to ${res.savedPath}`, 'success');
    else if (res && !res.canceled) showToast(res.error || 'Could not save file.', 'warning');
  }

  async function runFileAction(action, target) {
    if (!target || !target.relativePath) return;
    if (action === 'preview') {
      openAgentFilePreview(target.relativePath, target.previewSrc || '');
    } else if (action === 'copy-image') {
      await copyReturnedImageToClipboard(target.relativePath);
    } else if (action === 'copy-path') {
      navigator.clipboard.writeText(target.relativePath)
        .then(() => showToast('Path copied.', 'success'))
        .catch(() => showToast('Could not copy path.', 'warning'));
    } else if (action === 'download') {
      await downloadReturnedFile(target.relativePath);
    } else if (action === 'reveal') {
      if (window.knitz.agentOpenInExplorer) window.knitz.agentOpenInExplorer(target.relativePath);
    }
  }

  if (fileContextMenuEl) {
    fileContextMenuEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ctx-action]');
      if (!btn || !fileContextTarget) return;
      const action = btn.getAttribute('data-ctx-action');
      const target = fileContextTarget;
      hideFileContextMenu();
      runFileAction(action, target);
    });
    document.addEventListener('click', (e) => {
      if (!fileContextMenuEl.classList.contains('hidden') && !e.target.closest('#file-context-menu')) {
        hideFileContextMenu();
      }
    });
    document.addEventListener('scroll', hideFileContextMenu, true);
    window.addEventListener('blur', hideFileContextMenu);
  }

  if (agentDiffPanelBodyEl) {
    agentDiffPanelBodyEl.addEventListener('click', (e) => {
      if (!agentPreviewState) return;
      const actionBtn = e.target.closest('[data-preview-action]');
      if (actionBtn) {
        // Keep the document click listener from closing the menu as soon as it opens.
        e.stopPropagation();
        const rect = actionBtn.getBoundingClientRect();
        showFileContextMenu(rect.left, rect.bottom + 4, {
          relativePath: agentPreviewState.relativePath,
          isImage: agentPreviewState.kind === 'image',
          previewSrc: agentPreviewState.dataUrl || '',
          inPreview: true
        });
      }
    });
    // Mouse wheel zooms the image preview, keeping the point under the cursor in place.
    agentDiffPanelBodyEl.addEventListener('wheel', (e) => {
      const stage = e.target.closest('.agent-preview-stage');
      const img = stage && stage.querySelector('.agent-preview-img');
      if (!agentPreviewState || !img || !img.naturalWidth || !e.deltaY) return;
      e.preventDefault();
      const before = img.getBoundingClientRect();
      const current = before.width / img.naturalWidth;
      const next = e.deltaY < 0
        ? Math.min(Math.max(4, current), current * 1.15)
        : Math.max(Math.min(0.1, current), current / 1.15);
      const fx = (e.clientX - before.left) / before.width;
      const fy = (e.clientY - before.top) / before.height;
      agentPreviewState.zoom = next;
      agentPreviewState.naturalWidth = img.naturalWidth;
      img.classList.add('is-zoomed');
      img.style.width = `${Math.max(48, Math.round(img.naturalWidth * next))}px`;
      img.style.height = 'auto';
      const after = img.getBoundingClientRect();
      stage.scrollLeft += after.left + fx * after.width - e.clientX;
      stage.scrollTop += after.top + fy * after.height - e.clientY;
      // The DOM no longer matches the cached markup, so the next render must not be skipped.
      lastHtml.delete(agentDiffPanelBodyEl);
    }, { passive: false });
    agentDiffPanelBodyEl.addEventListener('dblclick', (e) => {
      if (!agentPreviewState || !e.target.closest('.agent-preview-stage')) return;
      agentPreviewState.zoom = null;
      renderAgentFilePreviewPanel();
    });
    agentDiffPanelBodyEl.addEventListener('contextmenu', (e) => {
      if (!agentPreviewState || !agentPreviewState.relativePath) return;
      if (!e.target.closest('[data-preview-context]')) return;
      e.preventDefault();
      showFileContextMenu(e.clientX, e.clientY, {
        relativePath: agentPreviewState.relativePath,
        isImage: agentPreviewState.kind === 'image',
        previewSrc: agentPreviewState.dataUrl || ''
      });
    });
  }

  agentChatFeedEl.addEventListener('contextmenu', (e) => {
    const fileEl = e.target.closest('[data-file-preview]');
    if (!fileEl) return;
    const rel = fileEl.getAttribute('data-file-preview') || '';
    if (!rel) return;
    e.preventDefault();
    showFileContextMenu(e.clientX, e.clientY, {
      relativePath: rel,
      isImage: fileEl.getAttribute('data-file-is-image') === '1',
      previewSrc: fileEl.getAttribute('data-preview-src') || ''
    });
  });

  agentChatFeedEl.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.agent-msg.image_result[data-file-preview]')) {
      e.preventDefault();
      openAgentFilePreview(
        e.target.getAttribute('data-file-preview') || '',
        e.target.getAttribute('data-preview-src') || ''
      );
    }
  });

  agentChatFeedEl.addEventListener('click', (e) => {
    const filePreviewBtn = e.target.closest('[data-file-preview]');
    if (filePreviewBtn) {
      e.preventDefault();
      openAgentFilePreview(
        filePreviewBtn.getAttribute('data-file-preview') || '',
        filePreviewBtn.getAttribute('data-preview-src') || ''
      );
      return;
    }
    const editBtn = e.target.closest('[data-user-edit-btn]');
    if (editBtn) {
      e.preventDefault();
      if (agentState && agentState.busy) {
        showToast('Wait for the current response to finish before editing', 'warning');
        return;
      }
      const msgId = editBtn.getAttribute('data-user-msg-id') || '';
      const ordRaw = editBtn.getAttribute('data-user-ordinal');
      const userOrdinal = ordRaw !== null && ordRaw !== '' ? Number(ordRaw) : null;
      const draft = editBtn.getAttribute('data-user-msg-text') || '';
      editingUserMsg = {
        key: msgId || `ord_${userOrdinal}`,
        messageId: msgId || null,
        userOrdinal: Number.isInteger(userOrdinal) ? userOrdinal : null,
        draft,
        saving: false
      };
      renderAgentUi();
      const inputEl = agentChatFeedEl.querySelector('[data-user-edit-input]');
      if (inputEl) {
        inputEl.style.height = 'auto';
        inputEl.style.height = `${Math.min(220, Math.max(44, inputEl.scrollHeight))}px`;
        inputEl.focus();
        try { inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length); } catch (_) {}
      }
      return;
    }
    if (e.target.closest('[data-user-edit-cancel]')) {
      e.preventDefault();
      editingUserMsg = null;
      renderAgentUi();
      return;
    }
    if (e.target.closest('[data-user-edit-save]')) {
      e.preventDefault();
      submitEditedUserPrompt();
      return;
    }
    const cmdCopyBtn = e.target.closest('[data-cmd-copy]');
    if (cmdCopyBtn) {
      e.preventDefault();
      e.stopPropagation();
      const text = cmdCopyBtn.getAttribute('data-cmd-copy') || '';
      navigator.clipboard.writeText(text).then(() => {
        cmdCopyBtn.classList.add('is-copied');
        setTimeout(() => cmdCopyBtn.classList.remove('is-copied'), 1200);
      }).catch(() => {});
      return;
    }
    const msgCopyBtn = e.target.closest('[data-msg-copy]');
    if (msgCopyBtn) {
      e.preventDefault();
      const text = msgCopyBtn.getAttribute('data-msg-copy') || '';
      navigator.clipboard.writeText(text).then(() => {
        msgCopyBtn.classList.add('is-copied');
        setTimeout(() => msgCopyBtn.classList.remove('is-copied'), 1200);
      }).catch(() => {});
      return;
    }
    const btn = e.target.closest('[data-code-copy]');
    if (!btn) return;
    const codeEl = btn.closest('.code-box') && btn.closest('.code-box').querySelector('code');
    if (!codeEl) return;
    navigator.clipboard.writeText(codeEl.textContent).then(() => {
      btn.textContent = 'Copied';
      setTimeout(() => { btn.textContent = 'Copy'; }, 1200);
    }).catch(() => {});
  });
  agentToggleSplitBtn.addEventListener('click', () => {
    agentSplitWebView = !agentSplitWebView;
    renderAgentUi();
    requestAnimationFrame(syncStageBounds);
  });
  agentSwitchDirectBtn.addEventListener('click', async () => {
    agentState = await window.knitz.agentUpdateConfig({ layoutMode: 'direct' });
    renderAgentUi();
    requestAnimationFrame(syncStageBounds);
  });
  agentChatModeToggleBtn.addEventListener('click', async () => {
    try {
      agentSplitWebView = false;
      agentState = await window.knitz.agentUpdateConfig({ layoutMode: 'split' });
      renderAgentUi();
      requestAnimationFrame(syncStageBounds);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      showToast(`Could not open Agent chat: ${message}`, 'warning');
    }
  });
  agentOutgoingToggleBtn.addEventListener('click', () => {
    agentOutgoingOpen = !agentOutgoingOpen;
    renderAgentUi();
  });
  $('btn-agent-plan-approve').addEventListener('click', async () => {
    if (agentState && agentState.pendingPlan) {
      await window.knitz.agentRespondPlan(agentState.pendingPlan.planId, true);
    }
  });
  $('btn-agent-plan-reject').addEventListener('click', async () => {
    if (agentState && agentState.pendingPlan) {
      await window.knitz.agentRespondPlan(agentState.pendingPlan.planId, false);
    }
  });
  $('btn-agent-cmd-approve').addEventListener('click', approvePendingCommand);
  $('btn-agent-cmd-reject').addEventListener('click', async () => {
    if (agentState && agentState.pendingCommand) {
      await window.knitz.agentRespondCommand(agentState.pendingCommand.cmdId, false);
    }
  });
  $('btn-agent-apply-draft').addEventListener('click', async () => {
    const res = await window.knitz.agentApplyDirectDraft();
    if (res && res.state) {
      agentState = res.state;
      renderAgentUi();
    }
  });
  $('btn-agent-dismiss-draft').addEventListener('click', async () => {
    agentState = await window.knitz.agentDismissDirectDraft();
    renderAgentUi();
  });
  chkAgentTokenSaver.addEventListener('change', async () => {
    agentState = await window.knitz.agentUpdateConfig({ tokenSaver: chkAgentTokenSaver.checked });
    renderAgentUi();
  });
  chkAgentWatchDirect.addEventListener('change', async () => {
    agentState = await window.knitz.agentUpdateConfig({ watchDirectChat: chkAgentWatchDirect.checked });
    renderAgentUi();
  });
  agentComposerPermissionSelect.addEventListener('change', async () => {
    agentState = await window.knitz.agentUpdateConfig({ permissionMode: agentComposerPermissionSelect.value });
    renderAgentUi();
  });
  if (agentComposerPermMenuEl) {
    agentComposerPermMenuEl.addEventListener('toggle', () => {
      if (agentComposerPermMenuEl.open && agentContextMenuEl) agentContextMenuEl.open = false;
    });
    agentComposerPermMenuEl.addEventListener('click', async (e) => {
      const opt = e.target.closest('[data-composer-perm]');
      if (!opt) return;
      const nextMode = opt.dataset.composerPerm;
      agentComposerPermMenuEl.open = false;
      agentComposerPermissionSelect.value = nextMode;
      agentState = await window.knitz.agentUpdateConfig({ permissionMode: nextMode });
      renderAgentUi();
    });
    document.addEventListener('click', (e) => {
      if (agentComposerPermMenuEl.open && !e.target.closest('#agent-composer-perm-menu')) {
        agentComposerPermMenuEl.open = false;
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && agentComposerPermMenuEl.open) {
        agentComposerPermMenuEl.open = false;
      }
    });
  }

  // Combined Agent Topbar Controls
  agentTopFolderBtn.addEventListener('click', () => {
    if (agentState && agentState.workspaceDir) {
      window.knitz.agentOpenInExplorer();
    } else {
      pickAgentDirectory();
    }
  });
  selAgentTopPermission.addEventListener('change', async () => {
    agentState = await window.knitz.agentUpdateConfig({ permissionMode: selAgentTopPermission.value });
    renderAgentUi();
  });
  const openNativeTopMenu = async (kind, anchorEl) => {
    if (!window.knitz.agentShowTopMenu || !anchorEl) return false;
    const rect = anchorEl.getBoundingClientRect();
    const res = await window.knitz.agentShowTopMenu({
      kind,
      x: Math.round(rect.left),
      y: Math.round(rect.bottom + 4)
    });
    if (res && res.state) {
      agentState = res.state;
      renderAgentUi();
    }
    return true;
  };
  if (agentTopPermTriggerEl) {
    agentTopPermTriggerEl.addEventListener('click', (e) => {
      if (!window.knitz.agentShowTopMenu || !getAgentWorkspaceVisibility().isDirectMode) return;
      e.preventDefault();
      if (agentTopPermMenuEl) agentTopPermMenuEl.open = false;
      if (agentTopSettingsMenuEl) agentTopSettingsMenuEl.open = false;
      openNativeTopMenu('permission', agentTopPermTriggerEl);
    });
  }
  if (agentTopPermMenuEl) {
    agentTopPermMenuEl.addEventListener('click', async (e) => {
      const opt = e.target.closest('[data-top-perm]');
      if (!opt) return;
      const nextMode = opt.dataset.topPerm;
      agentTopPermMenuEl.open = false;
      agentState = await window.knitz.agentUpdateConfig({ permissionMode: nextMode });
      renderAgentUi();
    });
  }
  if (agentTopSettingsMenuEl) {
    const gearSummary = agentTopSettingsMenuEl.querySelector('summary');
    if (gearSummary) {
      gearSummary.addEventListener('click', (e) => {
        if (!window.knitz.agentShowTopMenu || !getAgentWorkspaceVisibility().isDirectMode) return;
        e.preventDefault();
        if (agentTopPermMenuEl) agentTopPermMenuEl.open = false;
        agentTopSettingsMenuEl.open = false;
        openNativeTopMenu('settings', gearSummary);
      });
    }
  }
  document.addEventListener('click', (e) => {
    if (agentTopPermMenuEl && agentTopPermMenuEl.open && !agentTopPermMenuEl.contains(e.target)) {
      agentTopPermMenuEl.open = false;
    }
    if (agentTopSettingsMenuEl && agentTopSettingsMenuEl.open && !agentTopSettingsMenuEl.contains(e.target)) {
      agentTopSettingsMenuEl.open = false;
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (agentTopPermMenuEl && agentTopPermMenuEl.open) agentTopPermMenuEl.open = false;
      if (agentTopSettingsMenuEl && agentTopSettingsMenuEl.open) agentTopSettingsMenuEl.open = false;
    }
  });
  btnAgentTopToggle.addEventListener('click', async () => {
    const nextEnabled = !(agentState && agentState.directAgentEnabled !== false);
    try {
      agentState = await window.knitz.agentUpdateConfig({ directAgentEnabled: nextEnabled });
      renderAgentUi();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      showToast(`Could not update Agent mode: ${message}`, 'warning');
    }
  });
  btnAgentTopStop.addEventListener('click', async () => {
    agentState = await window.knitz.agentStopRun();
    agentStreamingText = '';
    renderAgentUi();
  });
  btnAgentTopUndo.addEventListener('click', async () => {
    const txId = btnAgentTopUndo.dataset.txId;
    if (!txId) return;
    await requestAgentUndo(txId);
  });
  $('btn-agent-top-plan-approve').addEventListener('click', async () => {
    if (agentState && agentState.pendingPlan) {
      await window.knitz.agentRespondPlan(agentState.pendingPlan.planId, true);
    }
  });
  $('btn-agent-top-plan-reject').addEventListener('click', async () => {
    if (agentState && agentState.pendingPlan) {
      await window.knitz.agentRespondPlan(agentState.pendingPlan.planId, false);
    }
  });
  $('btn-agent-top-cmd-approve').addEventListener('click', approvePendingCommand);
  $('btn-agent-top-cmd-reject').addEventListener('click', async () => {
    if (agentState && agentState.pendingCommand) {
      await window.knitz.agentRespondCommand(agentState.pendingCommand.cmdId, false);
    }
  });
  $('btn-agent-top-draft-apply').addEventListener('click', async () => {
    const res = await window.knitz.agentApplyDirectDraft();
    if (res && res.state) {
      agentState = res.state;
      renderAgentUi();
    }
  });
  $('btn-agent-top-draft-dismiss').addEventListener('click', async () => {
    agentState = await window.knitz.agentDismissDirectDraft();
    renderAgentUi();
  });
  $('btn-agent-top-result-dismiss').addEventListener('click', async () => {
    agentState = await window.knitz.agentDismissActivityCards();
    renderAgentUi();
  });
  agentQueueListEl.addEventListener('click', async (e) => {
    const editBtn = e.target.closest('[data-agent-edit-queued]');
    if (editBtn) {
      const id = editBtn.dataset.agentEditQueued;
      const item = (agentState && Array.isArray(agentState.queuedMessages))
        ? agentState.queuedMessages.find((q) => q.id === id)
        : null;
      if (!item) return;
      const next = await window.knitz.agentRemoveQueued(id);
      if (next) agentState = next;
      const existing = agentPromptInputEl.value.trim();
      agentPromptInputEl.value = existing ? `${item.text}\n${existing}` : item.text;
      renderAgentUi();
      agentPromptInputEl.focus();
      return;
    }
    const btn = e.target.closest('[data-agent-remove-queued]');
    if (!btn) return;
    const next = await window.knitz.agentRemoveQueued(btn.dataset.agentRemoveQueued);
    if (next) agentState = next;
    renderAgentUi();
  });
  agentPromptInputEl.addEventListener('input', () => {
    resizeComposerInput();
    syncComposerSendState();
  });
  agentPromptInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendAgentPrompt();
    }
  });

  if (agentDiffCloseBtn) {
    agentDiffCloseBtn.addEventListener('click', closeAgentDiffPanel);
  }
  if (agentDiffUndoBtn) {
    agentDiffUndoBtn.addEventListener('click', async () => {
      const txId = agentDiffUndoBtn.dataset.txId;
      if (!txId) return;
      const res = await requestAgentUndo(txId);
      if (res && res.ok && agentDiffState && agentDiffState.txId === txId) {
        await openAgentDiffPanel(txId, agentDiffState.activeFile);
      }
    });
  }
  if (agentDiffPanelTabsEl) {
    agentDiffPanelTabsEl.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-diff-file]');
      if (!tab || !agentDiffState) return;
      agentDiffState = { ...agentDiffState, activeFile: tab.dataset.diffFile };
      renderAgentDiffPanel();
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && fileContextMenuEl && !fileContextMenuEl.classList.contains('hidden')) {
      hideFileContextMenu();
      return;
    }
    if (e.key === 'Escape' && editingUserMsg && !activeModalId) {
      editingUserMsg = null;
      renderAgentUi();
      return;
    }
    if (e.key === 'Escape' && (agentDiffState || agentPreviewState) && !activeModalId) {
      closeAgentDiffPanel();
    }
  });

  async function handleAgentActionClick(e) {
    const reviewEl = e.target.closest('[data-agent-review-tx]');
    if (reviewEl) {
      e.preventDefault();
      e.stopPropagation();
      const txId = reviewEl.dataset.agentReviewTx;
      const focusFile = reviewEl.dataset.agentReviewFile || null;
      await openAgentDiffPanel(txId, focusFile);
      return;
    }
    if (await handleProjectTreeClick(e)) return;
    const actionEl = e.target.closest('[data-agent-action]');
    if (actionEl) {
      const act = actionEl.dataset.agentAction;
      if (act === 'pick-dir') await pickAgentDirectory();
      else if (act === 'open-explorer') { closeAgentRowMenus(); await window.knitz.agentOpenInExplorer(); }
      else if (act === 'close-dir') {
        const res = await window.knitz.agentCloseDirectory();
        if (res && res.ok === false) {
          showToast(res.error || 'Could not close the folder.', 'warning');
          return;
        }
        agentState = res && res.state ? res.state : res;
        agentStreamingText = '';
        renderAgentUi();
      } else if (act === 'refresh') {
        agentState = await window.knitz.agentRefreshWorkspace();
        renderAgentUi();
      } else if (act === 'stop-run') {
        agentState = await window.knitz.agentStopRun();
        agentStreamingText = '';
        renderAgentUi();
      } else if (act === 'toggle-direct') {
        const nextEnabled = !(agentState && agentState.directAgentEnabled !== false);
        agentState = await window.knitz.agentUpdateConfig({ directAgentEnabled: nextEnabled });
        renderAgentUi();
        }
      return;
    }

    const undoEl = e.target.closest('[data-agent-undo-tx]');
    if (undoEl) {
      e.preventDefault();
      e.stopPropagation();
      await requestAgentUndo(undoEl.dataset.agentUndoTx);
      return;
    }

    const rmDirEl = e.target.closest('[data-agent-remove-dir]');
    if (rmDirEl) {
      e.stopPropagation();
      closeAgentRowMenus();
      const targetDir = rmDirEl.dataset.agentRemoveDir;
      const folderName = targetDir ? targetDir.split(/[\\/]/).filter(Boolean).pop() || targetDir : 'this folder';
      const ok = await confirmModal({
        title: 'Remove folder from list?',
        subtitle: folderName,
        message: `Remove "${folderName}" from your Agent folders list? Your files on disk will not be deleted.`,
        confirmLabel: 'Remove',
        danger: true
      });
      if (!ok) return;
      agentState = await window.knitz.agentRemoveRecentDir(targetDir);
      renderAgentUi();
      return;
    }

    const selDirEl = e.target.closest('[data-agent-select-dir]');
    if (selDirEl) {
      const res = await window.knitz.agentSelectDirectory(selDirEl.dataset.agentSelectDir);
      if (res && res.ok && res.state) {
        agentState = res.state;
        agentStreamingText = '';
        renderAgentUi();
        if (res.warning) showToast(res.warning, 'warning');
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
  sidebarPaneAgent.addEventListener('change', async (e) => {
    const toggleEl = e.target.closest('[data-agent-toggle]');
    if (!toggleEl) return;
    const key = toggleEl.dataset.agentToggle;
    if (key === 'tokenSaver' || key === 'autoApplySafeEdits') {
      agentState = await window.knitz.agentUpdateConfig({ [key]: Boolean(toggleEl.checked) });
      renderAgentUi();
    }
  });
  agentWorkspaceEl.addEventListener('click', handleAgentActionClick);

  activeContextCardEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-ctx-card-action]');
    if (!btn) return;
    const act = btn.dataset.ctxCardAction;
    if (act === 'promote') openNewProjectModal({ adopt: true });
    else if (act === 'inspect') openProjectInspectorModal();
    else if (act === 'leave') {
      await window.knitz.startEphemeralSession({ resetEphemeral: true, startNewChat: true });
    }
  });

  projectsSidebarListEl.addEventListener('click', async (e) => {
    const actionBtn = e.target.closest('[data-proj-action]');
    if (actionBtn) {
      e.stopPropagation();
      const projectId = actionBtn.dataset.id;
      const proj = (snapshot.context.projects || []).find((p) => p.id === projectId);
      if (actionBtn.dataset.projAction === 'inspect') {
        await window.knitz.selectProject({ projectId, startNewChat: false });
        openProjectInspectorModal();
      } else if (actionBtn.dataset.projAction === 'delete') {
        const ok = await confirmModal({
          title: 'Delete project?',
          subtitle: proj ? proj.name : '',
          message: `Delete the project "${proj ? proj.name : ''}"?\n\nIts saved files, scripts, and handoff history will be permanently removed. This cannot be undone.`,
          confirmLabel: 'Delete project',
          danger: true
        });
        if (ok) {
          await window.knitz.deleteProject(projectId);
          showToast('Project deleted', 'info');
        }
      }
      return;
    }

    const card = e.target.closest('[data-select-project-id]');
    if (!card) return;
    const res = await window.knitz.selectProject({ projectId: card.dataset.selectProjectId, startNewChat: true });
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

    const res = await window.knitz.createProject({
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

  let artifactEditorState = null; // { originalKey: string|null, filename: string, content: string }
  let scriptEditorState = null; // { toolCallId: string|null, title: string, language: string, inputScript: string, output: string }
  let handoffTextareaDirty = false;
  let lastHandoffPreviewContextKey = '';

  function formatShortTime(ts) {
    if (!ts) return '';
    try {
      return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch (_) {
      return '';
    }
  }

  function providerOrSourceLabel(providerId) {
    if (!providerId || providerId === 'manual') return 'Added manually';
    return providerName(providerId);
  }

  async function refreshInspectorHandoffPreview({ forceOverwrite = false } = {}) {
    const activeCtx = snapshot && snapshot.context && snapshot.context.activeContext;
    if (!activeCtx) return;
    const contextKey = `${activeCtx.id}::${activeCtx.revision}::${activeCtx.customHandoffUpdatedAt || 0}`;
    if (!forceOverwrite && handoffTextareaDirty && lastHandoffPreviewContextKey.startsWith(`${activeCtx.id}::`)) {
      return;
    }
    lastHandoffPreviewContextKey = contextKey;

    const preview = await window.knitz.previewContextHandoff({
      contextId: activeCtx.id,
      fullPreview: true
    });
    const isCustom = Boolean(activeCtx.customHandoffText);
    const modePill = $('inspector-handoff-mode-pill');
    modePill.textContent = isCustom ? 'Edited by you' : 'Written for you';
    modePill.className = `sso-pill ${isCustom ? 'warn' : 'provider-ok'}`;
    $('inspector-badge-handoff').textContent = isCustom ? 'Edited' : 'Auto';
    $('btn-reset-handoff-prompt').classList.toggle('hidden', !isCustom);

    const textToShow = isCustom
      ? activeCtx.customHandoffText
      : ((preview && (preview.handoffText || preview.autoHandoffText)) || '');

    if (forceOverwrite || !handoffTextareaDirty) {
      $('inspect-handoff-textarea').value = textToShow;
      handoffTextareaDirty = false;
    }

    const chars = ($('inspect-handoff-textarea').value || '').length;
    $('inspector-handoff-stats').textContent = chars > 0
      ? ''
      : 'Empty. Add a goal, rules or files, or type your own notes below';

    const atts = (preview && Array.isArray(preview.attachments)) ? preview.attachments : [];
    const attRow = $('inspector-handoff-attachments');
    if (atts.length > 0) {
      attRow.classList.remove('hidden');
      setHtml(
        attRow,
        `<span>Files attached on handoff (${atts.length}):</span>` +
          atts.map((a) => `<span class="sso-pill">${escapeHtml(a.filename)}</span>`).join('')
      );
    } else {
      attRow.classList.add('hidden');
      setHtml(attRow, '');
    }
  }

  function openProjectInspectorModal({ tab = null } = {}) {
    if (!snapshot || !snapshot.context) return;
    if (tab) activeInspectorTab = tab;
    artifactEditorState = null;
    scriptEditorState = null;
    handoffTextareaDirty = false;
    lastHandoffPreviewContextKey = '';
    renderProjectInspectorContent({ populateInputs: true, forceHandoffRefresh: true });
    openModal('modal-project-inspector');
  }

  function renderProjectInspectorContent({ populateInputs = false, forceHandoffRefresh = false } = {}) {
    const ctxSnap = snapshot && snapshot.context;
    const activeCtx = ctxSnap && ctxSnap.activeContext;
    if (!activeCtx) return;

    const isProject = activeCtx.type === 'project';
    $('inspect-context-id').value = activeCtx.id;
    $('inspector-modal-title').textContent = isProject ? `Project: ${activeCtx.name}` : 'Current chat (not saved)';
    $('inspector-modal-subtitle').textContent = isProject
      ? 'Everything saved here is shared with every AI and account.'
      : 'This is remembered until you start a new chat. Save it as a project to keep it permanently.';

    // Project switcher dropdown
    const switcherEl = $('inspector-project-switcher');
    const projects = (ctxSnap && ctxSnap.projects) || [];
    const switcherOptions = [
      `<option value="ephemeral_active" ${!isProject ? 'selected' : ''}>Current chat (not saved)</option>`,
      ...projects.map(
        (p) => `<option value="${escapeHtml(p.id)}" ${isProject && activeCtx.id === p.id ? 'selected' : ''}>Project: ${escapeHtml(p.name)}</option>`
      )
    ].join('');
    setHtml(switcherEl, switcherOptions);
    switcherEl.value = isProject ? activeCtx.id : 'ephemeral_active';

    const nameEl = $('inspect-project-name');
    nameEl.disabled = !isProject;
    if (populateInputs) {
      nameEl.value = isProject ? (activeCtx.name || '') : '';
      $('inspect-project-objective').value = activeCtx.objective || '';
      $('inspect-project-constraints').value = (activeCtx.pinnedConstraints || []).join('\n');
    }
    $('btn-promote-from-inspector').classList.toggle('hidden', isProject);
    $('btn-inspector-close-project').classList.toggle('hidden', !isProject);

    // Tab counts & active tab state
    const artifactsList = activeCtx.artifacts || [];
    const toolsList = activeCtx.toolCalls || [];
    const assetsList = activeCtx.assets || [];
    const turnsList = activeCtx.recentTurns || [];
    $('inspector-count-artifacts').textContent = String(artifactsList.length);
    $('inspector-count-tools').textContent = String(toolsList.length);
    $('inspector-count-assets').textContent = String(assetsList.length + turnsList.length);
    $('inspector-badge-handoff').textContent = activeCtx.customHandoffText ? 'Edited' : 'Auto';

    document.querySelectorAll('[data-inspector-tab]').forEach((btn) => {
      const selected = btn.dataset.inspectorTab === activeInspectorTab;
      btn.classList.toggle('active', selected);
      btn.setAttribute('aria-selected', String(selected));
      btn.tabIndex = selected ? 0 : -1;
    });
    for (const tab of ['artifacts', 'tools', 'assets', 'handoff']) {
      $(`inspector-pane-${tab}`).classList.toggle('hidden', activeInspectorTab !== tab);
    }

    const emptyCard = (msg) => `<div class="inspector-item-card empty">${msg}</div>`;

    // 1. Code & files pane
    if (!artifactEditorState) {
      const artHeader = `
        <div class="inspector-pane-head">
          <span class="inspector-sub-note">Files the AI made for you, and files you added.</span>
          <div class="inspector-item-actions">
            <button class="banner-btn small" data-art-action="import-file" type="button">Import file</button>
            <button class="banner-btn primary small" data-art-action="new" type="button">+ Add file / text</button>
          </div>
        </div>`;
      const artCards = artifactsList.length > 0
        ? artifactsList.map((art) => `
          <div class="inspector-item-card">
            <div class="inspector-item-header">
              <div class="inspector-item-title">
                <strong>${escapeHtml(art.filename)}</strong>
                ${art.language ? `<span class="sso-pill">${escapeHtml(art.language)}</span>` : ''}
                <span class="sso-pill">v${art.version || 1} · ${plural(art.lineCount || 0, 'line')}</span>
                <span class="sso-pill">${escapeHtml(providerOrSourceLabel(art.providerId))}</span>
                ${art.status === 'interrupted' ? '<span class="sso-pill warn">Cut off</span>' : ''}
              </div>
              <div class="inspector-item-actions">
                <button class="banner-btn small" data-edit-artifact="${escapeHtml(art.key)}" type="button">Edit</button>
                <button class="banner-btn small" data-copy-artifact="${escapeHtml(art.key)}" type="button">Copy</button>
                <button class="banner-btn small" data-download-artifact="${escapeHtml(art.key)}" type="button">Save file</button>
                <button class="banner-btn small" data-remove-artifact="${escapeHtml(art.key)}" type="button">Remove</button>
              </div>
            </div>
            <pre class="inspector-code-block">${escapeHtml(art.content || '')}</pre>
          </div>`).join('')
        : emptyCard('Nothing yet. Code, Markdown chapters, and files the AI writes (or that you add above) will show up here.');
      setHtml($('inspector-pane-artifacts'), artHeader + artCards);
    }

    // 2. Scripts pane
    if (!scriptEditorState) {
      const toolsHeader = `
        <div class="inspector-pane-head">
          <span class="inspector-sub-note">Python, Bash, data-analysis, and document-generation scripts run during this project.</span>
          <div class="inspector-item-actions">
            <button class="banner-btn primary small" data-script-action="new" type="button">+ Add script</button>
          </div>
        </div>`;
      const toolsCards = toolsList.length > 0
        ? toolsList.map((tc) => `
          <div class="inspector-item-card">
            <div class="inspector-item-header">
              <div class="inspector-item-title">
                <strong>${escapeHtml(tc.title || tc.toolName || 'script')}</strong>
                ${tc.language ? `<span class="sso-pill">${escapeHtml(tc.language)}</span>` : ''}
                <span class="sso-pill">${escapeHtml(providerOrSourceLabel(tc.providerId))}</span>
                <span class="sso-pill ${tc.status === 'complete' ? 'provider-ok' : 'warn'}">${tc.status === 'complete' ? 'Finished' : 'Cut off'}</span>
              </div>
              <div class="inspector-item-actions">
                <button class="banner-btn small" data-edit-script="${escapeHtml(tc.id)}" type="button">Edit</button>
                <button class="banner-btn small" data-copy-script="${escapeHtml(tc.id)}" type="button">Copy</button>
                <button class="banner-btn small" data-remove-script="${escapeHtml(tc.id)}" type="button">Remove</button>
              </div>
            </div>
            ${tc.inputScript ? `<pre class="inspector-code-block">${escapeHtml(tc.inputScript)}</pre>` : ''}
            ${tc.output ? `<div class="inspector-output">Result: ${escapeHtml(tc.output.slice(0, 800))}</div>` : ''}
          </div>`).join('')
        : emptyCard('Nothing yet. Python/Bash analysis scripts the AI runs (or scripts you add above) will show up here.');
      setHtml($('inspector-pane-tools'), toolsHeader + toolsCards);
    }

    // 3. Uploads & history pane
    const uploadsHeader = `
      <div class="inspector-pane-head">
        <span class="inspector-section-title">Uploaded &amp; generated files (${assetsList.length})</span>
        <div class="inspector-item-actions">
          <button class="banner-btn primary small" data-asset-action="upload" type="button">+ Upload files</button>
        </div>
      </div>`;
    const assetsHtml = assetsList.length > 0
      ? assetsList.map((a) => {
        const isActiveForHandoff = a.kind === 'generated'
          ? (a.purposeStatus !== 'served' && a.purposeStatus !== 'superseded')
          : (a.purposeStatus !== 'served' && a.purposeStatus !== 'superseded');
        const kindBadge = a.kind === 'generated'
          ? '<span class="sso-pill provider-ok">Created by AI</span>'
          : '<span class="sso-pill">Uploaded</span>';
        const handoffBadge = isActiveForHandoff
          ? '<span class="sso-pill provider-ok">Included in handoff</span>'
          : '<span class="sso-pill">Skipped (already used)</span>';
        const reasonMeta = a.purposeReason || a.intent || '';
        const sizeLabel = a.sizeBytes >= 1024 * 1024
          ? `${(a.sizeBytes / (1024 * 1024)).toFixed(2)} MB`
          : `${Math.max(1, Math.round((a.sizeBytes || 0) / 1024))} KB`;
        return `
        <div class="inspector-item-card">
          <div class="inspector-item-header">
            <div class="inspector-item-title">
              <strong>${escapeHtml(a.filename)}</strong>
              ${kindBadge}
              ${handoffBadge}
              <span class="sso-pill">${escapeHtml(sizeLabel)}</span>
              <span class="sso-pill">${escapeHtml(providerOrSourceLabel(a.providerId))}</span>
            </div>
            <div class="inspector-item-actions">
              <button class="banner-btn small" data-toggle-asset-status="${escapeHtml(a.id)}" data-next-status="${isActiveForHandoff ? 'served' : 'active'}" type="button">${isActiveForHandoff ? 'Skip in handoff' : 'Include in handoff'}</button>
              ${(a.hasDiskFile || a.textPreview) ? `<button class="banner-btn small" data-download-asset="${escapeHtml(a.id)}" type="button">Save file</button>` : ''}
              <button class="banner-btn small" data-remove-asset="${escapeHtml(a.id)}" type="button">Remove</button>
            </div>
          </div>
          ${reasonMeta ? `<div class="inspector-output">${escapeHtml(reasonMeta)}</div>` : ''}
          ${a.textPreview ? `<pre class="inspector-code-block">${escapeHtml(a.textPreview.slice(0, 1200))}</pre>` : ''}
        </div>`;
      }).join('')
      : emptyCard('No uploaded or generated files yet. Upload .docx, .pdf, images, datasets, or drafts to share them across every AI.');

    const historyHeader = `
      <div class="inspector-pane-head" style="margin-top:6px;">
        <span class="inspector-section-title">Conversation history (${activeCtx.turnCount || turnsList.length})</span>
        ${turnsList.length > 0 ? '<button class="banner-btn small" data-clear-turns="1" type="button">Clear history</button>' : ''}
      </div>`;
    const turnsHtml = turnsList.length > 0
      ? `<div class="inspector-turns">
          ${turnsList.map((t) => {
            const isUser = t.role === 'user';
            const who = isUser ? 'You' : providerOrSourceLabel(t.providerId);
            const fullBody = String(t.text || t.rawText || t.rawSummary || '').trim();
            const timeStr = formatShortTime(t.timestamp);
            return `
            <div class="inspector-turn-card">
              <div class="inspector-turn-top">
                <div class="inspector-item-title">
                  <span class="sso-pill ${isUser ? '' : 'provider-ok'}">${escapeHtml(who)} · ${escapeHtml(isUser ? 'Prompt' : 'Reply')}</span>
                  ${t.role !== 'user' && t.providerId ? `<span class="sso-pill">via ${escapeHtml(providerOrSourceLabel(t.providerId))}</span>` : ''}
                  ${t.status === 'interrupted' ? '<span class="sso-pill warn">Cut off</span>' : ''}
                  ${timeStr ? `<span class="inspector-sub-note mono-num">${escapeHtml(timeStr)}</span>` : ''}
                </div>
                <div class="inspector-item-actions">
                  <button class="banner-btn small" data-copy-turn="${escapeHtml(t.id)}" type="button">Copy</button>
                  <button class="banner-btn small" data-remove-turn="${escapeHtml(t.id)}" type="button">Remove</button>
                </div>
              </div>
              <div class="inspector-turn-text">${escapeHtml(fullBody)}</div>
            </div>`;
          }).join('')}
        </div>`
      : emptyCard('No recorded messages yet. Chat with any AI and your conversation milestones will appear here.');
    setHtml($('inspector-pane-assets'), uploadsHeader + assetsHtml + historyHeader + turnsHtml);

    // 4. Handoff prompt pane
    refreshInspectorHandoffPreview({ forceOverwrite: forceHandoffRefresh });
  }

  function renderArtifactInlineEditor() {
    if (!artifactEditorState) return;
    const isEdit = Boolean(artifactEditorState.originalKey);
    setHtml($('inspector-pane-artifacts'), `
      <div class="inspector-inline-form">
        <strong>${isEdit ? `Edit ${escapeHtml(artifactEditorState.filename)}` : 'Add file, code, or chapter draft'}</strong>
        <div class="inspector-inline-row">
          <input type="text" data-art-field="filename" placeholder="Filename (e.g. chapter_3_draft.md, styles.css, notes.txt)" value="${escapeHtml(artifactEditorState.filename || '')}" />
        </div>
        <textarea data-art-field="content" rows="11" placeholder="Paste or write your document, chapter text, or code here...">${escapeHtml(artifactEditorState.content || '')}</textarea>
        <div class="inspector-pane-head">
          <span class="inspector-sub-note">Saved files are automatically shared in handoffs to other AIs and accounts.</span>
          <div class="inspector-item-actions">
            <button class="banner-btn small" data-art-action="cancel-edit" type="button">Cancel</button>
            <button class="banner-btn primary small" data-art-action="save-edit" type="button">${isEdit ? 'Save changes' : 'Add to project'}</button>
          </div>
        </div>
      </div>
    `);
  }

  function renderScriptInlineEditor() {
    if (!scriptEditorState) return;
    const isEdit = Boolean(scriptEditorState.toolCallId);
    const curLang = scriptEditorState.language || 'python';
    setHtml($('inspector-pane-tools'), `
      <div class="inspector-inline-form">
        <strong>${isEdit ? 'Edit script' : 'Add script'}</strong>
        <div class="inspector-inline-row">
          <input type="text" data-script-field="title" placeholder="Title or filename (e.g. build_thesis_docx.py, clean_survey.py)" value="${escapeHtml(scriptEditorState.title || '')}" />
          <select data-script-field="language">
            ${['python', 'bash', 'javascript', 'sql', 'r', 'powershell'].map((l) => `<option value="${l}" ${curLang === l ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </div>
        <textarea data-script-field="inputScript" rows="9" placeholder="Paste Python, Bash, SQL, or JS script...">${escapeHtml(scriptEditorState.inputScript || '')}</textarea>
        <textarea data-script-field="output" rows="3" placeholder="Optional output / result summary...">${escapeHtml(scriptEditorState.output || '')}</textarea>
        <div class="inspector-pane-head">
          <span class="inspector-sub-note">Scripts are included when handing off analytical or file-generation tasks.</span>
          <div class="inspector-item-actions">
            <button class="banner-btn small" data-script-action="cancel-edit" type="button">Cancel</button>
            <button class="banner-btn primary small" data-script-action="save-edit" type="button">${isEdit ? 'Save script' : 'Add script'}</button>
          </div>
        </div>
      </div>
    `);
  }

  document.querySelectorAll('[data-inspector-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeInspectorTab = btn.dataset.inspectorTab;
      artifactEditorState = null;
      scriptEditorState = null;
      renderProjectInspectorContent();
    });
  });

  $('inspector-project-switcher').addEventListener('change', async (e) => {
    const chosenId = e.target.value;
    artifactEditorState = null;
    scriptEditorState = null;
    handoffTextareaDirty = false;
    if (chosenId === 'ephemeral_active') {
      await window.knitz.startEphemeralSession({ resetEphemeral: false, startNewChat: false });
    } else {
      await window.knitz.selectProject({ projectId: chosenId, startNewChat: false });
      setSidebarTab('projects');
    }
    renderProjectInspectorContent({ populateInputs: true, forceHandoffRefresh: true });
  });

  $('btn-inspector-new-project').addEventListener('click', () => openNewProjectModal({ adopt: false }));
  $('btn-inspector-close-project').addEventListener('click', async () => {
    await window.knitz.startEphemeralSession({ resetEphemeral: false, startNewChat: true });
    closeModal();
  });

  $('inspector-pane-artifacts').addEventListener('click', async (e) => {
    const pane = $('inspector-pane-artifacts');
    const actBtn = e.target.closest('[data-art-action]');
    if (actBtn) {
      const act = actBtn.dataset.artAction;
      if (act === 'new') {
        artifactEditorState = { originalKey: null, filename: '', content: '' };
        renderArtifactInlineEditor();
        const fnInput = pane.querySelector('[data-art-field="filename"]');
        if (fnInput) fnInput.focus();
      } else if (act === 'import-file') {
        $('inspector-artifact-file-input').value = '';
        $('inspector-artifact-file-input').click();
      } else if (act === 'cancel-edit') {
        artifactEditorState = null;
        renderProjectInspectorContent();
      } else if (act === 'save-edit') {
        const filename = (pane.querySelector('[data-art-field="filename"]')?.value || '').trim() || 'notes.md';
        const content = (pane.querySelector('[data-art-field="content"]')?.value || '').trimEnd();
        if (!content) {
          showToast('File content cannot be empty', 'warning');
          return;
        }
        const originalKey = artifactEditorState ? artifactEditorState.originalKey : null;
        artifactEditorState = null;
        await window.knitz.saveContextArtifact({
          contextId: $('inspect-context-id').value,
          originalKey,
          filename,
          content
        });
        await refreshInspectorHandoffPreview({ forceOverwrite: !handoffTextareaDirty });
        showToast(`Saved ${filename}`, 'success');
      }
      return;
    }

    const editBtn = e.target.closest('[data-edit-artifact]');
    if (editBtn) {
      const art = (snapshot.context.activeContext.artifacts || []).find((a) => a.key === editBtn.dataset.editArtifact);
      if (art) {
        artifactEditorState = {
          originalKey: art.key,
          filename: art.filename || art.key,
          content: art.content || ''
        };
        renderArtifactInlineEditor();
      }
      return;
    }

    const copyBtn = e.target.closest('[data-copy-artifact]');
    if (copyBtn) {
      const art = (snapshot.context.activeContext.artifacts || []).find((a) => a.key === copyBtn.dataset.copyArtifact);
      if (art && art.content) {
        await navigator.clipboard.writeText(art.content);
        showToast(`Copied ${art.filename}`, 'success');
      }
      return;
    }

    const dlBtn = e.target.closest('[data-download-artifact]');
    if (dlBtn) {
      const res = await window.knitz.downloadContextItem({
        contextId: $('inspect-context-id').value,
        artifactKey: dlBtn.dataset.downloadArtifact
      });
      if (res && res.saved) showToast(`Saved ${res.filename}`, 'success');
      return;
    }

    const rmBtn = e.target.closest('[data-remove-artifact]');
    if (rmBtn) {
      const key = rmBtn.dataset.removeArtifact;
      const art = (snapshot.context.activeContext.artifacts || []).find((a) => a.key === key);
      const ok = await confirmModal({
        title: 'Remove saved file?',
        subtitle: (art && art.filename) || key,
        message: `Remove "${(art && art.filename) || key}" from this project? This cannot be undone.`,
        confirmLabel: 'Remove',
        danger: true
      });
      if (!ok) return;
      await window.knitz.removeContextArtifact($('inspect-context-id').value, key);
      await refreshInspectorHandoffPreview({ forceOverwrite: !handoffTextareaDirty });
      showToast('Removed file', 'info');
    }
  });

  $('inspector-artifact-file-input').addEventListener('change', async (e) => {
    const files = [...(e.target.files || [])];
    if (files.length === 0) return;
    let imported = 0;
    for (const file of files) {
      if (file.size > 5 * 1024 * 1024) continue;
      const content = await file.text();
      if (!content.trim()) continue;
      await window.knitz.saveContextArtifact({
        contextId: $('inspect-context-id').value,
        filename: file.name,
        content
      });
      imported++;
    }
    if (imported > 0) {
      await refreshInspectorHandoffPreview({ forceOverwrite: !handoffTextareaDirty });
      showToast(`Imported ${plural(imported, 'file')} into Code & files`, 'success');
    }
  });

  $('inspector-pane-tools').addEventListener('click', async (e) => {
    const pane = $('inspector-pane-tools');
    const actBtn = e.target.closest('[data-script-action]');
    if (actBtn) {
      const act = actBtn.dataset.scriptAction;
      if (act === 'new') {
        scriptEditorState = { toolCallId: null, title: '', language: 'python', inputScript: '', output: '' };
        renderScriptInlineEditor();
        const titleInput = pane.querySelector('[data-script-field="title"]');
        if (titleInput) titleInput.focus();
      } else if (act === 'cancel-edit') {
        scriptEditorState = null;
        renderProjectInspectorContent();
      } else if (act === 'save-edit') {
        const title = (pane.querySelector('[data-script-field="title"]')?.value || '').trim();
        const language = (pane.querySelector('[data-script-field="language"]')?.value || 'python').trim();
        const inputScript = (pane.querySelector('[data-script-field="inputScript"]')?.value || '').trim();
        const output = (pane.querySelector('[data-script-field="output"]')?.value || '').trim();
        if (!inputScript && !output) {
          showToast('Script code cannot be empty', 'warning');
          return;
        }
        const toolCallId = scriptEditorState ? scriptEditorState.toolCallId : null;
        scriptEditorState = null;
        await window.knitz.saveContextScript({
          contextId: $('inspect-context-id').value,
          toolCallId,
          title,
          toolName: language,
          language,
          inputScript,
          output
        });
        await refreshInspectorHandoffPreview({ forceOverwrite: !handoffTextareaDirty });
        showToast('Saved script', 'success');
      }
      return;
    }

    const editBtn = e.target.closest('[data-edit-script]');
    if (editBtn) {
      const tc = (snapshot.context.activeContext.toolCalls || []).find((t) => t.id === editBtn.dataset.editScript);
      if (tc) {
        scriptEditorState = {
          toolCallId: tc.id,
          title: tc.title || tc.toolName || '',
          language: tc.language || 'python',
          inputScript: tc.inputScript || '',
          output: tc.output || ''
        };
        renderScriptInlineEditor();
      }
      return;
    }

    const copyBtn = e.target.closest('[data-copy-script]');
    if (copyBtn) {
      const tc = (snapshot.context.activeContext.toolCalls || []).find((t) => t.id === copyBtn.dataset.copyScript);
      if (tc && (tc.inputScript || tc.output)) {
        await navigator.clipboard.writeText(tc.inputScript || tc.output);
        showToast('Copied script', 'success');
      }
      return;
    }

    const rmBtn = e.target.closest('[data-remove-script]');
    if (rmBtn) {
      const id = rmBtn.dataset.removeScript;
      const tc = (snapshot.context.activeContext.toolCalls || []).find((t) => t.id === id);
      const ok = await confirmModal({
        title: 'Remove script?',
        subtitle: (tc && (tc.title || tc.toolName)) || 'Script',
        message: 'Remove this saved script from the project? This cannot be undone.',
        confirmLabel: 'Remove',
        danger: true
      });
      if (!ok) return;
      await window.knitz.removeContextScript($('inspect-context-id').value, id);
      await refreshInspectorHandoffPreview({ forceOverwrite: !handoffTextareaDirty });
      showToast('Removed script', 'info');
    }
  });

  $('inspector-pane-assets').addEventListener('click', async (e) => {
    const uploadBtn = e.target.closest('[data-asset-action="upload"]');
    if (uploadBtn) {
      $('inspector-upload-file-input').value = '';
      $('inspector-upload-file-input').click();
      return;
    }

    const toggleBtn = e.target.closest('[data-toggle-asset-status]');
    if (toggleBtn) {
      const nextStatus = toggleBtn.dataset.nextStatus || 'active';
      await window.knitz.updateContextAssetStatus(
        $('inspect-context-id').value,
        toggleBtn.dataset.toggleAssetStatus,
        nextStatus
      );
      await refreshInspectorHandoffPreview({ forceOverwrite: !handoffTextareaDirty });
      showToast(nextStatus === 'active' ? 'File will be included in handoffs' : 'File skipped from handoffs', 'info');
      return;
    }

    const dlAssetBtn = e.target.closest('[data-download-asset]');
    if (dlAssetBtn) {
      const res = await window.knitz.downloadContextItem({
        contextId: $('inspect-context-id').value,
        assetId: dlAssetBtn.dataset.downloadAsset
      });
      if (res && res.saved) showToast(`Saved ${res.filename}`, 'success');
      return;
    }

    const rmAssetBtn = e.target.closest('[data-remove-asset]');
    if (rmAssetBtn) {
      const assetId = rmAssetBtn.dataset.removeAsset;
      const asset = (snapshot.context.activeContext.assets || []).find((a) => a.id === assetId);
      const ok = await confirmModal({
        title: 'Remove uploaded file?',
        subtitle: (asset && asset.filename) || 'Upload',
        message: `Remove "${(asset && asset.filename) || 'this file'}" from the project? This cannot be undone.`,
        confirmLabel: 'Remove',
        danger: true
      });
      if (!ok) return;
      await window.knitz.removeContextAsset($('inspect-context-id').value, assetId);
      await refreshInspectorHandoffPreview({ forceOverwrite: !handoffTextareaDirty });
      showToast('Removed file', 'info');
      return;
    }

    const copyTurnBtn = e.target.closest('[data-copy-turn]');
    if (copyTurnBtn) {
      const turn = (snapshot.context.activeContext.recentTurns || []).find((t) => t.id === copyTurnBtn.dataset.copyTurn);
      if (turn) {
        await navigator.clipboard.writeText(turn.rawText || turn.text || turn.rawSummary || '');
        showToast('Copied message', 'success');
      }
      return;
    }

    const rmTurnBtn = e.target.closest('[data-remove-turn]');
    if (rmTurnBtn) {
      const ok = await confirmModal({
        title: 'Remove message?',
        message: 'Remove this recorded message from the project history? This cannot be undone.',
        confirmLabel: 'Remove',
        danger: true
      });
      if (!ok) return;
      await window.knitz.removeContextTurn($('inspect-context-id').value, rmTurnBtn.dataset.removeTurn);
      await refreshInspectorHandoffPreview({ forceOverwrite: !handoffTextareaDirty });
      showToast('Removed message from history', 'info');
      return;
    }

    const clearTurnsBtn = e.target.closest('[data-clear-turns]');
    if (clearTurnsBtn) {
      const ok = await confirmModal({
        title: 'Clear conversation history?',
        message: 'Clear all recorded messages from this project\'s conversation history?\n\nSaved files, scripts, and uploads will be kept.',
        confirmLabel: 'Clear history',
        danger: true
      });
      if (ok) {
        await window.knitz.removeContextTurn($('inspect-context-id').value, '__all__');
        await refreshInspectorHandoffPreview({ forceOverwrite: !handoffTextareaDirty });
        showToast('Cleared conversation history', 'info');
      }
    }
  });

  $('inspector-upload-file-input').addEventListener('change', async (e) => {
    const files = [...(e.target.files || [])];
    if (files.length === 0) return;
    let uploadedCount = 0;
    for (const file of files) {
      if (file.size > 10 * 1024 * 1024) {
        showToast(`${file.name} exceeds the 10 MB project attachment limit`, 'warning');
        continue;
      }
      const base64Data = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      });
      if (!base64Data) continue;
      await window.knitz.uploadContextAsset({
        contextId: $('inspect-context-id').value,
        filename: file.name,
        mimeType: file.type || '',
        base64Data
      });
      uploadedCount++;
    }
    if (uploadedCount > 0) {
      await refreshInspectorHandoffPreview({ forceOverwrite: !handoffTextareaDirty });
      showToast(`Uploaded ${plural(uploadedCount, 'file')} to project`, 'success');
    }
  });

  $('inspect-handoff-textarea').addEventListener('input', () => {
    handoffTextareaDirty = true;
    $('inspector-handoff-stats').textContent = 'Not saved yet';
  });

  $('btn-save-handoff-prompt').addEventListener('click', async () => {
    const customText = $('inspect-handoff-textarea').value.trim();
    await window.knitz.saveContextHandoffPrompt($('inspect-context-id').value, customText || null);
    handoffTextareaDirty = false;
    await refreshInspectorHandoffPreview({ forceOverwrite: true });
    showToast(
      customText ? 'Notes saved. The next AI will get them' : 'Notes written again for you',
      'success'
    );
  });

  $('btn-reset-handoff-prompt').addEventListener('click', async () => {
    const ok = await confirmModal({
      title: 'Start the notes over?',
      message: 'Your changes will be thrown away and Knitz will write the notes again.',
      confirmLabel: 'Start over',
      danger: true
    });
    if (!ok) return;
    await window.knitz.saveContextHandoffPrompt($('inspect-context-id').value, null);
    handoffTextareaDirty = false;
    await refreshInspectorHandoffPreview({ forceOverwrite: true });
    showToast('Notes written again for you', 'info');
  });

  $('btn-send-handoff-now').addEventListener('click', async () => {
    const contextId = $('inspect-context-id').value;
    if (handoffTextareaDirty) {
      const customText = $('inspect-handoff-textarea').value.trim();
      await window.knitz.saveContextHandoffPrompt(contextId, customText || null);
      handoffTextareaDirty = false;
    }
    closeModal();
    const res = await window.knitz.sendProjectHandoffNow({ contextId });
    if (res && res.ok) {
      showToast('Notes and files sent to the AI', 'success');
    } else if (res && res.error) {
      showToast(res.error, 'warning');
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
    if (handoffTextareaDirty) {
      patch.customHandoffText = $('inspect-handoff-textarea').value.trim() || null;
      handoffTextareaDirty = false;
    }
    await window.knitz.updateProject($('inspect-context-id').value, patch);
    await refreshInspectorHandoffPreview({ forceOverwrite: true });
    showToast('Project details saved', 'success');
  });

  $('btn-promote-from-inspector').addEventListener('click', () => openNewProjectModal({ adopt: true }));

  $('btn-copy-context-brief').addEventListener('click', async () => {
    const editorVal = ($('inspect-handoff-textarea').value || '').trim();
    if (editorVal) {
      await navigator.clipboard.writeText(editorVal);
      showToast('Notes copied', 'success');
      return;
    }
    const bundle = await window.knitz.exportProjectBundle($('inspect-context-id').value);
    if (bundle && bundle.markdownBrief) {
      await navigator.clipboard.writeText(bundle.markdownBrief);
      showToast('Notes copied', 'success');
    } else {
      showToast('Nothing to copy yet', 'warning');
    }
  });

  /* ---------- events from the app ---------- */

  window.knitz.onSnapshot((nextSnap) => {
    snapshot = nextSnap;
    renderAll();
  });

  window.knitz.onToast((t) => showToast(t.message, t.type));

  window.knitz.onLimitAlert((alert) => {
    pendingLimitAlert = alert;
    limitBannerTitleEl.textContent = `${alert.providerName} says "${alert.accountLabel}" is out of messages`;
    limitBannerDescEl.textContent = 'Switch to your next account and keep going. This one will rest until its messages come back.';
    limitBannerEl.classList.remove('hidden');
    requestAnimationFrame(syncStageBounds);
  });

  window.knitz.onAuthChanged(({ accountId, previous, current }) => {
    const acct = snapshot && snapshot.accounts.find((a) => a.id === accountId);
    // Gemini rides on the Google sign-in, so it is announced as "Google"
    const announced = ['google', ...PROVIDER_IDS.filter((pid) => pid !== 'gemini')];
    const newlySignedIn = announced.filter((k) => !(previous || {})[k] && (current || {})[k]);
    if (acct && newlySignedIn.length > 0) {
      const names = newlySignedIn.map((k) => (k === 'google' ? 'Google' : providerName(k))).join(', ');
      showToast(`${acct.label}: signed in to ${names}`, 'success');
    }
  });

  window.knitz.onBrowserAuthState((status) => {
    browserAuthStatus = status || { active: false };
    renderAll();
  });

  window.knitz.onViewLoading((state) => {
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

  if (window.knitz.onHandoffState) {
    window.knitz.onHandoffState((state) => {
      setHandoffState(state);
    });
  }

  if (window.knitz.onConnectivityState) {
    window.knitz.onConnectivityState((state) => {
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
    if (window.knitz.reportNetworkStatus) {
      window.knitz.reportNetworkStatus(online);
    }
    renderConnectivityBanner();
    requestAnimationFrame(syncStageBounds);
  };
  window.addEventListener('online', handleBrowserOnlineChange);
  window.addEventListener('offline', handleBrowserOnlineChange);

  if (window.knitz.onSsoBatchState) {
    window.knitz.onSsoBatchState((state) => {
      ssoBatchState = state || { active: false };
      renderSsoBatchBanner();
      renderAccounts();
      renderTopBar();
      requestAnimationFrame(syncStageBounds);
    });
  }

  /* ---------- Horizontal Resizable Sidebar & Split Panels ---------- */
  const DEFAULT_SIDEBAR_WIDTH = 312;
  const MIN_SIDEBAR_WIDTH = 256;
  const MAX_SIDEBAR_WIDTH = 520;
  const DEFAULT_SPLIT_PCT = 48;
  const MIN_SPLIT_PCT = 35;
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
      try { localStorage.setItem('knitz.sidebarWidth', String(clamped)); } catch (_) {}
    }
    scheduleBoundsSync();
  }

  function applyWebViewSplitPct(pct, persist = false) {
    const clamped = Math.max(MIN_SPLIT_PCT, Math.min(MAX_SPLIT_PCT, Math.round(pct * 10) / 10));
    stageSplitEl.style.setProperty('--webview-split-pct', `${clamped}%`);
    if (persist) {
      try { localStorage.setItem('knitz.webviewSplitPct', String(clamped)); } catch (_) {}
    }
    scheduleBoundsSync();
  }

  try {
    const savedSidebar = Number(localStorage.getItem('knitz.sidebarWidth'));
    if (Number.isFinite(savedSidebar) && savedSidebar >= MIN_SIDEBAR_WIDTH && savedSidebar <= MAX_SIDEBAR_WIDTH) {
      sidebarEl.classList.add('resizing');
      applySidebarWidth(savedSidebar, false);
      requestAnimationFrame(() => sidebarEl.classList.remove('resizing'));
    }
    const savedSplit = Number(localStorage.getItem('knitz.webviewSplitPct'));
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

  // Keep the page view lined up with the window on every resize, split toggle, or sidebar change
  const boundsObserver = new ResizeObserver(scheduleBoundsSync);
  boundsObserver.observe(stageEl);
  boundsObserver.observe(stageSplitEl);
  boundsObserver.observe(agentSplitResizerEl);
  boundsObserver.observe(sidebarEl);
  boundsObserver.observe(agentWorkspaceEl);
  if ($('unified-workspace')) boundsObserver.observe($('unified-workspace'));
  if ($('unified-artifact-pane')) boundsObserver.observe($('unified-artifact-pane'));
  sidebarEl.addEventListener('transitionend', (e) => {
    if (e.propertyName === 'width' || e.propertyName === 'min-width') scheduleBoundsSync();
  });
  window.addEventListener('resize', scheduleBoundsSync);

  // Refresh countdowns. setHtml skips the DOM when nothing visible changed.
  setInterval(() => {
    if (!snapshot) return;
    renderProviders();
    renderSwitchBox();
    renderAccounts();
    renderTopBar();
  }, 5000);

  let lastAgentMsgCount = 0;
  if (window.knitz.onAgentState) {
    window.knitz.onAgentState((nextAgentState) => {
      const nextCount = (nextAgentState && nextAgentState.messages) ? nextAgentState.messages.length : 0;
      const prevAct = agentState && agentState.activity;
      const nextAct = nextAgentState && nextAgentState.activity;
      const prevBusy = Boolean(agentState && agentState.busy);
      const nextBusy = Boolean(nextAgentState && nextAgentState.busy);
      if (!prevBusy && nextBusy) agentConsoleOpen = false;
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

  if (window.knitz.onAgentDelta) {
    window.knitz.onAgentDelta((delta) => {
      if (typeof delta === 'string' && delta.length > 0) {
        if (delta.startsWith('\u0001RESET\u0001')) agentStreamingText = delta.slice(7);
        else agentStreamingText += delta;
        renderAgentUi();
      }
    });
  }

  /* ---------- First-run tutorial (issue #159) ---------- */
  // Steps and words live in src/ui/onboarding.js. The AI page hides while the tour is open
  // (see hideWebView in syncStageBounds), so the highlight can sit over any part of the window.
  const Tour = window.KnitzOnboarding || null;
  const tourRootEl = $('tour-root');
  const tourSpotlightEl = $('tour-spotlight');
  const tourCardEl = $('tour-card');
  const tourCounterEl = $('tour-counter');
  const tourTitleEl = $('tour-title');
  const tourBodyEl = $('tour-body');
  const tourTipEl = $('tour-tip');
  const tourBackBtn = $('btn-tour-back');
  const tourNextBtn = $('btn-tour-next');
  const tourSkipBtn = $('btn-tour-skip');
  let tourIndex = 0;
  let tourReturnFocusEl = null;
  let tourStartSidebarTab = null;
  let tourLaunchChecked = false;

  function isTourTargetVisible(el) {
    if (!el || el.closest('.hidden')) return false;
    // The drawer keeps its size while folded away, so check the sidebar state too
    if (sidebarEl.classList.contains('collapsed') && el.closest('.sidebar-drawer')) return false;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') return false;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    return r.right > 0 && r.bottom > 0 && r.left < window.innerWidth && r.top < window.innerHeight;
  }

  // Highlight the step's button and put the card beside it, or center the card when the
  // button can't be seen (folded sidebar, small window)
  function placeTour() {
    if (!tourActive) return;
    const step = Tour.STEPS[tourIndex];
    const targetId = Tour.resolveTarget(step, (id) => isTourTargetVisible($(id)));
    const target = targetId ? $(targetId) : null;
    tourRootEl.classList.toggle('tour-no-target', !target);
    tourSpotlightEl.classList.toggle('hidden', !target);
    tourCardEl.classList.toggle('tour-card-centered', !target);
    if (!target) {
      tourCardEl.style.left = '';
      tourCardEl.style.top = '';
      return;
    }
    const pad = 6;
    const gap = 14;
    const margin = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const r = target.getBoundingClientRect();
    const box = {
      left: Math.max(r.left - pad, 2),
      top: Math.max(r.top - pad, 2),
      right: Math.min(r.right + pad, vw - 2),
      bottom: Math.min(r.bottom + pad, vh - 2)
    };
    Object.assign(tourSpotlightEl.style, {
      left: `${box.left}px`,
      top: `${box.top}px`,
      width: `${box.right - box.left}px`,
      height: `${box.bottom - box.top}px`
    });
    const cw = tourCardEl.offsetWidth;
    const ch = tourCardEl.offsetHeight;
    let left;
    let top;
    if (box.right + gap + cw <= vw - margin) {
      left = box.right + gap; top = box.top;
    } else if (box.bottom + gap + ch <= vh - margin) {
      left = box.left; top = box.bottom + gap;
    } else if (box.top - gap - ch >= margin) {
      left = box.left; top = box.top - gap - ch;
    } else {
      left = box.left - gap - cw; top = box.top;
    }
    left = Math.min(Math.max(left, margin), Math.max(vw - cw - margin, margin));
    top = Math.min(Math.max(top, margin), Math.max(vh - ch - margin, margin));
    tourCardEl.style.left = `${left}px`;
    tourCardEl.style.top = `${top}px`;
  }

  // Build "Click **Add account**" as text plus <strong>, never as HTML
  function fillTourText(el, text) {
    el.replaceChildren(...Tour.splitBold(text).map((part) => {
      if (!part.bold) return document.createTextNode(part.text);
      const strong = document.createElement('strong');
      strong.textContent = part.text;
      return strong;
    }));
  }

  function showTourStep(index) {
    tourIndex = Math.min(Math.max(index, 0), Tour.STEPS.length - 1);
    const step = Tour.STEPS[tourIndex];
    if (step.sidebarTab && activeSidebarTab !== step.sidebarTab) setSidebarTab(step.sidebarTab);
    if (providerPickerEl.open) providerPickerEl.open = false;
    tourCounterEl.textContent = Tour.stepLabel(tourIndex);
    tourTitleEl.textContent = step.title;
    fillTourText(tourBodyEl, step.body);
    tourTipEl.textContent = step.tip || '';
    tourTipEl.classList.toggle('hidden', !step.tip);
    tourBackBtn.disabled = tourIndex === 0;
    tourNextBtn.textContent = Tour.isLastStep(tourIndex) ? 'Done' : 'Next';
    placeTour();
    // Measure again once a newly opened sidebar tab has been laid out
    requestAnimationFrame(() => requestAnimationFrame(placeTour));
    tourNextBtn.focus();
  }

  function startTour() {
    if (!Tour || tourActive || !snapshot) return;
    if (activeModalId) closeModal({ forceAll: true });
    tourActive = true;
    tourReturnFocusEl = document.activeElement;
    tourStartSidebarTab = activeSidebarTab;
    // Saved as soon as it opens, so it is shown once even if the app is closed mid-way
    if (snapshot.preferences && snapshot.preferences.onboardingCompleted !== true) {
      snapshot.preferences.onboardingCompleted = true;
      Promise.resolve(window.knitz.updatePreferences({ onboardingCompleted: true })).catch(() => {});
    }
    tourRootEl.classList.remove('hidden');
    renderAccounts();
    syncStageBounds();
    showTourStep(0);
  }

  function endTour() {
    if (!tourActive) return;
    tourActive = false;
    tourRootEl.classList.add('hidden');
    tourSpotlightEl.classList.add('hidden');
    if (tourStartSidebarTab && activeSidebarTab !== tourStartSidebarTab) setSidebarTab(tourStartSidebarTab);
    tourStartSidebarTab = null;
    if (snapshot) renderAccounts();
    syncStageBounds();
    const back = tourReturnFocusEl;
    tourReturnFocusEl = null;
    if (back && typeof back.focus === 'function' && document.contains(back)) back.focus();
    // An update notice that arrived during the tour opens now
    if (pendingAutoUpdatePrompt && !activeModalId) {
      pendingAutoUpdatePrompt = false;
      requestAnimationFrame(() => maybeAutoOpenUpdateModal(latestAppUpdateStatus));
    }
  }

  function maybeStartTourOnLaunch() {
    if (tourLaunchChecked || !Tour || !snapshot) return;
    if (!Tour.shouldShowOnLaunch(snapshot.preferences)) {
      tourLaunchChecked = true;
      return;
    }
    // Let a dialog or sign-in that opened first finish before the tour starts
    if (activeModalId || (browserAuthStatus && browserAuthStatus.active)) {
      setTimeout(maybeStartTourOnLaunch, 1500);
      return;
    }
    tourLaunchChecked = true;
    startTour();
  }

  tourNextBtn.addEventListener('click', () => {
    if (Tour.isLastStep(tourIndex)) endTour();
    else showTourStep(Tour.nextIndex(tourIndex));
  });
  tourBackBtn.addEventListener('click', () => showTourStep(Tour.prevIndex(tourIndex)));
  tourSkipBtn.addEventListener('click', endTour);

  // Runs before every other key handler while the tour is open: Esc skips, arrows and Enter
  // move, and Tab stays on the tour's buttons
  window.addEventListener('keydown', (e) => {
    if (!tourActive) return;
    e.stopPropagation();
    if (e.key === 'Tab') {
      e.preventDefault();
      const items = [tourSkipBtn, tourBackBtn, tourNextBtn].filter((b) => !b.disabled);
      const i = items.indexOf(document.activeElement);
      const next = e.shiftKey
        ? (i <= 0 ? items.length - 1 : i - 1)
        : (i < 0 || i === items.length - 1 ? 0 : i + 1);
      items[next].focus();
      return;
    }
    // Enter or Space on a focused tour button presses that button
    if ((e.key === 'Enter' || e.key === ' ') && document.activeElement &&
        document.activeElement.tagName === 'BUTTON' && tourCardEl.contains(document.activeElement)) {
      return;
    }
    const action = Tour.actionForKey(e.key);
    if (!action) return;
    e.preventDefault();
    if (action === 'skip') endTour();
    else if (action === 'back') showTourStep(Tour.prevIndex(tourIndex));
    else tourNextBtn.click();
  }, true);

  window.addEventListener('resize', () => requestAnimationFrame(placeTour));
  sidebarEl.addEventListener('transitionend', () => requestAnimationFrame(placeTour));
  new ResizeObserver(() => requestAnimationFrame(placeTour)).observe(sidebarEl);

  $('btn-settings-replay-tour').addEventListener('click', () => {
    closeModal({ forceAll: true });
    requestAnimationFrame(startTour);
  });

  window.knitz.getSnapshot().then((initialSnap) => {
    snapshot = initialSnap;
    renderAll();
    // Give the window a moment to settle so the first highlight lands in the right place
    setTimeout(maybeStartTourOnLaunch, 600);
  });
  window.knitz.getBrowserAuthStatus().then((status) => {
    browserAuthStatus = status || { active: false };
    renderAll();
  });
  if (window.knitz.getConnectivityState) {
    window.knitz.getConnectivityState().then((st) => {
      if (st) {
        connectivityState = { ...connectivityState, ...st, online: Boolean(st.online && navigator.onLine !== false) };
        renderConnectivityBanner();
        requestAnimationFrame(syncStageBounds);
      }
    }).catch(() => {});
  }
  if (window.knitz.agentGetState) {
    window.knitz.agentGetState().then((st) => {
      agentState = st;
      agentStateLoaded = true;
      if (activeSidebarTab === 'agent') {
        switchToAgentChat();
      } else {
        agentSplitWebView = false;
      }
      renderProjectsTab();
      renderAgentUi();
      requestAnimationFrame(syncStageBounds);
    }).catch(() => {
      agentStateLoaded = true;
      requestAnimationFrame(syncStageBounds);
    });
  } else {
    agentStateLoaded = true;
  }

  /* ---------- Knitz Chat, Optimistic Artifact Drawer, Disclosure & DOM Report ---------- */

  function openKnitzV1DisclosureModal({ onAccept = null } = {}) {
    pendingUnifiedDisclosureAction = typeof onAccept === 'function' ? onAccept : null;
    const dirEl = $('knitz-v1-disclosure-artifacts-dir');
    if (dirEl) {
      dirEl.textContent = (unifiedState && unifiedState.artifactsDir) || 'your Knitz artifacts folder';
    }
    openModal('modal-knitz-v1-disclosure');
  }

  function openDomIssueReportModal(report) {
    if (!report) return;
    activeDomIssueReport = report;
    $('dom-report-summary').textContent = report.summaryText || 'An AI website updated its page layout.';
    $('dom-report-diagnostics').textContent = report.diagnosticsBlock || '';
    openModal('modal-dom-report');
  }

  const UNIFIED_STYLE_LABELS = {
    'knitz-default': 'Default',
    academic: 'Academic',
    researcher: 'Researcher',
    jolly: 'Jolly',
    custom: 'Custom',
    concise: 'Concise',
    natural: 'Natural',
    technical: 'Technical',
    off: 'Off'
  };

  function syncUnifiedSendButton() {
    const sendBtn = $('btn-unified-send');
    const inputEl = $('unified-prompt-input');
    if (!sendBtn || !inputEl) return;
    const hasPayload = Boolean(inputEl.value.trim() || unifiedAttachments.length > 0);
    sendBtn.classList.toggle('is-ready', hasPayload);
    sendBtn.disabled = !hasPayload;
  }

  function resizeUnifiedPromptInput() {
    const inputEl = $('unified-prompt-input');
    if (!inputEl) return;
    inputEl.style.height = 'auto';
    inputEl.style.height = `${Math.min(160, Math.max(28, inputEl.scrollHeight))}px`;
  }

  async function addUnifiedFilesFromBrowserFiles(fileList) {
    const MAX_FILE_BYTES = 12 * 1024 * 1024;
    const files = [...(fileList || [])];
    if (files.length === 0) return;
    const added = [];
    for (const file of files) {
      if (unifiedAttachments.length + added.length >= 6) {
        showToast('You can attach up to 6 files per message.', 'warning');
        break;
      }
      if (file.size > MAX_FILE_BYTES) {
        showToast(`${file.name || 'File'} exceeds the 12 MB attachment limit.`, 'warning');
        continue;
      }
      const dataUrl = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      });
      const comma = dataUrl.indexOf(',');
      if (comma < 0) continue;
      const dataB64 = dataUrl.slice(comma + 1);
      if (!dataB64) continue;
      const mimeType = file.type || 'application/octet-stream';
      const fallbackExt = mimeType.startsWith('image/') ? `.${mimeType.split('/')[1].replace(/[^a-z0-9]/gi, '') || 'png'}` : '.bin';
      const filename = file.name && file.name.trim() ? file.name.trim() : `pasted-${Date.now()}${fallbackExt}`;
      added.push({ filename, mimeType, dataB64, byteLength: file.size });
    }
    if (added.length > 0) {
      unifiedAttachments = [...unifiedAttachments, ...added].slice(0, 6);
      renderUnifiedAttachmentTray();
      syncUnifiedSendButton();
    }
  }

  function renderUnifiedAttachmentTray() {
    const trayEl = $('unified-attachment-tray');
    const listEl = $('unified-attachment-list');
    if (!trayEl || !listEl) return;
    const hasFiles = unifiedAttachments.length > 0;
    trayEl.classList.toggle('hidden', !hasFiles);
    if (!hasFiles) {
      setHtml(listEl, '');
      syncUnifiedSendButton();
      return;
    }
    setHtml(listEl, unifiedAttachments.map((att, idx) => {
      const isImage = Boolean(att.mimeType && String(att.mimeType).startsWith('image/') && (att.previewDataUrl || att.dataB64));
      if (isImage) {
        const src = att.previewDataUrl || `data:${att.mimeType};base64,${att.dataB64}`;
        return `
          <div class="agent-attachment-thumb" title="Preview ${escapeHtml(att.filename)}">
            <button type="button" class="agent-attachment-preview" data-preview-unified-att="${idx}" aria-label="Preview ${escapeHtml(att.filename)}">
              <img src="${escapeHtml(src)}" alt="${escapeHtml(att.filename)}" />
            </button>
            <button type="button" class="agent-attachment-thumb-remove" data-remove-unified-att="${idx}" aria-label="Remove ${escapeHtml(att.filename)}" title="Remove">
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>
            </button>
          </div>`;
      }
      const ext = getAttachmentExtension(att.filename);
      const sizeStr = att.byteLength ? ` (${formatBytesShort(att.byteLength)})` : '';
      return `
        <div class="agent-attachment-pill" title="Preview ${escapeHtml(att.filename + sizeStr)}">
          <button type="button" class="agent-attachment-pill-open" data-preview-unified-att="${idx}" aria-label="Preview ${escapeHtml(att.filename)}">
            ${ext ? `<span class="att-ext-badge">${escapeHtml(ext)}</span>` : '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke="currentColor" stroke-width="1.8"/><polyline points="14 2 14 8 20 8" stroke="currentColor" stroke-width="1.8"/></svg>'}
            <span class="agent-attachment-name">${escapeHtml(att.filename)}</span>
          </button>
          <button type="button" class="agent-attachment-remove" data-remove-unified-att="${idx}" aria-label="Remove ${escapeHtml(att.filename)}" title="Remove">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>
          </button>
        </div>`;
    }).join(''));
    syncUnifiedSendButton();
  }

  function renderUnifiedComposerControls() {
    const optionsMenu = $('unified-options-menu');
    const optionsTrigger = optionsMenu ? optionsMenu.querySelector('.unified-options-trigger') : null;
    const stylePop = $('unified-style-pop');
    const projPop = $('unified-project-pop');
    const chipsEl = $('unified-active-chips');

    const thinkingOn = Boolean(unifiedState && unifiedState.thinkingEnabled);
    const thinkingBtn = $('btn-unified-thinking');
    if (thinkingBtn) {
      thinkingBtn.setAttribute('aria-pressed', String(thinkingOn));
      thinkingBtn.setAttribute('aria-checked', String(thinkingOn));
    }

    const preset = (snapshot && snapshot.preferences && snapshot.preferences.writingStylePreset) || 'knitz-default';
    const hasCustomStyle = preset !== 'knitz-default' && preset !== 'off';
    const niceStyle = UNIFIED_STYLE_LABELS[preset] || 'Default';
    if (stylePop) {
      stylePop.querySelectorAll('[data-unified-style]').forEach((btn) => {
        btn.setAttribute('aria-checked', String(btn.dataset.unifiedStyle === preset));
      });
    }

    const ctxSnap = (snapshot && snapshot.context) || {};
    const isProject = Boolean(ctxSnap.activeMode === 'project' && ctxSnap.activeContext);
    const activeProjId = isProject ? ctxSnap.activeProjectId : '';
    const activeProjName = isProject ? ctxSnap.activeContext.name : '';
    const projects = Array.isArray(ctxSnap.projects) ? ctxSnap.projects : [];
    if (projPop) {
      const items = [
        `<button type="button" role="menuitemradio" data-unified-project="" aria-checked="${String(!isProject)}">
          <span class="unified-pop-title">None</span>
          <span class="unified-pop-desc">Fresh chat without project files</span>
        </button>`,
        ...projects.map((p) => `
          <button type="button" role="menuitemradio" data-unified-project="${escapeHtml(p.id)}" aria-checked="${String(p.id === activeProjId)}">
            <span class="unified-pop-title">${escapeHtml(p.name)}</span>
            <span class="unified-pop-desc">${escapeHtml(p.objective || `${plural(p.artifactCount || 0, 'file')} · ${plural(p.turnCount || 0, 'message')}`)}</span>
          </button>`),
        '<div class="unified-pop-sep" role="separator"></div>',
        `<button type="button" role="menuitem" data-unified-project="__new__">
          <span class="unified-pop-title">+ New project</span>
          <span class="unified-pop-desc">Save files and context across AIs</span>
        </button>`
      ];
      setHtml(projPop, items.join(''));
    }

    if (chipsEl) {
      const chips = [];
      const xSvg = '<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
      if (thinkingOn) {
        chips.push(`<span class="unified-active-chip"><span>Thinking</span><button type="button" class="unified-active-chip-clear" data-clear-unified-opt="thinking" aria-label="Turn off Thinking" title="Turn off Thinking">${xSvg}</button></span>`);
      }
      if (hasCustomStyle) {
        chips.push(`<span class="unified-active-chip"><span>${escapeHtml(niceStyle)}</span><button type="button" class="unified-active-chip-clear" data-clear-unified-opt="style" aria-label="Reset writing style to Default" title="Reset writing style">${xSvg}</button></span>`);
      }
      if (isProject) {
        chips.push(`<span class="unified-active-chip" title="Linked project: ${escapeHtml(activeProjName)}"><span>${escapeHtml(activeProjName)}</span><button type="button" class="unified-active-chip-clear" data-clear-unified-opt="project" aria-label="Unlink project" title="Unlink project">${xSvg}</button></span>`);
      }
      setHtml(chipsEl, chips.join(''));
    }

    if (optionsTrigger) {
      optionsTrigger.classList.toggle('has-active-options', thinkingOn || hasCustomStyle || isProject);
    }
    syncUnifiedSendButton();
  }

  function renderUnifiedArtifactDrawer() {
    const paneEl = $('unified-artifact-pane');
    if (!paneEl) return;
    const drawer = unifiedState && unifiedState.artifactDrawer;
    const visible = Boolean(isUnifiedWorkspaceVisible() && drawer && drawer.open);
    paneEl.classList.toggle('hidden', !visible);
    if (!visible) {
      syncUnifiedArtifactBounds();
      return;
    }

    $('unified-artifact-title').textContent = drawer.title || drawer.filename || 'Artifact';
    $('unified-artifact-badge').textContent = String(drawer.language || 'file').toUpperCase();
    const isStreaming = drawer.status === 'streaming';
    $('unified-artifact-streaming-bar').classList.toggle('hidden', !isStreaming);

    const showCode = isStreaming || drawer.mode === 'code';
    const previewTabBtn = $('btn-unified-artifact-preview');
    const codeTabBtn = $('btn-unified-artifact-code');
    previewTabBtn.classList.toggle('active', !showCode);
    previewTabBtn.setAttribute('aria-selected', String(!showCode));
    previewTabBtn.disabled = isStreaming;
    codeTabBtn.classList.toggle('active', showCode);
    codeTabBtn.setAttribute('aria-selected', String(showCode));

    const codeEl = $('unified-artifact-code-view');
    const previewStageEl = $('unified-artifact-preview-stage');
    codeEl.classList.toggle('hidden', !showCode);
    previewStageEl.classList.toggle('hidden', showCode);
    if (showCode) {
      codeEl.textContent = drawer.codeText || (isStreaming ? 'Receiving artifact…' : '');
    }
    requestAnimationFrame(syncUnifiedArtifactBounds);
  }

  let unifiedLiveElapsedTimer = null;
  let unifiedLiveThinkingUserOpen = null; // null = auto, true/false = user override
  let unifiedLiveThinkingReqId = null;

  function formatUnifiedToolRows(toolCalls = []) {
    if (!Array.isArray(toolCalls) || toolCalls.length === 0) return '';
    return `<div class="unified-tool-list">${toolCalls.map((tc) => {
      const running = tc.status === 'running';
      const isErr = tc.status === 'error';
      const title = running ? (tc.label || 'Using tool') : (tc.doneLabel || tc.label || 'Used tool');
      const icon = running
        ? '<span class="mini-spinner unified-tool-spin" aria-hidden="true"></span>'
        : (isErr
          ? '<span class="unified-tool-mark err" aria-hidden="true">!</span>'
          : '<span class="unified-tool-mark done" aria-hidden="true"><svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>');
      const detailHtml = tc.detail
        ? `<span class="unified-tool-detail">${escapeHtml(tc.detail)}</span>`
        : '';
      return `<div class="unified-tool-row ${running ? 'is-running' : (isErr ? 'is-error' : 'is-done')}">${icon}<span class="unified-tool-label">${escapeHtml(title)}</span>${detailHtml}</div>`;
    }).join('')}</div>`;
  }

  function renderCompletedUnifiedActivity(m) {
    const thinking = String((m && m.thinking) || '').trim();
    const tools = Array.isArray(m && m.toolCalls) ? m.toolCalls : [];
    const durSec = Number(m && m.thinkingDurationSec) || 0;
    if (!thinking && tools.length === 0) return '';

    const summaryParts = [];
    if (thinking || durSec > 0) {
      summaryParts.push(durSec > 0 ? `Thought for ${durSec}s` : 'Thinking');
    }
    if (tools.length === 1) {
      summaryParts.push(tools[0].doneLabel || tools[0].label || 'Used 1 tool');
    } else if (tools.length > 1) {
      summaryParts.push(`Used ${tools.length} tools`);
    }

    const toolsHtml = formatUnifiedToolRows(tools);
    const thinkHtml = thinking
      ? `<div class="unified-thinking-body">${escapeHtml(thinking)}</div>`
      : '';
    return `
      <details class="unified-activity-card is-done">
        <summary class="unified-activity-summary">
          <svg class="unified-activity-chevron" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
          <span>${escapeHtml(summaryParts.join(' · '))}</span>
        </summary>
        <div class="unified-activity-content">
          ${toolsHtml}
          ${thinkHtml}
        </div>
      </details>`;
  }

  function syncUnifiedElapsedTicker(live) {
    if (unifiedLiveElapsedTimer) {
      clearInterval(unifiedLiveElapsedTimer);
      unifiedLiveElapsedTimer = null;
    }
    if (!live || !live.startedAt) return;
    const update = () => {
      const el = document.querySelector('[data-unified-live-elapsed]');
      if (!el) return;
      const secs = Math.max(0, Math.floor((Date.now() - live.startedAt) / 1000));
      el.textContent = secs >= 1 ? `${secs}s` : '';
    };
    update();
    unifiedLiveElapsedTimer = setInterval(update, 1000);
  }

  let unifiedHistorySearchQuery = '';
  const HISTORY_FLAVOR_DELAY_MS = 550;
  let historyFlavorTimer = null;
  let historyFlavorRowEl = null;

  function hideHistoryFlavorTooltip() {
    if (historyFlavorTimer) {
      clearTimeout(historyFlavorTimer);
      historyFlavorTimer = null;
    }
    historyFlavorRowEl = null;
    const tip = $('history-flavor-tooltip');
    if (tip) {
      tip.classList.add('hidden');
      tip.setAttribute('aria-hidden', 'true');
    }
  }

  function showHistoryFlavorTooltipForRow(rowEl) {
    const tip = $('history-flavor-tooltip');
    if (!tip || !rowEl || !rowEl.isConnected || activeSidebarTab !== 'history') return;
    const chatId = rowEl.dataset.historySelect;
    const chats = (unifiedState && Array.isArray(unifiedState.chats)) ? unifiedState.chats : [];
    const entry = chats.find((c) => c.id === chatId);
    if (!entry) return;

    const modeName = entry.modelMode === 'knitz-v1'
      ? 'Knitz-V1'
      : ((snapshot && snapshot.providers[entry.modelMode] && snapshot.providers[entry.modelMode].name) || entry.modelMode || 'Unified');
    const msgCount = Number(entry.messageCount) || 0;
    const when = formatRelativeHistoryTime(entry.updatedAt);
    const metaParts = [modeName, `${msgCount} message${msgCount === 1 ? '' : 's'}`];
    if (entry.memoryIsCustom) metaParts.push('Your notes');
    if (when) metaParts.push(when);

    const summaryText = entry.memorySummary && entry.memorySummary.trim()
      ? entry.memorySummary.trim()
      : (msgCount === 0
        ? 'Fresh conversation — no messages sent yet.'
        : 'No notes yet. Open this chat to carry on.');

    $('history-flavor-title').textContent = entry.title || 'New chat';
    $('history-flavor-meta').textContent = metaParts.join(' · ');
    const bodyEl = $('history-flavor-body');
    bodyEl.textContent = summaryText;
    bodyEl.classList.toggle('is-empty', !(entry.memorySummary && entry.memorySummary.trim()));

    // Measure & position safely inside sidebar bounds so Electron's WebContentsView never clips it
    tip.style.visibility = 'hidden';
    tip.classList.remove('hidden');
    tip.setAttribute('aria-hidden', 'false');

    const rowRect = rowEl.getBoundingClientRect();
    const sidebarRect = sidebarEl ? sidebarEl.getBoundingClientRect() : { left: 0, right: 312 };
    const drawerLeft = Math.max(8, sidebarRect.left + 58);
    const maxTipWidth = Math.max(180, Math.min(252, sidebarRect.right - drawerLeft - 10));
    tip.style.width = `${Math.round(maxTipWidth)}px`;

    const tipRect = tip.getBoundingClientRect();
    let top = rowRect.bottom + 6;
    if (top + tipRect.height > window.innerHeight - 12) {
      top = Math.max(10, rowRect.top - tipRect.height - 6);
    }
    const left = Math.min(drawerLeft, Math.max(8, sidebarRect.right - tipRect.width - 8));
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
    tip.style.visibility = 'visible';
  }

  function formatRelativeHistoryTime(ts) {
    const n = Number(ts) || 0;
    if (!n) return '';
    const diffSec = Math.max(0, Math.floor((Date.now() - n) / 1000));
    if (diffSec < 45) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86_400) return `${Math.floor(diffSec / 3600)}h ago`;
    if (diffSec < 172_800) return 'yesterday';
    const d = new Date(n);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function updateSettingsMemorySummary() {
    const el = $('settings-memory-summary');
    if (!el) return;
    const activeChat = unifiedState && unifiedState.activeChat;
    const activeMem = (activeChat && activeChat.memory) || { summary: '', isCustom: false };
    const hasSummary = Boolean(activeMem.summary && activeMem.summary.trim());
    if (!activeChat) {
      el.textContent = 'Each chat keeps its own short notes, so switching AIs keeps your place.';
    } else if (hasSummary) {
      const tag = activeMem.isCustom ? 'Your notes' : 'Notes';
      const excerpt = activeMem.summary.trim().slice(0, 110);
      el.textContent = `${tag} for "${activeChat.title || 'New chat'}": ${excerpt}${activeMem.summary.trim().length > 110 ? '…' : ''}`;
    } else {
      el.textContent = `"${activeChat.title || 'New chat'}" has nothing saved yet.`;
    }
  }

  function openChatMemoryModal(chatId, { stack = false } = {}) {
    if (!unifiedState) return;
    const chats = Array.isArray(unifiedState.chats) ? unifiedState.chats : [];
    const targetId = chatId || unifiedState.activeChatId;
    const entry = chats.find((c) => c.id === targetId) || chats[0];
    if (!entry) return;

    $('chat-memory-target-id').value = entry.id;
    $('chat-memory-modal-subtitle').textContent = `Notes for "${entry.title || 'New chat'}"`;
    const hasCustom = Boolean(entry.memoryIsCustom);
    const hasSummary = Boolean(entry.memorySummary && entry.memorySummary.trim());
    const pillEl = $('chat-memory-mode-pill');
    pillEl.textContent = hasCustom
      ? 'Edited'
      : (hasSummary ? 'Written for you' : 'Nothing yet');
    pillEl.className = `sso-pill ${hasSummary || hasCustom ? 'provider-ok' : ''}`;
    $('chat-memory-stats').textContent = `${Number(entry.messageCount) || 0} messages`;
    $('chat-memory-textarea').value = entry.memorySummary || '';
    $('btn-chat-memory-reset').classList.toggle('hidden', !hasCustom && !(Number(entry.messageCount) > 0));
    openModal('modal-chat-memory', { stack: Boolean(stack) });
  }

  const HISTORY_COLLAPSE_LIMIT = 5;
  let chatSidebarHistoryExpanded = false;
  let historyTabExpanded = false;
  let lastHistoryModelKey = '';

  function getActiveModelHistoryItems() {
    const activeModel = (unifiedState && unifiedState.selectedModel)
      || (snapshot && snapshot.activeProvider)
      || 'knitz-v1';

    if (activeModel !== lastHistoryModelKey) {
      lastHistoryModelKey = activeModel;
      chatSidebarHistoryExpanded = false;
      historyTabExpanded = false;
    }

    const chats = (unifiedState && Array.isArray(unifiedState.chats)) ? unifiedState.chats : [];
    const localItems = chats
      .filter((c) => (c.modelMode || 'knitz-v1') === activeModel)
      .map((c) => ({ ...c, isSynced: false }));

    if (activeModel === 'knitz-v1') {
      return { activeModel, isDirect: false, items: localItems };
    }

    const syncedMap = (snapshot && snapshot.syncedHistoryByProvider) || {};
    const syncedRaw = Array.isArray(syncedMap[activeModel]) ? syncedMap[activeModel] : [];
    const seenTitles = new Set(localItems.map((c) => String(c.title || '').trim().toLowerCase()));
    const syncedItems = [];
    for (const item of syncedRaw) {
      if (!item || !item.url || !item.title) continue;
      const norm = String(item.title).trim().toLowerCase();
      if (seenTitles.has(norm)) continue;
      seenTitles.add(norm);
      syncedItems.push({
        id: `synced::${item.url}`,
        title: item.title,
        url: item.url,
        providerId: activeModel,
        modelMode: activeModel,
        messageCount: 1,
        updatedAt: 0,
        isSynced: true
      });
    }

    return {
      activeModel,
      isDirect: true,
      items: [...localItems, ...syncedItems]
    };
  }

  function renderUnifiedChatSidebarList() {
    if (!unifiedChatSidebarListEl) return;
    const { activeModel, isDirect, items } = getActiveModelHistoryItems();
    const headingEl = document.querySelector('#sidebar-pane-chat .sidebar-section-heading');
    if (headingEl) {
      const provObj = isDirect && snapshot && snapshot.providers[activeModel];
      headingEl.textContent = isDirect && provObj
        ? `${provObj.shortName || provObj.name} Chats`
        : 'Chats';
    }

    if (items.length === 0) {
      setHtml(unifiedChatSidebarListEl, '<div class="projects-empty-hint">Your chats will appear here.</div>');
      return;
    }

    const visibleItems = (!chatSidebarHistoryExpanded && items.length > HISTORY_COLLAPSE_LIMIT)
      ? items.slice(0, HISTORY_COLLAPSE_LIMIT)
      : items;
    const hiddenCount = items.length - visibleItems.length;

    const rowsHtml = visibleItems.map((c) => {
      if (c.isSynced) {
        return `
          <button type="button" class="chat-simple-row is-synced" data-synced-url="${escapeHtml(c.url)}" data-synced-provider="${escapeHtml(c.providerId)}" title="${escapeHtml(c.title)}">
            <span class="chat-simple-row-title">${escapeHtml(c.title)}</span>
          </button>`;
      }
      const isAct = unifiedState && c.id === unifiedState.activeChatId;
      const title = c.title || 'New chat';
      return `
        <button type="button" class="chat-simple-row ${isAct ? 'active' : ''}" data-chat-tab-select="${escapeHtml(c.id)}" title="${escapeHtml(title)}">
          <span class="chat-simple-row-title">${escapeHtml(title)}</span>
        </button>`;
    }).join('');

    const toggleHtml = items.length > HISTORY_COLLAPSE_LIMIT
      ? `<button type="button" class="history-expand-toggle" data-toggle-chat-history-expand>${chatSidebarHistoryExpanded ? 'Show fewer' : `Show ${hiddenCount} more`}</button>`
      : '';

    setHtml(unifiedChatSidebarListEl, rowsHtml + toggleHtml);
  }

  function renderUnifiedHistoryTab() {
    renderUnifiedChatSidebarList();
    updateSettingsMemorySummary();
    const listEl = $('unified-history-list');
    const { items } = getActiveModelHistoryItems();
    const nonEmptyCount = items.filter((c) => c.isSynced || (Number(c.messageCount) || 0) > 0 || c.memoryIsCustom).length;
    if (tabHistoryCountEl) {
      tabHistoryCountEl.textContent = String(nonEmptyCount);
      tabHistoryCountEl.dataset.empty = String(nonEmptyCount <= 0);
    }

    if (!listEl) return;
    const q = unifiedHistorySearchQuery.trim().toLowerCase();
    const filtered = q
      ? items.filter((c) =>
          String(c.title || '').toLowerCase().includes(q) ||
          String(c.memorySummary || '').toLowerCase().includes(q)
        )
      : items;

    if (filtered.length === 0) {
      setHtml(listEl, `<div class="projects-empty-hint">${q ? 'No conversations match your search.' : 'Your conversations will appear here.'}</div>`);
      return;
    }

    const shouldCollapse = !q && !historyTabExpanded && filtered.length > HISTORY_COLLAPSE_LIMIT;
    const visible = shouldCollapse ? filtered.slice(0, HISTORY_COLLAPSE_LIMIT) : filtered;
    const hiddenCount = filtered.length - visible.length;

    const rowsHtml = visible.map((c) => {
      if (c.isSynced) {
        return `
          <div class="history-list-row is-synced" data-synced-url="${escapeHtml(c.url)}" data-synced-provider="${escapeHtml(c.providerId)}" tabindex="0" role="button" title="${escapeHtml(c.title)}">
            <div class="history-row-main">
              <span class="history-row-title">${escapeHtml(c.title)}</span>
              <span class="history-row-time">Synced</span>
            </div>
          </div>`;
      }
      const isAct = unifiedState && c.id === unifiedState.activeChatId;
      const when = formatRelativeHistoryTime(c.updatedAt);
      return `
        <div class="history-list-row ${isAct ? 'active' : ''}" data-history-select="${escapeHtml(c.id)}" tabindex="0" role="button">
          <div class="history-row-main">
            <span class="history-row-title">${escapeHtml(c.title || 'New chat')}</span>
            ${when ? `<span class="history-row-time mono-num">${escapeHtml(when)}</span>` : ''}
          </div>
          <div class="history-row-actions">
            <button type="button" class="unified-history-icon-btn" data-history-rename="${escapeHtml(c.id)}" title="Rename conversation" aria-label="Rename conversation">
              <svg viewBox="0 0 24 24" width="12.5" height="12.5" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
            </button>
            <button type="button" class="unified-history-icon-btn danger" data-history-delete="${escapeHtml(c.id)}" title="Delete conversation" aria-label="Delete conversation">
              <svg viewBox="0 0 24 24" width="12.5" height="12.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
            </button>
          </div>
        </div>`;
    }).join('');

    const toggleHtml = !q && filtered.length > HISTORY_COLLAPSE_LIMIT
      ? `<button type="button" class="history-expand-toggle" data-toggle-history-tab-expand>${historyTabExpanded ? 'Show fewer' : `Show ${hiddenCount} more`}</button>`
      : '';

    setHtml(listEl, rowsHtml + toggleHtml);
  }

  function formatResponseArrivalTime(ts) {
    const n = Number(ts) || 0;
    if (!n) return { short: '', full: '' };
    const d = new Date(n);
    if (Number.isNaN(d.getTime())) return { short: '', full: '' };
    const now = new Date();
    const sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    const timeStr = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const short = sameDay
      ? timeStr
      : `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${timeStr}`;
    const full = d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'medium' });
    return { short, full };
  }

  function renderUnifiedChatUi() {
    const feedEl = $('unified-chat-feed');
    if (!feedEl) return;
    if (!unifiedState) {
      requestAnimationFrame(syncStageBounds);
      return;
    }

    const activeChat = unifiedState.activeChat;
    const selectedModel = unifiedState.selectedModel || 'knitz-v1';
    $('unified-chat-title').textContent = (activeChat && activeChat.title) || 'New chat';

    // Live breadcrumb status & placeholder
    const route = unifiedState.nextRoute;
    const promptInputEl = $('unified-prompt-input');
    const topStatusEl = $('topbar-live-status');
    const topStatusTextEl = $('topbar-live-status-text');
    const hasIntEarly = Boolean(unifiedInterruptionState && unifiedInterruptionState.active);
    const busyEarly = Boolean(unifiedState.busy);
    if (selectedModel === 'knitz-v1') {
      promptInputEl.placeholder = 'Message Knitz-V1…';
    } else {
      const pName = (snapshot && snapshot.providers[selectedModel] && snapshot.providers[selectedModel].name) || selectedModel;
      promptInputEl.placeholder = `Message ${pName}…`;
    }
    if (topStatusEl && topStatusTextEl) {
      if (hasIntEarly) {
        topStatusEl.dataset.state = 'attention';
        topStatusTextEl.textContent = 'Action needed';
        topStatusEl.title = 'Complete the sign-in or check in the helper window';
      } else if (busyEarly) {
        topStatusEl.dataset.state = 'busy';
        const liveProv = unifiedState.inFlight && unifiedState.inFlight.providerName;
        topStatusTextEl.textContent = liveProv ? `${liveProv}…` : 'Working…';
        topStatusEl.title = liveProv ? `${liveProv} is responding` : 'AI is responding';
      } else {
        topStatusEl.dataset.state = 'ready';
        topStatusTextEl.textContent = route ? route.providerName : 'Ready';
        topStatusEl.title = route
          ? `Ready — next message routes to ${route.providerName} (${route.accountLabel})`
          : 'Ready';
      }
    }

    // Thinking toggle state
    const thinkingBtn = $('btn-unified-thinking');
    thinkingBtn.setAttribute('aria-pressed', String(Boolean(unifiedState.thinkingEnabled)));

    // Interruption helper bar
    const intBar = $('unified-interruption-bar');
    const hasInt = Boolean(unifiedInterruptionState && unifiedInterruptionState.active);
    intBar.classList.toggle('hidden', !hasInt);
    if (hasInt) {
      const pName = unifiedInterruptionState.providerName || 'AI';
      $('unified-interruption-text').textContent = unifiedInterruptionState.kind === 'captcha'
        ? `Complete the security check for ${pName} in the helper window — it closes automatically when done.`
        : `Sign in to ${pName} in the helper window to continue.`;
    }

    // Busy / composer controls
    const busy = Boolean(unifiedState.busy);
    const live = unifiedState.inFlight;
    const activeDelta = (unifiedStreamingDelta && live && unifiedStreamingDelta.requestId === live.requestId)
      ? unifiedStreamingDelta
      : null;
    const liveMd = activeDelta
      ? (activeDelta.displayMarkdown || '')
      : (live && live.partialText ? live.partialText : '');
    const liveThinking = activeDelta
      ? (activeDelta.thinkingText || '')
      : (live && live.thinkingText ? live.thinkingText : '');
    const liveTools = activeDelta && Array.isArray(activeDelta.toolCalls)
      ? activeDelta.toolCalls
      : (live && Array.isArray(live.toolCalls) ? live.toolCalls : []);
    const liveStatus = activeDelta && activeDelta.statusText
      ? activeDelta.statusText
      : (live && live.statusText
        ? live.statusText
        : (live && live.providerName ? `${live.providerName} is thinking…` : 'Working…'));

    if (live && live.requestId !== unifiedLiveThinkingReqId) {
      unifiedLiveThinkingReqId = live.requestId;
      unifiedLiveThinkingUserOpen = null;
    } else if (!live) {
      unifiedLiveThinkingReqId = null;
      unifiedLiveThinkingUserOpen = null;
    }

    $('btn-unified-stop').classList.toggle('hidden', !busy);
    $('btn-unified-send').classList.toggle('hidden', busy);
    $('unified-composer-hint').textContent = busy
      ? liveStatus
      : (route ? `Ready · ${route.providerName}` : 'Sign in to an account on the left to start');

    // Chat dropdown list
    const chats = Array.isArray(unifiedState.chats) ? unifiedState.chats : [];
    setHtml($('unified-chat-list'), chats.map((c) => {
      const isAct = c.id === unifiedState.activeChatId;
      const modeBadge = c.modelMode === 'knitz-v1' ? 'Knitz-V1' : ((snapshot && snapshot.providers[c.modelMode] && snapshot.providers[c.modelMode].name) || c.modelMode);
      return `
        <div class="unified-chat-item ${isAct ? 'active' : ''}">
          <button type="button" class="unified-chat-item-main" data-select-unified-chat="${escapeHtml(c.id)}">
            <span class="unified-chat-item-title">${escapeHtml(c.title || 'New chat')}</span>
            <span class="unified-chat-item-sub">${escapeHtml(modeBadge)} · ${Number(c.messageCount) || 0} messages</span>
          </button>
          <button type="button" class="unified-chat-del-btn" data-delete-unified-chat="${escapeHtml(c.id)}" title="Delete chat" aria-label="Delete chat"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
        </div>`;
    }).join(''));

    // Messages feed & centered fresh-chat home layout
    const msgs = (activeChat && Array.isArray(activeChat.messages)) ? activeChat.messages : [];
    const isFreshChat = msgs.length === 0 && !live;
    const unifiedWorkspaceEl = $('unified-workspace');
    if (unifiedWorkspaceEl) {
      unifiedWorkspaceEl.classList.toggle('is-fresh-chat', isFreshChat);
    }

    const hintEl = $('unified-composer-hint');
    if (hintEl) {
      if (busy) {
        hintEl.textContent = liveStatus;
        hintEl.classList.remove('hidden');
      } else if (!route && !isFreshChat) {
        hintEl.textContent = 'Sign in to start';
        hintEl.classList.remove('hidden');
      } else {
        hintEl.textContent = '';
        hintEl.classList.add('hidden');
      }
    }

    if (isFreshChat) {
      setHtml(feedEl, '');
      const heroLogoEl = $('unified-fresh-logo');
      const heroTitleEl = $('unified-fresh-title');
      if (heroLogoEl && heroTitleEl) {
        if (selectedModel === 'knitz-v1') {
          setHtml(heroLogoEl, '<img src="../../icon.png" alt="" width="44" height="44" draggable="false" decoding="async" />');
          heroLogoEl.style.removeProperty('--fresh-logo-color');
          heroTitleEl.textContent = 'Knitz-V1';
        } else {
          const prov = snapshot && snapshot.providers[selectedModel];
          setHtml(heroLogoEl, PROVIDER_SVGS[selectedModel] || '<img src="../../icon.png" alt="" width="44" height="44" draggable="false" decoding="async" />');
          heroLogoEl.style.setProperty('--fresh-logo-color', (prov && prov.color) || '#60a5fa');
          heroTitleEl.textContent = (prov && prov.name) || selectedModel;
        }
      }

      const poolStripEl = $('unified-pool-strip');
      if (poolStripEl && snapshot) {
        const poolPids = (selectedModel === 'knitz-v1' ? KNITZ_V1_POOL_IDS : [selectedModel]).filter((pid) => snapshot.providers[pid]);
        const sums = poolPids.map(summarizeProvider);
        const names = poolPids.map((pid) => snapshot.providers[pid].shortName || snapshot.providers[pid].name);
        const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names.join('');
        let note = '';
        let action = '';
        if (sums.every((s) => s.signedIn === 0)) {
          note = `Sign in to ${list} to start`;
          action = 'Sign in';
        } else if (sums.every((s) => s.ready === 0)) {
          note = 'Your accounts are out of messages for now';
          action = 'See accounts';
        }
        setHtml(poolStripEl, note
          ? `<span>${escapeHtml(note)}</span><button type="button" class="banner-btn primary" data-unified-pool-provider="${escapeHtml(poolPids[0])}">${action}</button>`
          : '');
      }

      const recentSectionEl = $('unified-recent-section');
      const recentListEl = $('unified-recent-list');
      if (recentSectionEl && recentListEl) {
        const { items: scopedItems } = getActiveModelHistoryItems();
        const recentChats = scopedItems
          .filter((c) => c.isSynced || (c.id !== unifiedState.activeChatId && (Number(c.messageCount) || 0) > 0))
          .slice(0, HISTORY_COLLAPSE_LIMIT);
        recentSectionEl.classList.toggle('hidden', recentChats.length === 0);
        setHtml(recentListEl, recentChats.map((c) => {
          if (c.isSynced) {
            return `
              <button type="button" class="unified-recent-row" data-synced-url="${escapeHtml(c.url)}" data-synced-provider="${escapeHtml(c.providerId)}">
                <span class="unified-recent-title">${escapeHtml(c.title || 'Conversation')}</span>
                <span class="unified-recent-meta">Synced</span>
              </button>`;
          }
          const when = formatRelativeHistoryTime(c.updatedAt);
          return `
            <button type="button" class="unified-recent-row" data-unified-recent-select="${escapeHtml(c.id)}">
              <span class="unified-recent-title">${escapeHtml(c.title || 'New chat')}</span>
              <span class="unified-recent-meta">${escapeHtml(when || '')}</span>
            </button>`;
        }).join(''));
      }
    } else {
      const cardsHtml = msgs.map((m) => {
        if (m.role === 'user') {
          const attItems = Array.isArray(m.attachments) && m.attachments.length > 0
            ? `<div class="unified-sent-attachments">${m.attachments.map((a, ai) => {
              const ref = `${escapeHtml(m.id || '')}:${ai}`;
              if (a.previewDataUrl) {
                return `
                  <button type="button" class="unified-sent-img-btn" data-preview-sent-att="${ref}" title="Preview ${escapeHtml(a.filename || 'image')}" aria-label="Preview ${escapeHtml(a.filename || 'image')}">
                    <img src="${escapeHtml(a.previewDataUrl)}" alt="${escapeHtml(a.filename || 'image')}" />
                  </button>`;
              }
              const ext = getAttachmentExtension(a.filename);
              const sz = a.byteLength ? `<span class="unified-sent-file-size mono-num">${escapeHtml(formatBytesShort(a.byteLength))}</span>` : '';
              return `
                <button type="button" class="unified-sent-file-btn" data-preview-sent-att="${ref}" title="Preview ${escapeHtml(a.filename || 'file')}">
                  <span class="att-ext-badge">${escapeHtml(ext || 'FILE')}</span>
                  <span class="agent-attachment-name">${escapeHtml(a.filename || 'file')}</span>
                  ${sz}
                </button>`;
            }).join('')}</div>`
            : '';
          const userMsgId = escapeHtml(m.id || '');
          const hasText = Boolean((m.text || '').trim());
          if (unifiedEditingMsg && m.id && unifiedEditingMsg.messageId === m.id) {
            return `
              <div class="unified-msg-card unified-msg-user is-editing">
                <div class="agent-user-edit-box">
                  <textarea class="agent-user-edit-input" data-unified-edit-input rows="1" aria-label="Edit message">${escapeHtml(unifiedEditingMsg.draft)}</textarea>
                  <div class="agent-user-edit-foot">
                    <span class="agent-user-edit-hint">Ctrl+Enter to send · Esc to cancel · later replies are replaced</span>
                    <span class="agent-user-edit-btns">
                      <button class="agent-user-edit-cancel" type="button" data-unified-edit-cancel>Cancel</button>
                      <button class="agent-user-edit-save" type="button" data-unified-edit-save ${unifiedEditingMsg.saving || busy ? 'disabled' : ''}>Save &amp; Send</button>
                    </span>
                  </div>
                </div>
                ${attItems}
              </div>`;
          }
          const bubbleHtml = hasText
            ? `<div class="unified-msg-user-bubble">${escapeHtml(m.text || '')}</div>`
            : '';
          const busyNote = busy ? 'Wait for the current reply to finish' : '';
          const deleteArmed = Boolean(m.id && unifiedDeleteArmedId === m.id);
          const userActions = m.id ? `
              <div class="unified-msg-actions unified-user-actions">
                ${hasText ? `<button type="button" class="unified-msg-action-btn" data-copy-unified-msg="${userMsgId}" title="Copy message" aria-label="Copy message">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                </button>` : ''}
                ${hasText ? `<button type="button" class="unified-msg-action-btn" data-edit-unified-user-msg="${userMsgId}" title="${busyNote || 'Edit message'}" aria-label="Edit message"${busy ? ' disabled' : ''}>
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                </button>` : ''}
                <button type="button" class="unified-msg-action-btn" data-resend-unified-user-msg="${userMsgId}" title="${busyNote || 'Send again (replaces later replies)'}" aria-label="Send message again"${busy ? ' disabled' : ''}>
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>
                </button>
                <button type="button" class="unified-msg-action-btn unified-msg-delete-btn${deleteArmed ? ' is-armed' : ''}" data-delete-unified-user-msg="${userMsgId}" title="${busyNote || (deleteArmed ? 'Click again to delete this message and its reply' : 'Delete message and its reply')}" aria-label="${deleteArmed ? 'Confirm delete' : 'Delete message'}"${busy ? ' disabled' : ''}>
                  ${deleteArmed
                    ? '<span class="unified-msg-delete-confirm">Delete?</span>'
                    : '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>'}
                </button>
              </div>` : '';
          return `
            <div class="unified-msg-card unified-msg-user">
              ${bubbleHtml}
              ${attItems}
              ${userActions}
            </div>`;
        }
        const handoffBit = m.handedOffFrom
          ? `<div class="unified-msg-meta"><span class="unified-handoff-tag">Continued seamlessly from ${escapeHtml(m.handedOffFrom)}</span></div>`
          : '';
        const artChips = Array.isArray(m.artifacts) && m.artifacts.length > 0
          ? `<div class="unified-artifact-chips">${m.artifacts.map((art) => `
              <button type="button" class="unified-artifact-chip" data-open-unified-artifact="${escapeHtml(art.id)}">
                <span>${escapeHtml(art.title || art.filename)}</span>
                <span class="sso-pill mono-num">${escapeHtml(String(art.language || 'file').toUpperCase())}</span>
              </button>`).join('')}</div>`
          : '';
        const activityHtml = renderCompletedUnifiedActivity(m);
        const bodyHtml = renderRichMessage(m.displayMarkdown || m.text || '');
        const stamp = formatResponseArrivalTime(m.createdAt);
        const msgIdAttr = escapeHtml(m.id || '');
        const footerHtml = `
          <div class="unified-msg-footer">
            <div class="unified-msg-actions">
              <button type="button" class="unified-msg-action-btn" data-copy-unified-msg="${msgIdAttr}" title="Copy response" aria-label="Copy response">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              </button>
              <button type="button" class="unified-msg-action-btn" data-retry-unified-msg="${msgIdAttr}" title="Retry response" aria-label="Retry response"${busy ? ' disabled' : ''}>
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>
              </button>
            </div>
            ${stamp.short ? `<time class="unified-msg-time mono-num" title="Arrived ${escapeHtml(stamp.full)}">${escapeHtml(stamp.short)}</time>` : ''}
          </div>`;
        return `
          <div class="unified-msg-turn">
            ${handoffBit}
            ${activityHtml}
            <div class="unified-msg-card unified-msg-assistant">
              <div class="unified-msg-body agent-msg">${bodyHtml}</div>
              ${artChips}
              ${footerHtml}
            </div>
          </div>`;
      });

      if (live) {
        const handoffBit = live.handedOffFrom
          ? `<div class="unified-msg-meta"><span class="unified-handoff-tag">Continuing from ${escapeHtml(live.handedOffFrom)}…</span></div>`
          : '';
        const liveLabel = live.providerName ? `${live.providerName} is thinking…` : (liveStatus || 'Thinking…');
        const liveActivityHtml = `
          <div class="unified-thinking-inline" role="status" aria-live="polite">
            <span class="mini-spinner unified-thinking-logo" aria-hidden="true"></span>
            <span class="unified-flavor-text" data-unified-live-status>${escapeHtml(liveLabel)}</span>
          </div>`;
        const streamCard = `
          <div class="unified-msg-card unified-msg-assistant is-streaming${liveMd ? '' : ' hidden'}" data-unified-live-card-box>
            <div class="unified-msg-body agent-msg" data-unified-live-body>${liveMd ? renderRichMessage(liveMd) : ''}</div>
          </div>`;
        cardsHtml.push(`
          <div class="unified-msg-turn is-streaming" data-unified-live-card="${escapeHtml(live.requestId || '')}">
            ${handoffBit}
            ${liveActivityHtml}
            ${streamCard}
          </div>`);
      }

      const scrollEl = $('unified-feed-scroll');
      const nearBottom = !scrollEl || (scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight < 120);
      const prevEditEl = feedEl.querySelector('[data-unified-edit-input]');
      const hadEditFocus = Boolean(prevEditEl && document.activeElement === prevEditEl);
      const editSel = hadEditFocus ? [prevEditEl.selectionStart, prevEditEl.selectionEnd] : null;
      setHtml(feedEl, cardsHtml.join(''));
      const nextEditEl = feedEl.querySelector('[data-unified-edit-input]');
      if (nextEditEl) {
        sizeUnifiedEditInput(nextEditEl);
        if (hadEditFocus) {
          nextEditEl.focus();
          try { nextEditEl.setSelectionRange(editSel[0], editSel[1]); } catch (_) {}
        }
      }
      const liveDetails = feedEl.querySelector('[data-unified-live-activity]');
      if (liveDetails) {
        liveDetails.addEventListener('toggle', () => {
          unifiedLiveThinkingUserOpen = liveDetails.open;
        });
      }
      if (scrollEl && nearBottom) {
        scrollEl.scrollTop = scrollEl.scrollHeight;
      }
    }

    syncUnifiedElapsedTicker(live);
    renderUnifiedAttachmentTray();
    renderUnifiedComposerControls();
    renderUnifiedArtifactDrawer();
    renderUnifiedHistoryTab();
    renderProviders();
    requestAnimationFrame(syncStageBounds);
  }

  async function submitUnifiedPromptNow() {
    if (!window.knitz.unifiedSendPrompt) return;
    const inputEl = $('unified-prompt-input');
    const text = inputEl.value.trim();
    if (!text && unifiedAttachments.length === 0) return;

    const accepted = Boolean(snapshot && snapshot.preferences && snapshot.preferences.knitzV1DisclosureAccepted);
    if (!accepted) {
      openKnitzV1DisclosureModal({ onAccept: () => submitUnifiedPromptNow() });
      return;
    }

    const outgoingAttachments = await Promise.all(unifiedAttachments.slice().map(async (att) => {
      const next = { ...att };
      if (!next.previewDataUrl && next.mimeType && String(next.mimeType).startsWith('image/') && next.dataB64) {
        try {
          const fullUrl = `data:${next.mimeType};base64,${next.dataB64}`;
          next.previewDataUrl = fullUrl.length <= 220_000
            ? fullUrl
            : (await createPastedImagePreview(fullUrl)) || '';
        } catch (_) {}
      }
      return next;
    }));
    inputEl.value = '';
    resizeUnifiedPromptInput();
    unifiedAttachments = [];
    unifiedStreamingDelta = null;
    renderUnifiedAttachmentTray();

    const res = await window.knitz.unifiedSendPrompt({
      text,
      attachments: outgoingAttachments
    });
    if (!res || !res.ok) {
      if (res && res.domIssue && res.report) {
        openDomIssueReportModal(res.report);
      } else if (res && res.error) {
        showToast(res.error, 'warning');
      }
    }
  }

  $('btn-unified-send').addEventListener('click', submitUnifiedPromptNow);
  $('unified-prompt-input').addEventListener('input', () => {
    resizeUnifiedPromptInput();
    syncUnifiedSendButton();
  });
  $('unified-prompt-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitUnifiedPromptNow();
    }
  });
  $('unified-prompt-input').addEventListener('paste', async (e) => {
    const items = e.clipboardData && e.clipboardData.items ? [...e.clipboardData.items] : [];
    const pastedFiles = items
      .filter((item) => item.kind === 'file')
      .map((item) => item.getAsFile())
      .filter(Boolean);
    if (pastedFiles.length === 0) return;
    e.preventDefault();
    await addUnifiedFilesFromBrowserFiles(pastedFiles);
  });

  // Drag & drop attachments onto Knitz Chat composer
  const unifiedComposerBoxEl = $('unified-composer-box');
  if (unifiedComposerBoxEl) {
    let unifiedDragDepth = 0;
    unifiedComposerBoxEl.addEventListener('dragenter', (e) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
      e.preventDefault();
      unifiedDragDepth++;
      unifiedComposerBoxEl.classList.add('is-dragover');
    });
    unifiedComposerBoxEl.addEventListener('dragover', (e) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
      e.preventDefault();
    });
    unifiedComposerBoxEl.addEventListener('dragleave', () => {
      unifiedDragDepth = Math.max(0, unifiedDragDepth - 1);
      if (unifiedDragDepth === 0) unifiedComposerBoxEl.classList.remove('is-dragover');
    });
    unifiedComposerBoxEl.addEventListener('drop', async (e) => {
      unifiedDragDepth = 0;
      unifiedComposerBoxEl.classList.remove('is-dragover');
      const files = e.dataTransfer && e.dataTransfer.files ? [...e.dataTransfer.files] : [];
      if (files.length === 0) return;
      e.preventDefault();
      await addUnifiedFilesFromBrowserFiles(files);
    });
  }

  // Single Tune / Options popover inside Option A Knitz Chat composer
  const unifiedOptionsMenuEl = $('unified-options-menu');
  const unifiedStylePopEl = $('unified-style-pop');
  if (unifiedStylePopEl) {
    unifiedStylePopEl.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-unified-style]');
      if (!btn) return;
      const preset = btn.dataset.unifiedStyle;
      if (unifiedOptionsMenuEl) unifiedOptionsMenuEl.open = false;
      if (preset === 'custom') {
        const curCustom = (snapshot && snapshot.preferences && snapshot.preferences.writingStyleCustom) || '';
        const customText = await promptModal({
          title: 'Custom writing style',
          subtitle: 'Describe the tone, voice, or formatting rules you want every AI to follow.',
          label: 'Style instructions',
          initialValue: curCustom,
          placeholder: 'For example: Concise bullet points, British English, no jargon',
          confirmLabel: 'Apply style'
        });
        if (customText === null) return;
        const trimmed = customText.trim();
        await window.knitz.updatePreferences({
          writingStylePreset: trimmed ? 'custom' : 'knitz-default',
          writingStyleCustom: trimmed
        });
        if (snapshot && snapshot.preferences) {
          snapshot.preferences.writingStylePreset = trimmed ? 'custom' : 'knitz-default';
          snapshot.preferences.writingStyleCustom = trimmed;
        }
        renderUnifiedComposerControls();
        showToast(trimmed ? 'Custom writing style applied' : 'Reverted to Default writing style', 'success');
        return;
      }
      await window.knitz.updatePreferences({ writingStylePreset: preset });
      if (snapshot && snapshot.preferences) {
        snapshot.preferences.writingStylePreset = preset;
      }
      renderUnifiedComposerControls();
      showToast(`Writing style: ${UNIFIED_STYLE_LABELS[preset] || preset}`, 'success');
    });
  }

  const unifiedProjectPopEl = $('unified-project-pop');
  if (unifiedProjectPopEl) {
    unifiedProjectPopEl.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-unified-project]');
      if (!btn) return;
      const pid = btn.dataset.unifiedProject;
      if (unifiedOptionsMenuEl) unifiedOptionsMenuEl.open = false;
      if (pid === '__new__') {
        openNewProjectModal();
        return;
      }
      if (!pid) {
        await window.knitz.startEphemeralSession({ resetEphemeral: false, startNewChat: false });
        showToast('Project unlinked', 'info');
        return;
      }
      const res = await window.knitz.selectProject({ projectId: pid, startNewChat: false });
      if (res && res.project) {
        showToast(`Linked project "${res.project.name}"`, 'success');
      }
    });
  }

  const unifiedActiveChipsEl = $('unified-active-chips');
  if (unifiedActiveChipsEl) {
    unifiedActiveChipsEl.addEventListener('click', async (e) => {
      const clearBtn = e.target.closest('[data-clear-unified-opt]');
      if (!clearBtn) return;
      const kind = clearBtn.dataset.clearUnifiedOpt;
      if (kind === 'thinking' && window.knitz.unifiedSetThinking) {
        const st = await window.knitz.unifiedSetThinking(false);
        if (st) unifiedState = st;
        renderUnifiedChatUi();
      } else if (kind === 'style') {
        await window.knitz.updatePreferences({ writingStylePreset: 'knitz-default' });
        if (snapshot && snapshot.preferences) snapshot.preferences.writingStylePreset = 'knitz-default';
        renderUnifiedComposerControls();
      } else if (kind === 'project') {
        await window.knitz.startEphemeralSession({ resetEphemeral: false, startNewChat: false });
      }
    });
  }

  if (unifiedOptionsMenuEl) {
    document.addEventListener('click', (e) => {
      if (unifiedOptionsMenuEl.open && !e.target.closest('#unified-options-menu')) {
        unifiedOptionsMenuEl.open = false;
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && unifiedOptionsMenuEl.open) {
        unifiedOptionsMenuEl.open = false;
      }
    });
  }

  // Fresh home interactions: Quick Starters, Pool Status Strip & Recent Chats
  const unifiedFreshBelowEl = $('unified-fresh-below');
  if (unifiedFreshBelowEl) {
    unifiedFreshBelowEl.addEventListener('click', async (e) => {
      const starterBtn = e.target.closest('[data-unified-starter]');
      if (starterBtn) {
        const inputEl = $('unified-prompt-input');
        if (inputEl) {
          inputEl.value = starterBtn.dataset.unifiedStarter || '';
          resizeUnifiedPromptInput();
          syncUnifiedSendButton();
          inputEl.focus();
          try { inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length); } catch (_) {}
        }
        return;
      }
      const poolBtn = e.target.closest('[data-unified-pool-provider]');
      if (poolBtn) {
        const pid = poolBtn.dataset.unifiedPoolProvider;
        if (pid && snapshot && PROVIDER_IDS.includes(pid)) {
          snapshot.activeProvider = pid;
          window.knitz.selectProvider(pid);
        }
        expandSidebarIfCollapsed();
        setSidebarTab('accounts');
        renderAll();
        return;
      }
      const syncedBtn = e.target.closest('[data-synced-url]');
      if (syncedBtn && window.knitz.openSyncedHistoryChat) {
        const res = await window.knitz.openSyncedHistoryChat({
          providerId: syncedBtn.dataset.syncedProvider,
          url: syncedBtn.dataset.syncedUrl
        });
        if (res && res.state) unifiedState = res.state;
        renderAll();
        return;
      }
      const recentBtn = e.target.closest('[data-unified-recent-select]');
      if (recentBtn && window.knitz.unifiedSelectChat) {
        const st = await window.knitz.unifiedSelectChat(recentBtn.dataset.unifiedRecentSelect);
        if (st) {
          unifiedState = st;
          unifiedStreamingDelta = null;
          renderUnifiedChatUi();
        }
      }
    });
  }

  $('btn-unified-stop').addEventListener('click', async () => {
    if (window.knitz.unifiedStopRun) {
      const st = await window.knitz.unifiedStopRun();
      if (st) {
        unifiedState = st;
        unifiedStreamingDelta = null;
        renderUnifiedChatUi();
      }
    }
  });
  $('btn-unified-thinking').addEventListener('click', async () => {
    if (!window.knitz.unifiedSetThinking) return;
    const next = !(unifiedState && unifiedState.thinkingEnabled);
    const st = await window.knitz.unifiedSetThinking(next);
    if (st) {
      unifiedState = st;
      renderUnifiedChatUi();
    }
  });
  $('btn-unified-attach').addEventListener('click', async () => {
    if (!window.knitz.unifiedPickAttachments) return;
    const picked = await window.knitz.unifiedPickAttachments();
    if (Array.isArray(picked) && picked.length > 0) {
      unifiedAttachments = [...unifiedAttachments, ...picked].slice(0, 6);
      renderUnifiedAttachmentTray();
    }
  });
  $('unified-attachment-list').addEventListener('click', (e) => {
    const previewBtn = e.target.closest('[data-preview-unified-att]');
    if (previewBtn) {
      const idx = Number(previewBtn.dataset.previewUnifiedAtt);
      if (Number.isInteger(idx) && idx >= 0 && unifiedAttachments[idx]) {
        const targetAtt = unifiedAttachments[idx];
        openUniversalAttachmentPreview(targetAtt, {
          onRemove: () => {
            const liveIdx = unifiedAttachments.indexOf(targetAtt);
            if (liveIdx >= 0) {
              unifiedAttachments.splice(liveIdx, 1);
              renderUnifiedAttachmentTray();
            }
          }
        });
      }
      return;
    }
    const btn = e.target.closest('[data-remove-unified-att]');
    if (!btn) return;
    const idx = Number(btn.dataset.removeUnifiedAtt);
    if (Number.isInteger(idx) && idx >= 0) {
      unifiedAttachments.splice(idx, 1);
      renderUnifiedAttachmentTray();
    }
  });
  async function confirmDeleteUnifiedChat(chatId) {
    if (!chatId || !window.knitz.unifiedDeleteChat) return;
    const chats = (unifiedState && Array.isArray(unifiedState.chats)) ? unifiedState.chats : [];
    const target = chats.find((c) => c.id === chatId);
    const title = (target && target.title) || 'this conversation';
    const ok = await confirmModal({
      title: 'Delete conversation?',
      subtitle: title,
      message: `Delete "${title}" and its independent memory? This cannot be undone.`,
      confirmLabel: 'Delete',
      danger: true
    });
    if (!ok) return;
    const st = await window.knitz.unifiedDeleteChat(chatId);
    if (st) {
      unifiedState = st;
      renderUnifiedChatUi();
    }
  }

  $('unified-chat-list').addEventListener('click', async (e) => {
    const delBtn = e.target.closest('[data-delete-unified-chat]');
    if (delBtn && window.knitz.unifiedDeleteChat) {
      e.stopPropagation();
      $('unified-chat-picker').open = false;
      await confirmDeleteUnifiedChat(delBtn.dataset.deleteUnifiedChat);
      return;
    }
    const selBtn = e.target.closest('[data-select-unified-chat]');
    if (selBtn && window.knitz.unifiedSelectChat) {
      $('unified-chat-picker').open = false;
      const st = await window.knitz.unifiedSelectChat(selBtn.dataset.selectUnifiedChat);
      if (st) {
        unifiedState = st;
        unifiedStreamingDelta = null;
        renderUnifiedChatUi();
      }
    }
  });

  // Dedicated Knitz Chat tab: simple chat switcher & new chat button
  if (unifiedChatSidebarListEl) {
    unifiedChatSidebarListEl.addEventListener('click', async (e) => {
      const expandBtn = e.target.closest('[data-toggle-chat-history-expand]');
      if (expandBtn) {
        chatSidebarHistoryExpanded = !chatSidebarHistoryExpanded;
        renderUnifiedChatSidebarList();
        return;
      }
      const syncedRow = e.target.closest('[data-synced-url]');
      if (syncedRow && window.knitz.openSyncedHistoryChat) {
        const res = await window.knitz.openSyncedHistoryChat({
          providerId: syncedRow.dataset.syncedProvider,
          url: syncedRow.dataset.syncedUrl
        });
        if (res && res.state) unifiedState = res.state;
        renderAll();
        return;
      }
      const row = e.target.closest('[data-chat-tab-select]');
      if (!row || !window.knitz.unifiedSelectChat) return;
      if (unifiedState && unifiedState.showWebViewFallback && window.knitz.unifiedSetWebViewFallback) {
        await window.knitz.unifiedSetWebViewFallback(false);
      }
      const st = await window.knitz.unifiedSelectChat(row.dataset.chatTabSelect);
      if (st) {
        unifiedState = st;
        unifiedStreamingDelta = null;
        renderUnifiedChatUi();
      }
    });
  }
  const chatTabNewChatBtn = $('btn-chat-tab-new-chat');
  if (chatTabNewChatBtn) {
    chatTabNewChatBtn.addEventListener('click', async () => {
      if (!window.knitz.unifiedNewChat) return;
      if (unifiedState && unifiedState.showWebViewFallback && window.knitz.unifiedSetWebViewFallback) {
        await window.knitz.unifiedSetWebViewFallback(false);
      }
      const st = await window.knitz.unifiedNewChat();
      if (st) {
        unifiedState = st;
        unifiedStreamingDelta = null;
        renderUnifiedChatUi();
        $('unified-prompt-input').focus();
      }
    });
  }

  const settingsManageMemoryBtn = $('btn-settings-manage-memory');
  if (settingsManageMemoryBtn) {
    settingsManageMemoryBtn.addEventListener('click', () => {
      openChatMemoryModal((unifiedState && unifiedState.activeChatId) || '', { stack: true });
    });
  }
  $('unified-history-search').addEventListener('input', (e) => {
    unifiedHistorySearchQuery = e.target.value || '';
    hideHistoryFlavorTooltip();
    renderUnifiedHistoryTab();
  });
  $('btn-history-new-chat').addEventListener('click', async () => {
    if (!window.knitz.unifiedNewChat) return;
    if (unifiedState && unifiedState.showWebViewFallback && window.knitz.unifiedSetWebViewFallback) {
      await window.knitz.unifiedSetWebViewFallback(false);
    }
    const st = await window.knitz.unifiedNewChat();
    if (st) {
      unifiedState = st;
      unifiedStreamingDelta = null;
      renderUnifiedChatUi();
      $('unified-prompt-input').focus();
    }
  });

  // Long-hover flavor text summary tooltip for History list items
  const historyListNode = $('unified-history-list');
  if (historyListNode) {
    historyListNode.addEventListener('pointerover', (e) => {
      if (e.target.closest('.history-row-actions')) {
        hideHistoryFlavorTooltip();
        return;
      }
      const row = e.target.closest('.history-list-row');
      if (!row) return;
      if (row === historyFlavorRowEl) return;
      hideHistoryFlavorTooltip();
      historyFlavorRowEl = row;
      historyFlavorTimer = setTimeout(() => {
        historyFlavorTimer = null;
        if (historyFlavorRowEl === row) {
          showHistoryFlavorTooltipForRow(row);
        }
      }, HISTORY_FLAVOR_DELAY_MS);
    });
    historyListNode.addEventListener('pointerleave', hideHistoryFlavorTooltip);
    historyListNode.addEventListener('scroll', hideHistoryFlavorTooltip, { passive: true });
    historyListNode.addEventListener('mousedown', hideHistoryFlavorTooltip);
    historyListNode.addEventListener('keydown', async (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        const row = e.target.closest('.history-list-row');
        if (row && e.target === row && window.knitz.unifiedSelectChat) {
          e.preventDefault();
          hideHistoryFlavorTooltip();
          if (unifiedState && unifiedState.showWebViewFallback && window.knitz.unifiedSetWebViewFallback) {
            await window.knitz.unifiedSetWebViewFallback(false);
          }
          const st = await window.knitz.unifiedSelectChat(row.dataset.historySelect);
          if (st) {
            unifiedState = st;
            unifiedStreamingDelta = null;
            renderUnifiedChatUi();
          }
        }
      }
    });
  }
  $('unified-history-list').addEventListener('click', async (e) => {
    hideHistoryFlavorTooltip();
    const expandBtn = e.target.closest('[data-toggle-history-tab-expand]');
    if (expandBtn) {
      historyTabExpanded = !historyTabExpanded;
      renderUnifiedHistoryTab();
      return;
    }
    const syncedRow = e.target.closest('[data-synced-url]');
    if (syncedRow && window.knitz.openSyncedHistoryChat) {
      const res = await window.knitz.openSyncedHistoryChat({
        providerId: syncedRow.dataset.syncedProvider,
        url: syncedRow.dataset.syncedUrl
      });
      if (res && res.state) unifiedState = res.state;
      renderAll();
      return;
    }
    const memBtn = e.target.closest('[data-history-memory]');
    if (memBtn) {
      e.stopPropagation();
      openChatMemoryModal(memBtn.dataset.historyMemory);
      return;
    }
    const renBtn = e.target.closest('[data-history-rename]');
    if (renBtn && window.knitz.unifiedRenameChat) {
      e.stopPropagation();
      const chatId = renBtn.dataset.historyRename;
      const cur = (unifiedState && Array.isArray(unifiedState.chats))
        ? unifiedState.chats.find((c) => c.id === chatId)
        : null;
      const nextTitle = await promptModal({
        title: 'Rename conversation',
        label: 'Conversation title',
        initialValue: (cur && cur.title) || '',
        placeholder: 'Enter a title',
        confirmLabel: 'Save'
      });
      if (nextTitle && nextTitle.trim()) {
        const st = await window.knitz.unifiedRenameChat({ chatId, title: nextTitle.trim() });
        if (st) {
          unifiedState = st;
          renderUnifiedChatUi();
        }
      }
      return;
    }
    const delBtn = e.target.closest('[data-history-delete]');
    if (delBtn && window.knitz.unifiedDeleteChat) {
      e.stopPropagation();
      await confirmDeleteUnifiedChat(delBtn.dataset.historyDelete);
      return;
    }
    const card = e.target.closest('[data-history-select]');
    if (card && window.knitz.unifiedSelectChat) {
      if (unifiedState && unifiedState.showWebViewFallback && window.knitz.unifiedSetWebViewFallback) {
        await window.knitz.unifiedSetWebViewFallback(false);
      }
      const st = await window.knitz.unifiedSelectChat(card.dataset.historySelect);
      if (st) {
        unifiedState = st;
        unifiedStreamingDelta = null;
        renderUnifiedChatUi();
      }
    }
  });
  $('btn-chat-memory-save').addEventListener('click', async () => {
    if (!window.knitz.unifiedSaveMemory) return;
    const chatId = $('chat-memory-target-id').value;
    const summary = $('chat-memory-textarea').value.trim();
    const st = await window.knitz.unifiedSaveMemory({ chatId, summary });
    if (st) {
      unifiedState = st;
      renderUnifiedChatUi();
    }
    closeModal();
    showToast(summary ? 'Notes saved' : 'Notes written again for you', 'success');
  });
  $('btn-chat-memory-reset').addEventListener('click', async () => {
    if (!window.knitz.unifiedResetMemory) return;
    const chatId = $('chat-memory-target-id').value;
    const chats = (unifiedState && Array.isArray(unifiedState.chats)) ? unifiedState.chats : [];
    const entry = chats.find((c) => c.id === chatId);
    if (entry && entry.memoryIsCustom) {
      const ok = await confirmModal({
        title: 'Start the notes over?',
        message: 'Your changes will be thrown away and Knitz will write the notes again.',
        confirmLabel: 'Start over',
        danger: true
      });
      if (!ok) return;
    }
    const st = await window.knitz.unifiedResetMemory(chatId);
    if (st) {
      unifiedState = st;
      renderUnifiedChatUi();
      const updated = (st.chats || []).find((c) => c.id === chatId);
      $('chat-memory-textarea').value = (updated && updated.memorySummary) || '';
      $('chat-memory-mode-pill').textContent = (updated && updated.memorySummary) ? 'Written for you' : 'Nothing yet';
    }
    showToast('Notes written again from this chat', 'info');
  });
  function sizeUnifiedEditInput(el) {
    el.style.height = 'auto';
    el.style.height = `${Math.min(220, Math.max(44, el.scrollHeight))}px`;
  }

  function disarmUnifiedDelete() {
    if (unifiedDeleteArmTimer) clearTimeout(unifiedDeleteArmTimer);
    unifiedDeleteArmTimer = null;
    unifiedDeleteArmedId = null;
  }

  function showUnifiedActionError(res) {
    if (res && res.domIssue && res.report) {
      openDomIssueReportModal(res.report);
    } else if (res && res.error) {
      showToast(res.error, 'warning');
    }
  }

  async function submitUnifiedEdit() {
    if (!unifiedEditingMsg || unifiedEditingMsg.saving || !window.knitz.unifiedEditUserMessage) return;
    const text = String(unifiedEditingMsg.draft || '').trim();
    if (!text) {
      showToast('Type a message first.', 'warning');
      return;
    }
    const messageId = unifiedEditingMsg.messageId;
    unifiedEditingMsg.saving = true;
    renderUnifiedChatUi();
    unifiedStreamingDelta = null;
    // Leave edit mode before the reply streams in; the edited text is now the message.
    unifiedEditingMsg = null;
    const res = await window.knitz.unifiedEditUserMessage({ messageId, text });
    if (!res || !res.ok) showUnifiedActionError(res);
    renderUnifiedChatUi();
  }

  $('unified-chat-feed').addEventListener('input', (e) => {
    const input = e.target.closest('[data-unified-edit-input]');
    if (!input || !unifiedEditingMsg) return;
    unifiedEditingMsg.draft = input.value;
    sizeUnifiedEditInput(input);
  });

  $('unified-chat-feed').addEventListener('keydown', (e) => {
    const input = e.target.closest('[data-unified-edit-input]');
    if (!input || !unifiedEditingMsg) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      unifiedEditingMsg = null;
      renderUnifiedChatUi();
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      submitUnifiedEdit();
    }
  });

  $('unified-chat-feed').addEventListener('click', async (e) => {
    const editUserBtn = e.target.closest('[data-edit-unified-user-msg]');
    if (editUserBtn) {
      if (editUserBtn.disabled) return;
      const msgId = editUserBtn.dataset.editUnifiedUserMsg;
      const msgs = (unifiedState && unifiedState.activeChat && Array.isArray(unifiedState.activeChat.messages))
        ? unifiedState.activeChat.messages
        : [];
      const target = msgs.find((m) => m && m.id === msgId && m.role === 'user');
      if (!target) return;
      disarmUnifiedDelete();
      unifiedEditingMsg = { messageId: msgId, draft: String(target.text || ''), saving: false };
      renderUnifiedChatUi();
      const input = $('unified-chat-feed').querySelector('[data-unified-edit-input]');
      if (input) {
        sizeUnifiedEditInput(input);
        input.focus();
        try { input.setSelectionRange(input.value.length, input.value.length); } catch (_) {}
      }
      return;
    }
    if (e.target.closest('[data-unified-edit-cancel]')) {
      unifiedEditingMsg = null;
      renderUnifiedChatUi();
      return;
    }
    if (e.target.closest('[data-unified-edit-save]')) {
      submitUnifiedEdit();
      return;
    }
    const resendUserBtn = e.target.closest('[data-resend-unified-user-msg]');
    if (resendUserBtn && window.knitz.unifiedResendUserMessage) {
      if (resendUserBtn.disabled) return;
      disarmUnifiedDelete();
      unifiedEditingMsg = null;
      unifiedStreamingDelta = null;
      const res = await window.knitz.unifiedResendUserMessage(resendUserBtn.dataset.resendUnifiedUserMsg);
      if (!res || !res.ok) showUnifiedActionError(res);
      return;
    }
    const deleteUserBtn = e.target.closest('[data-delete-unified-user-msg]');
    if (deleteUserBtn && window.knitz.unifiedDeleteUserMessage) {
      if (deleteUserBtn.disabled) return;
      const msgId = deleteUserBtn.dataset.deleteUnifiedUserMsg;
      if (unifiedDeleteArmedId !== msgId) {
        // First click only asks; the button turns into "Delete?" for a few seconds.
        disarmUnifiedDelete();
        unifiedDeleteArmedId = msgId;
        unifiedDeleteArmTimer = setTimeout(() => {
          unifiedDeleteArmTimer = null;
          unifiedDeleteArmedId = null;
          renderUnifiedChatUi();
        }, 4000);
        renderUnifiedChatUi();
        return;
      }
      disarmUnifiedDelete();
      if (unifiedEditingMsg && unifiedEditingMsg.messageId === msgId) unifiedEditingMsg = null;
      const res = await window.knitz.unifiedDeleteUserMessage(msgId);
      if (!res || !res.ok) showUnifiedActionError(res);
      renderUnifiedChatUi();
      return;
    }
    const copyMsgBtn = e.target.closest('[data-copy-unified-msg]');
    if (copyMsgBtn) {
      const msgId = copyMsgBtn.dataset.copyUnifiedMsg;
      const msgs = (unifiedState && unifiedState.activeChat && Array.isArray(unifiedState.activeChat.messages))
        ? unifiedState.activeChat.messages
        : [];
      const target = msgs.find((m) => m && m.id === msgId);
      const copyText = target ? String(target.displayMarkdown || target.text || '').trim() : '';
      if (copyText) {
        try {
          await navigator.clipboard.writeText(copyText);
          copyMsgBtn.classList.add('is-copied');
          setHtml(copyMsgBtn, '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>');
          setTimeout(() => {
            if (!copyMsgBtn.isConnected) return;
            copyMsgBtn.classList.remove('is-copied');
            setHtml(copyMsgBtn, '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>');
          }, 1500);
        } catch (_) {}
      }
      return;
    }
    const retryMsgBtn = e.target.closest('[data-retry-unified-msg]');
    if (retryMsgBtn && window.knitz.unifiedRetryMessage) {
      if (retryMsgBtn.disabled) return;
      const msgId = retryMsgBtn.dataset.retryUnifiedMsg;
      unifiedStreamingDelta = null;
      const res = await window.knitz.unifiedRetryMessage(msgId);
      if (!res || !res.ok) {
        if (res && res.domIssue && res.report) {
          openDomIssueReportModal(res.report);
        } else if (res && res.error) {
          showToast(res.error, 'warning');
        }
      }
      return;
    }
    const sentAttBtn = e.target.closest('[data-preview-sent-att]');
    if (sentAttBtn) {
      const [msgId, idxStr] = String(sentAttBtn.dataset.previewSentAtt || '').split(':');
      const attIdx = Number(idxStr);
      const msgs = (unifiedState && unifiedState.activeChat && Array.isArray(unifiedState.activeChat.messages))
        ? unifiedState.activeChat.messages
        : [];
      const msg = msgs.find((m) => m.id === msgId);
      const att = msg && Array.isArray(msg.attachments) ? msg.attachments[attIdx] : null;
      if (att) {
        openUniversalAttachmentPreview(att, { onRemove: null });
      }
      return;
    }
    const artBtn = e.target.closest('[data-open-unified-artifact]');
    if (!artBtn || !window.knitz.unifiedOpenArtifact) return;
    const res = await window.knitz.unifiedOpenArtifact({ artifactId: artBtn.dataset.openUnifiedArtifact, mode: 'preview' });
    if (res && res.state) {
      unifiedState = res.state;
      renderUnifiedChatUi();
    }
  });

  $('btn-unified-artifact-preview').addEventListener('click', async () => {
    if (!window.knitz.unifiedSetArtifactMode) return;
    const st = await window.knitz.unifiedSetArtifactMode('preview');
    if (st) {
      unifiedState = st;
      renderUnifiedArtifactDrawer();
    }
  });
  $('btn-unified-artifact-code').addEventListener('click', async () => {
    if (!window.knitz.unifiedSetArtifactMode) return;
    const st = await window.knitz.unifiedSetArtifactMode('code');
    if (st) {
      unifiedState = st;
      renderUnifiedArtifactDrawer();
    }
  });
  $('btn-unified-artifact-copy').addEventListener('click', async () => {
    const drawer = unifiedState && unifiedState.artifactDrawer;
    if (!drawer || !drawer.codeText) return;
    try {
      await navigator.clipboard.writeText(drawer.codeText);
      showToast('Copied artifact code', 'success');
    } catch (_) {}
  });
  $('btn-unified-artifact-folder').addEventListener('click', () => {
    if (window.knitz.unifiedOpenArtifactsFolder) {
      window.knitz.unifiedOpenArtifactsFolder((unifiedState && unifiedState.activeChatId) || '');
    }
  });
  $('btn-unified-artifact-close').addEventListener('click', async () => {
    if (!window.knitz.unifiedCloseArtifact) return;
    const st = await window.knitz.unifiedCloseArtifact();
    if (st) {
      unifiedState = st;
      renderUnifiedArtifactDrawer();
      requestAnimationFrame(syncStageBounds);
    }
  });

  function closeUnifiedTopbarMenus() {
    const picker = $('unified-chat-picker');
    const more = $('unified-more-menu');
    if (picker && picker.open) picker.open = false;
    if (more && more.open) more.open = false;
  }

  const unifiedMoreMenuNode = $('unified-more-menu');
  if (unifiedMoreMenuNode) {
    unifiedMoreMenuNode.addEventListener('toggle', () => {
      syncUnifiedArtifactBounds();
    });
  }

  document.addEventListener('click', (e) => {
    const picker = $('unified-chat-picker');
    if (picker && picker.open && !picker.contains(e.target)) {
      picker.open = false;
    }
    const more = $('unified-more-menu');
    if (more && more.open && !more.contains(e.target)) {
      more.open = false;
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeUnifiedTopbarMenus();
  });

  $('btn-unified-disclosure-info').addEventListener('click', () => {
    closeUnifiedTopbarMenus();
    openKnitzV1DisclosureModal();
  });
  const openTermsModal = () => {
    closeUnifiedTopbarMenus();
    openModal('modal-terms', { stack: Boolean(activeModalId && activeModalId !== 'modal-terms') });
  };
  if ($('btn-unified-terms-info')) $('btn-unified-terms-info').addEventListener('click', openTermsModal);
  if ($('btn-knitz-v1-open-terms')) $('btn-knitz-v1-open-terms').addEventListener('click', openTermsModal);
  if ($('btn-settings-view-terms')) $('btn-settings-view-terms').addEventListener('click', openTermsModal);
  $('btn-knitz-v1-disclosure-accept').addEventListener('click', async () => {
    await window.knitz.updatePreferences({ knitzV1DisclosureAccepted: true });
    if (snapshot && snapshot.preferences) snapshot.preferences.knitzV1DisclosureAccepted = true;
    const nextAction = pendingUnifiedDisclosureAction;
    pendingUnifiedDisclosureAction = null;
    closeModal();
    if (nextAction) nextAction();
  });
  $('btn-knitz-v1-disclosure-cancel').addEventListener('click', async () => {
    pendingUnifiedDisclosureAction = null;
    closeModal();
    if (window.knitz.unifiedSetWebViewFallback) {
      const st = await window.knitz.unifiedSetWebViewFallback(true);
      if (st) unifiedState = st;
      renderAll();
    }
  });

  $('btn-unified-helper-win').addEventListener('click', async () => {
    closeUnifiedTopbarMenus();
    if (!window.knitz.unifiedOpenHelperWindow) return;
    const res = await window.knitz.unifiedOpenHelperWindow({});
    if (!res || !res.ok) {
      showToast((res && res.error) || 'Could not open helper window.', 'warning');
    }
  });
  $('btn-unified-focus-interruption').addEventListener('click', () => {
    if (window.knitz.unifiedOpenHelperWindow) {
      window.knitz.unifiedOpenHelperWindow({
        providerId: unifiedInterruptionState.providerId,
        accountId: unifiedInterruptionState.accountId,
        kind: unifiedInterruptionState.kind || 'helper'
      });
    }
  });
  $('btn-unified-toggle-webview').addEventListener('click', async () => {
    closeUnifiedTopbarMenus();
    if (!window.knitz.unifiedSetWebViewFallback) return;
    const st = await window.knitz.unifiedSetWebViewFallback(true);
    if (st) unifiedState = st;
    renderAll();
  });
  $('btn-top-unified-toggle').addEventListener('click', async () => {
    if (!window.knitz.unifiedSetWebViewFallback) return;
    const st = await window.knitz.unifiedSetWebViewFallback(false);
    if (st) unifiedState = st;
    renderAll();
  });

  function buildSafeDiagnosticsPreview(category) {
    const appVersion = (snapshot && snapshot.appVersion) || (latestAppUpdateStatus && latestAppUpdateStatus.currentVersion) || '2.1.0';
    const activeModel = (unifiedState && unifiedState.selectedModel) || (snapshot && snapshot.activeProvider) || 'knitz-v1';
    const lines = [
      `To: ${SUPPORT_EMAIL}`,
      `Category: ${category || 'Knitz Chat'}`,
      `Knitz version: v${String(appVersion).replace(/^v/i, '')}`,
      `Active model: ${activeModel}`,
      `Reported on: ${new Date().toISOString().slice(0, 10)}`
    ];
    if (lastCapturedRuntimeError) {
      lines.push(`Recent error: ${lastCapturedRuntimeError}`);
    }
    return lines.join('\n');
  }

  function openUserErrorReportModal({ category = 'Knitz Chat', summary = '', details = '', stack = true } = {}) {
    const catEl = $('error-report-category');
    const sumEl = $('error-report-summary');
    const detEl = $('error-report-details');
    const diagEl = $('error-report-diagnostics');
    if (catEl) {
      const hasOpt = [...catEl.options].some((o) => o.value === category);
      catEl.value = hasOpt ? category : 'Other';
    }
    if (sumEl) sumEl.value = summary;
    if (detEl) detEl.value = details;
    if (diagEl) diagEl.textContent = buildSafeDiagnosticsPreview(catEl ? catEl.value : category);
    openModal('modal-error-report', { stack: Boolean(stack) });
  }

  const errorReportCatEl = $('error-report-category');
  if (errorReportCatEl) {
    errorReportCatEl.addEventListener('change', () => {
      const diagEl = $('error-report-diagnostics');
      if (diagEl) diagEl.textContent = buildSafeDiagnosticsPreview(errorReportCatEl.value);
    });
  }

  $('btn-settings-report-error').addEventListener('click', () => {
    openUserErrorReportModal({ stack: true });
  });

  $('btn-error-report-copy').addEventListener('click', async () => {
    const category = ($('error-report-category') && $('error-report-category').value) || 'Other';
    const summary = (($('error-report-summary') && $('error-report-summary').value) || '').trim();
    const details = (($('error-report-details') && $('error-report-details').value) || '').trim();
    const diag = buildSafeDiagnosticsPreview(category);
    const subject = summary ? `[Knitz Bug Report] ${category}: ${summary}` : `[Knitz Bug Report] ${category}`;
    const fullCopy = [
      `To: ${SUPPORT_EMAIL}`,
      `Subject: ${subject}`,
      '',
      'Summary:',
      summary || '(Describe what happened)',
      '',
      'Details:',
      details || '(Steps to reproduce)',
      '',
      '--- Safe technical diagnostics ---',
      diag
    ].join('\n');
    try {
      await navigator.clipboard.writeText(fullCopy);
      showToast(`Copied report & ${SUPPORT_EMAIL} to clipboard.`, 'success');
    } catch (_) {
      showToast('Could not copy report to clipboard.', 'warning');
    }
  });

  $('btn-error-report-send').addEventListener('click', async () => {
    if (!window.knitz.sendErrorReportEmail) return;
    const category = ($('error-report-category') && $('error-report-category').value) || 'Other';
    const summary = (($('error-report-summary') && $('error-report-summary').value) || '').trim();
    const details = (($('error-report-details') && $('error-report-details').value) || '').trim();
    const res = await window.knitz.sendErrorReportEmail({
      category,
      summary,
      details,
      lastError: lastCapturedRuntimeError
    });
    if (res && res.ok) {
      closeModal();
      showToast(`Opened pre-filled email to ${SUPPORT_EMAIL}.`, 'success');
    } else {
      showToast((res && res.error) || 'Could not open email client — use Copy for webmail.', 'warning');
    }
  });

  $('btn-dom-report-helper').addEventListener('click', async () => {
    const rep = activeDomIssueReport;
    closeModal();
    if (window.knitz.unifiedDismissDomReport) window.knitz.unifiedDismissDomReport();
    if (window.knitz.unifiedOpenHelperWindow) {
      await window.knitz.unifiedOpenHelperWindow({
        providerId: rep && rep.providerId ? rep.providerId : undefined,
        kind: 'helper'
      });
    }
  });
  $('btn-dom-report-copy').addEventListener('click', async () => {
    const rep = activeDomIssueReport;
    if (!rep) return;
    const copyText = [
      `To: ${rep.supportEmail || SUPPORT_EMAIL}`,
      `Subject: ${rep.emailSubject || rep.title || 'Knitz Error Report'}`,
      '',
      rep.emailBody || rep.diagnosticsBlock || ''
    ].join('\n');
    try {
      await navigator.clipboard.writeText(copyText);
      showToast(`Copied report & ${rep.supportEmail || SUPPORT_EMAIL} to clipboard.`, 'success');
    } catch (_) {
      showToast('Could not copy report to clipboard.', 'warning');
    }
  });
  $('btn-dom-report-submit').addEventListener('click', async () => {
    const rep = activeDomIssueReport;
    if (!rep || !rep.mailtoUrl || !window.knitz.unifiedSubmitDomReport) return;
    const res = await window.knitz.unifiedSubmitDomReport(rep.mailtoUrl);
    if (res && res.ok) {
      closeModal();
      if (window.knitz.unifiedDismissDomReport) window.knitz.unifiedDismissDomReport();
      showToast(`Opened pre-filled email to ${rep.supportEmail || SUPPORT_EMAIL}.`, 'success');
    }
  });

  $('btn-settings-pick-artifacts').addEventListener('click', async () => {
    if (!window.knitz.unifiedPickArtifactsFolder) return;
    const res = await window.knitz.unifiedPickArtifactsFolder();
    if (res && res.ok && res.artifactsDir) {
      $('settings-artifacts-path').textContent = res.artifactsDir;
      showToast('Artifacts folder updated', 'success');
    }
  });
  $('btn-settings-reset-artifacts').addEventListener('click', async () => {
    await window.knitz.updatePreferences({ artifactsDir: '' });
    if (window.knitz.unifiedGetState) {
      unifiedState = await window.knitz.unifiedGetState();
    }
    $('settings-artifacts-path').textContent = (unifiedState && unifiedState.artifactsDir) || 'Default app folder';
    showToast('Using default artifacts folder', 'info');
  });
  $('btn-settings-open-artifacts').addEventListener('click', () => {
    if (window.knitz.unifiedOpenArtifactsFolder) {
      window.knitz.unifiedOpenArtifactsFolder('');
    }
  });

  if (window.knitz.onUnifiedState) {
    window.knitz.onUnifiedState((st) => {
      unifiedState = st;
      if (!st || !st.busy) unifiedStreamingDelta = null;
      renderUnifiedChatUi();
    });
  }
  let unifiedDeltaRafId = null;

  function patchUnifiedLiveStreamingCard(delta) {
    if (!delta || !unifiedState || !unifiedState.inFlight || delta.requestId !== unifiedState.inFlight.requestId) {
      return false;
    }
    const feedEl = $('unified-chat-feed');
    if (!feedEl) return false;
    const card = feedEl.querySelector('[data-unified-live-card]');
    if (!card || card.getAttribute('data-unified-live-card') !== String(delta.requestId || '')) {
      return false;
    }

    const scrollEl = $('unified-feed-scroll');
    const nearBottom = !scrollEl || (scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight < 140);

    const statusEl = card.querySelector('[data-unified-live-status]');
    const nextStatus = delta.providerName
      ? `${delta.providerName} is thinking…`
      : (delta.statusText || 'Thinking…');
    if (statusEl) statusEl.textContent = nextStatus;

    const hintEl = $('unified-composer-hint');
    if (hintEl) {
      hintEl.textContent = nextStatus;
      hintEl.classList.remove('hidden');
    }

    const cardBoxEl = card.querySelector('[data-unified-live-card-box]');
    const bodyEl = card.querySelector('[data-unified-live-body]');
    const md = delta.displayMarkdown || '';
    if (bodyEl) {
      if (md) {
        setHtml(bodyEl, renderRichMessage(md));
        if (cardBoxEl) cardBoxEl.classList.remove('hidden');
      } else if (cardBoxEl) {
        cardBoxEl.classList.add('hidden');
      }
    }

    if (delta.artifactDrawer) {
      renderUnifiedArtifactDrawer();
    }

    if (scrollEl && nearBottom) {
      scrollEl.scrollTop = scrollEl.scrollHeight;
    }
    return true;
  }

  if (window.knitz.onUnifiedDelta) {
    window.knitz.onUnifiedDelta((delta) => {
      unifiedStreamingDelta = delta;
      if (unifiedState && delta && delta.artifactDrawer) {
        unifiedState.artifactDrawer = delta.artifactDrawer;
      }
      if (unifiedDeltaRafId !== null) return;
      unifiedDeltaRafId = requestAnimationFrame(() => {
        unifiedDeltaRafId = null;
        if (!patchUnifiedLiveStreamingCard(unifiedStreamingDelta)) {
          renderUnifiedChatUi();
        }
      });
    });
  }
  if (window.knitz.onUnifiedDomIssue) {
    window.knitz.onUnifiedDomIssue((report) => {
      if (report && isUnifiedWorkspaceVisible()) {
        openDomIssueReportModal(report);
      }
    });
  }
  if (window.knitz.onUnifiedInterruption) {
    window.knitz.onUnifiedInterruption((st) => {
      unifiedInterruptionState = st || { active: false };
      renderUnifiedChatUi();
    });
  }
  if (window.knitz.unifiedGetState) {
    window.knitz.unifiedGetState().then((st) => {
      unifiedState = st;
      renderUnifiedChatUi();
    }).catch(() => {});
  }
})();
