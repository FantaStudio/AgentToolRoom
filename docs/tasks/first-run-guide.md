# First-run guide

## Goal and scope

Help a new user find the two actions needed to start using the catalogue.
The guide exposes project attachment and editor selection directly from the
library. Personal discovery begins on launch, so project attachment is
optional.

## Requirements

- **R1** Open **Первые шаги** on launch while the app profile has no saved
  dismissal.
  Show both **Подключить проект** and **Выбрать редактор** at the same time.
  Keep the rest of the catalogue available.
- **R2** **Подключить проект** opens the same native folder picker as
  **Подключить папку** in the toolbar. A selected folder uses the normal
  attachment flow. Cancelling leaves the guide available.
  [Project attachment](catalogue-discovery.md)
- **R3** **Выбрать редактор** closes the guide and opens the catalogue's
  editor menu. Selecting an editor filters the gallery and leaves keyboard
  focus on the editor control.
- **R4** **Скрыть**, Escape or another normal dismissal records dismissal
  for the profile. On restart the catalogue opens without the guide. **Гайд**
  in the library header reopens it on demand and remains available.
- **R5** Focus **Первые шаги** on open. Tab reaches both actions in order
  and Enter activates the focused action. At the native minimum window
  size of 400 × 430, both actions are visible and search remains reachable.
  Escape after a manual replay returns focus to **Гайд**.

## Decisions and reasons

- The user asked for a short guide with the essential actions. Two shortcuts
  in a nonmodal popover let users work in either order. The popover leaves
  the library layout stable and the normal toolbar controls available.
  [Guide design decision](catalogue.md#skill-provenance-updates-and-the-revised-guide)
- Store one dismissal marker per app profile. A user can skip the guide on
  day one and reopen it later from the same visible entry point.

## Acceptance scenarios

- **AC-01** covers R1 and R5. Launch a fresh synthetic profile. Verify the
  guide is visible, the heading has focus and both actions fit at 400 × 430.
  Tab to **Подключить проект**, activate it and cancel the picker. The guide
  remains visible, search stays reachable, and Tab reaches the editor
  shortcut.
- **AC-02** covers R3 and R4. Activate **Выбрать редактор** and select
  **Codex** using the keyboard. The list filters, focus returns to
  **Редактор: Codex**, and the guide stays dismissed on restart. Reopen
  **Гайд**, close it with Escape and verify focus returns to its button.
- **AC-03** covers R2. Select a valid fixture project via **Подключить
  проект**. The project's sample agent appears and the path is listed as
  attached.
- **AC-04** covers R4. Use **Скрыть** on a fresh profile, then relaunch with
  the same profile. Verify the guide stays dismissed and **Гайд** reopens it.
- **AC-05** covers R1. Quit a fresh profile with the guide still open. Relaunch
  using the same profile. The guide opens again until a dismissal is saved.

## Verification

Product revision `bc6f173`, macOS arm64. Run the optional-guide case in the
[Electron suite](../../tests/desktop/shell.spec.ts) with the native picker
response controlled and the real renderer, IPC and local profile.

- **AC-01 and AC-02 passed** in the first-run guide case.
- **AC-03 not run** through the guide on this revision. The same project
  attachment is covered through the toolbar.
- **AC-04 not run** as a hide-and-restart sequence on this revision. Fixture
  setup uses **Скрыть**, and AC-02 covers restart after the editor shortcut.
- **AC-05 not run** on this revision.
