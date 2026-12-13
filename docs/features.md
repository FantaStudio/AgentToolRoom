# Agent Toolroom features

Agent Toolroom is a local desktop catalogue for skills, MCP configurations and
custom agents. It helps you find what is configured across your editors and
manage skills from their cards.

## Interface language and project support

- Use **Settings → Interface language** or **Настройки → Язык интерфейса** to
  switch between English and Russian. Toolroom keeps the choice on this device.
  The language of package and source descriptions follows their publisher.
- **Support the project** in Settings opens the GitHub repository or the
  maintainer profile in your browser. The library may show the same invitation
  after three application sessions over at least one day. **Dismiss invitation**
  hides it on this device.

[Bilingual desktop preview and project support](tasks/bilingual-preview-and-support.md)

## Sources and discovery

- Discover tools from known user locations on startup. The catalogue refreshes
  every 30 seconds while the window is open and supports manual refresh.
- Browse sources for Codex, Cursor, VS Code / Copilot, Claude Code, Kilo Code,
  Roo Code, Cline, OpenCode, Gemini CLI, Windsurf, Zed, ZCode and Continue.
- Use **Подключить папку** to include a project's tools. Attached projects
  remain available after the app restarts.
- Use **Источники** to add or disconnect folders and supported configuration
  files by provider. The catalogue lists missing or unreadable sources.

[Discovery, providers and source registration](tasks/catalogue-discovery.md)

## Browse the catalogue

