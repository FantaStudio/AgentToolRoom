# Marketplace for skills, MCP and agents

## Goal and scope

Find publicly distributed tools in Agent Toolroom and install compatible
ones into an explicit provider and location. Keep day-to-day management of
the user's own tools, installed tools, sources and auto-updates in the
library.
Use the library's controls and card presentation so the two tabs feel like
the same application. Support discovery by topic as well as type and name.

## Requirements

- **R1** Provide a clear entry point for **Библиотека** and **Маркетплейс**.
  The library shows local observations and management actions. The
  marketplace uses its own search and filters by **Скиллы**, **MCP** and
  **Агенты**. Keep the library context when the user returns. Give every
  installable result a direct path to its provider and destination selector.
- **R2** Search public Agent Skills from the index used by `skills find`.
  Also accept a direct public GitHub repository or skill-directory URL. A
  repository can contain several skills. Resolve the chosen package to a
  commit and a specific `SKILL.md` path before showing an install preview.
  Describe an unavailable search source and retain the direct URL flow.
- **R3** Browse and search the Official MCP Registry with version and source
  information. Follow its cursor for more matching results. Identify HTTPS
  Streamable HTTP entries with enough configuration to install in the
  selected provider. Show setup details for entries with additional
  authentication, runtime or configuration requirements.
- **R4** Browse published `.agent.md` definitions from GitHub's Awesome
  Copilot collection. Support importing a public GitHub agent definition
  after checking its provider format and destination. A Copilot agent can
  be installed in a supported personal or project Copilot folder. Preserve
  differences in format and tool declarations when showing compatibility.
- **R5** Identify the original registry or repository, package name, version
  or pinned revision and compatible destinations on the install preview.
  Installation follows an explicit confirmation. Show the target files,
  existing conflicts and any shared destinations that will observe changes.
  Confirm each destination individually. Keep a shortcut to choose
  another destination after the current operation.
- **R6** Use a provider-specific writer for each supported combination of
  package and destination. Reuse skill-package validation, target
  resolution and atomic staging. MCP installation adds a named entry to a
  supported config and preserves unrelated entries and comments. Agent
  installation writes the validated provider definition. Name conflicts
  surface before replacement. A failed operation preserves existing data.
- **R7** Record the external source and precise destination of a successful
  install. Rescan and show it in the library. Keep untracked same-name items
  distinct from marketplace installs. A declared remote MCP configuration
  has its own local-install status and still requires setup or runtime
  verification in the editor.
- **R8** Surface known Codex and Copilot plugin sources with their original
  format and compatibility. A plugin may bundle skills, MCP, agents,
  lifecycle code and host-managed authorization. Show a link to the
  appropriate host for native plugin installation when a Toolroom adapter
  cannot safely reproduce the plugin's lifecycle.
- **R9** Use the same search row, primary action, type tabs, filter menu and
  card treatment as the library. Put **Добавить по ссылке** alongside search.
  Keep the top navigation as the visible section label. Search responds to
  typing after a short pause and immediately on Enter. The shared find
  shortcut focuses the search of the active tab.
- **R10** Show a count above the result cards. Use an exact total when the
  source exposes a complete matching set. For limited previews, cursor-based
  pages or partial responses, show the number of unique results loaded. An
  empty success, pending search and failed source have distinct UI states.
  When a plugin source is temporarily unavailable, keep the available results
  with a retry action. Continue paging only across a consistent set of sources.
- **R11** Show and filter by a shared subject category across package types.
  Include **Программирование**, **Работа с данными**, **Инфографика и дизайн**,
  **Тестирование**, **DevOps и автоматизация**, **Документы и тексты**,
  **ИИ и агенты**, **Продуктивность** and **Без категории**. The category must
  work with text search, type tabs and successive pages.
  Pair each localized category name with the same semantic icon and readable
  tone on cards and in the category menu.
- **R12** Discover current packages from the public sources of Claude Code
  (official, community and Knowledge Work plugins), Anthropic Skills,
  Cursor Plugins, Gemini CLI Extensions, the VoltAgent Claude Code agent
  collection, SkillsMP, ClawHub and GitHub MCP Registry. Keep the existing
  skills.sh, Official MCP Registry, Awesome GitHub Copilot and Codex sources.
  Source records retain their published kind, origin and link.
- **R13** Provide a reusable **Источник** filter next to the category filter.
  Its options follow the selected package type. Switching to an incompatible
  type resets the source to **Все источники**. Show the source on each card.
  Text, type, category and source can be combined. Each source can be
  browsed using its supported pagination and search.
- **R14** Show which sources failed to respond or hit a request limit.
  Keep successful results and their continuation. Retrying a continuation
  must preserve the current cards and cursor until all sources in that
  page respond, retaining already fetched parts of that page. Keep retries
  scoped to the active query and filters. Cache repeated public metadata
  reads and respect published backoff and rate-limit reset signals. Continue
  finite listings against the response that produced their first page.
  Keep a snapshot for the current search only and offer a fresh search if
  its continuation is unavailable.
