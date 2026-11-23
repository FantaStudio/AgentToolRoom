# Agent Toolroom

Agent Toolroom is a desktop catalogue for local skills, MCP configurations and
custom agents across editors including Codex, Cursor and VS Code. The feature
catalogue links each capability to its requirements, decisions and acceptance
scenarios. [Product features](docs/features.md)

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

## Connect an AI assistant

In the app, open **Настройки → ИИ-агенты** and copy the setup for your
local client. A client with manual stdio configuration can also launch the
installed app's executable with `--toolroom-mcp` as its argument. The client
starts it on demand.

Try asking the connected assistant «Покажи пять скиллов с наибольшим числом
установок за последнюю опубликованную неделю по данным Agent Toolroom».
Use **Скопировать контекст** to share the product guide in a chat.
[MCP setup and weekly ranking scope](docs/tasks/agent-integration.md)

## Refresh the bundled skill catalogue

The marketplace source **Каталог Toolroom** starts with the supplied snapshot.
The installed app checks the public repositories in the background every day
while it runs, and saves successful refreshes to its app profile. Skill-only
MCP search uses the same saved data. To refresh the seed for future builds,
maintainers run `npm run catalogue:refresh` and review
`catalogue/catalogue.json`. Both paths use `catalogue/skill-sources.json`
and reuse metadata for unchanged Git blobs.
[Bundled catalogue specification](docs/tasks/bundled-skill-catalogue.md)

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