- The window opens at the full width and height of the primary display's
  work area, with native controls for resizing. [Window and gallery layout](tasks/catalogue.md#catalogue-layout)
- Search by name, description or path. Filter by tool type, editor or provider
  and sort by name or file modification date. **Cmd+F** or **Ctrl+F** focuses
  search.
- Open a card to see its scope, provider, source path and file dates when
  available. Click the source path to open the local file. MCP cards show the
  configuration format and the enabled state recorded in the file.
- Use **Гайд** to open **Первые шаги** for project attachment and editor
  selection.
- Find **Источники**, **Автообновления** and **Гайд** in the action row below
  the library title. Source diagnostics and attached folders open from
  controls with chevrons. Click outside a floating panel or press Escape
  to dismiss it. Provider and destination fields share the same option
  list across Sources, skill copying and Marketplace.

- [Gallery, filters, inspector and file links](tasks/catalogue-browsing.md)
- [First-run guide](tasks/first-run-guide.md)
- [Shared selection fields and dismissible panels](tasks/shared-controls.md)

## Find and install public packages

- Open **Маркетплейс** from the top tabs. Search across packages or narrow
  the results by type, category and source. The search row, type tabs and cards
  use the library's controls. The result count shows how many packages are
  loaded, or an exact total when it matches the active
  search. **Все** shows a selection across the connected sources. Return to
  **Библиотека** to manage local tools with its active filters intact.
- Find skills in skills.sh, SkillsMP, Anthropic Skills and ClawHub. Use
  **Добавить по ссылке** to open a modal for importing a skill or supported
  agent from public GitHub. It includes package selection, project
  attachment and installation preview. Install published ClawHub skill
  versions from the card into a supported provider. The preview lists
  destinations and resources. The library keeps the original ClawHub link.
  For listings without a hosted version, the inspector links to the source
  page.
- Select **Источник → Каталог Toolroom** to search bundled Anthropic,
  OpenAI and Vercel skills offline. Toolroom refreshes that catalogue in the
  background while it runs. New searches in the marketplace and MCP use the
  latest saved copy. Cards link to their indexed files and use GitHub
  repository stars. Choose **SkillsMP** to search that source directly.
  [Bundled catalogue and refresh](tasks/bundled-skill-catalogue.md)
- Skill cards show the source's published description. Toolroom fills in
  skills.sh and Anthropic descriptions as the cards come into view.
- Click a package card or activate its title with the keyboard to open
  details and available actions. Published details are visible while
  selecting a file in a multi-package repository. Closing returns focus to
  the trigger.
- Compare cards using reported installs, downloads and source-labelled
  stars. **По популярности** sorts the loaded cards within each source.
  The result header says which measure was used and when the result already
  followed that order or supplied too little data to rank.
  The inspector shows exact popularity figures and weekly skills.sh data
  when available. Hover or focus the catalogue name to learn what it is.
- Choose **Источник → ClawHub** to sort the live catalogue by downloads or
  ClawHub stars and set lower bounds under **Пороги**. With text search, the
  order and thresholds apply to the results returned by ClawHub search.
- English public listings in the Russian inspector can be read in Russian
  using MyMemory. Switch off **Перевод на русский** to read the original.
- Install a compatible skill, HTTPS Streamable HTTP MCP server or
  provider-native agent into personal settings or an attached project.
  Select a provider and review the exact file paths before confirming.
  When an existing config or installer journal is replaced, the result
  shows its backup path. Open the library or choose another destination
  after installation.
- Browse MCP entries from the Official MCP Registry and GitHub MCP Registry,
  and agents from Awesome GitHub Copilot and VoltAgent. Plugin sources
  include Codex, Awesome GitHub Copilot, Claude Code, Claude Community,
  Claude Knowledge Work, Cursor and Gemini CLI. Bundled plugins provide
  native installation links or instructions. Cards identify the catalogue
  and publisher. A source failure is visible alongside the available results.
- GitHub skills retain the evidence needed for update checks and auto-update.
  New MCP and agent entries show their recorded installation source in
  the library, with a clickable source and the selected provider.

[Marketplace requirements and acceptance scenarios](tasks/marketplace.md)

## Use Toolroom from an AI assistant

- Open **Настройки → ИИ-агенты**. Copy the connection for Codex, Cursor,
  VS Code or Claude Code. The local client can start the app's MCP subprocess
  after setup. Copy the product guide into a chat with **Скопировать контекст**.
- Ask the connected client to search public packages or show skills with the
  most installs in the latest published weekly bucket on the first skills.sh
  leaderboard page. The result includes its sampling scope and source links.

[Agent integration requirements and acceptance scenarios](tasks/agent-integration.md)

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
- Installation and updates of the official Impeccable skill prepare its
  matching verified engine for first use in the editor. If engine preparation
  fails, the app reports the failure before replacing the skill.
- Turn on **Автообновление** in a skill card to update recorded installations
  and linked copies from the same public GitHub source. Toolroom checks when
  enabled and once a day while running. It backs up replaced folders and
  skips folders whose files differ from the recorded upstream version.
- Open **Автообновления** in the library header to manage all skill
  subscriptions. The button counts enabled sources. Search by skill or
  repository, see the latest result and next check, or turn updates on or off.
  A subscription stays visible when its installations are unavailable.
- Follow the active skill at the bottom of either main tab while Toolroom
  checks its version, downloads verified files and processes local folders.
  The bar briefly shows the outcome and the manager keeps the latest result.
- Use **Скопировать в провайдер** to copy a local skill and its resources to a
  provider's personal folder, an attached project or a compatible additional
  folder. Each copy has its own folder. The app reports name conflicts.
- Use **Удалить скилл** to choose which `SKILL.md` definitions to move to the
  system Trash. For a shared file, the confirmation shows the affected editors.

- [Skill origins and update checks](tasks/skill-provenance.md)
- [Manual updates, copying and removal](tasks/skill-actions.md)
- [Automatic updates and subscription manager](tasks/skill-auto-update.md)

## Start Toolroom at login

- Open **Настройки** and turn on **Запускать при входе в систему** in the
  installed app. Toolroom uses the registration held by the operating system.
  Its scheduled skill checks start when the app opens after sign-in.

[Launch-at-login requirements and acceptance](tasks/launch-at-login.md)

## Update the application

- Open **Настройки → Обновления приложения** in an installed release to check
  for a newer version or change the automatic check preference.
- When a newer version is available, the top bar shows **Обновление**. On macOS,
  **Скачать ZIP** starts the browser download. Replace the app in **Программы**
  after unpacking it. **Страница релиза** opens the notes and checksums.
- On Windows Toolroom verifies the signature before offering to install and
  restart. When a release has no signing files, Toolroom offers a browser
  download instead. Invalid update signatures cause an error.
- Version checks run only in the supported packaged desktop app.

[Application update requirements](tasks/app-updates.md)
