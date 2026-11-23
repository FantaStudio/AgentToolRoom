# Bundled Toolroom skill catalogue

## Goal and scope

Search a Toolroom-maintained skill index without spending a query on a remote
marketplace. The initial snapshot covers selected public collections from
Anthropic, OpenAI and Vercel. The user approved a local TypeScript indexer and
the same snapshot for the marketplace and MCP. Keep delivery local.

## Requirements

- **R1** Keep the initial repository and skill-directory list under version
  control. `npm run catalogue:refresh` reads the public Git trees and the
  `name` and `description` front matter in the selected `SKILL.md` files.
  Project the source repository, path, commit and blob hash. Include GitHub
  repository stars when supplied. The snapshot contains listing metadata.
- **R2** Reuse valid metadata when the path and blob hash agree with the
  previous snapshot. Read new and changed blobs, remove deleted paths, and
  write the new snapshot atomically. Retain the previous snapshot on a fetch,
  integrity or output failure. Skip and count definitions that fail the
  existing skill metadata or package checks.
- **R3** Ship the snapshot with the app. Select **Каталог Toolroom** in the
  marketplace source filter to browse it offline with the existing search,
  category filters, count, pagination, and repository-star sorting. A card
  shows the publisher and links to the indexed `SKILL.md` revision. The
  usual install preview loads and verifies that revision from GitHub. Its
  update tracking follows the upstream repository's default branch.
- **R4** The mixed marketplace view includes the snapshot. Use **Основные
  источники** where the skill filter is available. Live SkillsMP and Anthropic
  Skills are available when selected explicitly. The main mix avoids querying
  SkillsMP and repeating the dedicated Anthropic feed already indexed here.
  The skills.sh weekly install ranking continues to use its published weekly
  counts. Repository stars describe repositories.
- **R5** `toolroom_marketplace_search` uses the bundled index by default for
  `kind: skill`. `source: toolroom` selects it explicitly, including from
  `kind: all`. `source: all` searches the usual mixed sources. `source:
skillsmp` opts in to that public feed. Search returns original links and
  the matching snapshot count. The exported Toolroom guide explains this use.

## Decisions and reasons

- A versioned JSON snapshot serves the renderer through the existing typed IPC
  and shares the same discovery adapter with stdio MCP. Search works with the
  installed snapshot, without a hosted service. A maintainer refreshes the
  source snapshot and rebuilds for this first version.
- Reuse the existing GitHub tree, blob verification, YAML and installer
  logic. Keep skill instructions and package files at the publisher. The
  installation recipe pins the snapshot commit and its origin tracks the
  default branch for future updates.
- Use `anthropics/skills` under `skills/`, the current `openai/plugins` curated
  developer collections listed in the source file, and
  `vercel-labs/agent-skills` under `skills/`. OpenAI directs users to its
  plugins repository for current examples. The configured paths exclude test
  fixtures, templates and unselected plugins. [Anthropic skills](https://github.com/anthropics/skills),
  [OpenAI skills migration](https://github.com/openai/skills),
  [OpenAI plugins](https://github.com/openai/plugins),
  [Vercel skills](https://github.com/vercel-labs/agent-skills),
  [Agent Skills format](https://agentskills.io/specification),
  [GitHub tree API](https://docs.github.com/en/rest/git/trees#get-a-tree)

## Acceptance scenarios

- **AC-01** Refresh from the three real collections. Compare a sample of
  names, descriptions and exact source links with their pinned files. Run a
  second refresh and observe unchanged blobs reused. In an isolated fixture,
  change one file, delete another and provoke a denied or corrupt file fetch.
  Verify reuse, deletion, and preservation of the last good snapshot on error.
- **AC-02** With outbound requests unavailable, select **Каталог Toolroom**
  in the actual Electron app. Filter by name, description and category, page
  the results with a stable count and inspect the source link. Check narrow
  window and keyboard access using the existing source menu. Verify the main
  mix avoids SkillsMP and explicit selection still uses it.
- **AC-03** Launch packaged MCP with an isolated profile. Search a known skill
  with the default skill scope and with `source: toolroom`, compare titles
  and links to the snapshot. Check limits and invalid kind/source inputs.
  Run without reaching an external catalogue in the bundled search.
- **AC-04** Resolve and install a bundled skill using the established
  confirmation. Verify the exact commit used for installation, the recorded
  upstream default-branch tracking, and the resulting library entry in an
  isolated profile. Package and reopen the ordinary local app.

## Verification

- **AC-01 passed in the implementation checks.** Two live runs collected
  19 Anthropic, 39 OpenAI and 9 Vercel descriptions. The second reused all
  67 accepted Git blobs. One non-regular OpenAI definition did not enter the
  snapshot. A separate sample from each publisher matched both its Git blob
  hash and the projected description. A synthetic refresh read only the edited
  and added definitions, dropped a deleted path and kept the exact last good
  JSON on a corrupt upstream response. The synthetic zero-star count survived.
- **AC-02 passed in the Electron regression.** The main mix skipped SkillsMP.
  With external calls controlled, the bundled source needed no network through
  paging, filtering and description search in a 400 px window. The built-in
  card exposed its pinned source link. Explicit SkillsMP selection reported
  the simulated limit. The narrow renderer screenshot is in the desktop output.
- **AC-03 passed in both native stdio protocol tests and the signed app.** With
  macOS outbound connections denied for the MCP process, skill-only and
  explicit bundled searches returned the same Vercel listing and commit link.
  Selecting SkillsMP under those conditions reported its network failure.
- **AC-04** The resolution regression verified the snapshot commit request
  and the default-branch tracking field. Independent signed installation and
  opening the ordinary profile are pending.

`CHOKIDAR_USEPOLLING=1 npm run check` passed with 62 unit tests and 0.25%
line duplication. All 24 Electron Playwright scenarios passed. Full React
Doctor 0.9.23 reported zero diagnostics. Standalone Sonar CLI 6.3.0 analyzed
all 16 changed TypeScript files against `ef149b3` without findings. The
supported-file hashes matched the final content. The macOS arm64 package
passed strict signature verification, and all 14 distribution files matched
the signed archive. Logs, raw sample checks and captures are in
`.local/skill-catalogue/`.
