# Discovery and registered sources

## Goal and scope

Find local skills, MCP configurations and custom agents across an editor
setup. A user can start with personal sources, attach a project and register
additional locations for a supported provider.

## Requirements

- **R1** Scan known user locations on first launch with zero projects attached.
  Scan attached projects separately. Support the paths and formats declared
  for Codex, Cursor, VS Code / Copilot, Claude Code, Kilo Code, Roo Code,
  Cline, OpenCode, Gemini CLI, Windsurf, Zed, ZCode and Continue.
  [Provider registry](../../src/inventory/providers.ts)
- **R2** Track the provider and its editor host as a pair. Detect supported
  extension hosts through their installation directories, and include the
  declared storage locations and VS Code profiles. A standalone provider can
  have an unspecified host. Give one entry to the same canonical definition
  within the same scope, with every observed origin attached. Keep distinct
  paths, projects and definition keys separate even when names match.
- **R3** **Подключить папку** opens the native directory picker. On selection,
  remember the canonical project root and include its supported definitions.
  Show the path under **Подключённые папки**. Cancel leaves the registry as it
  was. Reattaching a known root is idempotent. Each app profile can attach up
  to 25 projects.
- **R4** In **Источники**, choose a built-in provider before using **Добавить
  папку** or **Добавить файл**. Scan a folder according to that provider's
  rules. Accept a file only if its basename maps to an allowed configuration
  format for that provider. Show the saved path and provider, persist the
  source across restarts and allow **Отключить**. Disconnecting removes the
  registration and its exclusive contributions to the scan while preserving
  the file on disk. Allow up to 25 additional sources per profile.
- **R5** Refresh on demand and request a refresh every 30 seconds while the
  window is open. Retain the latest usable snapshot during refresh and report
  its scan time separately from file dates. Report unreadable or malformed
  sources, out-of-scope links and reading limits alongside available results.
  Use **Не все источники прочитаны** for issues, with a distinct **Не
  найденные источники** subsection when both lists have entries. When only
  expected locations are missing, use **Не найденные источники** as the
  disclosure title. Both lists follow the active editor filter.
  If the whole scan fails, retain any usable snapshot and display
  **Не удалось прочитать каталог. Повторите проверку.** with manual refresh
  available after the failure.
- **R6** Read within approved source boundaries and expose only projected
  catalogue metadata to the renderer. Refuse escaping links and disallowed
  files. A local MCP configuration contributes a record and configured state.
  Its live availability remains unverified. Discovery reads definitions
  without executing their commands.

## Decisions and reasons

- Keep standard paths in the provider registry and map copy targets into the
  same discovery rules. The user can extend the locations of built-in
  providers from the app. Adding a new provider format takes a registry and
  parser change with a synthetic fixture.
  [Location resolution](../../src/inventory/locations.ts)
- Identify definitions by scope, canonical path, kind and key. This
  collapses aliases while preserving independent files and multiple
  MCP records in the same configuration.
- Store project roots and additional sources in the profile's local SQLite
  database and rebuild observations from files. Keep filesystem traversal
  and parsing in the inventory process so UI and file access stay separate.
  The scanner bounds individual reads and returns at most 2,000 entries.
- Preserve the location and design research in the existing catalogue record.
  [Provider research](catalogue.md#local-sources)

## Acceptance scenarios

- **AC-01** covers R1 and R2. Start a clean profile with personal definitions,
  synthetic VS Code profiles and Kilo extension directories in Cursor and
  VS Code. Related hosts appear on the same shared record. Two separate
  configurations with the same MCP name appear as distinct records.
- **AC-02** covers R3. Attach a directory with a project `SKILL.md`. A project
  card and the connected path appear alongside personal cards. Restart the
  profile, attach the same root again and cancel a subsequent picker. The
  project is still registered once.
- **AC-03** covers R4. Register a Kilo settings folder and a valid
  `kilo.jsonc` through its provider. Reject an `auth.json` selected as a custom
  file. On restart the accepted sources remain. Disconnect a source from
  **Источники**. Its exclusive card goes away, the file remains, and focus
  returns to the provider selector when the selected row is removed.
- **AC-04** covers R5. With a catalogue loaded, create an agent, edit a skill
  and remove an MCP configuration in synthetic sources. Verify the next
  periodic refresh reflects all three. Repeat manual refresh and confirm the
  scan timestamp updates. Include a malformed source and a missing expected
  location. The issue disclosure shows the malformed source and a separate
  missing-source subsection while valid records remain visible. Selecting
  an unrelated editor removes those diagnostics from view.
- **AC-05** covers R6. Use a synthetic file containing environment and command
  canaries and a skill symlink leading outside the approved roots. The safe
  name and description appear without exposing the test canaries. The link
  is refused and the healthy sources remain visible.
- **AC-06** covers R3, R4 and R5. Fill the project and additional-source lists
  to 25 distinct locations each, then try a 26th. The app reports each limit
  and keeps the earlier registrations. Scan a definition larger than 512 KiB
  alongside a normal one. The affected path reports a read limit and the
  normal record appears.
- **AC-07** covers R5. Load a valid snapshot, then force the next scan to fail
  at the inventory-process boundary. The existing cards remain and the
  catalogue shows the retry message. Restore scanning and choose **Обновить**.
  The alert disappears when the new snapshot arrives.

## Verification

Product revision `bc6f173`, macOS arm64. Use
[inventory fixtures](../../src/inventory/discover.test.ts) for registry and
boundary assertions and the [Electron suite](../../tests/desktop/shell.spec.ts)
for the real catalogue, IPC and local database with isolated profiles.

- **AC-01 passed** across the inventory fixtures and the provider-origin
  desktop case.
- **AC-02 passed across test layers.** Desktop scenarios exercise attachment
  and picker cancellation. The inventory suite verifies canonical root
  persistence and deduplication by reopening the database.
- **AC-03 not run in full** on this revision. Inventory fixtures exercise
  provider-folder persistence. Electron covers invalid selection, valid file
  registration, disconnect and focus recovery. The combined native restart
  sequence has earlier evidence.
  [Earlier source acceptance](catalogue.md#provider-and-guide-verification)
- **AC-04 not run in full** on this revision. Electron tests cover both
  refresh flows and the missing-source disclosure. The inventory fixture
  verifies malformed and missing diagnostics separately. Rendering the
  malformed-source disclosure still needs a desktop assertion.
- **AC-05 passed** in the inventory boundary fixtures and the restricted
  Electron bridge case.
- **AC-06 not run** on this revision. Use temporary folders and generated
  fixture files for the registration and scan-limit checks.
- **AC-07 not run** on this revision. Use an isolated profile and controlled
  inventory-process failure.
