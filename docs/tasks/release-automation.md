# Release preparation and documentation sync

## Goal and scope

Give maintainers a reusable release skill and a repeatable workflow. A release
offers the verified macOS Apple Silicon ZIP, Windows x64 installer and checksums,
credits the people who contributed, and appears in both READMEs and both
GitHub Pages locales after publication.

## Requirements

- **R1** Use the existing Release build matrix at a single verified revision.
  An explicit run on `main` may prepare a GitHub release draft for the
  version in the desktop manifests. Supply one macOS ZIP, one Windows
  installer and `SHA256SUMS.txt`. A partial retry can add missing assets
  from the same revision and must reject an existing published release,
  a mismatched tag, or conflicting bytes.
- **R2** Populate the draft with GitHub-generated release notes and compare
  links, contribution credit from public GitHub attribution, and installation
  guidance, including the first Mac launch. Distinguish a stable release
  from a prerelease. Keep the existing optional Windows signing-sidecar
  process available for the exact built installer.
- **R3** After the maintainer publishes a complete release, rebuild the
  GitHub Pages site from published release metadata and notes. Both site
  languages show the latest supported version, both platform downloads,
  and links to previous releases. Both READMEs show current version and
  status from badge files served by Pages and link to the current downloads.
  Publish a generated changelog alongside the site. Preserve prior manual
  history and link to the full GitHub release archive.
- **R4** Repeating publication sync is safe. Select the highest complete
  numeric `vX.Y.Z` release, including a GitHub prerelease, while ignoring
  drafts and incomplete or incompatible entries. Record every eligible
  published version so a later run can recover a skipped event. A manual
  run on `main` retries sync or Pages deployment.
- **R5** Provide a repository-scoped `toolroom-release` skill and a maintainer
  runbook. Keep publication a maintainer action after reviewing the verified
  assets and draft notes. Deploy the workflow without producing a new app
  version as part of this task.

## Decisions and reasons

- Reuse the same macOS and Windows build and verification jobs. Only an
  explicitly requested draft job receives release write permissions.
- Use GitHub's generated release notes for reviewed changes, authors and new
  contributors. Credit publicly associated GitHub accounts from the
  comparison when available. Derive dates, status and download links from
  published release evidence.
- Keep the repository's required pull requests and Pages branch policy.
  After a release event, dispatch the Pages workflow explicitly on `main`
  with the GitHub Actions token. The Pages build generates the current
  badges, downloads, release history and changelog from validated GitHub
  data. The READMEs consume these stable URLs. This works with the
  repository's current PR policy and requires no workflow write access to
  repository contents. Maintainers can retry from the Actions tab.
  [GitHub release events](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#release),
  [GitHub token events](https://docs.github.com/en/actions/concepts/security/github_token#when-github_token-triggers-workflow-runs).
- The Pages artifact contains rendered pages, the published changelog and
  approved assets. Keep the current desktop updater and platform checks.

## Acceptance scenarios

- **AC-01** Exercise staging with fixture Mac and Windows files. The expected
  archives and checksums are generated. Missing, mismatched and conflicting
  assets or source versions fail. The draft's notes include the release
  comparison, contributors and platform setup.
- **AC-02** Run a publication fixture containing the existing preview,
  multiple releases out of order, an incomplete higher version and a draft.
  Both locale builds and their README badges use the latest complete version.
  The hosted changelog includes each eligible version once, with its
  published notes and contribution credit. A second run produces the same
  files.
- **AC-03** Run a Pages build from the initial real v0.1.0 manifest. Both
  language switches, demos, existing downloads and macOS instructions work.
  Release links and history render using the same metadata.
- **AC-04** Verify Actions workflow structure and the skill instructions.
  Verify the published site and configuration while keeping the current app
  release as v0.1.0. Exercise the future-release workflow with fixtures or a
  read-only/manual sync of the existing release, with no draft publication
  in this task.

## Verification

- **AC-01 passed on fixtures.** An isolated mock GitHub CLI exercised stable
  and preview draft creation, contribution notes, both platform assets,
  checksum generation, safe repeat and partial retry. Conflict cases covered
  file bytes, published releases, stale tags, missing assets and a source
  outside the history of `main`. Rejections made no mock write calls.
- **AC-02 passed on fixtures.** Two out-of-order API pages included stable
  and preview rows plus draft, malformed and incomplete rows. Numeric order,
  both locale badges and download URLs, and exactly-once changelog entries
  matched the expected release. A repeated build produced the same file bytes.
- **AC-03 passed on the real v0.1.0 metadata.** The site generated both locales
  and the preview badges. The browser check covered keyboard locale switching
  without JavaScript at widths from 320 to 1440 px, the asset links and demos,
  and the macOS launch instructions. The hosted changelog contains the
  authored first preview and its published notes.
- **AC-04 local checks passed.** The built-in skill validator, actionlint for
  all three workflows and React Doctor passed. The checkout base was
  `f6c09c0`. Node 24.22.3 was used for the fixture and site commands.
  `npm run check` passed (100 tests). The changed site and release code check
  reported about 1.7% duplication. Offline Sonar analyzed nine inputs across
  the three TypeScript scripts, the HTML sources, CSS and both generated
  pages with zero findings and eight detected positive controls.

Public verification of the deployed Pages site and the Actions runs is
recorded in the release automation pull request.
