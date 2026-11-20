# Agent tooling decisions

## Project-owned skills installed in this repository

The canonical source is .agents/skills/. These short skills encode the user's
actual principles with project-specific scope and no private corporate paths.

- toolroom-task: requirements, local task lifecycle and evidence.
- toolroom-electron: process capabilities, typed IPC and desktop packaging.
- toolroom-fsd: incremental renderer FSD and module ownership.
- toolroom-ui: native kit controls, semantic presentation and rendered acceptance.
- toolroom-qa: independent test planning and evidence against original requirements.
- toolroom-refactor: behavior-preserving extraction and structural repairs.

AGENTS.md routes all agents to the same source. The Cursor rule points to that
entry point; it does not maintain a divergent copy of the rules.

Mechanical checks run in the application toolchain. Skill descriptions route
the agent to the workflows that apply to the current task.

## Project quality reviewer

`quality-reviewer` reviews code and architecture after implementation and local
checks. The project definitions for [Codex](../.codex/agents/quality-reviewer.toml)
and [Cursor](../.cursor/agents/quality-reviewer.md) use [one review procedure](quality-review.md).
The parent supplies the specific diff, revision, behavior and check results.
Clients without a named-role selector can delegate a separate review with that
procedure. The reviewer returns source locations and verification evidence.

## Established-project instruction patterns

The [reference comparison](research/electron-reference-projects-2026-11-18.md)
inspected VS Code, GitHub Desktop, Joplin and LosslessCut contributor instructions.
Use a small canonical entry point, project-specific routing, actual commands and
scoped task skills. Preserve the project's own authorization and acceptance rules;
reference repositories' maintainer-specific instructions do not apply here.

## External skill review

Discovery used the skills.sh directory and Skills CLI 1.9.0 on 2026-11-18.
Popularity alone is not an installation criterion. Review the actual source,
licence, update provenance and applicability before adding outside instructions.

- feature-sliced/skills is published by the FSD organisation and applies to
  frontend architecture. Its current README promotes an incremental pages-first
  structure. It is a useful reference; redistribution of its files requires an
  explicit licence check. Project-owned toolroom-fsd is already installed instead of
  silently vendoring an unverified package.
- The Electron repository's discoverable skills include Chromium and Node upgrade
  workflows for maintaining Electron itself. They are not application-development
  skills for this project.
- General Electron skills exist in the community. A directory entry and an audit
  badge do not validate advice against current Forge/Electron APIs. toolroom-electron
  takes its concrete invariants from the primary Electron documentation.
- The existing Playwright best-practices skill contains an Electron testing
  section. Use it where available, alongside the official API. The small portable
  toolroom-qa supplies this project's acceptance process without an external skill
  dependency or copies of private instructions.

References:

- https://github.com/feature-sliced/skills
- https://skills.sh/
- https://playwright.dev/docs/api/class-electron
- https://www.electronjs.org/docs/latest/tutorial/security

## MCP selection for the implementation phase

Proposed project-local tools:

1. Microsoft Playwright MCP, exact package version 0.0.86, for renderer browser
   inspection. Install it as a project development dependency and launch the local
   binary. This browser MCP is not the same thing as Playwright's Electron API;
   the latter belongs to actual desktop E2E tests.
2. Context7 for current public library documentation, if its anonymous or native
   authenticated connection is available. Never put credentials in tracked
   configuration or ask an agent to extract them. A denied connection remains a
   recorded limitation, not an invitation to bypass access.

Configure only project scope, with paths/binary resolution verified in the target
client. Do not duplicate an already active global server unnecessarily. A newly
written config does not prove current-chat tool availability; verify the client's
actual connection after reload. No MCP connection has been installed or tested in
this documentation-only preparation stage.

No unofficial Electron-control MCP is selected merely to increase the tool count.
Native Electron E2E and official process APIs cover the initial desktop checks.
Sonar is a separate local analysis gate; an MCP issues lookup does not replace it.
