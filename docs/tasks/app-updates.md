# Desktop application updates

## Goal and scope

Release Agent Toolroom in its existing GitHub repository for macOS on Apple
Silicon and Windows x64. Keep application updates separate from skill updates.
For macOS, the user chose checking GitHub and offering the next download over
requiring Sparkle or a paid Apple subscription.

## Requirements

- **R1.** Build a macOS app archive and a per-user Windows NSIS installer from
  the same source revision. Preserve version, app identity, data directory,
  preloads and packaged MCP behavior.
- **R2.** Installed builds offer a manual check and an automatic background
  check that can be turned off. Discover newer, published numeric releases
  including previews. Require an uploaded installer for the current platform.
  Ignore drafts, invalid tags, older versions and releases without that asset.
- **R3.** On macOS, tell the user when a newer compatible version is available.
  The primary action opens the official GitHub ZIP download in the default
  browser to start downloading it. The separate release link opens the version
  page with notes and checksums. Users replace the app manually. Toolroom does
  not write or run the downloaded file and needs no per-release signing feed.
- **R4.** On Windows, use the existing signed NSIS update when both signing
  sidecars are present and valid. For a release without sidecars, offer the
  official GitHub download page. Reject incomplete or invalid signature data
  and never execute an installer in that case. No private keys enter the apps.
- **R5.** Surface available updates during ordinary use and in Settings. Preserve
  a useful retry after failure, a stable status area and keyboard focus.
  Development sessions, the stdio MCP process and unsupported builds do not poll.
- **R6.** Document supported platforms, first-install operating system warnings,
  checksums and the update flow in both READMEs. Publish both platform downloads
  in one release in the current GitHub repository.

## Decisions and reasons

- A single public GitHub releases listing serves both platforms. It is read
  anonymously in the main process. Build release links locally from the pinned
  project identity and validated tag. Never open a response-supplied URL.
- macOS uses the same Settings section and a browser handoff. Remove the Sparkle
  bridge, feed and key requirement from the macOS package. Preserve strict
  signature and checksum validation for signed Windows installs. A Windows
  build without a trusted key can download unsigned releases from GitHub.
  To switch to a signed Windows build, download it from GitHub Releases and
  install it once manually.

## Acceptance scenarios

1. Both installer artifacts report the expected app version and launch in an
   isolated profile on their target platforms. The Mac ZIP contains no Sparkle.
2. A newer compatible GitHub prerelease appears on Mac. A keyboard action opens
   the direct ZIP download and the release link opens the version page, including
   when a response tries to supply a URL to another host. Older, draft and
   incompatible builds do not prompt.
3. Windows preserves the signed A-to-B native installation and rejects changed
   metadata and installers. A newer release without signing sidecars offers a
   download page. No unsigned installer is executed.
4. Check Settings on both platforms, including retry, persistence, pending state,
   available version and focus. A background discovery is visible without
   requiring users to open Settings.
5. Dev and stdio MCP start with no update fetch or installer action. Confirm
   public release URLs through unauthenticated requests after publication.

## Verification

Record the exact revision and target-platform evidence before publishing an
installer as supported.
