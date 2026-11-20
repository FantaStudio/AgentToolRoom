# Code quality review

## Local checks

Run `npm run check` for strict TypeScript, typed ESLint, Prettier, module
boundaries, duplicate code and unit tests. The local pre-commit hook runs
the same command. `npm run lint` includes selected recommended SonarJS rules
for cognitive complexity, equivalent branches and expressions, nested
conditionals and redundant control flow. The project pins the open-source
plugin in `package-lock.json`. The lint runs inside ESLint using the project's
TypeScript configuration. [SonarJS](https://www.npmjs.com/package/eslint-plugin-sonarjs)

Run `npm run lint:idioms -- <files>` to surface optional chaining and shorthand
assignment suggestions during review. With no paths, ESLint checks the project.
Treat warnings from this command as review evidence. Check the returned value,
property writes and operand evaluation before applying a suggestion.

SonarQube Community Build is a free option for teams that want self-hosted
dashboards, analysis history and a shared quality gate. Agent Toolroom uses
the ESLint integration for its everyday, standalone npm workflow.
[SonarQube Community Build](https://www.sonarsource.com/products/sonarqube/downloads/)

## TypeScript and JavaScript idioms

- Use a direct condition for a value typed `boolean`, such as `if (ready)`.
  Keep exact comparisons when they distinguish domain states. For a
  `boolean | undefined`, `enabled === false` can mean explicitly disabled.
- Use `?.` for optional access and calls. Use `??` and `??=` when the fallback
  applies only to `null` or `undefined`. Keep a falsy check when `0`, `false`,
  or an empty string are part of its intent. The typed lint rule allows `||`
  on nullable primitives for these cases. Review explicit guards and ternaries
  in context because a rewrite can change how often a property is read.
  Preserve grouping when combining `??` with `&&` or `||`. Check whether the
  result must carry an explicit `null` through an optional access.
- Use `+=`, `-=`, `++` or `--` for clear, equivalent updates. Check the value
  returned by prefix and postfix forms before using them inside expressions.
  Keep evaluation count and side effects the same when changing assignments.
- Prefer `find`, `some`, `every`, `Set` and `Map` when they describe the job
  directly. Keep a loop when it makes early exits, work limits, ordering or
  async behavior clearer. Use early returns to make independent cases easy
  to follow. Keep names that explain a domain condition.
- Validate boundary data as `unknown` and narrow it with a schema or a real
  type guard. Trace errors, a retry and partial failure before simplifying
  branching. A shorter expression is useful when it clarifies the contract.

## Reviewer procedure

The parent passes the task, its base and actual revision or worktree, the
expected behavior and the checks already run. Review in read-only mode.

1. List the complete task diff against its base. Include staged, unstaged and
   task-owned untracked source. Separate unrelated work using the task scope.
   Identify entry points and divide the review into related groups of files.
2. Read each changed block in its owning function and follow the relevant
   callers, types and tests. Check real input domains, branches, errors,
   async ordering and any necessary compatibility for existing data.
3. Check responsibility and dependency direction against `docs/architecture.md`.
   Retain Electron's main, preload, inventory and renderer boundaries. Keep
   page logic in its owning FSD slice and validate IPC at the existing boundary.
4. Review the mechanical diagnostics and run `npm run lint:idioms -- <files>`
   for the TypeScript files under review. Confirm suggestions in the actual code.
   Find meaningful duplicated decisions, state or parsing, unnecessary wrappers,
   long dependency chains and code that obscures who owns an operation.
   Compare the smallest useful simplification with the existing behavior.
5. Report actionable findings by priority with `file:line`, the concrete issue,
   its impact, the smallest correction and a focused check. Mark optional
   follow-ups as such. State the files and paths reviewed, the checks run and
   any material gaps. A scoped review with no findings may say so directly.

Use the project role `quality-reviewer` after implementation and local checks,
before handoff of a code change. The main agent owns fixes and the final retest.
The same role can be invoked directly for a review of a specified module or diff.
