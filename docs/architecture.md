# Architecture

The user approved Electron React Boilerplate for the first runnable Agent
Toolroom foundation. See the [source comparison](research/electron-reference-projects-2026-11-18.md)
and [template provenance](source-template.md) for the pinned revision and
upstream checks. The application uses electron-vite and electron-builder. The
catalogue uses the selected gallery and a file inspector for local editor
sources.

## Product boundary

An installable desktop application discovers agent tooling on its owner's
computer, presents it by editor/agent and project, records meaningful changes,
and explains the evidence behind availability and freshness claims. The first
development platform is macOS. Platform-specific paths belong to adapters;
Windows and Linux support must be tested before being advertised.

The catalogue covers local skills, MCP configuration and agent definitions
with source details, search and additional sources. Skill actions include
provider copy, manual update, opt-in automatic update and selected file removal.
Marketplace adapters query public sources and prepare local installations
that the user confirms for a provider and destination. MCP and agent data
describe configuration and files. See the
[feature specifications](features.md) for the supported workflows and limits.

Rules, hooks, change history, provider requests, team synchronization and
notifications are future product increments.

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
  adapters and owns the SQLite connection. Bounded concurrency and a process-level
  deadline control scans. The open window refreshes periodically. A failed adapter does
  not discard successful results from other sources.
- **Contracts:** schemas and transport DTOs used across process boundaries. No
  Electron, filesystem, database or UI imports.
- **Catalogue domain:** identity, comparison and evidence rules. Pure functions
  where no state or lifecycle is needed; explicit dependencies for I/O services.

Communication is renderer -> preload -> main -> inventory process. Each boundary
validates unknown input at runtime. Subscriptions have explicit teardown, scan
generation IDs reject obsolete results, and a bounded event feed prevents an
unbounded queue from a noisy filesystem.

An MCP client can run the packaged executable with `--toolroom-mcp`. That mode
starts a stdio server with the official TypeScript SDK, a temporary Electron
profile and an independent lifecycle. It exposes the generic product guide
and public marketplace queries. The desktop window, desktop single-instance
lock and inventory worker are outside this startup path. The MCP runtime
opens only the public catalogue cache under the corresponding desktop profile,
then uses its own disposable Chromium profile. Marketplace search
uses the same public discovery adapters as the app. The weekly query ranks
publisher-provided charts from the public skills.sh page in a bounded read.
The client owns the process and closes it at the end of the connection.
[Agent integration](tasks/agent-integration.md)

The installed desktop window can start an application-update driver. Both
drivers check the same public GitHub release list. macOS opens the pinned
project's ZIP download in the browser. Windows verifies signed metadata
against its embedded public key before it hands an installer to NSIS. For a
Windows release with no signing files, it opens the official browser download
instead. The renderer receives only the current update state and sends named
commands through preload. Development and MCP processes never start the driver.
[Desktop application updates](tasks/app-updates.md)

The windowed process owns one background catalogue writer. It checks its due
time after startup and persists both the latest successful catalogue and the
next check in the app's user data. A refresh reuses unchanged Git blobs and
atomically saves metadata from verified public files. `npm run catalogue:refresh`
uses the same builder for the shipped seed. MCP reads the local snapshot with
the same source validation and bundled fallback. The renderer receives ordinary
marketplace DTOs. Install preview and skill update tracking use the existing
GitHub resource verification and local confirmation paths.
[Bundled skill catalogue](tasks/bundled-skill-catalogue.md)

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
      marketplace/         # public search, package inspector and install flow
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

## Stack and compatibility decisions

The runnable foundation pins its direct dependencies and commits an npm lockfile.
The tested local runtime is Node.js 24.22.3. The app keeps the upstream
electron-vite 5, Vite 7 and electron-builder 26 pipeline. The template baseline
used Electron 44.4.0. Agent Toolroom uses Electron 45.3.4.

The renderer uses React, shadcn/ui with Radix Nova, Tailwind CSS and
page-scoped CSS Modules. TypeScript 6.0.3 fits the
typescript-eslint 8.73.0 peer range and checks both the shell and tooling.
The renderer and Node projects have separate compiler environments. Zod
validates the request arguments and response for the first IPC operation.
Jest and Playwright cover the data boundary and actual Electron window.

Strict ESLint, Prettier, Steiger and Dependency Cruiser run locally, along with
duplicate-code analysis, React Doctor and independent Sonar. See the
[development workflow](workflow.md) for verification scope.

TanStack Query remains a candidate for catalogue queries once there are multiple
resources and invalidation needs. The inventory utility process uses Electron's bundled Node SQLite for attached
project roots. The catalogue snapshot stays in memory and is rebuilt from
approved files on launch or refresh. Persistent per-entry history and further
storage migrations remain catalog increments.

## Provider registry

`src/inventory/providers.ts` owns the built-in provider rules. Each registration
declares personal, project and additional folders or files by relative path and
format. Extensions also declare their package ID and the approved paths inside
editor storage. Discovery associates a definition with an editor when the rule
or the detected extension supplies that evidence. A CLI can have a provider
with an unspecified host.

To add a provider, register its ID and label in the portable catalogue contract,
declare its paths in the registry and add a synthetic fixture. Reuse the parser
for a matching format or add an explicit metadata projection in
`src/inventory/metadata.ts`. Inspect the real editor or upstream source for path
and field semantics before adding a rule.

