'use strict';

/**
 * Regenerate the pictures in docs/images/ and site/images/ from the real app UI.
 *
 * It opens src/ui/index.html with sample accounts and a sample project (nothing is signed in,
 * no AI website is loaded, and your own data folder is not touched), puts the app in each state
 * the guides need, draws the red "click here" box, and saves a PNG.
 *
 * Run: npm run screenshots            (all pictures)
 *      npm run screenshots -- step-3  (only pictures whose name contains "step-3")
 *
 * The download page picture (docs/images/windows-1-download.png) comes from the built site, and the
 * site shows the app pictures from site/images/. After a UI change, run it in this order so that
 * picture shows the new app too:
 *   npm run screenshots && node site/build.mjs && npm run screenshots -- windows-1
 * Without _site/ that picture is skipped.
 *
 * Run it again whenever the UI changes, then check the pictures before committing them.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { app, BrowserWindow, ipcMain } = require('electron');

const ROOT = path.join(__dirname, '..');
const DOCS_IMAGES = path.join(ROOT, 'docs', 'images');
const SITE_IMAGES = path.join(ROOT, 'site', 'images');
const SCALE = 2;

// Everything goes into a throwaway folder, never the user's real data folder
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'knitz-screenshots-'));
app.setPath('userData', path.join(DATA_DIR, 'electron'));
app.commandLine.appendSwitch('force-device-scale-factor', String(SCALE));
app.commandLine.appendSwitch('lang', 'en-US');

const { AccountStore } = require('../src/store');
const { ContextEngine } = require('../src/context-engine');
const { AgentController } = require('../src/agent/agent-controller');
const { UnifiedChatController } = require('../src/unified-chat/unified-controller');
const { ArtifactStore } = require('../src/unified-chat/artifact-store');
const { PRESETS: MCP_PRESETS } = require('../src/agent/mcp-manager');


/* ---------- Windows install pictures (drawn, not captured from Windows) ---------- */

const ICON_URL = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'icon.png')).toString('base64');
const VERSION = require('../package.json').version;
const PRODUCT = require('../package.json').build.productName;

const DRAWING_CSS = `
  * { box-sizing: border-box; }
  body { margin: 0; overflow: hidden; font-family: 'Segoe UI', system-ui, sans-serif; background: #fff; color: #1a1a1a; }
  .red { border: 3px solid #e5484d; box-shadow: 0 0 0 4px rgba(229,72,77,0.22); border-radius: 3px; }
`;

function installerPage({ heading, sub, body, footer, buttons }) {
  return `<!doctype html><meta charset="utf-8"><style>${DRAWING_CSS}
    .win { width: 497px; height: 387px; background: #f0f0f0; position: relative; font-size: 12px; }
    .bar { height: 28px; background: #fff; display: flex; align-items: center; padding: 0 8px; gap: 8px; font-size: 12px; }
    .bar img { width: 16px; height: 16px; border-radius: 4px; }
    .bar .ctl { margin-left: auto; letter-spacing: 22px; color: #444; }
    .head { background: #fff; height: 62px; padding: 8px 14px; position: relative; border-bottom: 1px solid #ddd; }
    .head b { display: block; font-size: 13px; margin-bottom: 4px; color: #0a246a; }
    .head img { position: absolute; right: 12px; top: 8px; width: 40px; height: 40px; border-radius: 10px; }
    .content { padding: 12px 20px; }
    .foot { position: absolute; left: 8px; right: 8px; bottom: 8px; height: 50px; }
    .foot .ver { position: absolute; left: 0; top: 0; color: #888; width: 100%; border-bottom: 1px solid #ccc; padding-bottom: 2px; }
    .foot .btns { position: absolute; right: 0; bottom: 0; display: flex; gap: 10px; }
    .btn { min-width: 75px; padding: 5px 12px; border: 1px solid #adadad; background: #e1e1e1; text-align: center; border-radius: 2px; }
    .btn.wrap { padding: 4px; border: 0; background: none; }
    .btn.wrap .btn { }
  </style><div class="win">
    <div class="bar"><img src="${ICON_URL}"> ${PRODUCT} Setup <span class="ctl">— ☐ ✕</span></div>
    <div class="head"><b>${heading}</b>${sub}<img src="${ICON_URL}"></div>
    <div class="content">${body}</div>
    <div class="foot"><div class="ver">${footer}</div><div class="btns">${buttons}</div></div>
  </div>`;
}

const rb = (label, hot) => hot
  ? `<div class="red" style="padding:3px;margin:-3px"><div class="btn" id="hot">${label}</div></div>`
  : `<div class="btn">${label}</div>`;

async function drawPage(html, w, h, file) {
  const win = new BrowserWindow({
    width: w, height: h, useContentSize: true, show: false, skipTaskbar: true,
    webPreferences: { backgroundThrottling: false }
  });
  try {
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    win.showInactive();
    win.setContentSize(w, h);
    await wait(300);
    pageSize = [w, h];
    await save(win, file);
  } finally {
    win.destroy();
  }
}

const FOOTER = `${PRODUCT} ${VERSION}`;

/* ---------- Sample data ---------- */

const MIN = 60 * 1000;
let store;
let contextEngine;
let agent;
const ids = {};

