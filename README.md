<p align="center">
  <img src="./assets/agent-toolroom.png" width="104" height="104" alt="" />
</p>
<h1 align="center">Agent Toolroom</h1>
<p align="center">
  See which skills, MCP servers, and custom agents are configured across your editors and projects.
</p>
<p align="center">
  <a href="https://github.com/FantaStudio/AgentToolRoom/releases/tag/v0.1.0"><img src="./docs/media/badges/version.svg" alt="Release v0.1.0" /></a>
  <img src="./docs/media/badges/status.svg" alt="Early preview" />
  <img src="./docs/media/badges/platform.svg" alt="macOS on Apple Silicon" />
  <img src="./docs/media/badges/windows.svg" alt="Windows x64" />
  <a href="./LICENSE"><img src="./docs/media/badges/license.svg" alt="MIT license" /></a>
</p>
<p align="center">
  <a href="#install">Install</a>&nbsp;&nbsp;&nbsp;
  <a href="./CHANGELOG.md">Changelog</a>&nbsp;&nbsp;&nbsp;
  <a href="./CONTRIBUTING.md">Contribute</a>&nbsp;&nbsp;&nbsp;
  <a href="./README.ru.md" lang="ru">Русский</a>
</p>

![Agent Toolroom library showing example skills, MCP configurations, and agents, with filters for editors and providers](./docs/media/library.png)

_The Toolroom library with sample data. The app interface is in Russian._

## What you can do

- **Find what’s configured.** Search by name, description, or path across Codex, Cursor, VS Code / Copilot, Claude Code, and [other supported editors and agents](./docs/features.md#sources-and-discovery). Attach a project folder to include its tools.
- **Find and install packages.** Search public catalogues or import a supported package from GitHub. Review the destination files before confirming an installation. The bundled public skill index can be browsed offline.
- **Manage your skills.** Copy a skill to another provider, check compatible GitHub installations for updates, or opt in to automatic updates. Toolroom backs up replaced skills and skips locally edited copies during automatic updates.
- **Search from an AI assistant.** Open **Настройки → ИИ-агенты** (Settings → AI agents) to connect Toolroom’s [local MCP server](./docs/tasks/agent-integration.md). Ask the assistant to search public packages or look up the latest published weekly skills.sh ranking.

## Install

Choose your download from [GitHub Releases](https://github.com/FantaStudio/AgentToolRoom/releases).

- **macOS 13 or later on Apple Silicon.** Unzip the arm64 archive and move **Agent Toolroom.app** to **Applications**. The build has no Apple Developer ID signature or notarization. [Apple’s guidance for opening downloaded apps](https://support.apple.com/en-us/102445)
- **Windows x64.** Run the Windows setup executable. It installs for your account. Windows may show a SmartScreen warning for the first download. [Microsoft’s SmartScreen guidance](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation)

Compare the download with the matching SHA-256 entry in `SHA256SUMS.txt`. On macOS, use `shasum -a 256 <download>`. On Windows, run `Get-FileHash <download> -Algorithm SHA256` in PowerShell.

Open **Настройки → Обновления приложения** (Settings → App updates) to check for a new version or manage background checks. On macOS, download the ZIP in your browser and replace the app in **Applications**. On Windows, Toolroom checks the signature before installing an update in the app. If a release has no signing files, download the installer in your browser.

## Where your data goes

Your local inventory stays on your computer. Toolroom displays selected metadata from supported files and excludes credentials and environment values from the catalogue. It connects to public sources for marketplace search, downloads, and updates. Translation sends the selected public description to MyMemory. The MCP server searches public catalogues and has no access to your local inventory. [Data handling and Electron security](./docs/architecture.md#data-handling-and-electron-security)

## Develop

Use Node.js 24 (the repository pins `24.22.3`) and npm 10 or later.

```sh
npm ci
npm start
```

Run `npm run check` for types, lint, formatting, architecture checks, duplication, and unit tests. Run `npm run test:desktop` for the Electron smoke tests. See [CI runs](https://github.com/FantaStudio/AgentToolRoom/actions/workflows/ci.yml), the [development workflow](./docs/workflow.md), and the [feature guide](./docs/features.md).

Use `npm run catalogue:refresh` to refresh the [bundled skill index](./docs/tasks/bundled-skill-catalogue.md) and review the resulting change to `catalogue/catalogue.json`.

## Contributors

See the [GitHub contributors](https://github.com/FantaStudio/AgentToolRoom/graphs/contributors) for people who have helped build Toolroom. The [contributing guide](./CONTRIBUTING.md) explains how to propose an improvement. Report security issues through the [security policy](./SECURITY.md).

The project’s [third-party notices](./THIRD_PARTY_LICENSES.md) credit the Electron React Boilerplate foundation and describe bundled materials.
