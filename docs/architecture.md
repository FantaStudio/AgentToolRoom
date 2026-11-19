# Architecture proposal

Version: 0.2, 2026-11-18.

The confirmed project name is Agent Toolroom. The user selected Electron,
TypeScript, an extensible local catalogue and local-only Git. This document
proposes the implementation design. The product layout will be selected
separately.

Version 0.2 incorporates a [source comparison of eight established Electron
projects and templates](research/electron-reference-projects-2026-11-18.md). It
proposes Electron React Boilerplate at
`e5b8242d8b21a4290c3a1f18ae3b64167e9de04a` as the actual starting template.
The earlier Forge/Vite-8 proposal is superseded by that template's
electron-vite/Vite-7/electron-builder build pipeline. No application source has
been imported yet.

## Product boundary

An installable desktop application discovers agent tooling on its owner's
computer, presents it by editor/agent and project, records meaningful changes,
and explains the evidence behind availability and freshness claims. The first
development platform is macOS. Platform-specific paths belong to adapters;
Windows and Linux support must be tested before being advertised.

The first useful release covers editor and extension discovery, skills, MCP
configuration, agent definitions, rules, hooks, source details, task-oriented
search, change history and a configurable additional source. Provider requests,
team synchronization, notifications and SMS are later product increments.

The app does not automatically execute discovered commands, connect to every MCP,
install skills, modify editor configuration or update other tools. Those actions
would need their own explicit product requirements and tests.

## Architectural choice

Use a modular desktop application with Electron process boundaries, starting from
the pinned MIT-licensed Electron React Boilerplate. FSD is the
methodology for the React renderer only. It is not a server, database or Electron
process architecture.

Considered alternatives:

1. A single renderer with filesystem access is easy to prototype but couples the
   interface to privileges and scanner implementation. It is rejected.
2. A TypeScript workspace monorepo with a separately published adapter SDK adds
   distribution and versioning obligations before there are independent
   consumers. Defer it until those consumers exist.
3. One modular application using ERB's established packaging layout avoids an
   early multi-product workspace. The source manifest and `release/app` native
   runtime manifest have different packaging responsibilities. Check process and
   module boundaries mechanically. Choose this starting point.

## Runtime responsibilities

- **Main process:** application lifecycle, windows, source permissions, verified
  IPC handlers and orchestration. No directory traversal or heavy parsing in an
  IPC handler.
- **Preload:** a narrow, typed application API. No generic `invoke(channel, args)`,
  filesystem API, Electron objects or raw IPC objects exposed to the renderer.
- **Renderer:** React, navigation, catalogue presentation, drafts and interaction
  state. It receives validated metadata and never imports Node/Electron APIs.
- **Inventory utility process:** scans allowed roots, watches changes, runs
  adapters and owns the SQLite connection. Bounded concurrency, cancellation and
  reconciliation after restart/sleep keep work controlled. A failed adapter does
  not discard successful results from other sources.
- **Contracts:** schemas and transport DTOs used across process boundaries. No
  Electron, filesystem, database or UI imports.
- **Catalogue domain:** identity, comparison and evidence rules. Pure functions
  where no state or lifecycle is needed; explicit dependencies for I/O services.

Communication is renderer -> preload -> main -> inventory process. Each boundary
validates unknown input at runtime. Subscriptions have explicit teardown, scan
generation IDs reject obsolete results, and a bounded event feed prevents an
unbounded queue from a noisy filesystem.

## Proposed source structure

```text
src/
  main/                    # lifecycle, windows, IPC, composition root
  preload/                 # public application bridge
  inventory/
    application/           # discover, rescan, reconcile, subscribe
    domain/                # catalogue identity and comparison rules
    adapters/              # editor-specific discovery and parsing
    infrastructure/        # filesystem, watcher, SQLite and migrations
  contracts/               # validated DTOs and boundary schemas
  renderer/
    app/                   # providers, navigation and global styles
    pages/
      inventory/           # page-owned UI/model/API with a public index
      history/
      sources/
    shared/
      api/                 # typed bridge client, no domain rules
      ui/                  # genuinely reusable kit compositions
      lib/                 # focused generic modules with actual consumers
```

