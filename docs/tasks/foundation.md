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

- [ ] Install/pin the compatible runtime/dependencies and commit the lockfile.
- [ ] Implement strict TypeScript, typed ESLint, Prettier, Steiger, process import
      boundaries, normal Git hooks and meaningful quality commands.
- [ ] Start a secure Electron shell and prove validated narrow IPC.
- [ ] Build and launch a local macOS app package.
- [ ] Run relevant tests, React Doctor and independent local Sonar on final scope;
      inspect diagnostics and fix relevant findings.
- [ ] Perform independent acceptance, record evidence and a local Git milestone.

The next product increments cover a storage slice with native SQLite and
migrations, real catalogue discovery and adapter coverage. Project-scoped MCP
installation and connection checks are tracked in docs/agent-tooling.md.
