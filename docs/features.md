# Agent Toolroom features

Agent Toolroom is a local desktop catalogue for skills, MCP configurations and
custom agents. It helps you find what is configured across your editors and
manage skills from their cards.

## Sources and discovery

- Discover tools from known user locations on startup. The catalogue refreshes
  every 30 seconds while the window is open and supports manual refresh.
- Browse sources for Codex, Cursor, VS Code / Copilot, Claude Code, Kilo Code,
  Roo Code, Cline, OpenCode, Gemini CLI, Windsurf, Zed, ZCode and Continue.
- Use **Подключить папку** to include a project's tools. Attached projects
  remain available after the app restarts.
- Use **Источники** to add or disconnect folders and supported configuration
  files by provider. The catalogue lists missing or unreadable sources.

[Discovery and provider specification](tasks/catalogue.md#local-sources)

## Browse the catalogue

- Search by name, description or path. Filter by tool type, editor or provider
  and sort by name or file modification date.
- Open a card to see its scope, provider, source path and file dates when
  available. Click the source path to open the local file. MCP cards show the
  configuration format and the enabled state recorded in the file.
- Use **Первые шаги** for help attaching a project or choosing an editor.

Specifications for the [catalogue and gallery](tasks/catalogue.md#catalogue-layout),
[file actions](tasks/catalogue.md#source-file-actions) and
[first-run guide](tasks/catalogue.md#automatic-discovery-and-the-first-run-guide).

## Manage skills

- Filter skills by recorded installation, your own marks or unknown origin.
  Mark a skill with unknown origin as yours from its card. For a recorded
  installation, the card shows the installer evidence and links to the
  external source when available.
- Use **Проверить** to check skills from public GitHub sources with recorded
  revisions. **Обновления** lists the skills with a confirmed update.
- Open an update from **Обновления** and choose **Обновить**. After confirmation,
  the app installs the new version and shows the backup path for the previous
  skill folder.
- Turn on **Автообновление** in a skill card to update recorded installations
  and linked copies from the same public GitHub source. Toolroom checks when
  enabled and once a day while running. It backs up replaced folders and
  skips folders whose files differ from the recorded upstream version.
- Open **Автообновления** in the library header to manage all skill
  subscriptions. Search by skill or repository, filter to enabled subscriptions,
  and use the switches to turn updates on or off. A subscription stays visible
  when its installations are unavailable.
- Use **Скопировать в провайдер** to copy a local skill and its resources to a
  provider's personal folder, an attached project or a compatible additional
  folder. Each copy has its own folder. The app reports name conflicts.
- Use **Удалить скилл** to choose which `SKILL.md` definitions to move to the
  system Trash. For a shared file, the confirmation shows the affected editors.

Specifications for [skill filters and update checks](tasks/catalogue.md#skill-filters-updates-and-source-links),
[manual updates and copies](tasks/catalogue.md#apply-updates-and-copy-skills) and
[automatic updates](tasks/skill-auto-update.md).
