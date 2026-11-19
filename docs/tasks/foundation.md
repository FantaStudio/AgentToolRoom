# Foundation

Status: runnable foundation. The user approved the pinned Electron React
Boilerplate and requested local launch, strict TypeScript, renderer-only FSD and
quality checks. Git remains local. The catalogue UI and discovery are separate
increments.

## Original user requirements

- A local automatically updated catalogue of skills, MCP, agents and related
  tooling, grouped by editors/agents and project scope.
- Discover actual installations/configurations; make providers extensible and
  configurable, including a custom source and a future support-request path.
- Electron and TypeScript preferred because the user understands TypeScript and
  wants a project suitable for a portfolio and later open-source distribution.
- Apply FSD where appropriate, strong modular architecture, Steiger, ESLint,
  Prettier, strict TypeScript without any, useful tests and agent assistance.
- Set up project instructions, important skills/MCP tools and a local workflow.
- Use local Git and gitignore now. The user will connect GitHub later.
- Explicit later correction: investigate whether FSD suits Electron; explain
  Electron's own architecture and do not force an unsuitable frontend pattern.

## Accepted decisions

- Accepted: Agent Toolroom (`agent-toolroom`), desktop application,
  Electron/TypeScript, local-only Git.
- Modular application based on pinned Electron React Boilerplate, following
  Electron process boundaries with incremental FSD in the renderer.
- The first window shows the status and version delivered by the typed preload
  bridge. The catalogue layout is a separate design decision.

## Acceptance checklist

Preparation:

- [x] Check project ownership; new personal project is outside X5 registration.
- [x] Research Electron process/security/build guidance and FSD applicability.
- [x] Compare eight public application/template repositories at exact SHA; select
      the most-starred matching React/TypeScript boilerplate in the recorded query
      and verify its primary upstream Test workflow for that SHA.
- [x] Check published tool versions and detect compiler/linter compatibility.
- [x] Write the architecture proposal and portable contributor workflow.
- [x] Add project-owned skills for architecture, FSD, UI, QA, refactoring and tasks.
- [x] Validate all skills and documentation references.
- [x] Save the preparation as a local Git commit with no remote.

Runnable foundation:

- [x] Install/pin the compatible runtime/dependencies and commit the lockfile.
- [x] Implement strict TypeScript, typed ESLint, Prettier, Steiger, process import
      boundaries, normal Git hooks and meaningful quality commands.
- [x] Start a secure Electron shell and prove validated narrow IPC.
- [x] Build and launch a local macOS app package.
- [x] Run relevant tests, React Doctor and independent local Sonar on final scope;
      inspect diagnostics and fix relevant findings.
- [x] Perform independent acceptance, record evidence and a local Git milestone.

The next product increments cover a storage slice with native SQLite and
migrations, real catalogue discovery and adapter coverage. Project-scoped MCP
installation and connection checks are tracked in docs/agent-tooling.md.

## Local verification

Application revision `b583c46f67c9b2079a6b5ceb4ef202425fe46bbc`, macOS arm64.

- The pinned stock template installed, built and passed its three Jest tests and
  Electron startup/IPC smoke test. See [template provenance](../source-template.md).
- The Agent Toolroom lockfile installed with `npm ci --offline` in a clean
  directory using Node.js 24.22.3 and npm 10.8.2.
- `npm run check` ran strict TypeScript, zero-warning ESLint, Prettier, Steiger,
  Dependency Cruiser, duplication analysis and 14 unit tests. Duplication was
  0% within `src` and `tests`. The same command ran in the local pre-commit hook.
- `npm run test:desktop` passed two Playwright tests in real Electron. The smoke
  covered a visible app window with a version over IPC and the narrowed preload
  API. The compact view fit at 400 CSS px without horizontal scrolling.
- `npm start` loaded the loopback dev renderer with a working bridge. The
  `npm run package:dir` build opened from `toolroom://app/` and displayed the
  same app version with a fresh profile. The local ad-hoc signature passed
  `codesign --verify --deep --strict`.
- React Doctor 0.9.23 completed a local full run across 17 files with zero
  findings. Local Sonar used standalone rules on all 18 eligible files from
  base `0d860c676f2b6d1dac6c7556c56c747ea116803e`, with zero findings and matching
  file hashes. Reports are under `.local/` in the verified checkout.
- The final npm audit reported zero high and critical findings. Two moderate
  advisories affect `glob` and `minimatch` in the Jest and electron-builder
  development dependency trees. The local app archive contains compiled bundles
  and its manifest.
- Independent acceptance reproduced development and packaged launches, inspected
  the visible app at 1040 and 400 CSS px, and verified the normal macOS window
  without debugging flags. The app archive's program files matched an independent
  build of the application revision. An isolated IPC probe confirmed that the
  main process rejects extra arguments and requests from another webContents.
  The tester found no deviations in the executed cases.
