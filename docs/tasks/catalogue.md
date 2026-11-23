# Local editor catalogue

The local catalogue and original app icon are implemented. The user selected
the shadcn/ui gallery after comparing the gallery, the working window and the
previous layout. Git remains local.

The current requirements and reproducible acceptance scenarios are linked from
the [feature catalogue](../features.md). The dated decisions and verification
below provide evidence for their original milestones.

## What the catalogue should answer

For each editor, show which skills, MCP servers and custom agents have local
evidence, what each one does, which file it came from and when that file changed.
A project can have its own definitions. Users should see a personal definition
and a project definition under their respective scopes.

## Local sources

- **Codex.** Personal and project `.agents/skills` folders, the existing
  personal `.codex/skills` location, custom agent TOML files under
  `.codex/agents`, and MCP definitions in user and project `.codex/config.toml`.
  [Skills](https://developers.openai.com/codex/skills/)
  [Custom agents](https://developers.openai.com/codex/subagents/)
  [MCP](https://developers.openai.com/codex/mcp/)
- **Cursor.** User and project `.cursor` skill and agent folders, documented
  compatible skill and agent locations, and user and project `.cursor/mcp.json`.
  [Skills](https://cursor.com/docs/skills)
  [Custom agents](https://cursor.com/docs/subagents)
  [MCP](https://prod.cursor.com/help/customization/mcp)
- **VS Code.** Copilot skill and agent folders, Copilot user `mcp-config.json`
  and project `.mcp.json`, and editor-managed `mcp.json` in supported local
  profiles and project `.vscode`. Keep the source format and scope visible for
  each definition. [Skills](https://code.visualstudio.com/docs/agent-customization/agent-skills)
  [Custom agents](https://code.visualstudio.com/docs/agents/reference/custom-agent-file-reference)
  [MCP](https://code.visualstudio.com/docs/agents/reference/mcp-configuration)

The catalogue reads standard local user locations and explicitly attached
projects. Additional folders and recognized settings files can be registered under
an existing provider from Sources. The local SQLite database remembers the paths.

- **Claude Code** reads user and project skills and agent definitions, user MCP
  declarations in `.claude.json` and project `.mcp.json` files. [Claude Code MCP](https://code.claude.com/docs/en/mcp)
- **Kilo Code** reads Kilo configuration, skills and agents. **Roo Code** reads
  skills, modes and MCP settings from the project or the detected editor's
  extension storage. **Cline** reads skills and IDE or CLI MCP settings.
  [Kilo Code settings](https://kilo.ai/docs/getting-started/settings)
  [Roo Code settings](https://github.com/RooCodeInc/Roo-Code-Docs/blob/main/docs/features/mcp/using-mcp-in-roo.mdx)
  [Cline MCP](https://docs.cline.bot/mcp/mcp-overview)
- **OpenCode**, **Gemini CLI** and **ZCode** read their own local skills, agents
  and MCP declarations. ZCode's Markdown subagents are user-scoped.
  [OpenCode config](https://opencode.ai/docs/config/)
  [Gemini CLI config](https://geminicli.com/docs/reference/configuration/)
  [ZCode MCP locations](https://zcode.z.ai/en/docs/mcp-services)
- **Windsurf** reads local Cascade skills and legacy MCP settings. **Zed** reads
  configured MCP servers and external agent declarations. **Continue** reads
  local YAML MCP declarations. [Windsurf Cascade](https://docs.windsurf.com/windsurf/cascade/mcp)
  [Zed MCP](https://zed.dev/docs/ai/mcp)
  [Continue MCP blocks](https://docs.continue.dev/reference/continue-mcp)

The catalogue represents definitions on disk. Runtime availability, remote agent
catalogues, plugin-bundled definitions, custom extension directories and provider
override resolution are outside the scan. Check the exact paths in the registry
as provider versions change.

## Automatic discovery and the first-run guide

- [x] Scan personal sources on launch and show all editors by default. Use the
      built-in provider registry and associate extensions with their detected host
      editors. Show provider and host in the inspector and filter by both.
      Preserve independent copies, local metadata projection and diagnostics.
- [x] Add project-local definitions after the user picks a folder. Keep user
      discovery available with zero attached folders. Reuse the existing refresh
      and project persistence.
- [x] Register a folder or recognized file for an existing provider. Keep the
      source across restarts and remove access from the catalogue on disconnect.
      Maintain the original files.
- [x] Show one inline step at a time on first launch. Highlight project
      attachment and editor selection in turn. Project attachment is optional.
      Keep both actions reachable at the minimum window size and from a keyboard.
- [x] Closing or completing the guide persists locally across restarts. Verify
      against real Electron, including a fresh profile and a cancelled folder pick.

### Provider and guide verification

Application source checked at `3f3a7557463217c67700fccb876ebc0f398e016a`.

- `CHOKIDAR_USEPOLLING=1 npm run check` passed strict TypeScript, ESLint,
  Prettier, Steiger, dependency boundaries and 20 Jest tests. Code duplication
  was 0.19%. Synthetic provider fixtures cover profile-to-editor association,
  canonical path deduplication and omission of secret canaries from IPC data.
- `npm run check:react -- --json` ran React Doctor 0.9.23 across 53 files with
  zero diagnostics. Standalone local Sonar analyzed all 29 eligible files
  against `22d20c1` with zero findings. Both Markdown files were outside the
  analyzer's supported languages.
- `npm run build` and `playwright test` passed five cases in Electron. A
  fresh profile showed one indicated control per guide step. At 400 × 430
  both the second instruction and the focused editor button were fully visible.
  The tests also exercised an ignored folder cancellation, a profile restart,
  provider and editor filters, and adding and disconnecting a settings file.
  The file chooser tests use controlled responses from the native dialog.
- `npm run package:dir` built the macOS arm64 application and
  `codesign --verify --deep --strict` passed. The 13 bundled build assets matched
  the validated build byte for byte. The package loaded both synthetic fixtures
  and the real user's standard local sources. Captures use synthetic fixtures.
- Independent Electron acceptance passed 11 of 12 cases on `e008160`,
  including project and manual source persistence and both first-run dismissal
  paths. The inspector showed the editor but omitted Copilot's name. A targeted
  repeat on `3f3a755` verified the corrected origin after provider and editor
  filtering. Both guide steps also passed the repeat at a native 400 × 430
  window (400 × 402 CSS viewport).

## Skill provenance, updates and the revised guide

- [x] Match the global `skills` v3 lock and project v1/v2 locks only to their
      canonical `.agents/skills/<installed name>/SKILL.md` paths and scopes.
      Independent copies with the same name retain separate evidence. An
      explicit local mark classifies an untracked skill as own and persists
      in Toolroom's database. Definitions and installer locks stay read-only.
- [x] Show installation origin, the recorded update time where supplied, and
      file modification time independently. Support filtering by provenance
      and available updates from the Skills tab.
- [x] Check GitHub on demand. Compare global Git tree SHAs or the folder at a
      project v2 recorded commit to the same folder at its recorded ref or
      repository HEAD. Distinguish changed, unchanged, missing and unavailable
      upstream evidence. Keep older project locks classifiable without claiming
      an update comparison when no recorded commit is available.
- [x] Show the new first-run guide once per profile. The nonmodal guide has two
      independent shortcuts into the native folder picker and editor filter.
      Preserve dismissal, keyboard access and manual reopening from the hero.

The selected guide uses Discord's small set of starting actions and VS Code's
walkthrough steps that trigger real commands. The local study compared a single
action menu with sequential contextual hints on the same Toolroom gallery.
The menu keeps both actions available in any order without changing the gallery
geometry. [Discord Server Guide](https://support.discord.com/hc/en-us/articles/13497665141655-Server-Guide-FAQ)
[VS Code Walkthroughs](https://code.visualstudio.com/api/ux-guidelines/walkthroughs)

Installer provenance is read from `skills` lockfiles. Updates are checked for
public GitHub sources with a recorded version. GitHub's recursive tree endpoint
exposes the skill file path and its enclosing directory's SHA. The check reports
differences in that folder and the time of the comparison. The installer handles
applying updates. [skills lockfile and update reference](https://github.com/vercel-labs/skills/blob/main/README.md#lock-file-content-hash)
[GitHub Git trees](https://docs.github.com/en/rest/git/trees#get-a-tree)

### Skill manager verification

Application candidate `6f71c196b3c9726eb7de877fe0e7a7b9b14c9e19`.

- `CHOKIDAR_USEPOLLING=1 npm run check` passed strict TypeScript, ESLint,
  Prettier, Steiger and dependency boundaries, including 23 Jest tests.
  Duplication was 0.15%.
- React Doctor 0.9.23 analyzed 61 files and reported zero diagnostics.
  The standalone `workflow.py sonar check` against `651c7d5` analyzed all
  31 eligible task files with zero findings. Markdown was outside its scope.
- Six Electron Playwright cases passed. The provider and folder controls use
  real IPC and SQLite with a controlled native dialog response. Skill checks
  use controlled GitHub responses in the automated cases and exercise the same
  application-side updater. The revised guide passed the 400 px window check,
  including an opaque surface, pointer access to search, keyboard access to
  both actions on first launch, and manual replay.
- A signed macOS arm64 package passed `codesign --verify --deep --strict` and
  contained byte-identical build assets. The bundled guide fit the 400 × 402
  viewport with both actions onscreen. Its four action glyphs fit their actual
  SVG viewboxes. In a separate packaged run, the user-selected public skill
  example returned an available update from a live GitHub tree comparison.
- Independent acceptance passed all seven cases from a separate Git archive of
  the application candidate. The initial run on `7fd0a21` found premature guide
  dismissal when the first keyboard focus left the popup. The repeat verified
  the guide starts at its heading, Tab reaches each action, the editor filter
  receives focus after selection, and guide dismissal persists after restart.
  The real app, IPC and database were used with controlled network responses
  and a controlled native picker response. All 14 fixture definitions and locks
  matched their original bytes.

## Source file actions

- [x] A skill, MCP server or agent opens its discovered source from the
      inspector using the operating system's file handler. Display the
      file's recorded creation and modification dates. An MCP card refers to
      the dates of its config file. Show an unavailable date explicitly.
- [x] Skill removal presents the exact paths from the full catalogue,
      including same-named files outside the active editor filter. A shared
      path appears once with its known editors. The user selects each path
      and confirms moving its `SKILL.md` to the system trash.
- [x] Rescan after an attempt and show the result for each selected path. Leave
      supporting files and installer journals in place. Changed or missing
      files report an unavailable result, with other selected files still
      eligible. Treat only previously discovered skill definitions as
      removal candidates.

### Source file action verification

Application candidate `39640d0796ba0731ae43818a418f7f97cd702582`.

- `CHOKIDAR_USEPOLLING=1 npm run check` passed strict TypeScript, ESLint,
  formatting, Steiger, dependency rules and 23 Jest tests. Code duplication
  was 0.14%.
- `npm run check:react -- --json` analyzed 66 files in React Doctor 0.9.23
  with zero diagnostics. `workflow.py sonar check --repo <checkout> --base
b79fa86 --format json` analyzed all 20 eligible diff files in standalone
  mode with zero findings. The analyzed file hashes matched the checkout.
  Markdown and the TypeScript JSON configuration were outside the scan scope.
- Eight Playwright desktop scenarios passed on `831e851`. Both source-action
  scenarios passed again on the application candidate, including the check
  that adding statuses preserves the position and size of the dialog.
- `npm run package:dir` built the signed macOS arm64 app. `codesign --verify
--deep --strict` passed and the 13 build files matched the archive bytes.
  Native opening of a synthetic Markdown definition succeeded on `831e851`.
  The final package showed distinct filesystem dates and refused a file moved
  after selection. Both action icons fit their SVG viewboxes. The deletion
  popup and confirmation button fit a 400 × 402 CSS viewport.
- Independent functional acceptance passed 9 cases from a separate archive
  of `831e851`. Real Electron, IPC, inventory and SQLite were exercised with
  controlled shell responses. Test trash moved synthetic files into an isolated
  directory. Result rows had initially shifted the modal by 18 px. The repeat
  on the application candidate passed all four affected cases. Modal and footer
  bounds stayed stable through selection, pending and results at 400 × 430 and
  1040 × 720. The repeat also verified focus, action glyphs, contrast and partial
  failure with retry.

## Skill filters, updates and source links

- [x] Expose origin filters directly above Skills. Compose them with editor,
      provider and search filters and keep the Skills view on reset.
- [x] Open the Updates view directly from the catalogue. Its first visit checks
      compatible installed skills in one pass. Show confirmed updates in the
      view and on cards in the general catalogue. Distinguish a pending check,
      an incomplete check and a completed check with no updates.
- [x] Use a compact **Проверить** action with a refresh icon for manual checks.
      Keep previous results visible during a repeat check.
- [x] Click the source path itself to open the local file. Open a validated
      HTTPS installation source in the default browser by selecting its link.
      Main resolves the source from the scanned entry ID.

### Skill filter and update verification

Application candidate `a6be58daf727012f9440bb47dbd3a9e5b7b626c9`.

- `CHOKIDAR_USEPOLLING=1 npm run check` passed strict TypeScript, ESLint,
  formatting, Steiger, dependency checks and 24 Jest tests. Code duplication
  was 0.13%.
- `npm run check:react -- --json` analyzed 66 files in React Doctor 0.9.23
  with zero diagnostics. `workflow.py sonar check` in standalone mode against
  `4386c5f` analyzed all 21 eligible files with zero findings. The hashes
  matched the checkout. Markdown was outside the supported file types.
- All eight Electron Playwright scenarios passed on the final build. Assertions
  covered the short check action in the minimum window, update badges after
  leaving Updates, keyboard activation of file links and the resolved external
  address at the shell boundary.
- The signed macOS arm64 package passed `codesign --verify --deep --strict`.
  All 13 bundled build files matched the tested output. Opening Updates in
  the package performed a live GitHub comparison for a synthetic installation
  of the public Impeccable skill. The update also appeared on its Skills card.
  The packaged inspector exposed the local path and canonical repository links.
- Independent acceptance passed 12 cases on `3cf36d8`, covering filter
  composition, first entry into Updates, full and incomplete checks, card
  indicators and both kinds of links. Four reset cases passed on `e540c36`.
  The final narrow-window repeat verified every part of the check button
  was reachable without scrolling at native 400 × 430. The button and grid
  held their positions through a repeat check and incomplete result. The
  independent tests controlled GitHub and shell responses on isolated files.

## Evidence and refresh

- Start a read-only scan when the application opens. Refresh automatically while
  the window is open and offer a manual refresh. Remember attached project roots
  locally. Keep the last usable results visible during a refresh and expose
  per-source errors.
- Project the display name, declared purpose, editor, scope, allowed path,
  observed file metadata and explicitly configured state. Display a missing
  description as such. For MCP, identify the timestamp as the configuration
  file's modification time. Label live availability separately from a local
  configuration entry.
- Use a canonical file and entry key to identify the same definition found
  through compatible locations. Preserve distinct definitions that share a name.
  Check symbolic link targets against the metadata read boundary before opening
  files. Record unscanned and inaccessible sources.
- Run the scanner and local storage outside the renderer. Validate every IPC
  boundary and keep arbitrary file access, executable commands, raw config
  values and credentials out of renderer APIs.

## Catalogue layout

The selected gallery displays the kind, name, declared purpose, editor or
project and file modification date on each card. Opening a card shows the full
path, supported editors, exact modification time and MCP evidence in a sheet.
Editor and type filters, fragment search and date sorting apply to the same
catalogue. Native folder selection, automatic refresh and source diagnostics
remain connected to the Electron bridge.
The gallery spans the available window width and adds columns as the window
grows. Cards retain their column width when filtering leaves few results.
On startup, the standard Electron window fills the primary display's work
area in both dimensions. It aligns with the work-area origin so system menus
and the Dock remain available. Native window controls and resizing remain
available, with a minimum size of 400 × 430 px.

The November 23, 2026 correction removes the previous 720 px startup height
limit. The reported wide, short window occurred because width followed the
display while height had a fixed cap. The Electron work area supplies a single
rectangle for available position and size. [Electron Display](https://www.electronjs.org/docs/latest/api/structures/display)

The gallery uses the official shadcn/ui Radix Nova registry components, an
Agent Toolroom theme and the original index-tray artwork from the selected
prototype. Mantine is removed from the renderer when the gallery replaces the
previous layout.
[shadcn/ui](https://ui.shadcn.com/docs/installation/vite)
[Hugging Face Spaces](https://huggingface.co/spaces)

### Gallery acceptance

- [x] Show purpose, provenance and file date on cards and full evidence in the
      inspector. Keep an absent description and unknown MCP availability visible.
- [x] Keep search, editor and type selection, sorting, live refresh, source
      warnings and native project attachment connected to real metadata.
- [x] Open at display work-area width. Verify growing column count, unchanged
      card width after filtering, and reachability in intermediate and narrow
      windows.
- [x] Verify tooltips, inspector focus, keyboard activation and focus return
      in Electron. Check the packaged application and run independent local
      acceptance.
- [x] **AC-Window** Launch a new app window on a display with a taller work
      area than 720 px. Its outer rectangle matches the primary work area,
      with normal window controls. Resize to 400 × 430 px and verify that
      the library remains usable. Reopen the signed app and check its startup
      size in the ordinary desktop profile. The automated height assertion
      allows two logical pixels for the Dock settling between samples.

### Gallery verification

Application source verified at `f0094bd8f6f800fe257f88a768df5d1efcc2fb19`.

- A clean `npm ci` completed with the Electron postinstall. npm audit recorded
  zero high or critical findings and the two existing moderate advisories in
  the development dependency graph.
- `CHOKIDAR_USEPOLLING=1 npm run check` passed TypeScript, ESLint, Prettier,
  Steiger, dependency boundaries and 18 Jest tests. The duplication check
  reported 0%.
- `npm run check:react -- --json` completed for 49 files with zero diagnostics.
  The standalone local Sonar command
  `python3 /Users/user/Documents/Codex/x5-workflow/scripts/workflow.py sonar check --repo "$PWD" --base af32c2e --format json`
  analyzed 27 eligible files on the full task diff with zero findings.
- `npm run build` followed by `playwright test` passed three Electron cases
  using isolated profiles after the inspector focus fix.
  The checks covered real local files and typed IPC, discovery changes during
  automatic refresh, the narrow window, responsive columns, keyboard controls,
  tooltip dismissal and focus return. The project attachment test supplied a
  controlled selection to the Electron native dialog.
- Independent Electron acceptance covered the gallery at `3004e05`, including
  project persistence, source errors and recovery, automatic refresh, and editor
  menu navigation with the keyboard. Measured widths of 400, 660, 661, 732,
  1040 and 1728 px used one, two, two, two, three and five columns respectively.
  The initial Tab order skipped the inspector close button. A separate retest
  verified the fix at `f0094bd` in both narrow and desktop windows, including
  keyboard dismissal and focus return.
- `npm run package:dir` rebuilt the macOS arm64 app. The signature passed
  `codesign --verify --deep --strict`. All 13 assets in the application archive
  matched the build and the package included the updated third-party notices.
  The app opened at the display's available width. At a test width of 1760 px
  the packaged gallery had five columns and 32 px padding on either side.
  The packaged app was also launched with ordinary local discovery. Evidence
  screenshots use the isolated synthetic sources.

### Window startup verification

The expanded startup assertion reproduced the reported 1728 × 720 px
window on base `a127233`. The native work area measured 1728 × 999 px.
All 23 Electron tests passed with the correction, including narrow library
interactions and the MCP subprocess scenarios. Independent acceptance observed
a one-point Dock adjustment during load. The final test allows two points for
the sampled height difference and passed three focused repeats. The rendered
gallery is recorded under `.local/window-work-area/desktop/` with synthetic
data. The quality review found no actionable issues.

`CHOKIDAR_USEPOLLING=1 npm run check` passed with 61 unit tests and 0.23%
line duplication. Full React Doctor 0.9.23 reported zero diagnostics in 141
files. `workflow.py sonar check --repo "$PWD" --base a127233 --format json`
ran standalone Sonar CLI 6.3.0 on both changed TypeScript files with zero
findings. Markdown is outside the Sonar analyzer's scope.

The packaged macOS arm64 app passed strict code signature verification. All
14 distribution files matched the archive. Compared with the previous
package, only the compiled main entry changed. Independent signed launches
matched the OS work area at 1728 × 999 and 1728 × 1001. At 400 × 430, the
native Electron harness with the same compiled assets verified search,
Settings and focus return. Signed-window dragging remained unverified because
the native probe lacks Accessibility permission.

The normal packaged app opened after replacing the two standard local
copies. Its window measured 1728 × 998 at the work-area origin. The sampled
work area was 1728 × 999. The logs, signed archive and independent report are
under `.local/window-work-area/`.

### Previous layout

Two rendered studies use the same sample records, editor selectors, type filters
and search. The chosen layout keeps the list and a file-based inspector in
view together. It supports looking up a tool by purpose and checking which
editors see the same file. The table alternative uses aligned scope and date
columns for comparison, with details under the table.

The design draws on Little Snitch's selected-record inspector, Raycast's search
for installed tools and Dockhand's alignment of comparable fields.
[Little Snitch 7](https://help.obdev.at/littlesnitch7/monitor-inspector)
[Raycast v2](https://manual.raycast.com/new-in-v2)
[Dockhand](https://dockhand.pro/manual/#containers)

## App mark

The original SVG is the visual source for the toolbar and macOS app icon.
Its asymmetric double index tab refers to finding one definition in multiple
editor views. The visual comparison covered CC Switch, ToolHive, Skills Manager,
Cursor, VS Code, Zed and Raycast. The silhouette was distinct in this sample.
[CC Switch](https://ccswitch.io/en/)
[ToolHive](https://github.com/stacklok/toolhive-studio)
[Skills Manager](https://skillsmanager.dev/)
[Cursor](https://prod.cursor.com/es/brand)
[VS Code](https://code.visualstudio.com/brand)
[Zed](https://zed.dev/brand)
[Raycast](https://www.raycast.com/press)

## Acceptance

- [x] Observe real entries from each applicable local adapter and distinguish
      missing sources, parse failures and partial results.
- [x] Verify purpose, source, scope and date for skills, MCP and custom agents.
- [x] Verify a shared file across editors, same-name distinct files and project
      selection that survives restart.
- [x] Prove automatic refresh with added, changed and removed synthetic files.
- [x] Verify secret canaries stay out of storage, diagnostics and IPC.
- [x] Exercise filtering, search, keyboard selection, error and empty states in
      the approved layout and real Electron shell.
- [x] Run applicable checks and independent QA, then save the local milestone.

## Local verification

Verified application source at `5af7aa1e5292d76d6099a89b85fda0bba9f5a446`.

- `npm ci --offline` installed from the lockfile in a clean temporary checkout.
- `npm audit --audit-level=high --json` found zero high or critical findings.
  Two distinct moderate advisories affected development dependencies through
  `glob` and `minimatch`.
- `CHOKIDAR_USEPOLLING=1 npm run check` passed type, lint, formatting,
  architecture and dependency checks. All 18 Jest tests passed and the
  duplication check reported 0%.
- `npm run check:react -- --json` completed for 33 files with zero diagnostics.
- `python3 /Users/user/Documents/Codex/x5-workflow/scripts/workflow.py sonar check --repo "$PWD" --base d971569 --format json`
  completed in standalone mode for all 27 changed files with supported
  extensions. Their hashes matched the verified source and no issues were
  reported. Markdown, JSON, PNG and SVG were outside this analyzer's extension
  set. The SVG was also rendered and checked in Electron.
- `npm run test:desktop` passed both Electron tests, including live refresh
  after adding, modifying and removing files in an isolated test profile.
- Independent Electron acceptance checked editor discovery, evidence fields,
  deduplication, project persistence, search, focus and the narrow layout.
  The repeat passed the availability, source format, missing source and
  contrast cases. The folder selection test supplied a controlled result from
  the system dialog and exercised Electron IPC and SQLite. Clicks inside the
  macOS dialog remained outside test coverage because the runner lacked system
  automation access.
- `npm run package:dir` built the macOS arm64 app. Its ad hoc signature passed
  `codesign --verify --deep --strict`. The packaged app scanned synthetic
  sources in an isolated profile and was also launched with the ordinary
  local profile. The live scan reported only counts and diagnostic categories
  for each editor. The screenshot uses synthetic sources.

## Apply updates and copy skills

The inspector offers **Обновить** when a recorded GitHub skill has an update.
The action confirms the selected install, verifies a full package from the
resolved commit, preserves the previous folder and updates the existing lock
entry. Public GitHub installs with a folder revision in the personal lock or a
commit in the project lock can apply an update.

**Скопировать в провайдер** takes an existing local skill package. The picker
offers the registered providers and their personal, attached project or
registered folder locations. Existing definitions and reserved installer
entries are reported as conflicts. Copies are separate installs on disk.

Verified application revision `30858c9` against `b882cdd`.

- `CHOKIDAR_USEPOLLING=1 npm run check` passed all project gates, including
  27 Jest tests and 0.17% duplicated lines. The local pre-commit reran the
  checks on the application revision.
- React Doctor 0.9.23 checked 75 files with zero diagnostics.
  `workflow.py sonar check --repo "$PWD" --base b882cdd --format json`
  analyzed all 30 changed files with supported extensions. The reported
  hashes matched the revision and the scanner reported zero issues.
- `npm run test:desktop` passed 10 tests through real Electron, including
  confirmation and cancel, byte-for-byte backup and resources, both copy
  scopes, duplicate detection and bounded geometry at 400px.
- Independent acceptance passed 10 cases on the same revision with real
  Electron IPC, the inventory process and SQLite. Controlled upstream
  fixtures exercised damaged blobs, stale references, protected resources,
  orphan lock entries, a shared alias, a project update and the provider
  destinations. External editors were outside the test transport.
- A separate anonymous download through the application loader verified 69
  files from public Impeccable at `b49177d32788`. This exercised the upstream
  endpoints and Git blob checks with a synthetic installed revision.
- `npm run package:dir` built the macOS arm64 app. The package passed
  `codesign --verify --deep --strict` and launched from
  `release/build/mac-arm64/Agent Toolroom.app`.

The final filename check covers standard hardware-backed and legacy SSH key
names. A separate reviewer verified refusal before opening the synthetic key
files and copying ordinary files successfully. The complete local check then
passed 30 Jest tests, with zero React Doctor and standalone Sonar findings.