- **R15** Reuse the verified GitHub installer for public skills and supported
  standalone agents. Use provider setup or package pages for host-managed
  Claude, Codex, Copilot, Cursor and Gemini plugins. Retain the HTTPS MCP
  configuration preview rules for both registries.
  Complete the [skill runtime preparation](skill-actions.md#requirements)
  for official Impeccable before reporting a successful installation.
- **R15a** Public native ClawHub skill cards with a downloadable version
  offer **Установить**. Resolve the author-qualified package and its published
  version, including search results that omit the version. Reuse provider and
  destination selection, preview, explicit confirmation and the existing
  portable skill installation workflow. Preview shows the exact local paths
  and resources. Check the archive against the same version's manifest and
  reject invalid, blocked, oversized and conflicting packages. Keep the
  author-qualified ClawHub page available in details and in the library's
  installation evidence. GitHub handoffs without a hosted version are
  handled through the public ClawHub page. Honor the source-only install
  hint in search while resolving unversioned hosted results on selection.
  ClawHub versions use their own
  installation evidence and are outside GitHub update checks.
- **R16** Open **Добавить по ссылке** in a centered modal that contains URL
  input, package choice, destination, preview and install result. Keep the
  catalogue at its current layout and position. Focus the URL input on open.
  Before a confirmed write, **Закрыть**, Escape and the backdrop dismiss the
  modal and restore focus to its trigger. During a write the result remains
  in the modal. Use the existing project folder picker from the destination
  step so a user can attach a project without leaving the import.
- **R17** Show the exact total when a source supplies one for the active
  search. Preserve the loaded count for partial or uncounted result sets.
  Label **Все** with all sources as a
  selection of packages. Show the SkillsMP search total and the GitHub
  MCP Registry total only when their scope matches the visible search.
  Keep the loaded count if a later page changes a source total or the
  completed list of distinct packages cannot account for the reported total.
- **R18** Show published descriptions on skill cards. If skills.sh search
  omits a description, read the canonical listing's structured metadata.
  For Anthropic, read the manifest entry's published `SKILL.md`. Load
  missing descriptions near the viewport, keep results and package actions
  usable, and indicate unavailable descriptions accurately.
- **R19** Show the popularity measures supplied by a source. Label
  installs, downloads, ClawHub stars and GitHub repository stars clearly.
  Preserve zero and omit missing or invalid measures. Reuse the filter
  control for sorting already loaded cards by popularity within each
  source. Keep the original order available and preserve selection,
  filters and pagination when sorting. Keep source positions in the mixed
  gallery. When popularity is selected, report the metric, whether the
  source order already matches, or that the sample has too few measures.
- **R19a** When **Источник → ClawHub** is selected, let users choose the
  publisher's default order, **По скачиваниям** or **По звёздам ClawHub**.
  Sort the browse index at the source, highest first, and retain that order
  through pagination. Text search ranks only the results returned by the
  relevance API and identifies that scope in the interface. Add optional
  minimum downloads and minimum stars with an apply and reset action. Apply
  both thresholds to every page, including loaded results of text search,
  before displaying cards. A missing metric fails its configured minimum;
  zero is a valid reported value. Preserve the order and selected criteria
  when paging and bind continuations to the complete active criteria.
- **R20** Open the selected package's details from its marketplace card.
  Clicking the title or card surface opens the existing inspector, including
  on narrow windows. The title is a keyboard-operable button. Footer
  actions keep their own hit areas, and closing the inspector returns focus
  to the control that opened it. Activating an already selected card brings
  its inspector back into view. Show the published details while resolving
  the installable package and when a repository requires a file choice.
  Keep keyboard focus if the source link is focused when resolution ends.
  Report the outcome of the latest link action. Installation still requires
  confirmation.
- **R21** Show the selected catalogue listing's category and popularity in
  its inspector, including when an installation file is selected. Use exact
  installs, downloads and clearly labelled skill or repository stars when
  available. Show weekly skills.sh install activity when published and
  omit unavailable data. Explain unfamiliar catalogues with the kit's
  hover and keyboard tooltip on their names. These names link to the
  matching public catalogue.
- **R22** On the Russian interface, automatically translate English public
  catalogue descriptions in the inspector. Keep the original visible while
  waiting, after translation failure and when the user switches off the
  translation. Keep the original description and translations distinct and
  keep late results scoped to the opened listing. When the catalogue has no
  description, show and translate the selected verified package's published
  description when available. Queue requests during normal rapid selection
  within a bounded limit. Use an anonymous free service for English-to-Russian
  translation. Older searches must never replace the text of a newer listing
  with the same identifier. Keep descriptions whose language is uncertain
  in their original form, including localized descriptions with borrowed terms.
  Keep text with Cyrillic in its original form. Determine the language of
  mixed technical prose using its surrounding words when it contains common
  English catalogue terms.
- **R23** Bundle the Toolroom skill index and show it as a source filter.
  The main mix uses the bundled index for its Anthropic coverage, and the
  live Anthropic and SkillsMP feeds remain explicit source choices. See the
  [bundled skill catalogue](bundled-skill-catalogue.md) for its refresh,
  offline search, exact install revision and acceptance scenarios.

## Decisions and reasons

- Build a federated catalogue with source adapters. The public sources cover
  different package types, and each has its own search, identity and
  availability rules. Direct public GitHub import expands coverage for
  packages outside the indexes. Read and validate from a source before
  treating an item as installable.
- Use the search endpoint used by the published Skills CLI as a best-effort
  adapter. The documented skills.sh v1 API requires a Vercel project OIDC
  token, so the anonymous desktop flow needs its direct GitHub fallback.
  [Skills CLI search implementation](https://github.com/vercel-labs/skills/blob/main/src/find.ts)
  and [Vercel API announcement](https://vercel.com/changelog/the-skills-sh-api-is-now-available).
- Start MCP installs with documented HTTPS Streamable HTTP configurations
  for Codex, Cursor and Copilot. Use Codex `mcp_servers` TOML, Cursor
  `mcpServers` JSON and native Copilot `mcpServers` configuration. Show
  package runtime and authentication requirements distinctly before
  supporting additional writers.
  [MCP Registry API](https://github.com/modelcontextprotocol/registry/blob/main/docs/reference/api/official-registry-api.md),
  [Codex examples](https://developers.openai.com/learn/docs-mcp),
  [Cursor MCP](https://docs.cursor.com/context/model-context-protocol)
  and [Copilot configuration](https://code.visualstudio.com/docs/agents/reference/mcp-configuration).
- Use the Awesome Copilot definitions as the initial agent collection.
  Copilot's native locations are `~/.copilot/agents` and
  `.github/agents`. Other destinations require a matching format adapter.
  [Public agent collection](https://github.com/github/awesome-copilot/tree/main/agents)
  and [agent file reference](https://code.visualstudio.com/docs/agents/reference/custom-agent-file-reference).
- Separate the source adapter, package resolution and install destination
  writer. Main owns network and filesystem operations through narrow
  validated preload methods. The renderer receives projected metadata and
  requests an install with an opaque resolved identity. Keep external
  files and instructions inert inside Toolroom. Host execution and
  authorization stay with the selected provider.
- Store a skills-compatible journal for an installed skill in its personal
  or project scope. Use the canonical shared skill folder, with a copy in
  the selected provider's native folder when applicable. Preview every
  affected path before applying. This keeps provenance and the existing
  update controls available to newly installed skills.
- Write a confirmed MCP endpoint as a provider configuration entry. Use
  targeted JSONC edits where the format supports comments, and preserve
  original TOML content when adding a Codex table. The first release
  configures public endpoints that can be represented without additional
  headers or template variables.
- For project Copilot installs, use the VS Code Copilot harness's wrapped
  `.mcp.json` format. If the project uses an existing CLI-only bare map or
  only `.github/mcp.json`, stop the preview with an explanation. This
  avoids rewriting its schema or creating a higher priority file that
  could shadow existing definitions. Compare a recorded MCP installation
  by its server key, file and projected HTTP URL. Editing unrelated
  settings or disabling the server preserves its recorded source.
  [Copilot CLI project configuration](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-mcp-servers#adding-per-repository-mcp-servers).
- When replacing an existing config or installer journal, retain its original
  file in an adjacent directory accessible to the current user. Show the
  backup in the confirmation summary and report its exact path after writing.
  This keeps a recovery path when an editor still has the original file open.
  If the previous file changes before publication, restore it when the
  original path is free. If the writer detects an overlapping save after
  publishing, report both paths in the partial result.
- Validate the resulting installer journal size and the selected target
  before publishing a skill. Reuse the compact journal format when
  indentation would push a valid journal past the metadata limit.
- Preview the definition and journal paths. List the verified package
  resources by relative path, applying the same list to every new skill
  folder included in the preview.
- Record the native copy's source alongside a new shared skill when the
  provider needs its own folder. Bind the record to the observed file at
  that destination. The shared journal remains the version authority for
  update checks. Resolve GitHub branch names that contain slashes within
  a bounded lookup.
- Show the agent definition format, declared tools and Copilot target
  when present. When the user returns from attaching a project in the
  library, update the available destinations without discarding the
  package selection.
- Run link import in the installed Radix modal primitive. The user requested
  a modal over the marketplace grid. Card details continue to use the
  inspector. Reuse package and install views for both entry points and
  reuse the existing project attachment API within the modal.
- Treat repository marketplaces as explicit manifests, with source links
  and native actions. Codex's public universal directory and Git-backed
  plugin catalogues are separate distribution surfaces. Use Awesome Copilot's
  public marketplace manifest and VS Code's deep link for editor-owned
  installation and consent.
  [Codex plugin packaging](https://developers.openai.com/plugins/build/plugins),
  [OpenAI public plugin manifest](https://github.com/openai/plugins/blob/main/.agents/plugins/marketplace.json),
  [Awesome Copilot plugin manifest](https://github.com/github/awesome-copilot/blob/marketplace/.github/plugin/marketplace.json)
  and [VS Code plugin installation](https://code.visualstudio.com/docs/agent-customization/agent-plugins#install-a-specific-plugin).
- Use the browse-by-subject pattern in [SkillsMP](https://skillsmp.com/categories)
  and [MCP.so](https://mcp.so/categories), and the search-first discovery in
  [skills.sh](https://skills.sh/). Toolroom
  assigns one category using the package name and public metadata. Unclear
  items stay uncategorized. With no search text, the skills adapter uses a
  discovery query for the chosen subject when available. A broader result is
  available through regular keyword search or the source link.
- Apply the category before paginating finite manifests. For the Official MCP
  Registry, apply it to each fetched page and keep the continuation when a
  page contains no matching entries. Its cursor covers the source search and
  its metadata count covers one page. The **Все** tab is a selection from all
  sources. Those scopes and skills search use the count of loaded matches.
  [Official MCP Registry API](https://github.com/modelcontextprotocol/registry/blob/main/docs/reference/api/official-registry-api.md)
- Use the documented API or published manifest for each source. Claude Code
  plugins use the published [Anthropic marketplaces](https://code.claude.com/docs/en/plugins/anthropic-marketplaces)
  and [Knowledge Work manifest](https://github.com/anthropics/knowledge-work-plugins).
  Anthropic's [public skill directories](https://github.com/anthropics/skills)
  become individual skill listings when the manifest identifies their paths.
  Cursor reads the [public plugin manifest](https://github.com/cursor/plugins/blob/main/.cursor-plugin/marketplace.json).
  Gemini CLI reads the [extension gallery feed](https://geminicli.com/extensions.json).
  The [VoltAgent collection](https://github.com/VoltAgent/awesome-claude-code-subagents)
  contains standalone Markdown agents for Claude Code.
- [SkillsMP](https://skillsmp.com/developers) uses anonymous keyword search.
  A supported GitHub skill location resolves through the existing verified
  installer. [ClawHub](https://github.com/openclaw/clawhub/blob/main/docs/http-api.md)
  uses public version metadata and the owner-qualified exact-version
  download. Read the ZIP in main without extracting it to disk. Only named
  regular portable files matching the manifest by path, size and SHA-256
  enter the existing writer. Ignore the registry-generated `_meta.json`
  envelope after checking its identity. When the publisher owns that file
  or directory in the manifest, verify and install it as a regular resource.
  Use the existing file-count and
  byte limits, drop executable modes and retain the previewed bytes for the
  short-lived confirmation. ClawHub decides download availability. Toolroom
  can display the source page when the registry supplies no hosted version.
  The [GitHub MCP Registry](https://github.com/mcp)
  uses the registry's public versioned API. Catalogue queries only send
  the active search text and public pagination/filter parameters. Package
  code runs in the external host.
- The all-types view is a preview across selected feeds. Type views page
  across the initial successful feeds and can be narrowed to one source.
  A loaded count is used when any contributing set is partial or
  uncounted. Exact counts describe catalogue listings and can include
  the same project as published in different catalogues. Retrying a search
  rechecks unavailable feeds. The separately hosted Claude web directory,
  Glama and PulseMCP are outside the configured feeds for this increment.
- Treat [skills.sh CLI search](https://github.com/vercel-labs/skills/blob/main/src/find.ts)
  installs as telemetry and its count as the size of the search response.
  Read the description from the corresponding
  [canonical listing](https://skills.sh/anthropics/skills/frontend-design)
  when its validated `SoftwareApplication` metadata names that URL.
  For Anthropic Skills, use the manifest's exact path and the
  [Agent Skills frontmatter contract](https://agentskills.io/specification).
  Bound and cache these metadata reads independently of search and
  installation. Search and category membership use the original listing.
- The anonymous SkillsMP total can change with the requested page size.
  Use it only when the source explicitly marks it exact. Continue by its
  `hasNext` value. GitHub MCP supplies a separate total and page count.
  Display the matching
  total for unfiltered categories. The anonymous skills.sh and ClawHub
  feeds have no matching global total to combine with other feeds.
  SkillsMP, Gemini CLI and GitHub MCP supply GitHub repository stars.
  ClawHub supplies its own stars and lifetime downloads or installs.
  [SkillsMP API](https://skillsmp.com/developers),
  [ClawHub HTTP API](https://github.com/openclaw/clawhub/blob/main/docs/http-api.md),
  [Skills popularity](https://www.skills.sh/docs).
- Keep the existing gallery and add a compact metric row and shared sorting
  menu next to the result count. Placing the result sort here keeps the
  source and category controls stable when opening overlays in narrow
  windows. Compare loaded results within a source by installs (skills.sh),
  downloads (ClawHub), or repository stars where available. Retain the
  relative order of source groups and items without a reported value.
- Reuse the library's stretched title button on marketplace cards. This
  gives the whole surface a click target with native keyboard support while
  leaving footer buttons independently reachable. Show public catalogue
  metadata in the inspector while the existing resolver checks the GitHub
  repository. Add the chosen package's verified version and setup details
  after resolution and any required file choice. Keep the public description,
  category and counts attached to the listing they describe.
- Keep popularity tied to the published listing and show the complete
  figures using the existing measure labels. Read the weekly series from
  the labeled chart on the matching [skills.sh listing](https://www.skills.sh/vercel-labs/agent-skills/vercel-react-best-practices)
  through the bounded metadata cache and read repository stars from the
  official public GitHub repository endpoint. Request this extra evidence
  only in the inspector. Distinguish weekly installs from total downloads.
- Use [MyMemory's anonymous API](https://mymemory.translated.net/doc/usagelimits.php)
  for English-to-Russian descriptions. Identify English locally and cache
  translated public descriptions within the app session. The main process
  takes descriptions from already known public listings and verified packages.
  The renderer passes a known ID, and the service receives only the published
  description. Cover short English technical summaries with a conservative
  vocabulary fallback when the local language result is uncertain.
  Retain the current Russian interface and localize the catalogue description
  on demand in the inspector.

## Navigation decision

The user selected top-level **Библиотека** and **Маркетплейс** tabs after
comparing them with a persistent sidebar and a focus view on the same
packages. Both destinations stay visible at the minimum window size and
give the gallery and package list the available width.

## Acceptance scenarios

- **AC-01** covers R1. Start in the library, apply a local provider filter
  and inspect a skill. Switch to the marketplace, search for a public
  package, then return. The original library filter remains. At 400 px,
  both entry points and the selected section are visible and keyboard
  reachable.
- **AC-02** covers R2. Search a public indexed skill, preview its publisher
  and pinned version, then choose a compatible provider. Disable the index
  fixture and repeat using the direct public repository URL. For a
  multi-skill repository, preview and install only the chosen skill.
- **AC-03** covers R3. Search the registry, load another page and open a
  remote server. Preview the server version, endpoint and target config.
  Install to a synthetic Codex, Cursor or Copilot location. Check the
  provider-specific entry, preserved neighboring settings and library
  scan. Offer setup information for an entry requiring additional fields.
- **AC-04** covers R4. Open an Awesome Copilot agent and choose a personal
  or attached-project Copilot destination. Confirm the new agent appears
  in the library. For an incompatible target, show the required format and
  leave the target unchanged.
- **AC-05** covers R5, R6 and R7. Cancel from the install preview, then
  try again with an existing same-name package and an independent free
  destination. Verify cancellation, conflict results, and preserved
  existing bytes. After a successful install and restart, verify the source,
  selected destination and independent same-name package are distinct.
- **AC-05a** covers R6. Preview an install into a Copilot project with a
  CLI-only MCP configuration. Verify the explanation and unchanged
  files. Preview a skill with an oversized installer journal and verify
  that a journal that cannot fit leaves the skill folder absent. During
  and after replacement, simulate an editor saving through an already
  open file. Verify its save remains accessible at the reported path.
- **AC-06** covers R8. Open a Git-backed Codex plugin listing with bundled
  components. Show the original source and relevant host action, preserving
  the difference between a plugin and a standalone skill, server or agent.
- **AC-07** covers R9. Compare both tabs in Electron at 400 px and a larger
  window. Verify search, primary action, type tabs, filters and cards share
  geometry and styles. Check typing, Enter and the find shortcut. Open and
  close import and package details with the keyboard and pointer.
- **AC-08** covers R10. Verify exact totals for finite sources, a loaded count
  before and after fetching a registry page, duplicate IDs, an empty query
  result and partial or unavailable responses. No false zero during loading.
  Interrupt one plugin source before the first page and during continuation,
  then recover it. Retrying loads the relevant full result or the missing page.
- **AC-09** covers R11. Find programming, data and infographic packages in
  representative skill and MCP rows. Combine category, type and text, then
  clear the category. Exercise a category whose first registry page has no
  matches but the next page does. While that page is loading, select another
  category and return. The old page request leaves the new results and paging
  control intact. Verify unknown subjects are discoverable.
- **AC-10** covers R12 and R13. On **Маркетплейс**, browse **Плагины** with
  **Claude Code** selected, check the source label and open a plugin's native
  setup link. Switch to **Агенты** and verify the source resets. Select
  **VoltAgent**, **GitHub MCP Registry**, **Cursor Plugins**, **Gemini CLI**,
  **Anthropic Skills**, **SkillsMP** and **ClawHub** in their matching tabs.
  Verify the original source link and that keyboard selection and dismissal
  work at the minimum width.
- **AC-11** covers R14. Simulate an unavailable source and a rate-limited
  source while another returns results. Verify source-specific feedback,
  existing cards and retry. Page several sources, interrupt one source
  during continuation, then recover it and check both successful pages
  appear once. Change the source during an in-flight page. Verify bounded
  repeated searches and backoff with synthetic public responses.
- **AC-12** covers R15. Preview a SkillsMP GitHub result and an Anthropic skill
  at a pinned revision and a VoltAgent definition for Claude Code. Check
  that host-managed plugin actions open the expected public pages.
  Verify compatible and setup-only results from GitHub MCP Registry.
- **AC-13** covers R16. Open link import at wide and minimum window sizes.
  Verify unchanged gallery bounds, initial URL focus, readable dialog and
  dismissals via Escape, outside click and the close button. Paste a
  multi-skill GitHub repository, choose a skill, attach a project in the
  modal, preview and confirm installation. Verify the result in the modal
  and the outcome in the selected project. Cancel a preview and verify no
  package files were written.
- **AC-14** covers R17. Compare all sources, SkillsMP keyword results,
  GitHub MCP Registry and finite plugin results. Verify preview, loaded
  and exact counts. Simulate SkillsMP's inexact metadata and verify only
  the loaded count. Clear a filter to restore the applicable count. A local
  category, an unavailable source, a changed total on a later page or a final
  page with repeated packages that leaves the count short must prevent a
  misleading total.
- **AC-15** covers R18. Find a skills.sh result that omits its description
  and an Anthropic skill, and verify published text appears without a
  gallery reflow. Simulate a failed or unrelated metadata response and
  verify the fallback, unchanged package action and no stale text after
  switching sources.
- **AC-16** covers R19. Load listings with known positive, zero, invalid
  and missing numbers. Verify the labelled measures, the actual card
  order in the popularity sort, return to the original order, and an
  additional result page. Inspect the controls and metric row at the
  minimum window width with pointer and keyboard.
- **AC-17** covers R20. Click a non-button part of a marketplace card in
  Electron at desktop width and at 400 px. Verify that the inspector is in
  view, shows the selected package and offers its applicable actions. Close
  it, open from the title with the keyboard, and repeat via the footer
  button. Check that closing restores focus to the actual trigger and that
  previewing the package leaves local installations unchanged. Open a public
  listing from a repository with multiple candidate skills and verify the
  listing details and file choice are visible before any package is chosen.
  Delay single-package resolution while the source link has focus. Verify
  focus survives the response. In the narrow window, scroll to the selected
  card while its inspector is open and activate it again to reveal the
  inspector. Delay the first source-link response until a later link action
  has reported a failure, then verify its message remains visible.
- **AC-18** covers R21. Open skills.sh and another measured source. Verify
  the exact counts, category, zero values and star attribution. Check
  the weekly series from a matching listing and the fallback for an
  unavailable or malformed response. Select a file in a repository and
  verify the statistics are still attributed to the selected listing.
  Open the catalogue tooltip by hover and focus and dismiss it with Escape.
- **AC-19** covers R22. Open an English description and observe Russian
  output while keeping the source available. Toggle to the exact original
  and back without a second request. Open a Russian description and simulate
  failed translation, rapid selection changes and a late response. Confirm
  a third English request completes after a slot frees. Verify a published
  agent with a display name different from its listing slug can still show
  and translate its verified description. Return two searches for the same
  listing out of order and verify the translation uses the newer search.
  Confirm local library descriptions and unsupported languages keep their
  text, including localized phrases that contain English technical terms.
- **AC-20** covers R19. Select popularity for loaded cards with out-of-order
  counts, tied counts, missing counts and an already ordered sample. Verify
  actual card order, feedback and the original order after switching back.
  Mix sources that use installs, downloads and stars and confirm each source
  retains its gallery positions. Verify keyboard operation and narrow layout.
- **AC-21** covers R15a. Find a ClawHub entry with a version and a text
  result without a version. Use two authors with the same slug. Open
  **Установить**, choose a provider and preview the exact version's files.
  Cancel and check that no files were written. Reopen, confirm and verify
  exact bytes, the ClawHub source in the library and no second download on
  confirmation. Try an unavailable archive, a wrong-author response, a
  mismatched file hash, unsafe paths and an existing skill. Verify a
  visible failure and intact existing files. Open the public page from
  the inspector, including for a listing with no hosted version.
- **AC-22** covers R19a. Open ClawHub and choose each sort with differentiated
  counts. Verify order across two pages, then apply both minima, try zero
  and missing values, follow a sparse continuation and reset. Switch to
  text search and verify that only the returned results are ranked and that
  the scope is visible. Reject a continuation from different criteria.
  At 400 px and desktop width, verify the controls are reachable, the
  thresholds are readable, Escape and outside click cancel draft changes,
  and the mixed-source sort still works when changing source.

## Verification

Product source revision `6197f9d`, macOS arm64, Node 24.22.3 and Electron
45.3.4.

- **AC-01 passed.** Real Electron verified top-level keyboard navigation,
  retained library search, a reachable inspector at 400 px and refreshed
  project choices on return. Independent retest on `3e8552e` confirmed one
  package title, one source link and the exact newly attached target path.
- **AC-02 passed.** Live Skills CLI lookup and pinned GitHub resolution
  were exercised. The native fallback imported exactly the selected
  package after a simulated index failure. The retest checked relative
  definition paths, visible package resources and distinct accessible
  button names for 67 same-name entries from different publishers.
- **AC-03 passed.** Live Official MCP Registry browsing followed a cursor
  from 20 to 40 results. Native fixture writes covered Codex TOML, Cursor
  JSONC and Copilot project JSON, preserving existing settings. The
  library identified the configured entry separately from runtime access.
- **AC-04 passed.** Awesome Copilot was browsed live. Native fixture
  installs and scans covered personal and project agent files.
  The retest confirmed the declared tools and target in the inspector
  and rejected a malformed tool declaration.
- **AC-05 and AC-05a passed.** Native fixtures covered cancellation,
  conflict, another provider and provenance after restart, including
  the selected Cursor copy. Tests exercised journal size limits,
  Copilot CLI conflicts and competing saves before and during
  publication. Independent retests on `f0915df` verified exact original
  config and journal bytes at the displayed backup paths, including a
  save through an open file handle after publication.
- **AC-06 passed.** Live Codex and Awesome Copilot plugin manifests
  returned entries. A controlled shell captured the appropriate Codex
  documentation link and VS Code installation URI.

Tests that install packages use synthetic homes, projects and app profiles.
Editor-managed installation, actual MCP authentication and platforms other
than macOS arm64 were outside this verification.

### Shared catalogue controls, categories and result counts

The release source is `4b857fa`. The final independent feature retest ran on
`501b24e`. The following source delta concerned macOS login registration.

- **AC-07 passed.** At 400 and 1040 px, Electron verified matching search row
  positions, 37 px search and action heights, shared tab styles and reachable
  controls. The find shortcut, search submit, import, inspector and keyboard
  focus return worked across tab changes.
- **AC-08 passed.** The finite fixture reported 30 of 31 and then 31
  packages. Registry pagination deduplicated entries. The controls
  distinguished loading, empty, partial and unavailable results. Independent
  review exercised two plugin feeds with 80 total entries. Recovery started a
  fresh complete search. Failure during continuation retained the correct
  rows and recovered by retrying the affected page.
- **AC-09 passed.** Category, text and package-type filtering worked with
  stale responses and a first registry page without matching entries. At
  400 px, independent measurements confirmed all nine card icons fit and
  category contrast ranged from 6.54:1 to 7.92:1. A packaged native launch
  loaded a live **Инфографика и дизайн** result from skills.sh.

Evidence includes the desktop test functions and
`.local/catalogue-activity-evidence/`, which holds the independent report,
category geometry and corrective review logs.

### Public sources and link import modal

Product source revision `1850f04`, macOS arm64, Node 24.22.3 and
Electron 45.3.4. The independent feature pass ran on `204f5b8`.

- **AC-10 passed.** The signed local app loaded results from all 14 source
  choices. Live examples included `agent-sdk-dev` from Claude Code,
  `10x-team` from Claude Community, `enterprise-search` from Knowledge
  Work, `teaching` from Cursor and `typescript-pro` from VoltAgent.
  Electron fixtures checked source labels, filtering and reset when the
  selected package type changes.
- **AC-11 passed.** Jest and Electron fixtures covered partial failure,
  continuation, retry, stale response rejection, concurrent GitHub limits,
  and malformed MCP listing isolation. A retry retained the successful
  half of a registry page. A plugin total and its remaining items matched
  the original manifest after the public cache expired and the source
  contents changed. Electron kept the cards visible after a superseded
  cursor and used **Обновить результаты** to start and continue a new search.
- **AC-12 passed.** Electron verified source and native setup links,
  compatible and setup-only MCP previews, and pinned Anthropic, SkillsMP
  and VoltAgent package resolution. Live catalogue requests used public
  endpoints. Installation and external dispatch were exercised with
  isolated homes, projects and a recorded shell action.
- **AC-13 passed.** At 400 and 1040 px, the modal preserved gallery
  geometry, focused the URL field and closed via Escape, backdrop or the
  close button. Invalid URLs stayed in the form with an explanation.
  A multi-package repository was resolved, a project attached inside
  the modal, a preview cancelled, and the chosen skill installed after
  confirmation. The result action selected and focused the library tab.

`npm run check` passed with 43 tests and 0.24% duplication.
The full Electron suite passed 17 tests. React Doctor 0.9.23 returned
zero diagnostics. Standalone Sonar CLI 6.3.0 analyzed all 20 changed source
and test files with zero findings. The signed package was run against the
public catalogues and opened in the ordinary desktop profile after replacing
both local app copies. Evidence is in `.local/marketplace-feeds-evidence/`.

Independent retest on `1850f04` confirmed that an obsolete cursor left
visible cards in place without contacting upstream, that refresh restored
paging across both MCP registries, and that a late result left the current
source unchanged. Code review repeated 24 successive searches and found one
active snapshot. It also verified that a pending page is shared across retry
calls and that previously received results survive a partial failure.

### Published descriptions, total counts and popularity

Product source revision `6686c9e`, macOS arm64, Node 24.22.3 and
Electron 45.3.4. Independent acceptance passed seven scenarios on the
same source build, with synthetic homes and actual Electron IPC.

- **AC-14 passed.** Source fixtures covered the all-source selection, an
  exact SkillsMP total across pages, the inexact SkillsMP fallback,
  GitHub MCP and finite plugin counts, and partial success. A local
  category suppressed the upstream total. Continuation fixtures preserved
  the loaded count after a total changed and after a terminal page was
  short or repeated an earlier package.
- **AC-15 passed.** skills.sh and Anthropic received published text when
  cards approached the viewport. The card, its action and the gallery
  kept identical geometry through the asynchronous update. Unrelated
  descriptions and HTTP errors left a visible fallback and an available
  package action. A late reply after a source switch stayed scoped to the
  original result.
- **AC-16 passed.** The actual card order matched each source's metric,
  including ties and missing data. Changing the sort kept the selection,
  restored the original order and applied to the next page. At 400 px,
  the native menu was reachable by pointer and keyboard, Escape returned
  focus, and all metric labels and stroked icons fit within their bounds.

`CHOKIDAR_USEPOLLING=1 npm run check` passed with 48 unit tests and 0.26%
duplicated lines. React Doctor 0.9.23 completed a full scan with zero
diagnostics. `workflow.py sonar check --repo "$PWD" --base c726cbc --format json`
used standalone Sonar CLI 6.3.0 and matched hashes for all 23 changed
TypeScript, TSX and CSS files, with zero findings. Three changed Markdown
files are outside its supported languages.

The independent code review reproduced the stale aggregate and verified
the correction for changing totals, repeated rows and stable pagination.
At extreme queue saturation, a metadata request can display the unavailable
message until its card remounts. The queue limit keeps browsing responsive.

`npm run package:dir` built the ad hoc signed application. The full native
Playwright suite passed 18 scenarios on the same build assets. On November
23, 2026 the signed app fetched public results with an isolated profile.
Live evidence included the published description of `frontend-design`,
descending install counts across 30 loaded skills.sh cards, the Anthropic
skill file, loaded counts from SkillsMP, ClawHub downloads, 20 of 332
GitHub MCP results and 30 of 2,198 Gemini CLI extensions. Live counts are
snapshots at the time of verification.

Both local app copies contain the verified signed bundle. The standard
build opened and reported an active window in the ordinary desktop profile.
The earlier bundles were preserved. Check and launch evidence is in
`.local/marketplace-popularity-evidence/`. The independent report, replay
instructions and screenshots are in `.local/marketplace-popularity-independent/`.

### Open package details from the gallery card

Product source revision `04a857a`. **AC-17 passed** in the full Electron
suite and seven independent cases. A click on the card body, a keyboard
action on its title and the footer action opened the existing inspector.
At 400 px, repeat activation scrolled back to the inspector. Closing
returned focus to the trigger. A delayed reply retained focus on the
source link, and the preview left the isolated installation directory
untouched.

On the signed local app, a live skills.sh result for
`vercel-react-best-practices` displayed the published description and the
`vercel-labs/agent-skills` source before file selection. The suite rechecked
the separate link import and confirmed one package heading after attaching
a project. Code review reproduced the two focus defects on an earlier
revision. The native regression and independent retest covered both fixes.
A controlled review with out-of-order link replies confirmed that the
latest action owns the visible error message after package resolution.

`CHOKIDAR_USEPOLLING=1 npm run check` passed with 48 unit tests and 0.25%
duplication by line. The full native Playwright run passed 19 scenarios.
React Doctor 0.9.23 completed a full scan with zero diagnostics.
`workflow.py sonar check --repo "$PWD" --base ec4c899 --format json`
used standalone Sonar CLI 6.3.0. It analyzed all six changed source and
test files with matching hashes and zero findings. The two Markdown files
are outside the analyzer's supported languages.

The signed app contained the same 13 build files exercised by independent
acceptance. Both local app copies were updated, and the standard app opened
a visible window in the ordinary profile. Logs and live screenshot are in
`.local/market-card-evidence/`. The independent report and reproduction
details are in `.local/market-card-independent/report-current.md`.

### Inspector popularity, source help and translated descriptions

Product source revision `98f81c0`. **AC-18 and AC-19 passed** in 11
independent scenarios on Electron 45.3.4 with isolated homes and profiles.
The inspector kept verified catalogue metrics when a different file was
selected. Unmatched or invalid weekly data stayed out of the inspector.
The source link exposed one tooltip on hover and keyboard focus at desktop
width and at 400 px. Escape dismissed it. Enter sent the paired catalogue
URL to the external-open fixture. The inspector kept the original text during translation
and service failures. The switch restored the exact original without a
second request. Acceptance also exercised a verified agent's short English
description, localized descriptions with borrowed English terms, three
rapidly opened descriptions and out-of-order replies for the same ID.

On November 23, 2026, the signed app opened the live Vercel result for
`vercel-react-best-practices`. It showed 923,956 installs, 34,771 GitHub
repository stars and the eight published weekly buckets. The last bucket
contained 21,289 installs. The anonymous MyMemory request produced Russian
text, and the original switch and catalogue tooltip both worked. Short or
mixed descriptions can be difficult to classify. The source text is kept
available for every translation.

`CHOKIDAR_USEPOLLING=1 npm run check` passed with 55 unit tests and 0.24%
duplication by line. The native `playwright test` run passed all 20
regression scenarios. The scoped idiom audit and the full React Doctor
0.9.23 scan passed with zero diagnostics. The local `workflow.py sonar check
--repo "$PWD" --base 944ea59 --format json` command used standalone Sonar
CLI 6.3.0. It covered all 23 changed supported source and test files with
matching SHA-256 hashes and zero findings. Markdown and JSON are outside
the analyzer's supported languages in this run. The review reproduced
earlier issues with queueing, verified descriptions, stale replies and
language detection. The final review and regression tests confirmed the
fixes.

The signed archive matched all 13 tested build files. Both local copies
have the same verified archive. The standard build opened an active window
in the ordinary desktop profile. The previous bundles were preserved.
The final independent report is
`.local/market-detail-independent/report-98f81c0.md`. The live screenshots,
local check logs and launch evidence are in `.local/market-detail-evidence/`.

### Popularity ordering and feedback

**AC-20 passed** for product source `eba8ee0`. Native tests and independent
acceptance checked the order at the card level for installs, downloads and
repository stars. They verified ties, zero and missing counts, positions of
mixed sources, pagination, and feedback for an already matching order and
insufficient measurements. The keyboard menu and result header fit 400 px.

The signed app searched for `vercel-react-best-practices` from skills.sh on
November 23, 2026. All 30 loaded cards followed the exact install counts
after popularity was selected. Switching to catalogue order restored the
original list. Screenshots and exact check results are logged in the
[agent integration verification](agent-integration.md#verification).

### ClawHub installation and ranking

Product source `7e9f615`. Tested on macOS arm64 with Electron 45.3.4 and
Node.js 24.22.3.

- **AC-21 passed.** The signed app installed the published `steipete/weather`
  version 1.0.0 into an isolated Codex home on November 24, 2026. The
  installed definition's SHA-256 matched the exact ClawHub version
  manifest, and the library linked to the ClawHub publisher page. The
  native fixture used two publishers with the same slug, resolved a
  search hit that omitted the version, previewed a resource, cancelled
  without writing, and confirmed without a second ZIP request. Unit
  tests rejected a wrong publisher, mismatched contents and nonportable
  paths before any local write. Review retests preserved the bytes of a
  publisher-owned `_meta.json` and a resource under that directory. The
  search fixture showed details for a source-only handoff and kept the
  install action for a hosted listing that omitted its version.
- **AC-22 passed.** The signed app ranked live cards by downloads and stars and
  applied both minima. Anonymous `GET /api/v1/skills` requests with
  `limit=20` and `nonSuspiciousOnly=true` returned HTTP 200 for both pages
  of each order in about 1.0–1.4 seconds per request. All 40 counts in
  each order were descending across the page boundary. Unit and Electron
  fixtures covered score cutoffs, sparse pages, stale continuations, zero
  and missing counts, text search scope, keyboard focus, Escape and
  outside-click dismissal. The controls fit at 400 px and 1040 px.

Independent acceptance on the same product revision passed 12 controlled
Electron scenarios and four live ones. It installed `spclaudehome/skill-vetter`
1.0.0 from the public API and matched both installed files to the manifest.
It verified same-slug publishers, unavailable archives, conflicts, exact
source links, archive metadata owned by a publisher and a source-only
search result. It repeated both live rankings across 40 displayed cards
per order. Acceptance evidence is under `.local/clawhub-proof/independent/`.

`CHOKIDAR_USEPOLLING=1 npm run check` passed 79 unit tests and 0.23% line
duplication. All 26 Electron tests passed after initializing an older
file-open test's asynchronous log before it is first read. React Doctor
scanned 153 files with zero diagnostics. Standalone Sonar CLI 6.3.0
via `workflow.py sonar check --repo "$PWD" --base 2544716 --format json`
covered all 22 supported changed files with matching SHA-256 hashes and
zero findings. Markdown and JSON are outside that invocation's supported
languages. The signed archive matched all 14 production build files.
Both local app copies have the same signed archive. The normal build opened
an active 1728 × 999 window. Live, desktop, analyzer and launch evidence is
under `.local/clawhub-proof/`.
