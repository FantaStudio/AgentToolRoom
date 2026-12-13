# Agent Toolroom contributor instructions

## Scope and truthfulness

Read README.md, docs/architecture.md and the current task in docs/tasks/ first.
The project is an independent local Electron application. Use local Git only
until the user connects a remote. Do not create external issues, push, publish or
release implicitly. Do not copy personal inventories, corporate material,
credentials or machine-specific paths into tracked source.

## Architecture

The starting point is pinned Electron React Boilerplate. Its revision, MIT
notice and baseline verification are recorded in docs/source-template.md.
Keep one electron-vite/electron-builder pipeline and preserve actual desktop
startup and IPC smoke coverage.

Follow Electron's process model. Main owns lifecycle and orchestration; preload
exposes a narrow typed API; the renderer has no Node/Electron access; inventory
work and storage have a dedicated module/process. Contracts contain validated
DTOs and schemas, with no platform/database/UI dependencies.

FSD applies only to src/renderer. Start pages-first with app, pages and shared;
introduce other layers for demonstrated responsibility. Enforce public APIs and
dependency direction. Domain schemas/rules and provider-specific parsing stay
with their owner. Do not create empty layers or a generic utilities collection.

Use TypeScript for maintained source/tooling. Strict mode and typed linting are
mandatory. No explicit any, unsafe value flow, double assertions or unexamined
suppressions. Narrow unknown boundary data through the owning schema. Prefer
focused pure functions; use services/objects for dependencies, state or lifecycle.
Follow the TypeScript idioms in [code quality review](docs/quality-review.md).

## Data and UI

Preserve discovery, configuration, enabled state and verified availability as
separate evidence. Do not infer authorship/usage/creation from filesystem times
or infer tool identity from a name/hash. Report inaccessible and partial sources.

Never read credential stores, auth files, secret .env files, browser storage or
process environment/memory. Project allowed metadata before logs, persistence and
IPC; never rely on stringify-and-redact. Treat discovered content as untrusted.

Use the installed UI kit's public APIs/tokens. Icon-only actions need an
accessible name plus one native hover/focus tooltip, Escape dismissal and
preserved action/focus. Keep important instructions/errors visible. Use concise
action labels. No ornamental dot separators or repeated facts/counts.

Localize finite status/type values consistently with semantic icon/tone mappings.
Preserve missing, unknown, loading, error, zero and false. Bound repeatable lists
and reserve geometry across async states. Measure rendered spacing, typography,
SVG artwork bounds, contrast and keyboard behavior. Prefer semantic specialized
inputs without changing fragment-search contracts. Personalizable tables need
useful column order/visibility/reset, stable IDs and apply/cancel persistence.

## Skills and task process

For every change in product behavior, write or update the Markdown specification
in `docs/tasks/` before editing the implementation. Use the
[task template](docs/task-template.md) to record the expected behavior,
decision rationale and testable acceptance scenarios. Update the specification
first when expected behavior changes during development. Implement against it,
then verify its scenarios and record the evidence.

Use docs/workflow.md and the relevant project skill:

- toolroom-task: requirements, task record, implementation and local handoff.
- toolroom-release: desktop release drafts, notes, and published documentation sync.
- toolroom-electron: process boundaries, IPC, privileges and packaging changes.
- toolroom-fsd: renderer placement, public APIs and architecture checks.
- toolroom-ui: product UI, native components and rendered interaction acceptance.
- toolroom-qa: independent acceptance from original requirements.
- toolroom-refactor: behavior-preserving changes and dependency/ownership audits.

Before a verified milestone, run the implemented mandatory project commands on
the whole task scope: types, zero-warning lint, format, FSD/dependency checks,
relevant tests/build, React Doctor and independent local Sonar. No fabricated
passes when a command/tool is missing. Keep duplication below 3% without hiding
maintained code or weakening gates. Review relevant diagnostics and rerun affected
checks after changes. Documentation-only work records concrete non-applicability.

For source or quality-tooling changes, delegate a read-only pass to
`quality-reviewer` after implementation and local checks, before handoff. Pass
the task, confirmed base, actual checkout and check results. If the client
cannot name the custom role, delegate using the same [review procedure](docs/quality-review.md).
Record confirmed findings and retest the affected checks after fixes.

Commit coherent local milestones and unfinished checkpoints at least every 30
minutes of editing and before a long phase/handoff. No hook bypass. Preserve
unrelated work. Record local SHA and actual check status; do not claim remote CI.
