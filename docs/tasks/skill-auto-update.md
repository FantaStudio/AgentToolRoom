# Automatic skill updates

## Goal and scope

The user wants externally installed skills to update across the providers
where they are available. The library needs one place to see and change these
settings, similar to the Windows startup-app list.
The user also wants to see the enabled count on the library button and
follow an automatic run from a bottom activity bar, as with downloads in Steam.

## Requirements

- **R1** Offer opt-in in a skill card and the library's **Автообновления**
  manager for public GitHub skills with an installer-recorded revision or a
  known link to one. Keep the setting across restarts.
- **R2** Check after enable, then daily while Toolroom runs. Check overdue
  settings on startup. Retry an unavailable upstream after an hour.
- **R3** Apply an update to personal and attached-project installations, shared
  aliases and linked provider copies. Preserve local edits made before or after
  opt-in, unrelated same-name folders and folders whose recorded upstream
  version cannot be verified. Keep the previous copy of each replaced folder.
  Match each Windows batch script's original bytes or CRLF-to-LF form
  to its recorded Git blob. Keep the local byte fingerprint for detecting
  edits after opt-in.
- **R4** Show one row per upstream source in the manager, including enabled rows
  with unavailable installations. Search by skill or repository, filter to
  enabled rows, and turn updates on and off inline. Show the last result.
- **R5** Refresh the catalogue after a successful replacement so open file
  actions use current metadata. Preserve keyboard focus during saves and
  direct it to the manager search when its focused row disappears.
- **R6** Turning a group off cancels its pending download and waits for a write
  that has already started. Quitting Toolroom waits for an active replacement.
- **R7** Show the number of enabled subscriptions in the **Автообновления**
  button. Count each saved source once, including disconnected subscriptions.
  Update the count after a saved change in either management view and read it
  on launch. Distinguish zero from an unavailable count.
- **R8** Keep a small activity bar at the bottom of both main tabs during an
  automatic run. Show the active skill and its real phase. Checking has
  indeterminate progress. Download and application count verified files and
  processed folders, respectively. Show the outcome briefly after the run.
  Provide access to active progress from the manager and the skill inspector.
  Refresh their saved outcomes when the scheduler completes a run.
  Manual checks and updates retain their own feedback.
- **R9** Show the next scheduled check for enabled subscriptions when known.
  A due subscription shows that a check is pending. Keep the existing interval
  and retry behavior. The schedule applies while the application runs.