Renderer layers begin with `app`, `pages` and `shared`. Features, entities and
widgets are introduced only when a stable responsibility justifies them. Empty
layers, a general `utils` folder and whole-layer barrel exports are not scaffolding
requirements. Data schemas and domain rules remain with their owner.

Steiger checks renderer FSD boundaries. Dependency Cruiser checks process/module
dependencies and cycles. ESLint additionally forbids privileged imports in the
renderer and prevents the preload from becoming an application service.

## Stack proposal and compatibility evidence

Versions below are a proposal informed by npm metadata and the pinned reference
source on 2026-11-18. Start by checking the unmodified ERB lockfile/build locally,
then resolve controlled dependency changes. Installation, peer resolution and a
working package remain necessary before treating the set as verified. Direct
dependencies will use exact versions and committed lockfiles. Record upstream
provenance and preserve its licence when application code is imported.

- Node 24 LTS; the available local runtime is 24.22.3. The system's Node 20 is not
  a suitable project runtime for the selected current toolchain.
- Electron from the checked ERB baseline, followed by a deliberate supported
  security-patch update; Electron 45.3.4 was the published version observed.
- electron-vite 5 with its supported Vite 7 range and electron-builder 26, matching
  ERB's current pipeline. Do not add Forge alongside this packaging system. Keep
  native runtime dependencies external and rebuild/package them under the actual
  Electron ABI as the template supports.
- React/React DOM 19.3.1 and TypeScript 6.0.3. npm currently publishes
  TypeScript 7.0.2, but typescript-eslint 8.73.0 declares `<6.1.0`; do not choose
  an unsupported combination merely to use the latest compiler.
- Mantine core/hooks 9.8.1, Tabler icons 3.52.0, CSS Modules and explicit semantic
  presentation mappings. Use documented kit APIs and tokens after installation.
- Zod 4.6.7 for untrusted configuration and boundary schemas.
- TanStack Query 5.108.0 for asynchronous application queries; React state for
  local UI drafts. No additional global state manager initially.
- SQLite with versioned migrations; better-sqlite3 13.2.0 and Drizzle 0.45.4 are
  the proposed driver/schema layer. Prove native-module rebuild and packaging
  early under the actual Electron ABI.
- ESLint 10.15.0 with typescript-eslint 8.73.0, Prettier 3.10.1, Steiger 0.10.0
  with the FSD plugin 0.8.2, Dependency Cruiser 18.8.0.
- Jest from the ERB baseline plus React Testing Library, with Playwright 1.65.1
  for desktop acceptance. Keep one unit-test runner. Playwright's Electron API is
  experimental; renderer browser tests complement actual Electron
  launch/IPC/package tests. Preserve upstream smoke coverage during adaptation.
- React Doctor pinned at installation after checking its CLI; 0.9.23 was the
  published version observed. Keep analysis local without telemetry or upload.

## Adapter extension model

An adapter declares its ID, schema version, supported product/version/platform,
discovery rules, supported asset kinds, project/profile resolution and watch
roots. Discovery returns evidence and per-source diagnostics, not a bare list.

Built-in adapters use a small TypeScript interface with explicit filesystem and
clock dependencies. Tests supply synthetic trees rather than personal folders.
One conformance suite covers every adapter: missing product, invalid config,
partial permissions, duplicate files, cancellation and atomic replacement.

The first custom-source wizard accepts declarative rules for known safe parsers
(skill frontmatter, supported JSON/TOML structures and agent definition files).
It previews findings and coverage before adding the source. It does not run
downloaded JavaScript or arbitrary shell expressions. Unsupported product
semantics are labelled partial, not silently inferred.

An editor may host multiple agents/extensions. Kilo in Cursor and Kilo in VS Code
are different installations. A shared skill can be linked to several exposures;
identical text is evidence of identical content, not proof of common identity.
Worktrees, symlinks, vendored files, plugin caches and backups remain explicit
source relationships rather than inflated unique-tool counts.

## Data and freshness

Keep separate records for product/installation, source, asset identity, file
instance, observed revision, exposure and observation event. An asset name or a
content hash alone is not a stable cross-editor identity.

