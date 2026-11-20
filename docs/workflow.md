# Working on a task

## Intake and decisions

Read the user's original request, the relevant owning modules and AGENTS.md.
Record scope, unknowns and acceptance conditions in a small task file under
`docs/tasks/`. Use a local task file until the user connects an issue tracker.

Small clear low-risk changes need a short scope statement. Changes to process
boundaries, data identity, adapter contracts, migrations or substantial user flows
need a concise decision/delta proposal. Reuse approvals already given; reopening
them is not a routine task step. Preserve later user corrections.

For an unsettled new collection, compare realistic rendered layouts before
production UI work. Start from the current app when one exists. Record the chosen
direction and tradeoffs, not just an attractive screenshot.

## Implementation

When importing the selected template, record its source SHA/licence and first
verify its unmodified baseline. Keep build-system changes, dependency updates and
product changes reviewable as separate coherent steps.

Work in focused local branches and coherent increments. Read the relevant skill
from `.agents/skills/`; its name/description and the routing in AGENTS.md explain
when it applies. Keep dependencies, tests and public API with the owning module.

Add tests for material behavior/risk and regressions. Avoid tests that mirror
source wording or require real personal credentials/configuration. Automated
tests run in disposable homes and user-data directories. Real user discovery is
a separately identified manual acceptance scenario.

Keep an accurate record of implementation and evidence. Run affected fast checks
during iteration and the complete task scope before a verified milestone.

## Verification and independent acceptance

Run `npm run check` for types, lint with SonarJS, formatting, architecture,
duplication and unit tests. Run `npm run check:react` and `npm run test:desktop` for the React
analysis and real Electron smoke. When packaging changes, build with
`npm run package:dir` and launch the resulting app. Record the independent local
Sonar CLI command, its analysis mode and whole task scope against the confirmed
base commit, including new files. A standalone Sonar run uses local rules.

If the development shell cannot use a native file watcher and Steiger returns
`EMFILE`, run `CHOKIDAR_USEPOLLING=1 npm run check` to use polling. Steiger runs
the same FSD rules in both modes.

Before ready delivery:

1. Audit the whole task against the original requirements and checklist. When a
   task adds, changes or removes a user-facing capability, update
   [product features](features.md) in the same task. Describe how to use each
   capability and any limits that affect the user.
2. Run the actual mandatory checks on final source, including committed and new
   task files. Inspect findings and fix relevant issues.
3. Delegate a quality pass to `quality-reviewer` for changes to source or quality
   tooling. Give the reviewer the complete task scope and check results. Use
   [the review procedure](quality-review.md) to resolve findings and verify fixes.
4. Run independent acceptance with `toolroom-qa`. A separate tester receives original
   requirements and the exact revision, not the implementer's preferred verdict.
   Where delegation is unavailable, disclose the limitation.
5. Inspect the real Electron composition and package when affected. A browser
   preview with a mock bridge does not prove Electron IPC, filesystem access or
   native packaging. Record that boundary explicitly.
6. Preserve the evidence and report actual pass/fail/blocked/not-run results.

Missing tools, partial analysis, unreviewed findings and failed checks block a
ready claim. Fix causes without excluding maintained code, inventing coverage,
disabling checks or accepting unrelated server issues on behalf of the user.

## Local Git and checkpoints

Git is local for the current project. No remote, push, GitHub issue creation,
publication or release is authorized. Save coherent work locally before a long
phase and at least every 30 minutes of active editing. Label unfinished
checkpoints; a checkpoint does not claim acceptance. Normal hooks apply.

When a remote is connected by the user, make its branch/review/checkpoint policy
an explicit new decision. Do not inherit corporate delivery requirements merely
because an agent also works in another repository.

## Finishing

Report changed behavior, how it was verified, unresolved limits and the local
commit. Keep task/PR descriptions short; verification details belong in evidence
and the work report. Documentation-only work states why source analyzers do not
apply. No CI or server Quality Gate is claimed before one is configured and run.
