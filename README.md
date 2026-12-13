<p align="center">
  <strong>English</strong> | <a href="./README.ru.md" lang="ru">Русский</a>
</p>

<p align="center">
  <img src="./assets/agent-toolroom.png" width="104" height="104" alt="" />
</p>
<h1 align="center">Agent Toolroom</h1>
<p align="center">
  A local catalogue of the skills, MCP servers, and agents configured across your editors and projects.
</p>
<p align="center">
  <a href="https://github.com/FantaStudio/AgentToolRoom/releases/tag/v0.1.0"><img src="./docs/media/badges/version.svg" alt="Release v0.1.0" /></a>
  <img src="./docs/media/badges/status.svg" alt="Early preview" />
  <img src="./docs/media/badges/platform.svg" alt="macOS on Apple Silicon" />
  <img src="./docs/media/badges/windows.svg" alt="Windows x64" />
  <a href="./LICENSE"><img src="./docs/media/badges/license.svg" alt="MIT license" /></a>
</p>
<p align="center">
  <a href="https://fantastudio.github.io/AgentToolRoom/en/">Website &amp; docs</a>&nbsp;&nbsp;&nbsp;
  <a href="#install">Install</a>&nbsp;&nbsp;&nbsp;
  <a href="./CHANGELOG.md">Changelog</a>&nbsp;&nbsp;&nbsp;
  <a href="./CONTRIBUTING.md">Contribute</a>
</p>

## Why Agent Toolroom?

A skill might live in a project folder, an MCP server in an editor’s settings, and a custom agent in another tool’s configuration. When you switch between editors, finding where you set up one tool can mean opening several settings screens and files.

Agent Toolroom brings information from supported local configurations into a searchable library. Find a tool by name, filter by editor or provider, and open its details to see where it was found.

![Agent Toolroom library showing example skills, MCP configurations, and agents, with filters for editors and providers](./docs/media/library.png)

_The Toolroom library with sample data. The app interface is in Russian._

## What you can do

- **Find what’s configured.** Search by name, description, or path across Codex, Cursor, VS Code / Copilot, Claude Code, and [other supported editors and agents](./docs/features.md#sources-and-discovery). Attach a project folder to include its tools.
- **Find and install packages.** Search public catalogues or import a supported package from GitHub. Review the destination files before confirming an installation. The bundled public skill index can be browsed offline.
- **Manage your skills.** Copy a skill to another provider, check compatible GitHub installations for updates, or opt in to automatic updates. Toolroom backs up replaced skills and skips locally edited copies during automatic updates.
- **Search from an AI assistant.** Open **Настройки → ИИ-агенты** (Settings → AI agents) to connect Toolroom’s [local MCP server](./docs/tasks/agent-integration.md). Ask the assistant to search public packages or look up the latest published weekly skills.sh ranking.

## Install

Download the [v0.1.0 preview](https://github.com/FantaStudio/AgentToolRoom/releases/tag/v0.1.0) for your platform.

- [**macOS 13 or later on Apple Silicon**](https://github.com/FantaStudio/AgentToolRoom/releases/download/v0.1.0/Agent-Toolroom-0.1.0-macos-arm64.zip). Unzip the archive and move **Agent Toolroom.app** to **Applications**.
- [**Windows x64**](https://github.com/FantaStudio/AgentToolRoom/releases/download/v0.1.0/Agent-Toolroom-0.1.0-windows-x64.exe). Run the setup executable to install Toolroom for your account. Windows may show a SmartScreen warning. [Microsoft’s SmartScreen guidance](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation)

Compare the download with the matching entry in [SHA256SUMS.txt](https://github.com/FantaStudio/AgentToolRoom/releases/download/v0.1.0/SHA256SUMS.txt). On macOS, use `shasum -a 256 <download>`. On Windows, run `Get-FileHash <download> -Algorithm SHA256` in PowerShell.

### First launch on macOS

The preview has no Apple Developer ID signature or notarization. Use these steps for the official ZIP once you have verified its checksum.

1. Open **Agent Toolroom** from **Applications**. If macOS says it cannot verify the app, click **Done**.
2. Open **System Settings → Privacy & Security** and scroll to **Security**.
3. Click **Open Anyway** next to the message about Agent Toolroom. If the button is missing, try opening the app again and return to Settings.
4. Confirm with **Open** and enter your Mac login password if prompted.

[Apple’s guidance for opening downloaded apps](https://support.apple.com/en-us/102445)

## App updates

Open **Настройки → Обновления приложения** (Settings → App updates) to check for a new version or manage background checks.

- **macOS.** Toolroom opens the ZIP download in your browser. Unzip it and replace the app in **Applications**.
- **Windows.** If the release has no signing files, Toolroom opens the installer download in your browser. In-app updates use signed release metadata and require a matching public key in the installed app. To move from a build without that key to signed updates, install a build with the key once from GitHub Releases.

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
