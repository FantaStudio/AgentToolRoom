# Manual skill updates, copying and removal

## Goal and scope

Allow the user to act on an existing skill from its inspector. The user can
install a confirmed upstream update, copy the package into another provider's
location or move selected definitions to Trash.
Scheduled updates follow the [automatic update specification](skill-auto-update.md).

## Requirements

- **R1** Offer **Обновить** for a confirmed update of a revisioned public
  GitHub install. Before writing, confirm the selected file with the user,
  resolve the new version to a commit, validate the folder contents and
  recheck the definition and installer journal. Cancellation leaves the
  installation and journal intact.
- **R2** Replace the selected installed folder and update its journal
  entry. Use the v3 personal folder tree SHA or v2 project commit and
  calculated content hash as appropriate. Keep the previous folder and
  show its backup path. Shared aliases follow the replaced canonical
  directory. An independent copy remains outside this manual operation.
  Refresh the catalogue after the replacement and show the result.
- **R3** If the observed file or installation record changes, or the
  upstream package cannot be verified, stop the replacement and show the
  relevant result. Stage the package first. If publishing fails after
  moving the old folder, attempt restoration and retain any available backup.
- **R4** **Скопировать в провайдер** offers a registered provider's personal
  skills folder, an attached project's folder for that provider, or a
  compatible registered directory. The provider selector has initial focus.
  Changing provider resets the location to the personal folder. Copy the
  definition and supported resources into an independent folder named
  after the skill. Refresh the catalogue afterwards. Preserve the own
  mark for a copied skill when the new entry is discovered.
- **R5** Report a conflict if the destination name already exists, is
  reserved by an installer journal or the destination is itself an
  individual skill. Preserve the source, destination and unrelated
  files. Restrict package paths and sizes, skip hidden and generated
  assets and reject unsafe files or links. Show an error for stale,
  incompatible or unreadable sources and destinations. A portable package
  has a 24 MiB total limit and a 512 KiB definition limit. Local copy checks
  at most 256 files and directories beneath the package root. Downloads
  accept up to 256 files.
  [Portable package rules](../../src/main/skill-package.ts)
- **R6** **Удалить скилл** lists same-named definitions across the full
  catalogue, including files outside the currently filtered editor. Show
  each distinct source path once and its affected origins. Start with
  all checkboxes cleared and enable **В корзину** only after a selection.
  Cancellation preserves all files.
- **R7** After confirmation move only the selected, still-current
  `SKILL.md` definitions to the system Trash. Preserve unselected copies,
  supporting resources and installer journals. Show per-file success,
  stale selection or OS failure. A failure on one file leaves other
  selections eligible. Rescan and report the result without shifting
  the confirmation area. After **Готово**, return focus to the original
  control if the record is present, or to gallery search if it was removed.

## Decisions and reasons

- Verify downloads against the Git blob IDs from the pinned commit. Stage
  folder and journal changes so fetching or validating a package cannot
  affect the live installation. Keep the backup for recovery.
- Create copies at the provider's defined target path, with the definition
  written after its resources so the scanner can observe a complete copy.
  Copying has its own file identity. A known upstream relationship can be
  tracked separately for automatic updates.
  [Provider destinations](../../src/local-files/skill-targets.ts)
- Make deletion a path-by-path choice. Names help locate candidate copies,
  while the exact file and its origins let the user verify the affected
  editors before putting a definition in Trash.

## Acceptance scenarios

- **AC-01** covers R1 and R2. Offer a newer public GitHub fixture for a
  personal install with a supporting reference. Cancel once and check that
  the original definition is still present. Confirm the update and verify
  the new definition and assets, the advanced lock entry and the old bytes
  in the displayed backup.
- **AC-02** covers R3. Provide a same-length download with a different Git
  blob hash. Download validation refuses it and original definition and
  journal bytes stay intact. In separate runs, change the definition or
  journal while the upstream response is pending. The app reports a stale
  selection and preserves the changed file. Inject failure publishing the
  staged journal after the folder swap. The app reports failure and
  restores the old folder when rollback succeeds. If rollback itself fails,
  the returned backup path identifies the saved original folder.
- **AC-03** covers R4 and R5. Copy a skill with a reference into Cursor's
  personal folder. Verify identical reference bytes and the success result.
  Repeat the same copy and verify the existing-destination error. Copy
  a marked own skill to an attached project's Copilot folder. Confirm the
  files in `.github/skills` and check the new entry's own mark.
- **AC-04** covers R4 and R5. Copy into a compatible registered folder and
  confirm the provider target and resulting catalogue entry. Try a reserved
  installer name, a single-skill location and a package containing a
  protected file. Check for visible conflicts or refusal and no new skill.
- **AC-05** covers R6 and R7. Open removal from a filtered editor while
  the same skill name has separate copies and one shared definition.
  Cancel once, then select several paths including a file that disappears
  before confirmation. Verify only the current selections move to Trash,
  the stale file gets its own message, support files remain, and dialog
  geometry and focus recover.
- **AC-06** covers R7. Configure the system handler to fail for one selected
  definition while another succeeds. Verify both results are shown and the
  failed file stays in the catalogue.
- **AC-07** covers R2. Update an attached project's canonical skill with a
  v2 journal and an independent same-name copy. Serve a new commit with
  changed definition bytes. Verify the selected folder's files, commit,
  computed content hash and installer timestamp advance.
  Confirm its earlier files are in the displayed backup and the independent
  copy and other journal entries preserve their bytes or values.

## Verification

Product revision `bc6f173`, macOS arm64. Use the
[Electron suite](../../tests/desktop/shell.spec.ts),
[package tests](../../src/main/skill-package.test.ts) and
[download validation tests](../../src/main/skill-updates.test.ts).
The desktop fixtures simulate GitHub, picker and Trash responses while
exercising the actual application, IPC and disposable filesystem.

- **AC-01 passed** in the desktop confirmation, replacement and backup case.
- **AC-02 not run in full** on this revision. The download test rejects
  a mismatched blob. The journal publication failure needs its own fixture.
- **AC-03 not run in full** on this revision. Electron verifies both copy
  destinations, assets and duplicate rejection. It checks the marked source
  and project target file. The new entry's own mark remains a separate
  assertion.
- **AC-04 not run in full** on this revision. Package tests check protected
  assets and installer reservation. The current desktop suite covers
  personal and project copy destinations. Run the registered-folder and
  single-skill cases separately.
- **AC-05 passed** in the desktop selected-file removal case.
- **AC-06 not run** on this revision. Earlier acceptance covered partial
  failure with retry. [Earlier removal evidence](catalogue.md#source-file-action-verification)
- **AC-07 not run** on this revision. The current manual-update desktop case
  checks the personal v3 journal. Automatic project updates have separate
  coverage. [Automatic update evidence](skill-auto-update.md#verification)
