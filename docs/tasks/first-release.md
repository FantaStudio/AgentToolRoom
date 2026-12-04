# First GitHub release

## Goal and scope

Introduce Agent Toolroom on GitHub and give people an installable first preview.
The user requested a polished README with a logo, status, version and
contributors, and selected MIT for the original project.

## Requirements and decisions

- Keep the version already declared by the desktop app, `0.1.0`. Prepare
  `v0.1.0` as a GitHub prerelease for macOS on Apple Silicon.
- Offer an app ZIP and a SHA-256 checksum. Use the existing Electron build and
  document that the preview lacks Apple Developer ID signing and notarization.
- Use the existing logo, a real screenshot with synthetic data, and an English
  README with a Russian counterpart. Keep version, platform and project
  maturity accurate. Link the actual GitHub contributor graph.
- Add MIT licensing for original work, preserve third-party terms and provide
  contribution, support and private vulnerability reporting instructions.
- Exclude the proprietary `openai-developers` collection and Anthropic's
  `doc-coauthoring` description, which has no license at the pinned revision,
  from the shipped Toolroom snapshot and snapshot refresh sources. Keep the
  existing private Git history available for review.
- Run the existing project check in GitHub Actions for pull requests and
  pushes to `main`. Keep release publication manual.

## Acceptance scenarios

1. Visitors can identify the product, its supported release platform and
   status, and find installation, contribution and security instructions.
2. Both READMEs render the logo and real screenshot. The image contains only
   fixture data and no machine-specific paths.
3. The ZIP extracts to a launchable macOS arm64 app with version `0.1.0`. Its
   checksum matches and the app bundle passes the signature integrity check.
4. The GitHub CI workflow uses the pinned Node version and runs the existing
   project checks. The draft GitHub release targets the verified revision and
   contains the ZIP, checksum and release notes.
5. The shipped index and refresh sources omit descriptions without an
   identified redistribution license. The other covered collections remain
   searchable offline.

## Verification

Record the checked revision, evidence and publication status with the handoff.
