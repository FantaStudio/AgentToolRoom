# Skill origins and update checks

## Goal and scope

Help the user distinguish their own skills from recorded installations,
identify where an installed skill came from and find available upstream
versions before choosing an update action.

## Requirements

- **R1** In **Скиллы**, offer **Все**, **Свои**, **Установленные** and
  **Без источника**. Determine installation evidence by matching a lock
  entry to the canonical `.agents/skills/<install-name>/SKILL.md` in the
  same personal or project scope. Include personal lock v3
  (`.agents/.skill-lock.json`) and project locks v1 and v2
  (`skills-lock.json`). Distinct copies retain their own classification.
- **R2** An untracked skill can be marked **Отметить как свой** or returned
  to unknown origin through **Снять отметку**. Persist the mark for the
  entry in the app profile and leave the definition and installer files
  intact. Installer evidence takes priority when available.
- **R3** Show the installer source, journal path and recorded update time
  in the inspector. Report an absent installer date explicitly. Keep the
  installer date, file modification time and source check time distinct.
  Offer the installation source as a link only for a validated HTTPS URL
  without embedded credentials, query or fragment. Open it in the default
  browser through the system handler.
- **R4** Check public GitHub installs with a recorded Git revision and
  skill path. For a personal install compare the recorded folder tree to
  the tree at the recorded ref (HEAD by default). For a project v2 install,
  compare the skill folder at the recorded commit with that same folder at
  the ref. For installed skills without a comparable version, show that
  the journal lacks one.
- **R5** Run a check on first entry into **Обновления** when no result or
  failure exists yet. **Проверить** starts a check from Skills, Updates or an
  eligible inspector. Check the full eligible snapshot and apply the user's
  catalogue filters to the displayed results. Keep earlier results during a
  repeat check.
- **R6** Show **Есть обновление** on relevant cards and list only confirmed
  changes in **Обновления**. Distinguish unchanged folders, missing paths,
  unavailable results, GitHub rate limits and reading limits. Show an
  incomplete-check message when some eligible comparisons could not finish.
  Bind checked results to the revision that was compared. In an unfiltered
  empty Updates view, distinguish no comparable versions, a check yet to
  start, an inconclusive check and a complete check with zero updates.

## Decisions and reasons

- Treat the installer journal as provenance for its canonical installation.
  This preserves independent copies and avoids treating a file date as the
  time a package was installed or last used.
- Compare a versioned skill folder to include changes to references and
  scripts without treating unrelated repository changes as skill updates.
  Requests run in the main process against public GitHub trees and reuse
  matching repository/ref reads.
- Keep checking and writing as separate user actions. The Updates tab
  presents evidence for [manual updates](skill-actions.md) and eligibility
  rules are shared with [automatic updates](skill-auto-update.md).

## Acceptance scenarios

- **AC-01** covers R1. Create a personal lock, a project lock and a
  standalone same-name skill. Verify that only canonical matches are listed
  as installed. Verify that a project v1 record has provenance while the
  comparison requires a recorded version.
- **AC-02** covers R2. Mark an unknown skill as own and choose **Свои**.
  Observe the mark after reloading the local registry. Remove the mark
  and verify the skill returns to unknown origin. The definition bytes
  stay the same.
- **AC-03** covers R3. Supply a valid GitHub repository, different fixture
  times and an unsafe link input in separate lock entries. Run **Проверить**
  and confirm separate file, installer and check timestamps and the journal
  path. Activating the GitHub link invokes the external handler for the
  validated repository. Unsafe link data is absent from the catalogue.
- **AC-04** covers R4, R5 and R6. Open **Обновления** with a new GitHub tree
  fixture. Confirm the catalogue performs a check, the changed skill is the
  only matching update and the badge persists on its general catalogue card.
  Verify the comparison distinguishes equal and missing folders and respects
  a pinned ref.
- **AC-05** covers R5 and R6. Supply a truncated response or a GitHub rate
  limit alongside a successful comparison. The successful result stays
  available. The affected skill has an inconclusive result and the interface
  reports incomplete coverage.
- **AC-06** covers R6. Change an install's recorded ref or revision after a
  successful check and refresh the catalogue. The old badge and result no
  longer apply to the different installed revision.
- **AC-07** covers R6. Open unfiltered **Обновления** with no comparable
  installs, with only unchanged eligible installs, and with a failed
  comparison and no confirmed update. Verify the respective messages
  **Нет скиллов с версией для сверки**, **Обновлений не найдено** and
  **Обновления пока не подтверждены**. To observe the state before a check
  can start, open Updates with an eligible install while a manual catalogue
  refresh is pending. Verify **Запустите проверку обновлений**.

## Verification

Product revision `bc6f173`, macOS arm64. Use the
[inventory tests](../../src/inventory/discover.test.ts),
[GitHub comparison tests](../../src/main/skill-updates.test.ts) and
[Electron suite](../../tests/desktop/shell.spec.ts). The comparison and
shell fixtures control upstream responses and system link opening.

- **AC-01 passed** across the canonical installation fixture and desktop
  installed-origin filter.
- **AC-02 not run in full** on this revision. Desktop and inventory cases
  cover marking, filtering and local mark persistence. End-to-end removal
  of a mark remains to run.
- **AC-03 not run in full** on this revision. Electron verifies file dates,
  the journal path and external link. Inventory fixtures verify the
  installer timestamp and omission of unsafe URLs. Verify the installer
  and check timestamps together in the inspector.
- **AC-04 passed across test layers.** Electron exercises first entry to
  Updates and badges. The comparison tests cover unchanged and missing
  folders, explicit refs and shared reads.
- **AC-05 not run in full** on this revision. Fixture comparisons cover
  truncated and rate-limited responses. The earlier Electron incomplete
  and repeat-check evidence is recorded separately.
  [Earlier acceptance](catalogue.md#skill-filter-and-update-verification)
- **AC-06 not run** as a catalogue badge-replacement scenario on this
  revision.
- **AC-07 not run** as a set of empty-view variants on this revision.