Record first/last observed timestamps, file modification time, projected-content
revision, available Git provenance, verification result and upstream-version
check time independently. Authorship, creation time and last usage stay unknown
unless supported by explicit evidence. Filesystem timestamps are not activity
telemetry. Change history starts when the collector observes the environment;
older history may only be added from verifiable sources.

Status dimensions are independent: discovered, configured, enabled, available in
an observed session, connectivity verified, partial and inaccessible. Every claim
has source and observation time. Staleness findings explain a concrete reason;
age alone is a review suggestion, not a broken-tool verdict.

## Data handling and Electron security

- Read approved metadata sources, never credential stores, `.env` files, auth
  files, browser storage, process environment/memory or private keys.
- Configuration adapters select allowed fields before storage, IPC, diagnostics
  or logs. Exclude environment values, headers, command arguments and URL
  credentials/query strings. Do not use broad stringify-and-redact logging.
- Hash and compare the permitted projection, not secret-bearing raw config.
- Discovered skill text and paths are untrusted display data. No active HTML,
  command execution or unrestricted external navigation from their content.
- Enable sandboxing, context isolation and web security. Disable renderer Node
  integration. Validate IPC sender and payload; restrict windows, navigation and
  permissions. Use an owned app protocol and a restrictive production CSP.
- Keep production hardening and the automation test harness distinct. A test
  requirement for Electron's debugging fuse must not weaken release builds.
- Store database, caches and diagnostic output in application user data, outside
  the source checkout. Diagnostic export previews an allowlisted payload.

## Quality gates and useful tests

All maintained application and tooling source is TypeScript. Use strict mode,
`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, unknown catch variables
and exhaustive unions. Ban explicit any and unsafe assignments/calls/returns;
unknown values must be narrowed at I/O boundaries. No suppression or threshold
reduction to make a gate green.

Fast checks: typecheck, zero-warning typed ESLint, formatting, FSD and dependency
boundaries. Full acceptance adds meaningful unit/integration tests, secret and
dependency checks, duplicate-code analysis below 3%, React Doctor, independent
local Sonar, production build and actual Electron E2E.

Test rules, parser boundaries, field projection, identity/diff behavior, scan
reconciliation, cancellation, IPC validation, migrations and watched-file
replacement. Assert that synthetic secret canaries never reach persisted data,
transport, rendered details or diagnostic output. Tests must exercise behavior,
not repeat implementation text or claim a score for an untested integration.

UI acceptance uses real hover, focus and Escape for icon tooltips, useful initial
focus, keyboard actions, bounded lists, explicit missing/false/zero/error states,
stable async geometry, actual icon bounds and measured kit tokens. Compare a
compact list and a table on the same realistic data before choosing the new
catalogue layout. An architecture approval is not a visual-layout selection.

The phrase "100% TypeScript" is taken literally for maintained source. A blanket
100% coverage target was not requested and is not inferred. Initial numeric
coverage gates must follow the real modules and risk, with meaningful assertions.

## Development increments

1. Confirm this proposal; import the pinned ERB baseline with attribution and
   verify its unmodified installation/build/smoke checks. Adapt the secure shell,
   supported TypeScript toolchain and actual gates in small steps. Verify dev
   launch, typed IPC and native SQLite packaging before product work.
2. Implement the metadata model and adapter contract; prove a real read-only scan
   and restart-safe history independently of renderer layout.
3. Show inspectable catalogue layout alternatives using the same records; apply
   the selected UI and validate its interaction/async states.
4. Add other built-in adapters and custom source configuration, conformance tests
   and partial-coverage diagnostics.
5. Verify a local packaged build, document support/limits and only then prepare a
   user-authorized GitHub/open-source release.

## Primary references

- https://www.electronjs.org/docs/latest/tutorial/process-model
- https://www.electronjs.org/docs/latest/tutorial/security
- https://github.com/electron-react-boilerplate/electron-react-boilerplate
- https://github.com/desktop/desktop
- https://github.com/microsoft/vscode
- https://github.com/toeverything/AFFiNE
- https://github.com/laurent22/joplin
- https://feature-sliced.design/docs/get-started/overview
- https://feature-sliced.design/docs/reference/layers
- https://github.com/feature-sliced/steiger
- https://typescript-eslint.io/users/dependency-versions/
- https://playwright.dev/docs/api/class-electron
