# Catalogue browsing and definition links

## Goal and scope

Find a tool by its name, purpose or editor. Inspect the evidence behind its
card, then open the original file from the catalogue. This applies to skills,
MCP configurations and agents.

## Requirements

- **R1** Show **Все**, **Скиллы**, **MCP**, **Агенты** and **Обновления** tabs.
  Show the name, type, description or explicit missing-description label,
  editor, provider or project context, and file modification date on cards.
  Display only the count for the current results.
- **R2** Search case-insensitively by substring of name, description or source
  path after trimming the query. Combine tab, editor, provider, search and
  applicable skill filters. Require a single origin to match a combined
  editor and provider selection. Sort by name by default, or by newest and
  oldest file modification time with name as the tie-breaker.
  **Cmd+F** or **Ctrl+F** focuses search when the catalogue has no open dialog.
- **R3** Distinguish loading, no known tools and no results for the applied
  filters. **Сбросить фильтры** clears search, editor, provider and skill
  origin selections and returns focus to search. It switches **MCP** and
  **Агенты** to **Все**, and keeps **Скиллы** or **Обновления** selected.
- **R4** Open and inspect a card by pointer or keyboard. Show its full
  description, all observed origins, personal or project scope, and source
  file creation and modification dates. Explain a missing creation date.
  For MCP, label these dates as configuration-file dates and show the
  recorded format, enabled/disabled/unspecified state and availability
  **Не проверялась**. A file date is an observation of the local file.
- **R5** Open the resolved source through the system file handler when the
  user activates the file path in the inspector. Resolve the selection using
  its current catalogue identity and file revision. A changed, moved or
  missing file produces a refresh message. A system handler error produces an
  open-file error. Apply this flow to all three tool types.
- **R6** Use the available display width. Add columns as the window grows and
  preserve their widths after filtering. At the 400 px minimum width, keep
  navigation and the inspector close action reachable without horizontal
  scrolling. Focus the inspector heading on open and return focus to the card
  on close, or to search if the card is gone. Show the refresh action's
  tooltip on hover and keyboard focus and hide it with Escape.
- **R7** When a refresh removes the inspected record, show **Запись не
  найдена** in the open sheet. After closing, focus search.
- **R8** Place **Источники**, **Автообновления** and **Гайд** in a visible
  action group with persistent button surfaces. Keep the scan timestamp
  with the library title. Use outlined controls and explicit chevrons for
  the source diagnostics and attached-project disclosures. The action
  strip wraps at narrow widths and its panels remain within the viewport.

## Decisions and reasons

- The user chose the shadcn/ui card gallery and asked it to use the full
  window width. Cards show the information needed to scan a result. The
  inspector holds detailed evidence and file actions.
  [Gallery decision and measurements](catalogue.md#catalogue-layout)
- Use the observed file path as the link label. This lets the user verify the
  target and open it with one action. Native opening is tied to the scanned
  identity and revision to prevent acting on a replaced file.
- Apply the same combination of filters to a single snapshot. Read skill
  origin and availability from their evidence, and editor association from
  the origin pairs.
  [Discovery](catalogue-discovery.md) and [skill origins](skill-provenance.md)
- Move library actions below the title block. This gives actions a
  consistent clickable surface and keeps informational scan text separate.
  A visible chevron identifies each expandable diagnostic control.

## Acceptance scenarios

- **AC-01** covers R1, R2 and R3. Use the type tabs, an editor and provider
  filter, and focus search with **Ctrl+F** before entering a description or
  path fragment. Select **Сначала старые**
  and verify the oldest fixture comes first. Search for a missing term and
  reset. Expected cards return and search has focus.
- **AC-02** covers R4. Inspect a skill, one MCP configuration and an agent
  with distinct controlled times. Compare creation and modification fields
  against the fixture and confirm the MCP dates and state are labelled as
  configuration evidence.
- **AC-03** covers R5. Activate the path in each of the three inspectors.
  The system handler receives the canonical file. Change an inspected file
  before activating its original link and verify the stale message and
  absence of a handler call for the stale selection.
- **AC-04** covers R6. Compare 1,040 and 1,800 px viewports, then reduce the
  results to one card and compare its width. At 400 px, use Enter to open a
  card and Escape to close it. Verify focus return, the close control in
  view, and hover/focus tooltip dismissal without losing the refresh action.
- **AC-05** covers R7. Remove the source of a record with its inspector open.
  Trigger the next refresh. The sheet shows **Запись не найдена**, and
  closing it focuses search and leaves the remaining gallery visible.
- **AC-06** covers R2. Expose a fixture skill in `.agents/skills` to
  built-in VS Code / Copilot discovery and to Kilo Code installed only in
  Cursor. Filter by Kilo Code and VS Code together and confirm exclusion.
  Choose **Сначала новые** for records with distinct dates and confirm
  the newest comes first.
- **AC-07** covers R4 and R5. Use an entry with no birth time and verify the
  unavailable-date label. Make the system file handler fail for a current
  reference and verify the open-file error.
- **AC-08** covers R8. At 400 and 1,040 px, locate the three management buttons
  without hover. Use Tab and Enter to open their existing surfaces. Verify
  focus returns to their triggers on dismissal. Expand the source diagnostics
  and attached folders, check the open indicators and read the lists without
  horizontal clipping. Confirm the scan time has no action styling.

## Verification

Product revision `bc6f173`, macOS arm64. Run
`npm run test:desktop` with the [Electron fixtures](../../tests/desktop/shell.spec.ts).
The suite uses synthetic files and observes the native open call through a
controlled shell handler.

- **AC-01 passed** across tab, origin, search shortcut, reset and oldest-first
  cases.
- **AC-02 passed** in the inspector and filesystem-date cases.
- **AC-03 passed** in the desktop source-opening and stale-link case.
- **AC-04 passed** across desktop viewport, tooltip and keyboard cases.
- **AC-05 passed** in the desktop periodic-refresh case.
- **AC-06 and AC-07 not run** on this revision. Use synthetic origin and
  metadata fixtures and a controlled shell error for these assertions.
- **AC-08 passed** on `6197f9d`. The native desktop regression covered
  the three library buttons, expandable diagnostics and projects, status
  text and keyboard focus at 400 and 1,040 px. Independent acceptance also
  exercised the guide, tooltip and source controls on `b59cc1b`.
  [Shared-control verification](shared-controls.md) records the later
  outside-click and narrow-window retests.