Users can point a built-in provider at a nonstandard project or settings folder,
or choose a file whose basename and format are declared by that provider. The
main process owns the picker and the inventory worker validates the selected
path. SQLite stores connected sources beside projects. The renderer receives
projected catalogue metadata, scan findings and registered source paths.

An editor can host several providers. A single local Kilo file may be shared by
Kilo in Cursor and Kilo in VS Code. The catalogue keeps a provider and editor
pair for each exposure and identifies a definition by canonical file, scope and
record key. Distinct files with the same name retain separate identities.

## Data and freshness

Keep separate records for product/installation, source, asset identity, file
instance, observed revision, exposure and observation event. An asset name or a
content hash alone is not a stable cross-editor identity.

Record first/last observed timestamps, file modification time, projected-content
revision, available Git provenance, verification result and upstream-version
check time independently. File creation is reported from filesystem birth time
when available. This timestamp is evidence about the local file. Authorship,
definition creation and last usage require their own evidence. Change history
starts when the collector observes the environment; older history may only be
added from verifiable sources.

Status dimensions are independent: discovered, configured, enabled, available in
an observed session, connectivity verified, partial and inaccessible. Every claim
has source and observation time. Staleness findings explain a concrete reason;
age alone is a review suggestion, not a broken-tool verdict.

The inventory worker reads the `skills` installer lockfiles from their standard
global and attached-project locations. It joins each row to the canonical
installed file in that scope and projects the origin, update time and a typed
GitHub comparison target. Explicit own-skill labels live in SQLite keyed to the
catalogue entry. GitHub update checks run in main on request and for explicitly
enabled automatic updates. They use bounded anonymous queries derived from
the validated catalogue and tracked copy provenance.
The renderer receives a per-revision outcome and check time. Project locks
without a recorded commit still establish installation provenance.

Catalogue file actions take an entry ID and observed file revision. Main
resolves the path from the validated scan and rechecks the canonical file and
filesystem revision before opening it with the system handler or moving a
selected `SKILL.md` to the system trash. File actions return safe outcomes
and skill removal queues a fresh scan. [Electron shell](https://www.electronjs.org/docs/latest/api/shell)
[Node.js filesystem timestamps](https://nodejs.org/api/fs.html#stat-time-values)

The inventory projects a browser address for installations with a validated
HTTPS source. GitHub addresses come from the normalized repository. Other
addresses are validated without credentials, query strings or fragments.
The browser action takes the catalogue entry ID and opens the projected
address from main. [Electron navigation and `openExternal` guidance](https://www.electronjs.org/docs/latest/tutorial/security/#15-do-not-use-shellopenexternal-with-untrusted-content)

Skill copying accepts the observed entry revision and a provider, attached
project or registered directory. Main resolves the corresponding skill root
and creates a new folder exclusively. It checks existing directories and
installer records before writing. The skill definition appears after its
assets. Copies in provider folders have their own filesystem lifecycle.

Applying an update requires a confirmed, revisioned public GitHub install.
Main resolves the ref to a commit, verifies downloaded assets against the Git
tree and stages the replacement on disk. It checks the observed definition
and installer lock before publishing either change. The previous folder
remains available at the reported backup path. A failed lock write restores
the previous folder when the rollback can complete.
[GitHub Git object endpoints](https://docs.github.com/en/rest/git)

Automatic updates group a public GitHub repository, skill path and ref across
personal and attached project installations. Main keeps the preference,
copy provenance and package fingerprints in app user data. An existing
unrecorded copy can join on opt-in when its package matches an installation
exactly. Before replacing a folder, Main compares its files against the Git
objects of that folder's recorded version. It rechecks the discovered path,
package fingerprint and active preference immediately before publishing.
Turning updates off cancels the running download and waits for any active
replacement to finish. The manager lists eligible skills and saved settings,
including subscriptions whose installations are unavailable. Main uses one
timer and the shared file-operation lock. The app profile allows one Toolroom
process to run the scheduler.

## Marketplace

Main reads the public catalogue adapters on demand. Each feed projects
validated listings and owns its own query and cursor format. The marketplace
discovery service gives the renderer a single, filter-scoped continuation
token for the active search. It caches public manifests and repeated queries
in memory, releases superseded browsing snapshots, and tracks
rate-limit backoff by origin. Failed feeds are reported alongside available
results. A separate bounded read queue resolves public descriptions and
inspector statistics for known listing IDs. It projects validated metadata
and keeps that work independent of pagination and installs. English
description translations use an anonymous public endpoint in the main
process and an in-memory cache. The preload accepts a known listing ID,
and only the selected public description is sent for translation. GitHub imports resolve to
a repository path and commit, with Git blob verification before installation.
Provider writers accept a confirmed, expiring preview through a one-use IPC
ticket. The preview binds the selected path and configuration revision.
The existing file-operation lock coordinates installations with skill changes.
The packaged app delegates editor-managed plugin installation to the host.

Skill installs add a standard shared journal entry and a provider-specific
copy when needed. The inventory worker records marketplace installation
evidence in SQLite and projects it for the exact observed file or MCP entry.
MCP provenance compares the public endpoint and server identity. The config
writer retains the original file in an adjacent private directory when
replacing it. An editor may still be saving through that file. The install
result reports its backup path and the writer discards intermediate files.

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

1. Verify the pinned ERB baseline. Adapt its build to a secure shell with
   the TypeScript and architecture checks, typed IPC and local packaging.
2. Implement the metadata model and adapter contract. Prove the native SQLite
   dependency, migrations, a real read-only scan and restart-safe history.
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
