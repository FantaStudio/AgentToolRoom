# Feature or correction

Copy this template to `docs/tasks/<feature>.md` before editing product code.
For a follow-up, update the existing feature specification.

## Goal and scope

Record the user request, the problem it solves, and the relevant product surfaces
or supported providers. Link any source material the team can refer to later.

## Requirements

- **R1** Describe the required behavior and its observable result.
- **R2** Describe applicable defaults, limits and failure behavior.

## Decisions and reasons

- Record each decision that affects the workflow, data or architecture, with
  the reason it fits the request. Date decisions that change an earlier one.

## Acceptance scenarios

- **AC-01** covers R1. Given the starting state, perform the user's action and
  describe the result a tester can observe.
- **AC-02** covers R2. Reproduce the relevant edge case or failure and describe
  the expected data and interface state.

## Verification

Record the tested revision, environment, check commands and evidence after
development. For each scenario, record whether it passed, failed, was blocked
or was not run. Include the evidence link or the steps needed to reproduce it.