function seedAccounts() {
  contextEngine = new ContextEngine(path.join(DATA_DIR, 'context'));
  store = new AccountStore(path.join(DATA_DIR, 'state.json'), contextEngine);
  // A new store would open the first-run tutorial over every picture
  store.updatePreferences({ onboardingCompleted: true });

  // A new store starts with an empty "Account 1"; the pictures use four named accounts instead
  const starter = store.getAccounts()[0];
  const signedIn = { claude: true, gpt: true, gemini: true, google: true };
  for (const [key, label] of [['work', 'Work'], ['school', 'School'], ['personal', 'Personal'], ['business', 'Small business']]) {
    const { account } = store.addAccount({ label, activate: false });
    store.updateAccount(account.id, { authStatus: signedIn });
    ids[key] = account.id;
  }
  if (starter) store.removeAccount(starter.id);

  const now = Date.now();
  for (let i = 0; i < 12; i += 1) store.recordMessageSent(ids.work, 'claude', now - (40 - i * 3) * MIN);
  // Rests for about 2h 14m (the countdown rounds up)
  store.markCooldown(ids.personal, 'claude', { until: now + (2 * 60 + 13) * MIN + 40 * 1000, reason: 'Limit reached', now });

  store.setActiveProvider('claude');
  agent = new AgentController({
    dataDir: path.join(DATA_DIR, 'agent'),
    getRoster: () => {
      const snap = store.getSnapshot();
      const out = {};
      for (const [pid, s] of Object.entries(snap.providerSummaries)) {
        out[pid] = { id: pid, name: s.name, readyCount: s.readyCount || 0, restingCount: s.restingCount || 0, signedInCount: s.signedInCount || 0 };
      }
      return out;
    },
    getActiveWebViewLabel: () => 'Claude (Work)'
  });
  for (const pid of ['claude', 'gpt', 'gemini', 'deepseek', 'qwen', 'grok']) store.setActiveAccount(ids.work, pid);
}

const INDEX_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Sweet Crumbs Bakery</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <header>
    <h1>Sweet Crumbs Bakery</h1>
    <p>Fresh bread and cakes, baked every morning.</p>
    <a class="button" href="menu.html">See the menu</a>
  </header>
  <section id="hours">
    <h2>Opening hours</h2>
    <p>Monday to Saturday, 7am to 6pm</p>
  </section>
</body>
</html>`;

const MENU_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Menu - Sweet Crumbs Bakery</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <h1>Our menu</h1>
  <h2>Bread</h2>
  <ul>
    <li>Sourdough loaf - $6</li>
    <li>Whole wheat - $5</li>`;

function artifact(key, filename, content, { partial = false, providerId = 'claude', minutesAgo = 0 } = {}) {
  const lines = content.split('\n');
  return {
    id: `art_${key.replace(/\W/g, '')}`,
    key,
    title: filename,
    filename,
    language: 'html',
    content,
    lineCount: lines.length,
    byteLength: Buffer.byteLength(content, 'utf8'),
    version: 1,
    revision: 3,
    status: partial ? 'interrupted' : 'complete',
    origin: 'generated',
    isPartial: partial,
    continuationLine: partial ? lines.length : null,
    symbols: [],
    providerId,
    accountId: ids.work,
    updatedAt: Date.now() - minutesAgo * MIN
  };
}

function seedProject({ interrupted = false } = {}) {
  let proj = contextEngine.getProjects().find((p) => p.name === 'Bakery website');
  if (!proj) {
    contextEngine.createProject({ name: 'Bakery website', objective: 'A simple website for my bakery', color: '#B45309' });
    proj = contextEngine.getProjects().find((p) => p.name === 'Bakery website');
  }
  contextEngine.selectProject(proj.id);
  proj.pinnedConstraints = ['Use simple words', 'Keep the pages fast on phones'];
  const turn = (role, providerId, text, minutesAgo) => ({
    id: `turn_${role}_${minutesAgo}`, role, providerId, accountId: ids.work, text, rawText: text,
    rawSummary: text, status: 'complete', revision: 1, timestamp: Date.now() - minutesAgo * MIN
  });
  proj.turns = [
    turn('user', 'claude', 'Make a home page for my bakery, Sweet Crumbs.', 20),
    turn('assistant', 'claude', 'Here is index.html with your name, a short welcome and opening hours.', 18),
    turn('user', 'claude', 'Now make the menu page with bread, cakes and drinks.', 2),
    turn('assistant', 'claude', 'Here is menu.html...', 1)
  ];
  proj.artifacts = {
    'file:index.html': artifact('file:index.html', 'index.html', INDEX_HTML, { minutesAgo: 12 })
  };
  if (interrupted) {
    proj.artifacts['file:menu.html'] = artifact('file:menu.html', 'menu.html', MENU_HTML, { partial: true, minutesAgo: 1 });
    proj.lastInterruptedTurn = {
      turnId: 'turn_demo',
      revision: proj.revision,
      providerId: 'claude',
      accountId: ids.work,
      reason: 'Rate limit reached mid-response',
      userPrompt: 'Now make the menu page with bread, cakes and drinks.',
      partialText: MENU_HTML,
      partialToolCalls: [],
      timestamp: Date.now() - MIN
    };
  } else {
    proj.lastInterruptedTurn = null;
  }
  contextEngine.save();
}

