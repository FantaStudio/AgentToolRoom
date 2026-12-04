# Desktop releases

Publish both installers on the existing
[Agent Toolroom GitHub Releases](https://github.com/FantaStudio/AgentToolRoom/releases)
page. Use one `vX.Y.Z` release for macOS on Apple Silicon and Windows x64.
The stable numeric version in both package manifests must match the tag,
even when GitHub marks the release as a prerelease.

## Prepare the signing account

Use the repository's pinned Node version and `npm ci`. On the macOS release
machine, install the Xcode command line tools and prepare the pinned
Sparkle tools with `node scripts/prepare-sparkle.mts`.

Choose a dedicated Sparkle Keychain account for this project. On the first
release, create the key with `.local/sparkle/bin/generate_keys --account <label>`.
Reuse that account for subsequent production releases. Keep the private key in
the release machine's Keychain. The build jobs use only the public key.

```sh
sparkle_bin="$PWD/.local/sparkle/bin"
sparkle_account='org.agenttoolroom.desktop.updates'
export TOOLROOM_UPDATE_PUBLIC_KEY="$("$sparkle_bin/generate_keys" --account "$sparkle_account" -p)"
```

The public key in each installer must match the Keychain account used to sign
its update. Use a separate account and feed for test installations. Sparkle and
the Windows updater authenticate updates with this key. An Apple Developer ID
or a Windows Authenticode certificate, if available, is separate publisher
signing for the operating system.

## Build and stage the release

1. Verify the source revision and check that `package.json` and
   `release/app/package.json` have the intended version. Use the same revision
   and `TOOLROOM_UPDATE_PUBLIC_KEY` for both builds.
2. Run `npm run package:mac` on macOS with Apple Silicon and
   `npm run package:windows` on the Windows x64 build host. Copy the results into
   an empty staging directory. Expected asset names are
   `Agent-Toolroom-X.Y.Z-macos-arm64.zip` and
   `Agent-Toolroom-X.Y.Z-windows-x64.exe`.
3. Use a disposable profile for the first-install and application update checks
   on each target platform. For updates, start with an older installed build
   that trusts the test signing key. Check that the signed update installs and
   preserves profile data, and that tampered metadata and downloads are
   rejected. Confirm the expected app version after restart. Record the
   checked source revision and artifact checksums.
4. On the macOS signing machine, run the following against the exact two
   binaries intended for release. Existing sidecars and checksums are not
   overwritten. Use a clean staging directory when rebuilding.

```sh
version="$(node -p "require('./package.json').version")"
release_dir="$PWD/.local/release/$version"
node scripts/create-release-metadata.mts \
  --dir "$release_dir" \
  --sparkle-bin "$sparkle_bin" \
  --account "$sparkle_account" \
  --version "$version" \
  --public-key "$TOOLROOM_UPDATE_PUBLIC_KEY"
(cd "$release_dir" && shasum -a 256 -c SHA256SUMS.txt)
```

The tool verifies the Windows signature with the supplied public build key
before staging the two Windows sidecars and `SHA256SUMS.txt`. A signature is
for specific bytes. Rebuild the metadata whenever either binary changes.

## Generate the signed macOS feed

Generate the feed in a separate directory containing only the final macOS ZIP.
The app loads the signed `appcast.xml` from the `updates` branch of
`FantaStudio/AgentToolRoom`. Generate the feed for the new version without
deltas.

```sh
appcast_dir="$(mktemp -d)"
cp "$release_dir/Agent-Toolroom-$version-macos-arm64.zip" "$appcast_dir/"
"$sparkle_bin/generate_appcast" --account "$sparkle_account" \
  --download-url-prefix "https://github.com/FantaStudio/AgentToolRoom/releases/download/v$version/" \
  --maximum-deltas 0 "$appcast_dir"
"$sparkle_bin/sign_update" --account "$sparkle_account" --verify "$appcast_dir/appcast.xml"
```

Inspect the version, enclosure URL and signature before publishing. Any edit
to the generated XML requires regenerating or re-signing it. Sparkle needs the
archive enclosure signature and the signed appcast.

## Publish and verify

1. Create a draft release targeting the checked revision. Upload both
   installers, `SHA256SUMS.txt`, and the Windows
   `.update.json` and `.update.json.sig` sidecars together. Check the uploaded
   names, sizes and digests against the local files, then publish the release.
   The Windows updater discovers versions from published releases, including
   prereleases. A visible but incomplete pair of sidecars makes the newest
   Windows update unavailable.
2. Confirm that the published assets are reachable from the intended client.
   Then push the signed `appcast.xml` to `updates` in the same repository.
   Use a separate checkout of that branch with a normal fast-forward push.
   If `updates` does not yet exist, initialize it in an empty temporary
   checkout with `git init -b updates`, add the existing repository as the
   remote and make the initial commit containing only `appcast.xml`.
   Sign the feed before any push.
3. Read back the public feed URL
   `https://raw.githubusercontent.com/FantaStudio/AgentToolRoom/updates/appcast.xml`.
   Confirm it contains the same signed bytes and correct ZIP URL. Check
   Windows update discovery from a previously installed test build or record
   the platform blocker.

The update feed and release assets must be accessible without credentials to
serve ordinary public users. Publishing on a private repository only makes
the release visible to its authorized users. Keep the first-install warnings
accurate for both operating systems.

[Sparkle publishing guide](https://sparkle-project.org/documentation/publishing/)
