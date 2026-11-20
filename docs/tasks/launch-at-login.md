# Launch Agent Toolroom at login

## Goal and scope

Let the user start Toolroom with their desktop session so the app and its
scheduled skill checks are available after sign-in.

## Requirements

- **R1** Offer a clearly labelled **Настройки** action on both main tabs.
  **Запускать при входе в систему** reads the actual OS registration and lets
  the user enable or disable it. Launches use the ordinary window and app profile.
- **R2** Registration is opt-in. Display waiting, unavailable and unsupported
  states explicitly. If macOS requires approval, describe where the user can
  approve it. Read the result after saving and refresh when the settings are
  reopened or the app regains focus.

## Decisions and reasons

- Main owns Electron's login-item APIs through a validated read and boolean
  set operation. Portable contracts return just the effective registration
  state. Electron supports packaged macOS and Windows for this API. Toolroom
  treats development builds and other operating systems as unavailable for
  registration. [Electron app API](https://www.electronjs.org/docs/latest/api/app#appsetloginitemsettingssettings-macos-windows)
- Keep the OS as the source of truth. The setting stays with the specific
  installed application. macOS can require approval in System Settings under
  General and Login Items & Extensions. [Apple login item settings](https://support.apple.com/guide/mac-help/mtusr003/mac)
- macOS can report that the main app's registration is missing before the first
  attempt to enable it. The switch starts off and accepts that attempt. Confirm
  an enable request by reading the native status again and show a save failure
  if registration is still missing.

## Acceptance scenarios

- **AC-01** covers R1 and R2. Open settings using the keyboard, see the initial
  state, enable and disable it, reopen and observe the last OS state. Check
  Escape and backdrop dismissal and focus return at the minimum window width.
- **AC-02** covers R2. Exercise an OS request for approval, an unavailable
  registration and a rejected save. The UI presents the matching message and
  retains or reloads the last observed state. A development build exposes no
  operative toggle. A freshly launched signed bundle with an absent macOS
  registration allows the initial enable request.
- **AC-03** covers R1. The signed macOS bundle opens normally with the settings
  control reachable. Tests that simulate registration use a disposable profile
  and the OS API boundary fixture. Record actual OS sign-in coverage separately.

## Verification

Source revision `4b857fa` on macOS arm64 with Node 24.22.3 and Electron
45.3.4.

- **AC-01 passed.** Electron exercised keyboard and backdrop dismissal,
  returned focus, and read and saved the setting through the actual IPC
  with a controlled OS boundary. The setting was reachable at 400 px.
- **AC-02 passed.** Fixtures exercised missing registration, approval,
  readback on focus, write failure and the development restriction. The
  final ad hoc signed bundle read its native initial state as disabled.
- **AC-03 passed.** A separately packaged copy with a disposable bundle
  identifier used the real macOS service. Native results were disabled,
  enabled and disabled again after removing the test registration. The
  standard signed package opened a visible window from
  `release/build/mac-arm64/Agent Toolroom.app`. A full macOS sign-in and
  Windows execution remain outside the tested scope.

`CHOKIDAR_USEPOLLING=1 npm run check` passed with 40 Jest tests and 0.26%
duplicated lines. `npm run test:desktop` passed 15 cases. React Doctor
0.9.23 reported zero diagnostics. The standalone Sonar CLI 6.3.0 analyzed
51 supported files against `397c6f7`, all with matching hashes and no
findings. The local package passed `codesign --verify --deep --strict`.
Evidence is in the `.local/catalogue-activity-*` check, native registration,
packaged smoke and launch reports.