function clearProject() {
  for (const p of contextEngine.getProjects()) p.lastInterruptedTurn = null;
  contextEngine.activateEphemeralSession({ resetEphemeral: true });
  contextEngine.save();
}

// The pictures show a sample path, not the temp folder (which has the user's name in it)
const SHOWN_FOLDER = 'C:\\Users\\you\\Documents\\bakery-website';

function agentState() {
  if (!agent) return null;
  const st = agent.getState();
  const real = st.workspaceDir;
  const shown = (p) => (real && typeof p === 'string' ? p.split(real).join(SHOWN_FOLDER) : p);
  return {
    ...st,
    workspaceDir: shown(st.workspaceDir),
    recentDirs: (st.recentDirs || []).map((d) => ({ ...d, dir: shown(d.dir) })),
    recentTransactions: (st.recentTransactions || []).map((t) => ({ ...t, workspaceRoot: shown(t.workspaceRoot) }))
  };
}

function seedAgentFolder() {
  const folder = path.join(DATA_DIR, 'bakery-website');
  fs.mkdirSync(path.join(folder, 'images'), { recursive: true });
  fs.writeFileSync(path.join(folder, 'index.html'), INDEX_HTML);
  fs.writeFileSync(path.join(folder, 'style.css'), 'body { font-family: system-ui, sans-serif; margin: 0; }\n');
  fs.writeFileSync(path.join(folder, 'README.md'), '# Sweet Crumbs Bakery\n');

  agent.selectDirectory(folder);
}

/* ---------- Sample Knitz Chat conversations ---------- */

let unified;

function seedChats() {
  const now = Date.now();
  const message = (role, text, minutesAgo, extra = {}) => ({
    id: `msg_${role}_${minutesAgo}`, role, text, displayMarkdown: text, createdAt: now - minutesAgo * MIN,
    status: 'complete', providerId: 'claude', providerName: 'Claude', accountId: ids.work, accountLabel: 'Work', ...extra
  });
  const chat = (id, title, minutesAgo, messages, summary = '') => ({
    id, title, modelMode: 'knitz-v1', activeProvider: messages.length ? 'claude' : null, activeAccountId: ids.work,
    memory: { summary, autoSummary: summary, isCustom: false, updatedAt: now - minutesAgo * MIN },
    messages, createdAt: now - minutesAgo * MIN, updatedAt: now - minutesAgo * MIN
  });
  const dir = path.join(DATA_DIR, 'unified');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'unified-chats.json'), JSON.stringify({
    selectedModel: 'knitz-v1',
    activeChatId: 'chat_new',
    chats: [
      chat('chat_new', 'New chat', 0, []),
      chat('chat_bakery', 'Name ideas for my bakery', 12, [
        message('user', 'Give me a few friendly names for a small bakery.', 13),
        message('assistant', 'Here are some warm, easy names:\n\n- **Sweet Crumbs**\n- **Morning Loaf**\n- **The Little Oven**\n\nTell me which one you like and I can suggest a short slogan for it.', 12)
      ], 'You are choosing a name for a small bakery. Ideas so far: Sweet Crumbs, Morning Loaf, The Little Oven.'),
      chat('chat_letter', 'Letter to my landlord', 190, [
        message('user', 'Help me write a polite letter about a broken heater.', 191),
        message('assistant', 'Here is a short, polite letter you can copy.', 190)
      ], 'A polite letter to a landlord about a broken heater.'),
      chat('chat_trip', 'Weekend trip plan', 1500, [
        message('user', 'Plan a cheap weekend by the sea.', 1501),
        message('assistant', 'Here is a simple two-day plan.', 1500)
      ], 'A low-cost weekend by the sea.')
    ]
  }));
  unified = new UnifiedChatController({
    dataDir: dir,
    store,
    artifactStore: new ArtifactStore({ defaultRootDir: path.join(dir, 'artifacts') }),
    bridge: {}
  });
}

function unifiedSnapshot() {
  const state = unified.getState();
  // Show a sample folder, not the temp one
  return { ...state, artifactsDir: 'C:\\Users\\you\\Documents\\Knitz files' };
}

/* ---------- Stand-in for the main process ---------- */

function snapshot() {
  return store.getSnapshot();
}

// What each window.knitz call returns. Anything not listed returns null.
const handlers = {
  getSnapshot: () => snapshot(),
  getPageHealth: () => [],
  getBrowserAuthStatus: () => ({ active: false }),
  getConnectivityState: () => ({ online: true }),
  listBrowsers: () => ({
    browsers: [{ id: 'edge', name: 'Microsoft Edge', kind: 'chromium' }, { id: 'firefox', name: 'Firefox', kind: 'firefox' }],
    preference: 'auto',
    selectedId: 'edge'
  }),
  listFirefoxProfiles: () => ({ profiles: [] }),
  agentGetState: () => agentState(),
  unifiedGetState: () => unifiedSnapshot(),
  unifiedSelectChat: (chatId) => { unified.activeChatId = chatId; return unifiedSnapshot(); },
  mcpList: () => ({ ok: true, servers: [], presets: MCP_PRESETS }),
  getAppUpdateStatus: () => ({ state: 'hidden', available: false, currentVersion: VERSION }),
  selectProvider: (pid) => { store.setActiveProvider(pid); return snapshot(); },
  selectAccount: (accountId, pid) => { store.setActiveAccount(accountId, pid); return snapshot(); },
  selectProject: () => snapshot(),
  previewContextHandoff: () => ({ ok: true, text: '', stats: {} }),
  agentUpdateConfig: (patch) => { if (agent) agent.updateConfig(patch); return agentState(); }
};

