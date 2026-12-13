# Bilingual desktop preview and project support

## Goal and scope

Make the Agent Toolroom desktop preview usable in English and Russian. Let
people who find it useful support the project on GitHub. Prepare and publish
the authorized `v0.1.1` prerelease with the existing release process.

## Requirements

- **R1** Settings offers Russian and English. Existing profiles default to
  Russian. Switching updates navigation, catalogue, marketplace, settings,
  help, statuses, notices, dates and accessibility labels immediately and
  persists across restart. Keep source-supplied names and descriptions in the
  language provided by their source. The English marketplace shows the original
  description. Preserve the existing Russian description preference and switch.
- **R2** A compact invitation on the library appears after at least three
  normal desktop sessions and at least 24 hours from the first observed
  session. The user can dismiss it permanently, star the repository or open
  the author's profile. The same links are always available under Settings.
- **R3** Opening GitHub requires an intentional click and uses fixed HTTPS
  destinations for FantaStudio's repository and profile. GitHub handles the
  Star and Follow actions. Store locale, session eligibility and dismissal in
  the local app profile. Preserve existing catalogue, update and MCP behavior.
- **R4** Build and smoke-test macOS ARM64 and Windows x64 for version `0.1.1`.
  Stage checksums and bilingual notes, retain the prerelease flag, publish
  from the verified source revision and check public release links.

## Decisions and reasons

- Use a local renderer language context and translations owned by the UI that
  displays them. Main stores the language and support preference through a
  narrow validated bridge. Use the same locale for formatting and the document
  language.
- Ask for project support in a dismissible library card. GitHub Stars are a
  single toggle, so use a Star action and a Follow action without an in-app
  rating scale or an approval path for only positive responses.
- Use the existing GitHub Actions release pipeline and preserve the previous
  published release. The user separately authorized the public SEO/GEO site
  deployment. Private marketing records stay on the workstation.

## Acceptance scenarios

- **AC-01** covers R1. Launch with a new profile and with an upgraded profile.
  In settings switch to English while the library and marketplace contain data.
  Exercise controls, dialogs and loading and error states, restart and switch
  back. User-supplied text, version and search state remain usable.
- **AC-02** covers R2–R3. Check eligibility before the minimum and at the
  threshold with a disposable profile. Verify the library invitation, keyboard
  navigation, dismissal on restart and permanent settings actions in both
  languages. Exercise both destinations using a controlled launcher and reject
  invalid input at the IPC boundary.
- **AC-03** covers R4. Verify the two packages, checksums, target revision,
  platform launch, release notes and GitHub prerelease state. Verify published
  release and site links separately.

## Verification

Pending implementation and independent acceptance.
