# Code quality tooling

- [x] Run free, local TypeScript code-smell analysis in `npm run check`.
- [x] Check idiomatic conditions, nullish and optional access, assignment
      operators and meaningful complexity without changing behavior.
- [x] Register a project quality reviewer and invoke it before delivery.
      Record an initial scoped review with concrete findings and evidence.
- [x] Verify the analyzers catch representative issues and accept equivalent
      code that preserves meaningful values.

## Verification

The tooling diff against `a1ebed2` was checked on macOS with Node 24.22.3.
The work includes the developer toolchain and reviewer instructions.

- `CHOKIDAR_USEPOLLING=1 npm run check` passed the two TypeScript projects,
  ESLint, Prettier, Steiger, dependency-cruiser and all 24 Jest tests. The
  active local pre-commit reran the checks. jscpd reported one existing clone
  and 0.13% duplicated lines.
- `npm run lint:idioms` checked 65 project files with zero findings. Isolated
  ESLint cases detected SonarJS branch duplication and cognitive complexity,
  a redundant boolean comparison and a nullable object fallback.
- Independent acceptance checked `ed8f26e`. The synthetic negative
  cases failed strict lint as expected. The advisory pass produced warnings
  while keeping file hashes intact. The 24 edge assertions retained explicit
  null, false, zero, an empty string and getter/setter effects. These cases
  reproduced unsafe optional-chain and assignment suggestions on the first
  candidate and passed the strict gate after the suggestions became advisory.
- The separate reviewer reproduced a nullish suggestion that omitted
  parentheses for a mixed `||` and `&&` expression. The final strict profile
  accepts that expression and still catches an ordinary nullable object
  fallback. Three runtime assertions covered the mixed expression.
- `npm run check:react -- --json` used React Doctor 0.9.23 and scanned 66 files
  with zero diagnostics. `npm run test:desktop` built the app on `ed8f26e` and
  passed all eight Playwright cases in real Electron. Subsequent edits cover
  lint configuration and documentation. The independent launch was blocked by
  sandbox restrictions on both the base and the first candidate.
- `workflow.py sonar check --repo "$PWD" --base a1ebed2 --format json` used
  local Sonar 6.3.0 in base scope. The changed TypeScript file `eslint.config.ts`
  matched the reported content hash and had zero issues. Markdown, JSON and
  TOML are outside that scanner's language coverage.

The project TOML and YAML profiles parsed. The Codex CLI smoke could locate
the role file and lacked a selector for dispatching the named role. A separate
subagent used the same review procedure successfully. Cursor role discovery
was checked at the file level.

`npm audit --package-lock-only` also reported the existing moderate `minimatch`
advisory through the new development dependency. The advisory URLs were the
same on the base and candidate lockfiles.
[Advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249)

## Initial application review

A separate reviewer examined two existing application paths at `a1ebed2`
using synthetic data.

- An abnormal GitHub lock entry can produce a URL rejected by the snapshot
  schema. The baseline scan succeeded with a valid row and failed when the
  malformed row was added. Apply the existing URL validation to every source
  type and cover a mixed lockfile in a focused test.
  [Source parser](../../src/inventory/skill-locks.ts)
- The check started from an individual skill card uses the entire catalogue.
  In two checks with 25 distinct mocked GitHub targets, the last target hit
  the limit both times. A check scoped to the selected skill can retain the
  global request cap and the previous results for other skills.
  [Update checker](../../src/main/skill-updates.ts)
