# Automatic skill updates

## Goal and scope

The user wants externally installed skills to update across the providers
where they are available. The library needs one place to see and change these
settings, similar to the Windows startup-app list.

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
- **R4** Show one row per upstream source in the manager, including enabled rows
  with unavailable installations. Search by skill or repository, filter to
  enabled rows, and turn updates on and off inline. Show the last result.
- **R5** Refresh the catalogue after a successful replacement so open file
  actions use current metadata. Preserve keyboard focus during saves and
  direct it to the manager search when its focused row disappears.
- **R6** Turning a group off cancels its pending download and waits for a write
  that has already started. Quitting Toolroom waits for an active replacement.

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

## Acceptance scenarios

- **AC-01** covers R1 and R3. Enable an installed skill with a provider alias,
  an attached-project install and exact or app-created copies. Supply a newer
  GitHub version. Each eligible folder advances, aliases share one replacement
  and the backups contain the earlier files.
- **AC-02** covers R3. Add a pre-existing local edit, edit a copy during the
  request, and include an unrelated same-name folder and an unavailable
  baseline. The edits, unrelated files and unverifiable version stay intact
  while the group reports the outcome.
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
