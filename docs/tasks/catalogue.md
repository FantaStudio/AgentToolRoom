# Local editor catalogue

Status: the user selected the list with inspector. The local catalogue and
original app icon are implemented. Git remains local.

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

The first pass focuses on local personal folders and explicitly attached projects.
Extension-specific formats such as Roo Code, plugin catalogs, remote sessions
and nonstandard profile roots need separate discovery coverage.

## Evidence and refresh

- Start a read-only scan when the application opens. Refresh automatically while
  the window is open and offer a manual refresh. Remember attached project roots
  locally. Keep the last usable results visible during a refresh and expose
  per-source errors.
- Project only the display name, declared purpose, editor, scope, allowed path,
  file modification time and explicitly configured state. Display a missing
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
editor views. A visual sample compared the mark with the public identities of
CC Switch, ToolHive and Skills Manager, plus the Cursor and VS Code brand
materials. The comparison is scoped to those samples.
[CC Switch](https://ccswitch.io/en/)
[ToolHive](https://github.com/stacklok/toolhive-studio)
[Skills Manager](https://skillsmanager.dev/)
[Cursor](https://prod.cursor.com/es/brand)
[VS Code](https://code.visualstudio.com/brand)

## Acceptance

- [ ] Observe real entries from each applicable local adapter and distinguish
      missing sources, parse failures and partial results.
- [ ] Verify purpose, source, scope and date for skills, MCP and custom agents.
- [ ] Verify a shared file across editors, same-name distinct files and project
      selection that survives restart.
- [ ] Prove automatic refresh with added, changed and removed synthetic files.
- [ ] Verify secret canaries stay out of storage, diagnostics and IPC.
- [ ] Exercise filtering, search, keyboard selection, error and empty states in
      the approved layout and real Electron shell.
- [ ] Run applicable checks and independent QA, then save the local milestone.
