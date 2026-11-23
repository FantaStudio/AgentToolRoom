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
- **R8** A confirmed marketplace installation, manual update or automatic
  update of the official GitHub Impeccable package with its engine launcher
  prepares the matching platform engine before replacing any skill files.
  Use the version and SHA-256 from the verified skill package and the
  publisher's release. Reuse a valid executable from Impeccable's
  versioned cache. Publish a verified replacement atomically when the
  matching cache entry is missing or damaged. If preparation fails,
  report the engine error and preserve the previous skill and journal.
  Other packages keep the portable-file installation contract.
  For Windows packages, use the publisher's x64 release when an ARM64
  release is absent and restore publisher-specified CRLF in the batch
  launcher after verifying its Git blob.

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
- Some published Impeccable versions contain a launcher and use a separate
  executable. On first use the launcher may need both network access and
  a write to `~/.impeccable/bin/<version>/`, which can fail in an agent
  sandbox. Toolroom prepares the known publisher's engine in that standard
  cache before publishing the verified skill files. The engine URL comes
  from the publisher and the local platform, while its version and digest
  come from the pinned package. Cache paths must stay within the user's
  real home. Other versions remain available for earlier skills and
  backups. Toolroom verifies bytes and leaves execution to the provider.
  [Impeccable runtime documentation](https://github.com/pbakaus/impeccable#installation)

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
- **AC-08** covers R8. On a clean profile, install the public Impeccable
  package into Codex and exercise the installed launcher with network
  disabled. Repeat from a genuinely earlier upstream version through
  Toolroom's manual and automatic update. Verify the public commit's
  resources and executable modes, verified matching engine, advanced lock,
  retained backup, and the current skill in the real Codex skills list.
  Run `engine-probe` and `context` in the isolated profile. Test a
  damaged cached binary, a wrong download hash, a failed download and
  interruption. Compare install and update input files and lock bytes
  before and after a blocked attempt.
- **AC-09** covers R1, R2, R8 and marketplace installation. Use real
  published skills from the GitHub and ClawHub install paths and check
  provider discovery after writing. Include another GitHub skill and a
  second destination. Exercise package-specific commands only where the
  publisher offers an isolated, bounded runtime check.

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

### Published skill installation and runtime

Tested on macOS arm64 with Electron 45.3.4 and Codex CLI
0.169.0-alpha.11.1. The reproduction used an isolated copy of the reported
Impeccable version. Its 69 files and executable modes matched public Git
commit `b49177d`. With an empty engine cache and network denied, the
installed launcher failed while fetching its executable. With the verified
engine in its cache, both `engine-probe` and `context` exited successfully
under the same restrictions. [Publisher runtime](https://github.com/pbakaus/impeccable#installation)

- **AC-08 passed.** Used visible controls in a production Electron build
  with disposable profiles. The independent tester installed the published
  package in Codex, manually updated from `890886c` to `b49177d`, and then
  exercised automatic update across provider copies. The engine advanced
  from `0.1.26` to `0.1.27`. The installed 69 files and modes, release
  SHA-256, v3 lock update and backups matched the upstream evidence. The
  real Codex app-server listed one enabled definition. Both launcher
  commands passed with networking denied after each successful operation.
  A cancelled update and a rejected engine digest preserved the previous
  files and journal. Retrying from the same profile installed the live
  release successfully. Automatic update was retested on final source
  `88f151f`. An earlier production build exercised the same three success
  paths with live publisher metadata. The independent run used replay of
  verified public Git commit and tree responses after GitHub's API quota
  was exhausted. Publisher files and successful engine downloads remained
  live. See `.local/skill-runtime-proof/live-final.log` and
  `.local/skill-runtime-proof/independent/report.md`.
- **AC-09 passed for published samples.** On `e183ace` the direct GitHub path
  installed `vercel-react-best-practices` into Cursor, and ClawHub installed
  `steipete/weather` into Codex. Installed definitions were visible to Codex
  in the disposable profile. The final signed package repeated the live
  ClawHub installation and Codex discovery on `88f151f`. The bundled Toolroom
  catalogue and Anthropic Skills both installed the published `doc-coauthoring`,
  into Claude Code and Copilot respectively. The separate skills.sh install
  check reached package selection and a retry hit the GitHub API limit.
  SkillsMP search was rate-limited. Their live installations were unverified
  in this run.
  The ClawHub sample covers installation. R1 defines the supported revision
  source for updates. See `.local/skill-runtime-proof/sources.log` and
  `.local/skill-runtime-proof/skills-sh-reviewed.log` and
  `.local/skill-runtime-proof/clawhub-final.log`.

The Windows launcher format and publisher x64 fallback on ARM64 have unit
coverage. End-to-end runtime verification covered macOS arm64 with the default
engine cache on the same filesystem as the home directory.

On product source `88f151f`, `CHOKIDAR_USEPOLLING=1 npm run check` passed
TypeScript, zero-warning lint, formatting, FSD, dependency and duplication
checks with 89 Jest tests and 0.21% duplicated lines. `npm run build` and
`npm exec -- playwright test` passed 26 actual Electron tests in a serial
run. `npm run check:react -- --scope full --json` analyzed 156 files without
diagnostics. `workflow.py sonar check --repo "$PWD" --base b34f808 --format json`
checked all 18 supported changed source and test files in standalone mode
with matching SHA-256 and zero findings. Markdown is outside Sonar's supported
scope. The independent quality reviewer confirmed the addressed findings and
passed the scoped TypeScript idiom check. Logs are in `.local/skill-runtime-proof/`.

`electron-builder --dir --publish never` packaged macOS arm64. The bundle
passed `codesign --verify --deep --strict` and all 14 compiled files matched
the packaged ASAR. The normal local bundle was replaced and the new window
launched. The previous bundle was retained. The installed ASAR SHA-256 was
`e2e8bfb64b85144a1d146269a59a666942a1d6c578d8457bf23649f254f2376b`.
See `.local/skill-runtime-proof/asar-final-guard.json` and
`.local/skill-runtime-proof/promote-final.log`.
