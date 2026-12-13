---
name: toolroom-release
description: Prepare or verify an Agent Toolroom desktop release. Use for version bumps, CI-built release drafts, changelog and contributor credits, and synchronizing the README and GitHub Pages after publication.
---

# Agent Toolroom releases

Read the [release runbook](../../../docs/releases.md) and
[release automation requirements](../../../docs/tasks/release-automation.md).
The same numeric version must be in the app manifests and the public tag.
Treat the GitHub prerelease flag as separate from the numeric version.

1. Prepare the version and changes on a focused branch. Confirm the Git
   revision and the previous published tag. Use the existing **Release build**
   workflow on `main` to stage a draft when authorized. Preserve the native
   Windows and macOS verification jobs.
2. Review the draft against the runbook. Check the two platform assets and
   their digests, the notes and contributor credit, and the per-platform
   launch instructions. For signed Windows updates, attach the verified
   sidecars for that exact installer together. Verify the source revision
   and files again after a retry.
3. Publish only after authorization for this version and approved contents.
   Confirm that the public release exposes the expected asset links and
   notes. Watch **Release documentation**, then **GitHub Pages**. Verify that
   both READMEs and site locales point to the newest eligible release and
   that the changelog includes the published version once.
4. For a failed documentation update, diagnose the first failed step and
   rerun **Release documentation** from `main` using the runbook. Reuse the
   existing release and assets. Respect repository branch protection.

The workflow uses published GitHub information for versions and contributor
credits. Put explanatory edits in the release notes or in hand-written
documentation outside the generated blocks. Keep draft staging and public
publication separate.
