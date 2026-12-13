# Agent Toolroom on GitHub Pages

## Goal and scope

Give Russian-speaking visitors a public home for Agent Toolroom. Explain the
desktop catalogue, show its workflows with the owner's supplied demos, and
provide a path from downloading and configuring the app to contributing and
supporting it. Publish the site and demos to the connected GitHub repository
with the owner's explicit approval.

## Requirements

- **R1** Explain the problem Toolroom solves, the desktop catalogue, supported
  editors, marketplace, skill maintenance, MCP and local data handling.
- **R2** Show four supplied demos for search, installation, copying and asking an
  AI assistant about weekly skills. Provide in-page playback controls, GIF
  links, a plain-text summary and a timed Russian description per demo.
- **R3** Document installing the published macOS and Windows preview,
  verifying downloads, connecting project and custom sources, setting up MCP
  and managing app and skill updates. Link to the maintained project guides.
- **R4** Explain how to report bugs or send a contribution. Credit the public
  project maintainer and link to GitHub Star and Follow destinations.
- **R5** Serve the content at the repository GitHub Pages project path, with
  keyboard and narrow-screen access to the same sections and actions. Link the
  site from the project READMEs when it is available publicly.

## Decisions and reasons

- Use static HTML and CSS in `site/` to support a dependency-free local preview
  and work without JavaScript. Keep the desktop build and runtime separate.
- Use the project's palette, tray image and screenshot. Use the paired clips
  for opt-in inline playback and expose their GIFs as an alternate view.
- Use the public GitHub display name and account, Mind Terror (@FantaStudio),
  for the maintainer credit. The public profile and release history are the
  source for the attribution.
- Publish only the website directory from the default branch via GitHub Pages
  Actions. Separate the Pages workflow from desktop CI and release workflows.

## Acceptance scenarios

- **AC-01** covers R1. A visitor can identify what Toolroom does, who needs it,
  which editors can be discovered, and how local and public data are handled.
- **AC-02** covers R2. Load the site without autoplay, start and pause each
  supplied demo and open its corresponding GIF. Confirm each recording
  matches the title and contains no private data.
- **AC-03** covers R3. Follow the platform download and checksum links. Find
  the setup steps for sources and all documented MCP clients, and understand
  the separate update paths and their limits.
- **AC-04** covers R4. Navigate to the contribution guide, issue chooser,
  security policy, repository Star action and maintainer profile.
- **AC-05** covers R5. Serve the site over HTTP under `/AgentToolRoom/`. Check
  all local references and page anchors, narrow-screen layout, keyboard focus
  and motion preferences. On GitHub, verify the Pages deployment and its
  public URL after publication.

## Verification

The branch is based on `080bfe4` (current GitHub `main` when implementation
began). Independent acceptance used the finished site files, served at
`/AgentToolRoom/` in an isolated Chrome session on macOS ARM64.

- **AC-01 passed.** The site describes discovery, the editor list, public
  catalogues, maintenance, MCP and local data handling. The content matched the
  product guides.
- **AC-02 passed.** All four no-audio videos started paused, played, paused and
  reached the end. Each GIF matched the corresponding supplied file byte for
  byte. Frame and text review showed example package details and generic paths.
  The inline clips are 1120 × 630 H.264 conversions of the GIFs with the original
  timing. A focused Chrome rerun loaded the four Russian WebVTT tracks,
  exposed the named GIF links and verified playback and pause again.
- **AC-03 passed.** Three release asset requests returned HTTP 200 after
  redirects. The setup, MCP client and update steps matched the product guides.
- **AC-04 passed.** The contribution and security guides resolved. GitHub
  provided the expected repository, profile and issue sign-in destinations.
  The review caught an incorrect English link language attribute. It was
  corrected to the destination language hint `hreflang="ru"`.
- **AC-05 passed locally.** All relative assets and page anchors resolved.
  Checksum disclosure, visible keyboard focus and the skip link worked.
  Independent renders at 320, 390 and 1440 px had no horizontal overflow.
  The main check also covered 768 and 1024 px with scripting disabled and
  reduced motion enabled.
- **AC-05 public deployment pending.** GitHub Pages returned HTTP 404 before
  deployment. GitHub write access requires authentication.

`CHOKIDAR_USEPOLLING=1 npm run check` passed on Node 24.22.3 including types,
zero-warning lint, formatting, architecture and 100 unit tests. Duplication
was 0.21% on `src` and `tests` and 0% on the separate website scan.
`npm run check:react` reported no findings. `actionlint` 1.7.12 passed on
`.github/workflows/pages.yml`.

The standalone SonarQube for IDE 6.3.0 analyzer ran from an isolated
temporary directory with egress disabled. The initial HTML findings were four
missing video description tracks and four GIF link labels. After fixing them,
the final HTML and CSS scan reported zero findings and detected all five
expected findings in the separate HTML/CSS canaries. Run command from the
scratch directory:

```sh
sandbox-exec -f offline.sb python3 check.py scope site/index.html site/styles.css canary/check.html canary/check.css
```

Sonar enables GitHub Actions rules only in connected mode. The workflow was
checked locally with actionlint. Markdown, WebVTT and media are outside this
Sonar analyzer scope.

The Electron build passed. The full desktop run passed 25 of 27 scenarios.
The Marketplace keyboard-focus scenario passed on rerun in both this branch
and an exported base checkout. The application-update scenario failed in
both checkouts at `tests/desktop/shell.spec.ts:2276`: the fixture received
`download` without the subsequent `release` browser action.

For a local preview, serve only the site directory:

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory site
```

The GitHub repository's **Settings → Pages → Source** must be set to **GitHub
Actions**. The Pages workflow publishes changes to the site on `main` and can
also run manually from that branch.
