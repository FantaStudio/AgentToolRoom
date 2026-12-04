# Desktop application updates

## Goal and scope

Distribute the first Agent Toolroom preview from its existing GitHub
repository for macOS on Apple Silicon and Windows x64. Installed releases can
check for and install subsequent versions. The user declined a paid Apple
Developer Program subscription. Application updates are separate from skill
updates.

## Requirements

- **R1.** Build a macOS app archive and a per-user Windows NSIS installer from
  the same source revision. Preserve version, app identity, data directory,
  preloads and packaged MCP behavior.
- **R2.** The app offers a manual update check and can check automatically
  after installation. Users can choose whether to check automatically. A
  manual check or download failure keeps the app usable and allows retry.
- **R3.** macOS uses the native Sparkle updater with a pinned Ed25519 public key,
  an HTTPS signed feed and signature verification before extraction.
  Windows uses NSIS and verifies the release's signed metadata before handing
  an installer to the updater. Reject unsigned or changed updates on either
  platform. Keep private signing keys outside the source and build artifacts.
- **R4.** Downloads and installation remain visible. Let the user install or
  restart when ready. Development sessions, the stdio MCP process and
  unsupported packages do not poll or install.
- **R5.** Document supported platforms, first-install operating system
  warnings, checksums and the update flow in both READMEs. Use one GitHub
  release for both platform downloads.

## Decisions and reasons

- Use the native macOS Sparkle update UI and a small adapter inside the packaged
  app. Keep the existing Electron builder rather than distributing a second
  application.
- Use a Windows NSIS installation so the updater can preserve the user's
  install location and application data. Signed metadata is independent of
  Authenticode, which requires a separate publisher-signing setup.
- Follow the existing settings layout with a labelled application updates
  section. Do not mix application version and skill version controls.

## Acceptance scenarios

1. Both installer artifacts report the expected app version and launch with an
   isolated profile on their target platforms.
2. The packaged app checks the signed feed on demand and in the background when
   enabled. It distinguishes unavailable, checking, current, available, and
   failure without publishing credentials or URLs from untrusted input.
3. Install a signed build B over A on macOS and Windows. Verify the app reports
   B after restart, retains profile data, and rejects a tampered feed and a
   tampered download.
4. Open settings using pointer and keyboard. Verify readable status and stable
   layout while checking, persistent preferences, retry, and update progress.
5. Dev and stdio MCP start with no update fetch or installer action.

## Verification

Record the exact revision and target-platform evidence before publishing an
installer as supported.
