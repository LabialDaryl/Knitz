# Contributing to AI Account Hub

This guide covers setup, conventions, testing, and submitting a pull request.

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [License](#license)
- [Getting Started](#getting-started)
- [How It Works](#how-it-works)
- [Project Structure](#project-structure)
- [Running Tests](#running-tests)
- [Making Changes](#making-changes)
- [Submitting a Pull Request](#submitting-a-pull-request)
- [Good First Issues](#good-first-issues)

## Code of Conduct

Follow the [Code of Conduct](CODE_OF_CONDUCT.md) in all issues, pull requests, and discussions.

## License

AI Account Hub is licensed under [GPL-3.0-only](LICENSE). By submitting a pull request, you agree that your contribution is licensed under the same license.

## Getting Started

### Prerequisites

- Node.js 18+
- Git 2.x+

### Fork and Clone

```bash
git clone https://github.com/YOUR_USERNAME/ai-account-hub.git
cd ai-account-hub
git remote add upstream https://github.com/hubforge-labs/ai-account-hub.git
```

New to Git or GitHub? Video walkthrough: [How to contribute on GitHub (YouTube)](https://youtu.be/WldXhauP024?si=9u5wErqvnz9ZZRAv).

### Run Locally

```bash
npm install
npm start
```

If `npm start` fails inside an Electron-based IDE terminal (such as VS Code) with `Cannot read properties of undefined (reading 'setPath')`, clear `ELECTRON_RUN_AS_NODE` first:

```powershell
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
npm start
```

On Linux, you can also run `./ai-hub`. For data folders and other options, see [Advanced setup](docs/ADVANCED-SETUP.md).

`npm start` first runs `npm run build:preload`, which bundles `src/preload-ai.js` into `src/generated/` (git-ignored). The AI views load that bundle with the Chromium sandbox on. If you start Electron another way and the bundle is missing, the app warns and runs the AI views without the sandbox. Run `npm run build:preload` after changing `preload-ai.js` or anything it imports.

## How It Works

```mermaid
flowchart LR
  subgraph Shell["Electron Main & Shell UI"]
    UI["Renderer UI (index.html / renderer.js)"]
    Store["AccountStore (state.json)"]
    Ctx["ContextEngine (Projects & Deltas)"]
    Agent["AgentController (src/agent/)"]
    Pool["LRU WebContentsView Pool (Max 8 Views)"]
    Net["webRequest Telemetry & OAuth Hook"]
  end

  subgraph Partitions["Isolated Partitions"]
    P1["persist:acct_1"]
    P2["persist:acct_N"]
  end

  subgraph BrowserAuth["External Browser Auth & Cookie Sync"]
    BR["Chrome / Edge / Brave / Vivaldi / Firefox"]
    DB["Browser SQLite Cookies (-wal / -shm)"]
  end

  UI <-->|"IPC"| Store
  UI <-->|"IPC"| Ctx
  UI <-->|"IPC"| Agent
  Agent <-->|"Direct / Split Tools"| Pool
  Store --> Pool
  Pool --> P1
  Pool --> P2
  Net -->|"2xx / 429"| Store
  P1 & P2 -->|"DOM Usage & Reset Parser"| Store
  P1 & P2 -->|"Artifacts & Tool Calls"| Ctx
  Net -->|"accounts.google.com"| BR
  BR --> DB
  DB -->|"Cookie Sync"| P1 & P2
```

## Project Structure

```text
ai-account-hub/
├── ai-hub                    # Linux launcher script and .desktop installer
├── package.json              # Scripts, dependencies, and electron-builder config
├── icon.png                  # Application icon
├── site/                     # Download site (GitHub Pages)
│   ├── index.html            # Page template, filled in from the latest release
│   ├── build.mjs             # Builds _site/ from the template and the release
│   ├── styles.css
│   └── main.js               # Picks the download for the visitor's system
├── src/
│   ├── main.js               # Electron main window, view pool, IPC, request hooks
│   ├── store.js              # Account list, rolling-window counts, cooldown rotation
│   ├── context-engine.js     # Cross-AI shared context storage: projects, turns, uploads, tool-call recovery
│   ├── handoff/              # Pure helpers behind the handoff to the next AI (no Node or Electron APIs)
│   │   ├── artifacts.js      # Reading code blocks and artifacts out of a reply
│   │   ├── relevance.js      # What a prompt is about: relevance, user rules, referenced files
│   │   └── compiler.js       # Builds the text pasted into the next AI
│   ├── browser-auth.js       # External browser OAuth sign-in lifecycle
│   ├── browsers.js           # Cross-platform browser discovery
│   ├── linux-browsers.js     # Linux native, Snap, and Flatpak browser helpers
│   ├── chromium-cookies.js   # Chromium cookie decryption and sync
│   ├── firefox-importer.js   # Firefox profiles.ini parser and WAL SQLite cookie sync
│   ├── preload-shell.js      # Context-isolated IPC bridge for the shell UI
│   ├── preload-ai.js         # Preload observer inside every AI's view (bundled, sandboxed)
│   ├── stream-parsing.js     # Pure parsing helpers shared by the main process and preload-ai.js
│   ├── ipc-guard.js          # Sender checks for every IPC channel (shell-only vs AI-view channels)
│   ├── web-security.js       # Preload resolution, site permissions, navigation rules for AI views
│   ├── generated/            # Build output of scripts/build-preload.js (git-ignored)
│   ├── providers/
│   │   ├── selectors.js      # Every CSS selector, sign-in rule and "out of messages" wording, per AI
│   │   └── requests.js       # Which network request means "a message was sent", per AI
│   ├── agent/                # Local Project Agent (Beta)
│   │   ├── agent-controller.js  # Config, Direct-Chat & Split-Panel orchestration, image/command hooks
│   │   ├── agent-session.js     # Tool-call loop, refusal retry, history compaction, shell execution
│   │   ├── command-safety.js    # run_command risk flags, credential-free env, audit log
│   │   ├── chat-client.js       # WebView SSE/DOM tool + attachment client, BYOK OpenAI SSE client
│   │   ├── document-tools.js    # Zero-dependency .docx/.xlsx/.pptx/.odt/.pdf extractor & .docx exporter
│   │   ├── multi-ai-router.js   # Clause-aware provider preference parser, failover & code recovery
│   │   ├── plan-engine.js       # Dry-run VirtualFsOverlay simulation, backup journals, one-click Undo
│   │   ├── token-saver.js       # Turn-1 file pre-packing, done-on-apply short-circuit, refusal detector
│   │   ├── tool-schemas.js      # Local tool definitions & live bridge protocol prompt builder
│   │   └── workspace-tools.js   # Path-jailed read/search/inspect workspace utilities
│   └── ui/
│       ├── index.html        # App layout, modals, slim Agent dock, and Split panel
│       ├── styles.css        # UI styles and horizontal panel resizers
│       └── renderer.js       # State rendering, layout switching, and UI handlers
└── test/
    ├── store.test.js         # Account store, ContextEngine, browser auth & UI contract tests
    ├── agent.test.js         # Workspace jail, plan/undo, Multi-AI, Direct-Chat & Token-Saver tests
    ├── security.test.js      # IPC guard, permissions, navigation, preload bundle, command safety
    ├── providers.test.js     # Selector registry, page health tracking, cooldown sources
    ├── new-providers.test.js # DeepSeek, Qwen and Grok wiring, sign-in detection, upgrade of saved data
    ├── handoff-golden.test.js # Exact handoff text for fixed conversations (fixtures in test/fixtures/handoff/)
    ├── workspace-paths.test.js # Random-path fuzzing of the agent's project-folder jail
    └── ipc-wiring.test.js    # Every preload call has a guarded handler of the right kind
```

Key rules:
- Keep IPC and window management in `src/main.js`, state and rotation logic in `src/store.js`, shared context storage in `src/context-engine.js`, and handoff text building in `src/handoff/`.
- Every `document.getElementById('...')` in `src/ui/renderer.js` must match an `id="..."` in `src/ui/index.html`.
- Keep file paths, process checks, and browser lookup cross-platform (Windows, Linux, and macOS).
- Register IPC handlers through the guarded `ipc` object in `registerIpcHandlers()`, never `ipcMain` directly. Name channels `hub:*` or `agent:*` for the shell UI and `ai-view:*` for the AI views; `src/ipc-guard.js` enforces who may call each.
- `preload-ai.js` and everything it imports must not require Node built-ins (`fs`, `path`, ...): it runs in the Chromium sandbox. `test/security.test.js` checks this.

## Running Tests

```bash
# Run unit and UI contract tests
npm test

# Same tests with the coverage floor CI enforces (HTML report in coverage/)
npm run coverage

# Type-check the files that opted in with // @ts-check
npm run typecheck

# Check JavaScript syntax across src/ and its folders
node -e "const fs=require('fs'),cp=require('child_process');for(const dir of['src','src/agent','src/ui','src/providers','src/handoff']){for(const f of fs.readdirSync(dir).filter(x=>x.endsWith('.js'))){cp.execFileSync(process.execPath,['--check',dir+'/'+f],{stdio:'inherit'})}}"

# Check the selectors against the AI sites' public pages (needs internet; opens hidden windows)
npm run canary:selectors

# Check the selectors against the AI sites' public pages (needs internet; opens hidden windows)
npm run canary:selectors

# Build installers (only when changing packaging or icons)
npm run dist:win
npm run dist:linux
npm run dist:mac

# Build the download site into _site/ (reads the latest release from GitHub)
node site/build.mjs
```

The download site is published by `.github/workflows/pages.yml`. It rebuilds after every release, when release notes change, and when `site/` changes on `main`, so version numbers, file sizes and checksums never need editing by hand.

Tests use `node:test` and `node:assert/strict`. CI runs on Ubuntu and Windows.

### When an AI site changes its page

The AI sites redesign their pages from time to time. When that breaks something, the app shows a "Claude changed its page" banner, and the weekly `selector-canary` workflow opens an issue.

1. Open `src/providers/selectors.js` and find the feature that broke (`composer`, `userMessage`, `sendButton`, ...).
2. Add the new selector at the **front** of its list. Keep the old ones until the old layout is gone everywhere.
3. Run `npm test`, `npm run build:preload`, then `npm start` and try the feature on the real site.

Don't put selectors back into `preload-ai.js`; `test/providers.test.js` checks that they live in the registry.

### Writing Tests

- Add tests in `test/store.test.js` (or new `*.test.js` files under `test/`).
- Use `fs.mkdtempSync(path.join(os.tmpdir(), ...))` for temporary filesystem tests and remove temp folders afterward.
- Cover both normal behavior and failure/edge cases.
- **Coverage only goes up.** CI fails below the numbers in `.c8rc.json`. When your tests raise coverage, raise those numbers in the same PR.
- **Handoff changes show up as a diff.** If you change the text sent to the next AI on purpose, run `UPDATE_GOLDEN=1 node --test test/handoff-golden.test.js` and review the changes in `test/fixtures/handoff/` before committing.
- **Types are opt-in per file.** To type-check a file, add `// @ts-check` at its top and list it in `tsconfig.json`; fix what `npm run typecheck` reports with JSDoc, without changing behavior.
- **Path fuzzing can be replayed.** A failure in `workspace-paths.test.js` prints its seed: rerun with `PATH_FUZZ_SEED=<seed>`.

## Making Changes

### Branch Naming

```text
feat/short-description
fix/short-description
docs/short-description
chore/short-description
```

### Commit Messages

Use Conventional Commits in plain English:

```bash
# Good
git commit -m "fix: resolve Firefox profile path on Windows"
git commit -m "feat: add Ctrl+Shift+Tab previous account shortcut"
git commit -m "docs: add troubleshooting guide to README"

# Avoid
git commit -m "fix stuff"
git commit -m "update"
```

### Code Style & Error Handling

- Match surrounding formatting (`'use strict';`, 2-space indent, single quotes).
- Keep functions small and single-purpose; comment non-obvious reasons, not what the code does.
- Handle errors in async functions and IPC handlers; only ignore expected non-fatal errors deliberately.
- Never kill external browser processes that were already running before sign-in started.

## Submitting a Pull Request

1. Push your branch to your fork: `git push origin feat/your-feature`
2. Open a Pull Request against `hubforge-labs/ai-account-hub:main`.
3. Fill in **Type**, **Changes**, and **Checklist** in the PR template, and add `Closes #<issue-number>` if it resolves an issue.
4. Confirm CI passes on Ubuntu and Windows.
5. If you changed something users see, update the docs: `README.md` for the short overview, `docs/HOW-TO-USE.md` for steps and shortcuts, `docs/ADVANCED-SETUP.md` for technical install steps, `site/index.html` for the download site. Keep the first two in simple English.

## Good First Issues

Browse [open issues](https://github.com/hubforge-labs/ai-account-hub/issues) tagged `good first issue`, `documentation`, or `help wanted`. Comment on an issue before starting so work is not duplicated.

For questions, [report a bug](https://github.com/hubforge-labs/ai-account-hub/issues/new?template=bug_report.yml) or [request a feature](https://github.com/hubforge-labs/ai-account-hub/issues/new?template=feature_request.yml).
