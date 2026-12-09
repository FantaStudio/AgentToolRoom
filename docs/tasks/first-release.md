# First GitHub release

## Goal and scope

Introduce Agent Toolroom on GitHub and give people an installable first preview.
The user requested a polished README with a logo, status, version and
contributors, and selected MIT for the original project.

## Requirements and decisions

- Keep the version already declared by the desktop app, `0.1.0`. Prepare
  `v0.1.0` as a GitHub prerelease for macOS on Apple Silicon and Windows x64.
- Offer a macOS ZIP, a Windows setup executable and SHA-256 checksums. Use the
  existing Electron build and document the first-install platform warnings.
- Follow [Desktop application updates](app-updates.md) for what readers see
  when the next version is available.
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
3. The ZIP extracts to a launchable macOS arm64 app, and the Windows x64 setup
   installs and launches. Both report `0.1.0`. Verify the SHA-256 of both files
   and confirm the macOS bundle passes the signature integrity check.
4. The GitHub CI workflow uses the pinned Node version and runs the existing
   project checks. The draft GitHub release targets the verified revision and
   contains both downloads, checksums and release notes.
5. The shipped index and refresh sources exclude the specified plugin and
   skill paths. The other covered collections remain searchable offline.

## Bilingual README follow-up

- **R1.** Make the English and Russian READMEs equally easy to find. Put the
  language links at the top of both pages, keeping English at the default
  GitHub entry point and allowing a direct switch to Russian.
- **R2.** Explain why Toolroom was built before the demo. Describe the problem
  of settings spread across editors and projects, and how the searchable local
  library helps people find a tool and its source.
- **R3.** Use the same section order in both languages. Keep the product logo,
  preview status, demo screenshot, supported platforms, installation, and
  project links. Translate the release, status and license badge labels. Link
  the published downloads and checksums from installation so new users can
  reach the right file directly.

### Acceptance scenarios

6. Open either README and switch languages using the first paragraph. In each
   version, read the explanation before the screenshot and confirm that the
   badge labels and sections use the selected language and describe the same
   capabilities and platform limits.
7. Follow the install shortcuts and asset links in both languages. Check the
   heading anchors, images, platform downloads, and checksum link against the
   current public preview. Check that the update guidance distinguishes an
   unsigned Windows download from an in-app update using a trusted key.

## Verification

Record the checked revision, evidence and publication status with the handoff.

### README follow-up (2026-12-09)

Checked the documentation diff against `bffb6d7`.

- **6 passed.** Independent acceptance checked both language switches, the
  purpose above the screenshot, matching section order and translated badge
  labels. Both pages rendered with a local GFM parser. The three Russian SVGs
  passed XML validation.
- **7 passed.** Both pages link to the public `v0.1.0` preview. The local GFM
  check verified 21 local link and image references and all three release file
  URLs per page. Independent acceptance checked the platform and update guidance.

Prettier 3.10.1 passed for the three Markdown files. `git diff --check` passed.
Types, code lint, FSD and dependency checks, tests, builds, React Doctor and
Sonar do not apply to this documentation and badge artwork change.
