# Agent Toolroom

Agent Toolroom is a desktop catalogue for local skills, MCP configurations and
custom agents in Codex, Cursor and VS Code. The shadcn/ui gallery shows purpose,
scope and file modification dates at a glance. Open a card for its source and
configuration evidence.

The catalogue scans known user locations on startup and every 30 seconds while
the window is open. Use **Подключить папку** to include a project's files.
Attached project paths are saved in the app's local SQLite database. VS Code
coverage includes editor-managed profiles and Copilot files. See the
[catalogue task](docs/tasks/catalogue.md) for covered locations and diagnostics.

## Run locally

Use Node.js 24 (the repository pins 24.22.3) and npm 10 or newer.

```sh
npm ci
npm start
```

Electron opens a desktop window. Its development renderer binds to
`127.0.0.1:1212`. For a local unpacked desktop build, run `npm run package:dir`
and open the application under `release/build/`. The tested development platform
is macOS arm64.

## Checks

- `npm run check` runs strict TypeScript, typed ESLint with SonarJS, Prettier, Steiger,
  process dependency checks, duplicate-code analysis and Jest.
- `npm run lint:idioms` shows syntax suggestions for the quality review.
- `npm run check:react` runs the pinned React Doctor locally.
- `npm run test:desktop` verifies the built renderer in actual Electron with
  Playwright and isolated user data.
- `git config --local core.hooksPath .githooks` enables the local pre-commit hook.

See the [development workflow](docs/workflow.md) for local Sonar and acceptance
evidence. The [foundation task](docs/tasks/foundation.md) records the initial Electron shell.

## Project documentation

- [Architecture](docs/architecture.md)
- [Code quality and reviewer](docs/quality-review.md)
- [Upstream source and local adaptation](docs/source-template.md)
- [Electron reference-project comparison](docs/research/electron-reference-projects-2026-11-18.md)
- [Agent tooling](docs/agent-tooling.md)
- [Agent entry point](AGENTS.md)

Git is local. A remote, the Agent Toolroom licence, release signing and
distribution are future decisions. Keep machine-specific configurations,
credentials and personal inventories out of tracked source.