- **R10** Prepare the official Impeccable engine once for the entire
  update group before replacing folders. Show **Готовим движок** with
  indeterminate progress while preparing the cache. Start folder progress
  when processing the destinations begins. On a preparation failure, show
  the reason and follow the unavailable-source retry schedule. Disabling
  the group cancels a pending engine download like a skill file download.
  [Skill runtime requirements and scenarios](skill-actions.md#acceptance-scenarios)

## Decisions and reasons

- Group by public GitHub repository, skill path and ref. Installations across
  providers share one switch. Separate paths and refs can track different
  releases and have distinct labels in the manager.
- Link app-created copies and enroll matching existing copies on opt-in.
  Matching requires the same name and package contents, while the catalogue
  keeps each copy's observed provenance. Compare every outdated folder to its
  own recorded Git baseline before any unattended replacement.
- Keep preferences with the local app profile. A disconnected subscription
  remains manageable and can be turned off without access to that folder.
- Use the existing catalogue inspector and settings sheet. The manager keeps
  the search, filter and close action visible while its result list scrolls.
- The scheduler publishes progress after taking the file-operation lock. File
  verification and folder processing belong to separate stages, so a completed
  download can still lead to skipped folders. Toolroom keeps its own visual
  style and takes the separation of progress and completion from
  [Steam downloads](https://store.steampowered.com/oldnews/88497).
- The current activity belongs to the app session. A result is visible for ten
  seconds or until the next run. Saved per-source outcomes and schedules remain
  in the manager. The separate [launch setting](launch-at-login.md) allows the
  application to start the scheduler after sign-in.

## Acceptance scenarios

- **AC-01** covers R1 and R3. Enable an installed skill with a provider alias,
  an attached-project install and exact or app-created copies. Supply a newer
  GitHub version. Each eligible folder advances, aliases share one replacement
  and the backups contain the earlier files.
- **AC-02** covers R3. Add a pre-existing local edit, edit a copy during the
  request, and include an unrelated same-name folder and an unavailable
  baseline. The edits, unrelated files and unverifiable version stay intact
  while the group reports the outcome.
- **AC-02a** covers R3. Seed a published Impeccable revision from
  `git archive` with the publisher's CRLF batch launcher. The original
  and an unedited provider copy update normally. Alter a line in the
  batch launcher of a separate provider copy and verify its old files
  remain available after the scheduled run.
- **AC-03** covers R1, R2 and R6. Verify opt-in persistence, an overdue restart,
  the daily interval and retry. Turn the setting off during a download. The
  old files remain live. When a replacement has already started, the result
  is acknowledged after the swap completes.
- **AC-04** covers R4. Enable and disable two sources centrally, search, and
  filter to enabled rows. Restart, disconnect an installation, and confirm the
  saved group is still visible and can be turned off. Distinguish same-name
  sources and separate refs of the same repository.
- **AC-05** covers R4 and R5. In a narrow Electron window, open the manager
  from the library, use Tab, Space and Escape, and scroll a long list. During
  a pending disable, switch to the enabled filter and focus the row being
  saved. When the row disappears, focus moves to search. Closing returns
  focus to the library action.
- **AC-06** covers R1 and R5. Change a recorded source ref while the file stays
  the same. Enabling from the older view rejects the stale choice. After a
  successful auto-update, the open inspector shows fresh metadata and can
  copy the current version.
- **AC-07** covers R7. Start with zero. Turn auto-update on from a skill card
  with several copies and see one enabled subscription. Restart, disconnect a
  copy and see the same count. Disable it through the manager and see zero.
- **AC-08** covers R8. Pause a fixture check and its file downloads at different
  stages. See the active skill, verified-file progress and processed folders,
  including completion after publication. Switch main tabs during the same run.
  Check the outside bar and live status inside a manager at 400 px. Reproduce a
  failed check and disable during download to verify their distinct outcomes.
- **AC-09** covers R9. After a successful check see the next date in the manager.
  An unavailable source schedules a check sooner and an overdue saved source
  is picked up on launch. Local preference changes remain opt-in.

## Verification

Application revision `9b94ba1` on macOS arm64 with Node 24.22.3 and
Electron 45.3.4. Electron scenarios use isolated profiles, synthetic skills
and GitHub fixtures.

- **AC-01 passed.** The desktop suite updated the personal install, attached
  project and a matching Claude copy. Independent Electron coverage on
  `d8b7d19` verified 11 provider paths, a shared alias and backups.
- **AC-02 passed.** The desktop suite preserved a copy edited during the
  download and an unrelated same-name skill. Independent Electron coverage on
  `595e615` preserved earlier personal and project edits. The reviewer
  verified that a missing baseline skips only its affected folder.
- **AC-03 passed.** The scheduler test exercised overdue startup and the daily
  boundary. Independent testing on `d8b7d19` exercised timed retry, restart
  and turning off a live check. Review probes confirmed the order of an
  already-started replacement, disable acknowledgement and repeated quit.
- **AC-04 passed.** The desktop suite searched and filtered the list, changed a
  subscription and restarted. Independent Electron coverage on `595e615`
  exercised two sources, disconnection, re-enabling and distinct labels.
- **AC-05 passed.** Independent measurements on `595e615` showed bounded list
  scrolling at 400 and 940 px with the controls visible. The final desktop
  suite also checked the filter change during disable, focus on search when the
  row disappears, and focus return after Escape.
- **AC-06 passed.** The scheduler test rejected a stale source ref without a
  definition change. The desktop suite observed updated text in the open
  inspector. Independent Electron coverage on `595e615` copied the updated
  package into Continue immediately after the background update.

`CHOKIDAR_USEPOLLING=1 npm run check` passed with 31 Jest tests and 0.28%
duplicated lines. The final built renderer and main process passed all 11
scenarios of `npm exec -- playwright test`. React Doctor 0.9.23 checked 82
files. Standalone Sonar CLI 6.3.0 analyzed all 24 supported files in the task
diff against `1a0eaba`, with matching hashes. Both analyzers found zero
diagnostics. Local evidence uses the `.local/skill-auto-*` reports and
`tests/desktop/shell.spec.ts`.

`npm run package:dir` built the macOS arm64 app. The bundle passed
`codesign --verify --deep --strict` and launched as a new desktop process.

### Counter, progress and schedule

The release source is `4b857fa`. The final independent feature retest ran on
`501b24e`. The following source delta concerned macOS login registration.

- **AC-07 passed.** Electron verified zero, one saved source covering four
  folders, a restart with a missing install and disable back to zero. The
  packaged app repeated the missing-install count and disable with a seeded
  disposable profile.
- **AC-08 passed.** Actual Electron showed indeterminate checking, 1 of 2
  verified files, and the footer across tabs. The independent file-swap
  probe measured 0 of 4 folders before the first replacement and 1 of 4
  after it, with the previous files in the backup. Completion, failed fetch,
  cancellation during a file download and separate manual feedback were
  exercised. The narrow activity bar fit a 400 px renderer.
- **AC-09 passed.** The scheduler checks verified overdue startup and the
  24-hour interval. In Electron, failure scheduled the next check one hour
  later, and the manager showed the saved outcome within the independent
  2.5-second deadline after the completion event.

Evidence includes `tests/desktop/shell.spec.ts`, the scheduler Jest case,
the `update-progress-marketplace.png` desktop capture and
`.local/catalogue-activity-evidence/independent-acceptance.md`.

### Published Impeccable versions

- **AC-02a passed** on `88f151f` in real Electron with disposable profile
  data. Codex and Claude Code advanced from public Impeccable `890886c` to
  `b49177d`. The prior release contained a batch launcher with CRLF
  checkout bytes. The two untouched folders updated and their backups
  kept all 69 old files and modes. The edited Cursor copy and its tracked
  revision stayed intact. The group downloaded one matching engine. The
  actual Codex app-server found the updated skill and both offline
  launcher commands exited successfully.
- **R6, R8 and R10 passed** for the engine stage on `1441994`. A paused
  request showed **Готовим движок** as indeterminate progress. Disabling
  sent an abort signal, removed the subscription and preserved the prior
  skill and journal. An HTTP 503 at the same stage showed the engine
  error, preserved the original bytes and scheduled a retry one hour
  later. These two scenarios controlled the release response. The success
  run used the live release and public skill files with verified Git
  metadata replay for the quota-limited API.

See `.local/skill-runtime-proof/independent/report.md` and the
[manual update and runtime acceptance](skill-actions.md#published-skill-installation-and-runtime).
