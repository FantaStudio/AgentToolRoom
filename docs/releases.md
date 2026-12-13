# Desktop releases

Publish one `vX.Y.Z` release on
[GitHub Releases](https://github.com/FantaStudio/AgentToolRoom/releases) with
both platform downloads. The numeric version in `package.json` and
`release/app/package.json` must match the tag, including for GitHub prereleases.

## Build and stage the release

1. Run **Release build** in GitHub Actions for the intended source revision.
   Use the macOS and Windows artifacts from the same commit. To build locally,
   use the repository's pinned Node version and `npm ci`, then run
   `npm run package:mac` on an Apple Silicon Mac and `npm run package:windows`
   on a Windows x64 host.
2. Copy the two binaries from `release/build/` or the workflow artifacts into
   an empty staging directory. Use these exact asset names:

   - `Agent-Toolroom-X.Y.Z-macos-arm64.zip`
   - `Agent-Toolroom-X.Y.Z-windows-x64.exe`

3. Use a disposable profile on each target platform. Confirm the application
   version, launch and update check. On Mac, confirm the update's main action
   opens the new ZIP in the browser and the release link opens its GitHub page.
   On Windows, confirm an update without sidecars offers the GitHub release
   page. With optional signing enabled, confirm a signed A-to-B update installs
   and retains profile data. The release workflow checks both packages and
   exercises the Windows NSIS update with a separate fixture key.

For an ordinary release without Windows sidecars, generate checksums for both
binaries in the staging directory:

```sh
version="$(node -p "require('./package.json').version")"
release_dir="$PWD/.local/release/$version"
(
  cd "$release_dir" || exit 1
  shasum -a 256 \
    "Agent-Toolroom-$version-macos-arm64.zip" \
    "Agent-Toolroom-$version-windows-x64.exe" > SHA256SUMS.txt &&
    shasum -a 256 -c SHA256SUMS.txt
)
```

## Optional signed Windows updates

An ordinary build works without a signing key. To offer in-app Windows updates,
keep a dedicated Ed25519 key in the Keychain of an Apple Silicon signing Mac
and embed its public key in each Windows installer. macOS users download and
replace the app manually. Their ZIP uses the published GitHub release without
an appcast or signing key.

The pinned signing CLI comes from Sparkle. On the signing Mac, prepare it and
create a dedicated Keychain account for the first signed Windows release:

```sh
node scripts/prepare-sparkle.mts
sparkle_bin="$PWD/.local/sparkle/bin"
sparkle_account='org.agenttoolroom.desktop.updates'
"$sparkle_bin/generate_keys" --account "$sparkle_account"
"$sparkle_bin/generate_keys" --account "$sparkle_account" -p
```

Set the printed **public key** in the GitHub Actions repository variable
`TOOLROOM_UPDATE_PUBLIC_KEY` before building Windows, or set the same
environment variable on a local Windows build host. Reuse the same Keychain
account for subsequent signed releases. Use separate keys for local tests.
Keep the private key in the signing Mac's Keychain. Windows Authenticode and
macOS Developer ID and notarization are separate operating-system controls.

On the signing Mac, run the following against the exact two release binaries
in an empty staging directory that has no checksums or sidecars yet:

```sh
version="$(node -p "require('./package.json').version")"
release_dir="$PWD/.local/release/$version"
public_key="$("$sparkle_bin/generate_keys" --account "$sparkle_account" -p)"
node scripts/create-release-metadata.mts \
  --dir "$release_dir" \
  --sparkle-bin "$sparkle_bin" \
  --account "$sparkle_account" \
  --version "$version" \
  --public-key "$public_key"
(cd "$release_dir" && shasum -a 256 -c SHA256SUMS.txt)
```

The tool verifies the Windows signature with the supplied public build key
and writes both Windows sidecars and `SHA256SUMS.txt`. Repeat staging and
metadata generation if either installer changes. Upload the sidecars as a
pair. An incomplete pair or invalid signature blocks the in-app install.

## Stage a draft in GitHub Actions

After both manifests agree on the new version and the version commit is merged
to `main`, open **Actions → Release build → Run workflow** and enable
`stage_draft`. Select the prerelease option when the build is a preview. The
same run builds and verifies the macOS and Windows packages, writes
`SHA256SUMS.txt`, and stages the three files on a GitHub release draft targeting
the verified commit.

The notes use GitHub's generated change categories and contributor references.
Review the comparison, call out any behavior changes that need user context,
and keep the macOS first-launch and Windows installer instructions. See the
[v0.1.0 release notes](https://github.com/FantaStudio/AgentToolRoom/releases/tag/v0.1.0#first-launch-on-macos)
for the bilingual Mac instructions. When signing Windows updates, use the
exact draft files, upload both sidecars and replace the draft checksum file
with the generated checksums before publishing.

If staging failed after producing the platform artifacts, use **Re-run failed
jobs** on that run. It reuses the original artifacts and can fill in missing
files. For an asset conflict, compare the build revision and checksums before
making a manual decision.

## Publish and verify

1. Review the draft title, tag, change notes, contributor credits, release
   status, and asset names and digests. Publish the release from GitHub after
   the maintainer approves it.
2. Verify the release and its Mac and Windows downloads from an anonymous
   session. Check discovery from an older installed build for each platform.
3. Watch **Release documentation**, which dispatches **GitHub Pages** from
   `main`. Pages generates both languages, the hosted changelog and the two
   release badges used by the READMEs from the complete published releases.
4. After the Pages run finishes, open the
   [Russian](https://fantastudio.github.io/AgentToolRoom/) and
   [English](https://fantastudio.github.io/AgentToolRoom/en/) site versions.
   Verify the latest downloads and the new entry in release history.

Use **Release documentation → Run workflow** on `main` to retry the sync.
The dry-run option starts a verification-only Pages build. It checks the
generated release data and site output without publishing a Pages artifact.
The latest badges can take time to appear through GitHub's image cache.
