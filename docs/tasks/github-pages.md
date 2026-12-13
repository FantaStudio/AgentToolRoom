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
- **AC-05 passed publicly.** The original Pages deployment from `422cacf`
  served all 21 expected files. All four public MP4s played and their
  description tracks loaded in Chrome. The final evidence is in
  [pull request #6](https://github.com/FantaStudio/AgentToolRoom/pull/6).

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

For a local preview of the bilingual site, build and serve only the output:

```sh
node scripts/build-pages.mts
python3 -m http.server 4173 --bind 127.0.0.1 --directory .local/pages
```

The GitHub repository's **Settings → Pages → Source** must be set to **GitHub
Actions**. The Pages workflow publishes changes to the site on `main` and can
also run manually from that branch.

## English site and macOS first launch

The owner asked for an English version with a RU / EN switch like the README,
and for first-launch instructions in the v0.1.0 release notes.

- **R6** Keep the Russian home at `/AgentToolRoom/` and serve a full English
  counterpart at `/AgentToolRoom/en/`. A labelled RU / EN switch is available
  on both pages. Both versions use the same styles, artwork, MP4s and GIFs.
  The English demo descriptions and WebVTT tracks are translated. Each README
  links to the site in its own language.
- **R7** Add first-launch steps in both languages to the site, READMEs and
  published v0.1.0 release notes. The steps apply to the official preview
  whose ZIP matches the published SHA-256. Explain the first launch attempt,
  **Done**, the per-app **Open Anyway** action in macOS Privacy & Security,
  and the final confirmation. Preserve the release's existing assets, tag,
  prerelease status and original information. Keep the guidance in the
  maintainer checklist for future Mac releases with the same signing status.

Use explicit static language URLs so visitors can open, bookmark and switch
languages without JavaScript. A shared document layout owns the header,
language menu and footer. Build both pages from their content with the
project's pinned Node version and no additional dependencies. Publish the
rendered site and shared media as a separate Pages artifact. This keeps
navigation and metadata in sync without adding a browser runtime or changing
the desktop pipeline. Show the macOS steps near the download and link to the
relevant Apple instructions.
[Apple guidance](https://support.apple.com/en-us/102445).

### Acceptance scenarios

- **AC-06** covers R6. Open each path directly below `/AgentToolRoom/` with
  JavaScript disabled, switch both ways with the keyboard and verify the page
  language, current-language indicator, headings, download links, shared
  media and the localised descriptions. The switch stays visible and usable
  on narrow screens.
- **AC-07** covers R7. On both pages and in both READMEs, find the instructions
  after the macOS download. Verify the four actions and checksum guidance
  against Apple's procedure. Open the v0.1.0 release and verify both language
  blocks, the original text, tag, status and download assets. The documented
  exception is specific to Agent Toolroom.
- **AC-08** covers R6–R7. On the public Pages host, verify both language URLs
  and the switch once the workflow has deployed the update. Verify the
  release notes through the public release page.

### Follow-up verification

- **AC-06 passed locally.** On macOS ARM64, isolated Chrome served the generated
  RU and EN pages below `/AgentToolRoom/`. Tab and Enter switched both ways
  with scripting disabled. At 320, 390, 768, 1024 and 1440 px, the pages had
  visible language controls and no horizontal overflow. All four shared MP4s
  played, their GIFs resolved and both sets of WebVTT descriptions loaded.
- **AC-07 passed.** Independent acceptance checked the macOS section in each
  language and both READMEs against Apple's instructions. The public v0.1.0
  notes show both language sections. An anonymous read confirmed the original
  content, tag, prerelease status, asset identities and digests were preserved.
- **AC-08 release notes passed; Pages validation follows deployment.** The
  public release page showed both sets of steps with the official checksum
  link. Record the deployed page and media evidence in the pull request.

The isolated checkout was based on `422cacf`. With Node 24.22.3,
`node scripts/build-pages.mts`, `CHOKIDAR_USEPOLLING=1 npm run check` (100 tests),
`npm run check:react`, and `actionlint .github/workflows/pages.yml` passed.
`jscpd site scripts/build-pages.mts` reported 1.94% duplication.

Standalone SonarQube for IDE 6.3.0 reported zero issues on the shared template,
both content fragments, CSS, the TypeScript builder and both rendered HTML
pages. The offline run detected all eight expected HTML, CSS and TypeScript
canary findings. GitHub Actions YAML was checked with actionlint. WebVTT was
verified through decoded browser tracks. The acceptance scope is the static
site and release documentation.

## Search and AI discovery

The owner authorized publishing the public search changes. The public homepage
continues to explain the desktop catalogue in Russian at `/AgentToolRoom/` and
in English at `/AgentToolRoom/en/`. Give both languages separate titles and
summaries, self-canonicals, reciprocal absolute `hreflang` links and matching
social previews. Use the existing Russian project root as the fallback URL.
Generate `sitemap.xml` from the same two public URLs in the Pages build.

Add localized answers about tool scope, skill copy, and where to check an MCP
connection. The Q&A should match the application's documented workflows. Keep
release metadata, badges, downloads, release history and changelog in the same
build. The public artifact contains rendered site files and approved assets.

- **AC-09** Open both pages after generation. Confirm their canonical URLs,
  locale links, social descriptors, localized answers, keyboard navigation and
  release links. Parse the sitemap and match it to the canonical URLs.
- **AC-10** Verify the committed production deployment and the three public
  routes. Record discovery and webmaster ownership separately from the Pages
  deployment. A working sitemap and accessible page make it eligible for
  crawling. Search engines and AI search choose when to index or cite it.

### Search verification

- **AC-09 passed locally against `4d06ba5`.** The build on Node 24.22.3 used
  published v0.1.0 metadata through the release documentation generator.
  Isolated Chrome verified both locales with scripting disabled at 320, 390
  and 1440 px, keyboard language switching, SEO metadata, all three answers,
  release links, generated badges and changelog. The sitemap parsed and agreed
  with both canonical URLs. Workspace and source paths returned 404.
- **AC-10 pending deployment.** The previous public version served both locale
  pages and returned HTTP 404 for the sitemap.

Prettier, React Doctor and actionlint passed. The scoped site and builder
scan reported 2.09% duplicated lines. Standalone SonarQube for IDE 6.3.0
reported zero issues across the changed builder, template, CSS, two HTML
fragments and both rendered pages. All eight HTML, CSS and TypeScript
positive-control findings were detected. Desktop implementation is outside
this Pages change.