ipcMain.handle('demo:call', async (_e, name, args) => {
  const fn = handlers[name];
  return fn ? fn(...(args || [])) : null;
});

/* ---------- Helpers that run in the page ---------- */

async function run(win, code) {
  return win.webContents.executeJavaScript(`(async () => { ${code} })()`);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function pushSnapshot(win) {
  win.webContents.send('demo:event:onSnapshot', snapshot());
  win.webContents.send('demo:event:onUnifiedState', unifiedSnapshot());
  if (agent) win.webContents.send('demo:event:onAgentState', agentState());
  await wait(250);
}

async function click(win, selector) {
  const ok = await run(win, `const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true;`);
  if (!ok) throw new Error(`Nothing to click at ${selector}`);
  await wait(300);
}

let pageSize = [0, 0];

async function setLayout(win, width, height) {
  pageSize = [width, height];
  win.setContentSize(width, height);
  await wait(400);
  await run(win, 'window.dispatchEvent(new Event("resize"));');
  await wait(200);
}

// The AI website normally sits on top of #webview-stage. Show where it goes instead.
const STAGE_CSS = `
  #webview-stage .stage-placeholder { display: none !important; }
  .demo-site {
    position: absolute; inset: 20px; display: grid; place-items: center;
    border: 1.5px dashed rgba(148, 152, 168, 0.35); border-radius: 14px;
    color: rgba(190, 194, 208, 0.85); font-size: 15px; text-align: center; padding: 20px;
  }
  #webview-stage { position: relative; }
  .demo-red-box {
    position: fixed; pointer-events: none; z-index: 2147483647;
    border: 3px solid #e5484d; border-radius: 12px;
    box-shadow: 0 0 0 4px rgba(229, 72, 77, 0.22);
  }
  *, *::before, *::after { transition: none !important; animation: none !important; caret-color: transparent !important; }
`;

async function setStageText(win, text) {
  await run(win, `
    let el = document.querySelector('.demo-site');
    if (!el) { el = document.createElement('div'); el.className = 'demo-site'; document.getElementById('webview-stage').appendChild(el); }
    el.textContent = ${JSON.stringify(text)};
    el.style.display = ${JSON.stringify(text ? 'grid' : 'none')};
  `);
}

async function redBox(win, selector, pad = 5) {
  await run(win, `
    document.querySelectorAll('.demo-red-box').forEach((b) => b.remove());
    const sel = ${JSON.stringify(selector)};
    if (!sel) return;
    const el = document.querySelector(sel);
    if (!el) throw new Error('No element for red box: ' + sel);
    const r = el.getBoundingClientRect();
    const box = document.createElement('div');
    box.className = 'demo-red-box';
    Object.assign(box.style, { left: (r.left - ${pad}) + 'px', top: (r.top - ${pad}) + 'px', width: (r.width + ${pad * 2}) + 'px', height: (r.height + ${pad * 2}) + 'px' });
    document.body.appendChild(box);
  `);
}

async function rectOf(win, selector, pad = 0) {
  return run(win, `
    const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return { x: Math.max(0, Math.floor(r.left - ${pad})), y: Math.max(0, Math.floor(r.top - ${pad})),
             width: Math.ceil(r.width + ${pad * 2}), height: Math.ceil(r.height + ${pad * 2}) };
  `);
}

async function save(win, file, rect) {
  win.webContents.invalidate();
  await wait(250);
  // Crop to the exact window size: the content area can come out a pixel larger
  const [w, h] = pageSize;
  const image = await win.webContents.capturePage(rect || { x: 0, y: 0, width: w, height: h });
  fs.writeFileSync(file, image.toPNG());
  const { width, height } = image.getSize();
  console.log(`  ${path.relative(ROOT, file)}  ${width}x${height}`);
}

async function closeModals(win) {
  await run(win, `
    document.querySelectorAll('.demo-red-box').forEach((b) => b.remove());
    for (let i = 0; i < 3; i += 1) {
      const backdrop = document.getElementById('overlay-backdrop');
      if (backdrop.classList.contains('hidden')) break;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await new Promise((r) => setTimeout(r, 120));
    }
  `);
}

async function reset(win, { provider = 'claude', tab = 'accounts', stage = '', chat = 'chat_new' } = {}) {
  await closeModals(win);
  if (tab === 'agent' && !stage) stage = 'The real Claude website opens here.';
  // Knitz Chat is the normal screen. Passing a stage text shows the AI website view instead.
  store.updatePreferences({ unifiedChatEnabled: !stage && tab !== 'agent', knitzV1DisclosureAccepted: true });
  unified.activeChatId = chat;
  // The agent's folder bar shows on every tab, so only keep a folder open for the agent pictures
  if (tab !== 'agent' && agent && agent.getState().workspaceDir) agent.closeDirectory();
  if (agent) agent.updateConfig({ layoutMode: 'direct', directAgentEnabled: true });
  store.setActiveProvider(provider);
  await pushSnapshot(win);
  await click(win, `#tab-btn-${tab}`);
  // Clicking the tab that is already open folds the side menu away, so open it again
  if (await run(win, `return document.getElementById('sidebar').classList.contains('collapsed');`)) await click(win, '#btn-rail-expand');
  await setStageText(win, stage);
  await redBox(win, null);
}

async function openSettings(win, tab) {
  await click(win, '#btn-open-settings');
  await wait(300);
  await click(win, `#settings-tab-${tab}`);
}

/* ---------- The pictures ---------- */

const DOC_SIZE = [1200, 700];

const scenes = [
  ['docs/images/step-1-add-account.png', async (win) => {
    await reset(win);
    await redBox(win, '#btn-add-account');
    await save(win, path.join(DOCS_IMAGES, 'step-1-add-account.png'));
  }],
  ['docs/images/step-2-choose-sign-in.png', async (win) => {
    await reset(win);
    await click(win, '#btn-add-account');
    await run(win, `const i = document.getElementById('add-account-name'); i.value = 'Work'; i.dispatchEvent(new Event('input', { bubbles: true })); i.blur();`);
    await save(win, path.join(DOCS_IMAGES, 'step-2-choose-sign-in.png'));
  }],
  ['docs/images/step-3-pick-ai.png', async (win) => {
    await reset(win);
    // The AI list is a drop-down: open it so the picture shows every choice
    await run(win, `document.getElementById('provider-picker').open = true;`);
    await wait(200);
    await redBox(win, '#provider-picker', 4);
    await save(win, path.join(DOCS_IMAGES, 'step-3-pick-ai.png'));
    await run(win, `document.getElementById('provider-picker').open = false;`);
  }],
  ['docs/images/step-4-switch-account.png', async (win) => {
    await reset(win);
    await redBox(win, '#btn-smart-next');
    await save(win, path.join(DOCS_IMAGES, 'step-4-switch-account.png'));
  }],
  ['docs/images/chat-1-home.png', async (win) => {
    await reset(win, { tab: 'chat' });
    await redBox(win, '#unified-composer-box', 4);
    await save(win, path.join(DOCS_IMAGES, 'chat-1-home.png'));
  }],
  ['docs/images/chat-2-conversation.png', async (win) => {
    await reset(win, { tab: 'chat', chat: 'chat_bakery' });
    await redBox(win, '#btn-chat-tab-new-chat');
    await save(win, path.join(DOCS_IMAGES, 'chat-2-conversation.png'));
  }],
  ['docs/images/chat-3-options.png', async (win) => {
    await reset(win, { tab: 'chat' });
    await run(win, `document.getElementById('unified-options-menu').open = true;`);
    await wait(200);
    await redBox(win, '.unified-options-pop', 4);
    await save(win, path.join(DOCS_IMAGES, 'chat-3-options.png'));
    await run(win, `document.getElementById('unified-options-menu').open = false;`);
  }],
  ['docs/images/chat-4-history.png', async (win) => {
    await reset(win, { tab: 'history', chat: 'chat_bakery' });
    await redBox(win, '#tab-btn-history');
    await save(win, path.join(DOCS_IMAGES, 'chat-4-history.png'));
  }],
  ['docs/images/chat-5-memory.png', async (win) => {
    await reset(win, { tab: 'chat', chat: 'chat_bakery' });
    await openSettings(win, 'general');
    await click(win, '#btn-settings-manage-memory');
    await save(win, path.join(DOCS_IMAGES, 'chat-5-memory.png'));
  }],
  ...['general', 'accounts', 'look', 'help'].map((tab, i) => {
    const file = `settings-${i + 1}-${tab === 'general' ? 'chatting' : tab}.png`;
    return [`docs/images/${file}`, async (win) => {
      await reset(win);
      await openSettings(win, tab);
      await redBox(win, `#settings-tab-${tab}`, 2);
      await save(win, path.join(DOCS_IMAGES, file));
    }];
  }),
  ['docs/images/help-1-report-problem.png', async (win) => {
    await reset(win);
    await openSettings(win, 'help');
    await click(win, '#btn-settings-report-error');
    await save(win, path.join(DOCS_IMAGES, 'help-1-report-problem.png'));
  }],
  ['docs/images/step-5-out-of-messages.png', async (win) => {
    await reset(win);
    await redBox(win, '#btn-limit-hit-next');
    await save(win, path.join(DOCS_IMAGES, 'step-5-out-of-messages.png'));
  }],
  ['docs/images/handoff-1-open-projects.png', async (win) => {
    await reset(win);
    await redBox(win, '#tab-btn-projects');
    await save(win, path.join(DOCS_IMAGES, 'handoff-1-open-projects.png'));
  }],
  ['docs/images/handoff-2-your-project.png', async (win) => {
    seedProject();
    await reset(win, { tab: 'projects' });
    await redBox(win, '#active-context-card', 4);
    await save(win, path.join(DOCS_IMAGES, 'handoff-2-your-project.png'));
  }],
  ['docs/images/handoff-3-saved-work.png', async (win) => {
    seedProject();
    await reset(win, { tab: 'projects' });
    await click(win, '[data-ctx-card-action="inspect"]');
    await save(win, path.join(DOCS_IMAGES, 'handoff-3-saved-work.png'));
  }],
  ['docs/images/handoff-4-continue.png', async (win) => {
    seedProject({ interrupted: true });
    store.setActiveAccount(ids.school, 'gpt');
    await reset(win, { provider: 'gpt', tab: 'projects', stage: 'The real ChatGPT website opens here.' });
    await redBox(win, '#btn-resume-interrupted');
    await save(win, path.join(DOCS_IMAGES, 'handoff-4-continue.png'));
  }],
  ['docs/images/agent-1-choose-folder.png', async (win) => {
    clearProject();
    await reset(win, { tab: 'agent' });
    await redBox(win, '#agent-projects-tree [data-agent-action="pick-dir"]');
    await save(win, path.join(DOCS_IMAGES, 'agent-1-choose-folder.png'));
  }],
  ['docs/images/agent-2-direct-chat.png', async (win) => {
    clearProject();
    seedAgentFolder();
    await reset(win, { tab: 'agent' });
    await redBox(win, '#topbar', 0);
    await save(win, path.join(DOCS_IMAGES, 'agent-2-direct-chat.png'));
  }],
  ['docs/images/agent-3-agent-chat.png', async (win) => {
    clearProject();
    seedAgentFolder();
    await reset(win, { tab: 'agent' });
    await click(win, '#btn-agent-chat-mode-toggle');
    await pushSnapshot(win);
    await redBox(win, '#btn-agent-switch-direct', 4);
    await save(win, path.join(DOCS_IMAGES, 'agent-3-agent-chat.png'));
  }],
  ['docs/images/agent-4-permissions.png', async (win) => {
    clearProject();
    seedAgentFolder();
    await reset(win, { tab: 'agent' });
    await run(win, `document.getElementById('agent-top-perm-menu').open = true;`);
    await wait(200);
    await redBox(win, '.agent-top-perm-pop', 4);
    await save(win, path.join(DOCS_IMAGES, 'agent-4-permissions.png'));
    await run(win, `document.getElementById('agent-top-perm-menu').open = false;`);
  }],

  ['docs/images/agent-5-extra-tools.png', async (win) => {
    clearProject();
    seedAgentFolder();
    await reset(win, { tab: 'agent' });
    await click(win, '#btn-agent-top-mcp');
    await save(win, path.join(DOCS_IMAGES, 'agent-5-extra-tools.png'));
  }],

  // Install guide: the download page, from the built site in _site/
  ['docs/images/windows-1-download.png', async (_win) => {
    const sitePage = path.join(ROOT, '_site', 'index.html');
    if (!fs.existsSync(sitePage)) {
      console.log('  skipped docs/images/windows-1-download.png: run node site/build.mjs first');
      return;
    }
    const site = new BrowserWindow({
      width: 1200, height: 700, useContentSize: true, show: false, skipTaskbar: true,
      webPreferences: { backgroundThrottling: false }
    });
    try {
      await site.loadFile(sitePage);
      site.showInactive();
      site.setContentSize(1200, 700);
      await wait(400);
      await site.webContents.insertCSS('::-webkit-scrollbar { display: none; }');
      // Light theme, and the Windows download, like most people who follow that guide will see
      await site.webContents.insertCSS(STAGE_CSS);
      await run(site, `document.documentElement.dataset.theme = 'light'; await new Promise((r) => setTimeout(r, 400));`);
      pageSize = [1200, 700];
      await redBox(site, '#hero-download', 6);
      await save(site, path.join(DOCS_IMAGES, 'windows-1-download.png'));
    } finally {
      site.destroy();
    }
  }],

  // Install guide: the Windows installer, drawn to match the real installer text
  ['docs/images/windows-2-warning.png', async () => {
    const panel = (extra, hot) => `<div class="panel"><h1>Windows protected your PC</h1>
      <p>Microsoft Defender SmartScreen prevented an unrecognized app from starting. Running this app might put your PC at risk.</p>${extra}
      <div class="row">${hot}</div></div>`;
    const html = `<!doctype html><meta charset="utf-8"><style>${DRAWING_CSS}
      body { padding: 20px 36px; width: 1464px; }
      .cols { display: flex; gap: 42px; }
      .col { flex: 1; } .col h2 { font-size: 22px; margin: 0 0 16px; }
      .panel { background: #0067c0; color: #fff; height: 450px; padding: 40px; position: relative; }
      .panel h1 { font-weight: 400; font-size: 34px; margin: 0 0 30px; }
      .panel p { font-size: 18px; line-height: 1.45; margin: 0 0 20px; }
      .row { position: absolute; right: 40px; bottom: 36px; left: 40px; display: flex; justify-content: flex-end; gap: 22px; align-items: flex-end; }
      .wbtn { background: #fff; color: #000; width: 192px; height: 55px; display: grid; place-items: center; font-size: 18px; }
      .link { position: absolute; left: 40px; top: 266px; font-size: 18px; text-decoration: underline; padding: 4px 10px; margin-left: -10px; }
      .note { text-align: center; color: #666; font-size: 18px; margin-top: 20px; }
    </style><div class="cols">
      <div class="col"><h2>1. Click "More info"</h2><div class="panel"><h1>Windows protected your PC</h1>
        <p>Microsoft Defender SmartScreen prevented an unrecognized app from starting. Running this app might put your PC at risk.</p>
        <div class="link red">More info</div><div class="row"><div class="wbtn">Don't run</div></div></div></div>
      <div class="col"><h2>2. Click "Run anyway"</h2><div class="panel"><h1>Windows protected your PC</h1>
        <p>Microsoft Defender SmartScreen prevented an unrecognized app from starting. Running this app might put your PC at risk.</p>
        <p>App: ${PRODUCT} Setup ${VERSION}.exe<br>Publisher: Unknown publisher</p>
        <div class="row"><div class="red" style="padding:3px"><div class="wbtn" style="width:186px;border:2px solid #0067c0">Run anyway</div></div><div class="wbtn">Don't run</div></div></div></div>
    </div><div class="note">This is a drawing of the Windows message. Yours may look a little different.</div>`;
    await drawPage(html, 1464, 597, path.join(DOCS_IMAGES, 'windows-2-warning.png'));
  }],
  ['docs/images/windows-3-agree.png', async () => {
    const lic = fs.readFileSync(path.join(ROOT, 'LICENSE'), 'utf8').split('\n').slice(0, 9).join('\n');
    const html = installerPage({
      heading: 'License Agreement',
      sub: `Please review the license terms before installing ${PRODUCT}.`,
      body: `<p style="margin:0 0 10px">Press Page Down to see the rest of the agreement.</p>
        <pre style="background:#fff;border:1px solid #999;height:150px;margin:0 0 12px;padding:6px;font:11px/1.35 Consolas,monospace;overflow:hidden;white-space:pre-wrap">${lic.replace(/</g, '&lt;')}</pre>
        <p style="margin:0">If you accept the terms of the agreement, click I Agree to continue. You must accept the agreement to install ${PRODUCT}.</p>`,
      footer: FOOTER,
      buttons: rb('I Agree', true) + rb('Cancel')
    });
    await drawPage(html, 497, 387, path.join(DOCS_IMAGES, 'windows-3-agree.png'));
  }],
  ['docs/images/windows-4-who.png', async () => {
    const html = installerPage({
      heading: 'Choose Installation Options',
      sub: 'Who should this application be installed for?',
      body: `<p style="margin:10px 0 30px">Please select whether you wish to make this software available to all users or just yourself</p>
        <p style="margin:0 0 14px 18px">&#9675; Anyone who uses this computer (all users)</p>
        <p style="margin:0 0 0 18px"><b style="color:#0067c0">&#9679;</b> Only for me</p>`,
      footer: FOOTER,
      buttons: rb('Next &gt;', true) + rb('Cancel')
    });
    await drawPage(html, 497, 387, path.join(DOCS_IMAGES, 'windows-4-who.png'));
  }],
  ['docs/images/windows-5-install.png', async () => {
    const html = installerPage({
      heading: 'Choose Install Location',
      sub: `Choose the folder in which to install ${PRODUCT}.`,
      body: `<p style="margin:0 0 40px">Setup will install ${PRODUCT} in the following folder. To install in a different folder, click Browse and select another folder. Click Install to start the installation.</p>
        <fieldset style="border:1px solid #ccc;padding:6px 8px;margin:0 0 20px"><legend>Destination Folder</legend>
          <div style="display:flex;gap:12px;align-items:center"><div style="flex:1;background:#fff;border-bottom:2px solid #0067c0;padding:4px">C:\\Users\\YourName\\AppData\\Local\\Programs\\${PRODUCT.toLowerCase()}</div><div class="btn">Browse...</div></div></fieldset>
        <p style="margin:0 0 4px">Space required: 298.6 MB</p><p style="margin:0">Space available: 26.0 GB</p>`,
      footer: FOOTER,
      buttons: rb('&lt; Back') + rb('Install', true) + rb('Cancel')
    });
    await drawPage(html, 497, 387, path.join(DOCS_IMAGES, 'windows-5-install.png'));
  }],

  // Download site. Same states, no red boxes.
  // Link preview shown when the site is shared (1200x630), from the built site's hero in dark mode
  ['site/images/social-preview.png', async (_win) => {
    const sitePage = path.join(ROOT, '_site', 'index.html');
    if (!fs.existsSync(sitePage)) {
      console.log('  skipped site/images/social-preview.png: run node site/build.mjs first');
      return;
    }
    const W = 1500;
    const H = 788; // 1200x630 ratio
    const site = new BrowserWindow({
      width: W, height: H, useContentSize: true, show: false, skipTaskbar: true,
      webPreferences: { backgroundThrottling: false }
    });
    try {
      await site.loadFile(sitePage);
      site.showInactive();
      site.setContentSize(W, H);
      await wait(400);
      await site.webContents.insertCSS('::-webkit-scrollbar { display: none; } *, *::before, *::after { transition: none !important; animation: none !important; }');
      await run(site, `document.documentElement.dataset.theme = 'dark'; await new Promise((r) => setTimeout(r, 400));`);
      // Only the hero: no nav bar, no small print under the buttons
      await site.webContents.insertCSS('header, .site-header, nav { display: none !important; } .hero-other { display: none !important; } .hero ~ *, .hero ~ * * { display: none !important; } html, body { height: 100%; } .hero { min-height: 100vh; display: flex; align-items: center; } .hero .wrap { width: 100%; }');
      await run(site, `window.scrollTo(0, 0); await new Promise((r) => setTimeout(r, 200));`);
      await wait(300);
      const image = await site.webContents.capturePage({ x: 0, y: 0, width: W, height: H });
      const out = image.resize({ width: 1200, height: 630, quality: 'best' });
      fs.writeFileSync(path.join(SITE_IMAGES, 'social-preview.png'), out.toPNG());
      console.log('  site\\images\\social-preview.png  1200x630');
    } finally {
      site.destroy();
    }
  }],

  ['site/images/app-window.png', async (win) => {
    clearProject();
    await setLayout(win, 1040, 640);
    await reset(win);
    await save(win, path.join(SITE_IMAGES, 'app-window.png'));
  }],
  ['site/images/app-accounts.png', async (win) => {
    clearProject();
    await setLayout(win, 1040, 640);
    await reset(win);
    const r = await rectOf(win, '#sidebar');
    await save(win, path.join(SITE_IMAGES, 'app-accounts.png'), r);
  }],
  ['site/images/app-handoff.png', async (win) => {
    seedProject({ interrupted: true });
    store.setActiveAccount(ids.school, 'gpt');
    await setLayout(win, 1240, 640);
    await reset(win, { provider: 'gpt', tab: 'projects', stage: 'The real ChatGPT website opens here.' });
    await save(win, path.join(SITE_IMAGES, 'app-handoff.png'), await rectOf(win, '#interrupted-banner'));
    await setLayout(win, 900, 640);
    await click(win, '#btn-collapse-sidebar');
    await save(win, path.join(SITE_IMAGES, 'app-handoff-narrow.png'), await rectOf(win, '#interrupted-banner'));
    await click(win, '#btn-collapse-sidebar');
  }],
  ['site/images/app-saved-work.png', async (win) => {
    seedProject({ interrupted: true });
    await setLayout(win, 1200, 760);
    await reset(win, { tab: 'projects' });
    await click(win, '[data-ctx-card-action="inspect"]');
    await save(win, path.join(SITE_IMAGES, 'app-saved-work.png'), await rectOf(win, '#modal-project-inspector'));
  }],
  ['site/images/app-agent.png', async (win) => {
    clearProject();
    seedAgentFolder();
    await setLayout(win, 1240, 640);
    await reset(win, { tab: 'agent', stage: 'Claude, ChatGPT or Gemini opens here. Chat like you always do.' });
    await save(win, path.join(SITE_IMAGES, 'app-agent.png'));
  }]
];

/* ---------- Run ---------- */

async function main() {
  const only = process.argv.slice(2).filter((a) => !a.startsWith('-') && !a.endsWith('.js') && a !== '.');
  seedAccounts();
  seedChats();

  const win = new BrowserWindow({
    width: DOC_SIZE[0],
    height: DOC_SIZE[1],
    useContentSize: true,
    // A hidden window does not repaint reliably, so the window shows while it works
    show: false,
    skipTaskbar: true,
    backgroundColor: '#111113',
    webPreferences: {
      preload: path.join(__dirname, 'screenshot-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false
    }
  });
  win.webContents.on('console-message', (event, legacyLevel, legacyMessage, legacyLine, legacySourceId) => {
    const isDetails = event && typeof event === 'object' && 'message' in event;
    const level = isDetails ? event.level : legacyLevel;
    const message = isDetails ? event.message : legacyMessage;
    const line = isDetails ? event.lineNumber : legacyLine;
    const sourceId = isDetails ? event.sourceId : legacySourceId;
    const isWarnOrErr = typeof level === 'string' ? (level === 'warning' || level === 'error') : level >= 2;
    if (isWarnOrErr) console.warn(`  [page] ${message} (${path.basename(sourceId || '')}:${line})`);
  });
  await win.loadFile(path.join(ROOT, 'src', 'ui', 'index.html'));
  win.showInactive();
  await win.webContents.insertCSS(STAGE_CSS);
  await wait(600);
  // Warm-up pass: the first render after load can still replace the stage
  await reset(win);
  await wait(400);

  for (const [name, scene] of scenes) {
    if (only.length && !only.some((o) => name.includes(o))) continue;
    if (name.startsWith('docs/')) await setLayout(win, DOC_SIZE[0], DOC_SIZE[1]);
    await scene(win);
  }
}

app.whenReady()
  .then(main)
  .then(() => 0, (err) => { console.error(err); return 1; })
  .then((code) => {
    // Chromium may still hold its cache files open; the OS cleans the temp folder later
    try { fs.rmSync(DATA_DIR, { recursive: true, force: true }); } catch { /* ignore */ }
    app.exit(code);
  });
