# Electron reference-project comparison

Observed: 2026-11-18. Purpose: select a popular, inspectable Electron/React/TypeScript
starting point and test the architecture proposal against established products.

## Method and limits

Queried the public GitHub repository search, sorted by stars:

- `topic:electron language:TypeScript archived:false fork:false`.
- `electron react boilerplate in:name,description language:TypeScript archived:false fork:false`.

The second query returned 615 repositories; Electron React Boilerplate ranked
first. This is a reproducible query-specific result, not proof that every possible
starter on GitHub was found. A topic hit such as Playwright is not itself a
desktop-application template and was not treated as one.

Pinned the default-branch SHA for eight selected repositories and retrieved their
trees plus 59 selected source/configuration/documentation files. Inspected the
relevant process, preload, IPC, testing and contributor-instruction code. This is
a focused source comparison, not a full security audit. External repositories
were not installed or executed. Public upstream workflow results are separate
from future local acceptance of Agent Toolroom.

Star counts are observations from the public API on this date and will change.
Repository push timestamps can include other branches and are not a substitute
for a pinned default-branch revision.

## Starting-template candidates

### Electron React Boilerplate: recommended base

- Repository: [electron-react-boilerplate/electron-react-boilerplate](https://github.com/electron-react-boilerplate/electron-react-boilerplate).
- Stars: 24,252. Declared licence: MIT. Not archived; a GitHub template.
- Revision: `e5b8242d8b21a4290c3a1f18ae3b64167e9de04a`.
- Current source uses React 19, electron-vite 5, Vite 7 and electron-builder 26.
  Native runtime dependencies have their own `release/app/package.json` and
  rebuild/package handling. This is a packaging layout, not an obligation to
  introduce a multi-product workspace.
- Its Test workflow packages, lints, type-checks, runs Jest and checks Electron
  startup/preload IPC on a macOS/Windows/Linux matrix.
- The main Test workflow for this exact SHA returned success:
  [run 35024358057](https://github.com/electron-react-boilerplate/electron-react-boilerplate/actions/runs/35024358057).
  Other scheduled/dynamic workflows are distinct: some Dependabot update runs
  failed, so this report does not describe all repository automation as green.
- Adaptation gaps for this product: the bridge is an example channel API, not an
  application contract with validated payloads; `strict` coexists with `allowJs`;
  lint configuration is not the project's required full type-aware/no-any gate.
  The current template splits TypeScript 7 compilation from TypeScript 6 tools.
  Agent Toolroom initially uses one supported TypeScript 6 toolchain instead.

Evidence: [build configuration](https://github.com/electron-react-boilerplate/electron-react-boilerplate/blob/e5b8242d8b21a4290c3a1f18ae3b64167e9de04a/electron.vite.config.ts),
[package scripts](https://github.com/electron-react-boilerplate/electron-react-boilerplate/blob/e5b8242d8b21a4290c3a1f18ae3b64167e9de04a/package.json),
[preload](https://github.com/electron-react-boilerplate/electron-react-boilerplate/blob/e5b8242d8b21a4290c3a1f18ae3b64167e9de04a/src/main/preload.ts),
[TypeScript config](https://github.com/electron-react-boilerplate/electron-react-boilerplate/blob/e5b8242d8b21a4290c3a1f18ae3b64167e9de04a/tsconfig.json),
[ESLint config](https://github.com/electron-react-boilerplate/electron-react-boilerplate/blob/e5b8242d8b21a4290c3a1f18ae3b64167e9de04a/eslint.config.js),
[Test workflow](https://github.com/electron-react-boilerplate/electron-react-boilerplate/blob/e5b8242d8b21a4290c3a1f18ae3b64167e9de04a/.github/workflows/test.yml).

### cawa-93/vite-electron-builder

- [Repository](https://github.com/cawa-93/vite-electron-builder), 2,989 stars, MIT.
- Revision: `43805f5dd352d75cb822a93d2034ef7bfb1140cf`.
- Separate main/preload/renderer packages and modular main-process initialization;
  Playwright tests launch a packaged executable. Good reference for small
  lifecycle modules and package-level testing.
- Its demonstration preload needs Node APIs and explicitly disables sandboxing;
  it also exposes a generic `send` function. Those defaults do not meet this
  project's bridge/privilege requirements. A workspace is not needed for our
  initial single application.

Evidence: [window module](https://github.com/cawa-93/vite-electron-builder/blob/43805f5dd352d75cb822a93d2034ef7bfb1140cf/packages/main/src/modules/WindowManager.ts),
[preload API](https://github.com/cawa-93/vite-electron-builder/blob/43805f5dd352d75cb822a93d2034ef7bfb1140cf/packages/preload/src/index.ts),
[packaged E2E](https://github.com/cawa-93/vite-electron-builder/blob/43805f5dd352d75cb822a93d2034ef7bfb1140cf/tests/e2e.spec.ts).

### electron-vite/electron-vite-react

- [Repository](https://github.com/electron-vite/electron-vite-react), 2,438 stars, MIT.
- Revision: `18d31d5dcfe6637aa1dd6699babcab1849c83f98`.
- Compact React/TypeScript starter with Vite, electron-builder, Vitest and
  Playwright. Distinct project from the `electron-vite` package used by ERB.
- The example exposes generic IPC methods and includes a child-window demo with
  Node integration enabled/context isolation disabled. These are demonstrative
  choices requiring replacement for our product, not defaults to import.
- Its inspected Build run succeeded; that result is not a claim that every
  configured E2E scenario ran.

Evidence: [main process](https://github.com/electron-vite/electron-vite-react/blob/18d31d5dcfe6637aa1dd6699babcab1849c83f98/electron/main/index.ts),
[preload](https://github.com/electron-vite/electron-vite-react/blob/18d31d5dcfe6637aa1dd6699babcab1849c83f98/electron/preload/index.ts),
[Build run](https://github.com/electron-vite/electron-vite-react/actions/runs/26871596310).

## Established-application references

### VS Code

- [microsoft/vscode](https://github.com/microsoft/vscode), 195,608 stars.
- Revision: `1cbf1bb378524fefc7e5c9a52a75cf67ba1d2509`.
- Platform/runtime boundaries are mechanically checked by a layering rule. File
  watching has a dedicated process entry and an IPC service. AGENTS.md is a short
  router to detailed contributor instructions.
- Adopt the principles of checked import boundaries, asynchronous filesystem
  operations, cancellation and owned lifecycles. The editor's service platform,
  custom lint implementation and own cancellation framework are not prerequisites
  for our small application.

Evidence: [layer checker](https://github.com/microsoft/vscode/blob/1cbf1bb378524fefc7e5c9a52a75cf67ba1d2509/.eslint-plugin-local/code-layering.ts),
[watcher process](https://github.com/microsoft/vscode/blob/1cbf1bb378524fefc7e5c9a52a75cf67ba1d2509/src/vs/platform/files/node/watcher/watcherMain.ts),
[agent entry point](https://github.com/microsoft/vscode/blob/1cbf1bb378524fefc7e5c9a52a75cf67ba1d2509/AGENTS.md).

### GitHub Desktop

- [desktop/desktop](https://github.com/desktop/desktop), 22,120 stars.
- Revision: `9dab986e40a2e1a23045648ad1c11a93a1808804`.
- Typed IPC contracts, a trusted-sender registry and contract tests provide
  concrete references for our process API. Its documented smoke suite exercises
  packaged applications and important user paths, with isolated fixtures.
- AGENTS.md routes to contributor guidance and a task-specific PR preparation
  skill. This supports a small entry point plus scoped skills and real evidence,
  rather than loading a large universal instruction bundle for every task.

Evidence: [IPC contracts](https://github.com/desktop/desktop/blob/9dab986e40a2e1a23045648ad1c11a93a1808804/app/src/lib/ipc-shared.ts),
[sender registry](https://github.com/desktop/desktop/blob/9dab986e40a2e1a23045648ad1c11a93a1808804/app/src/main-process/trusted-ipc-sender.ts),
[IPC tests](https://github.com/desktop/desktop/blob/9dab986e40a2e1a23045648ad1c11a93a1808804/app/test/unit/ipc-contract-test.ts),
[packaged smoke tests](https://github.com/desktop/desktop/blob/9dab986e40a2e1a23045648ad1c11a93a1808804/docs/technical/e2e-smoke-tests.md),
[agent entry point](https://github.com/desktop/desktop/blob/9dab986e40a2e1a23045648ad1c11a93a1808804/AGENTS.md).

### AFFiNE

- [toeverything/AFFiNE](https://github.com/toeverything/AFFiNE), 74,661 stars.
- Revision: `dc2b2212441602452f3cf0ea50a4eaedaf03bcc2`.
- A separately managed Electron utility helper, message channels and tests for
  disk-session lifecycle support the proposed background inventory process.
- Its desktop build uses Forge; this confirms that Forge is a valid ecosystem
  choice, not that it must be combined with ERB's electron-builder.
- The monorepo, native implementation and dynamic RPC surface answer this
  product's much wider requirements. Our implementation keeps a smaller explicit
  API, with the user's no-any requirement.

Evidence: [helper process](https://github.com/toeverything/AFFiNE/blob/dc2b2212441602452f3cf0ea50a4eaedaf03bcc2/packages/frontend/apps/electron/src/main/helper-process.ts),
[desktop package](https://github.com/toeverything/AFFiNE/blob/dc2b2212441602452f3cf0ea50a4eaedaf03bcc2/packages/frontend/apps/electron/package.json),
[disk helper tests](https://github.com/toeverything/AFFiNE/blob/dc2b2212441602452f3cf0ea50a4eaedaf03bcc2/packages/frontend/apps/electron/test/helper/disk-sync-handlers.spec.ts).

### Joplin

- [laurent22/joplin](https://github.com/laurent22/joplin), 57,233 stars.
- Revision: `575cb74a9b1a8ac8d7f7359ca0db21966c701f3b`.
- The documented separation between UI, services/models and local SQLite backs
  keeping catalogue rules and storage independent from the React interface.
  The plugin documentation illustrates platform-specific runners behind an API.
- Its Electron integration tests use separate test profiles. CLAUDE.md contains
  concrete local conventions and test guidance.
- This is evidence for local SQLite/domain boundaries, not proof that our chosen
  better-sqlite3/Drizzle pairing is already validated. A driver file existing in
  another project does not establish that it is its active default driver.

Evidence: [architecture](https://github.com/laurent22/joplin/blob/575cb74a9b1a8ac8d7f7359ca0db21966c701f3b/readme/dev/spec/architecture.md),
[plugin boundary](https://github.com/laurent22/joplin/blob/575cb74a9b1a8ac8d7f7359ca0db21966c701f3b/readme/dev/spec/plugins.md),
[Electron tests](https://github.com/laurent22/joplin/blob/575cb74a9b1a8ac8d7f7359ca0db21966c701f3b/packages/app-desktop/integration-tests/README.md),
[agent instructions](https://github.com/laurent22/joplin/blob/575cb74a9b1a8ac8d7f7359ca0db21966c701f3b/CLAUDE.md).

### LosslessCut

- [mifi/lossless-cut](https://github.com/mifi/lossless-cut), 46,167 stars.
- Revision: `4c7ab1cb0c9acaefabb48e997bc909562dc3624d`.
- A focused desktop utility with main/preload/renderer/common boundaries,
  electron-vite/electron-builder and a broad `check` command. Useful for the scale
  of an independent utility and for maintaining contributor/release guidance.
- Its inspected preload still documents a transition from @electron/remote to
  contextBridge. That compatibility choice is not an appropriate new-project
  requirement. No application code is copied from this reference.

Evidence: [build configuration](https://github.com/mifi/lossless-cut/blob/4c7ab1cb0c9acaefabb48e997bc909562dc3624d/electron.vite.config.ts),
[quality scripts](https://github.com/mifi/lossless-cut/blob/4c7ab1cb0c9acaefabb48e997bc909562dc3624d/package.json),
[preload](https://github.com/mifi/lossless-cut/blob/4c7ab1cb0c9acaefabb48e997bc909562dc3624d/src/preload/index.ts),
[agent instructions](https://github.com/mifi/lossless-cut/blob/4c7ab1cb0c9acaefabb48e997bc909562dc3624d/AGENTS.md).

## Decision for architecture v0.2

Use ERB at the pinned revision as the proposed starting template. Preserve its
licence/attribution and record the original revision when importing code. Verify
the unmodified baseline locally before controlled adaptation.

Retain the previously proposed main/preload/renderer/inventory/contract boundaries,
local SQLite, declarative adapters and evidence model. The source comparison
supports these choices. FSD stays an incremental renderer choice; none of these
application process architectures makes it an Electron-wide convention.

Replace the v0.1 Forge/Vite-8 build proposal with ERB's electron-vite/Vite-7 and
electron-builder pipeline. Keep one unit runner (Jest from the baseline), and add
actual packaged Electron Playwright acceptance. Preserve supported TypeScript 6
with full typed linting, runtime-validated IPC and the stricter project gates.

First acceptance must prove: clean installation, development launch, production
build, actual preload/IPC contract, native SQLite rebuild/package launch, negative
IPC/metadata tests and final whole-scope quality analysis. Upstream stars and a
successful upstream Test run do not establish these results for modified code.
