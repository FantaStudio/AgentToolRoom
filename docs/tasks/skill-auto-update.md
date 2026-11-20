# Automatic skill updates

The user wants to opt an external installed skill into automatic updates
across the providers using it. The inspector offers one setting for a recorded
public GitHub source and its related installed folders. Toolroom checks on
enable and once a day while its process is running.

The library header opens a manager for available and enabled subscriptions.
It uses the existing settings sheet, with search, an enabled filter and inline
switches. The current gallery and skill inspector keep their existing layout.

## Acceptance

- Apply an available version to recorded personal and project installations
  and linked copies. Update shared aliases once at their canonical folder.
- Match existing standalone copies by exact package contents on opt-in.
  Preserve unrelated same-name folders, local edits made before or after opt-in,
  and folders without verifiable upstream history.
- Save the setting across restarts. Disable pending writes when the user
  turns it off. Keep a backup of each replaced folder.
- Show the setting and latest result in the inspector. Check keyboard access
  and the current narrow desktop layout. Refresh the catalogue after background
  changes so existing file actions can use the new version.
- Manage settings in one searchable list, including subscriptions whose
  installations are currently unavailable. Verify the enabled filter, toggles,
  focus and persistence in Electron.
