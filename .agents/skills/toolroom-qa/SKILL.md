---
name: toolroom-qa
description: Independently accept Agent Toolroom changes against original requirements. Use for task acceptance across catalogue behavior, adapters, Electron IPC and UI; ordinary unit-test authoring is separate.
---

# Independent task acceptance

The primary agent delegates one acceptance pass to an independent tester when
delegation is available. Give the original user requirements/corrections, current
task file, exact checkout/revision, environment, permitted data and evidence
location. Do not supply an expected verdict, suspected bugs or the implementer's
previous green result. A delegated tester performs the pass without redelegation
or changing product code during the initial run. If independence is unavailable,
state that limit rather than claiming an independent pass.

Read the original requirements before inspecting subject implementation. Record
a compact test plan with IDs, requirement links, setup, actions and observable
expectations first. Distinguish requirements, standing rules and exploration.
Preserve the initial plan; add later cases without rewriting expectations to fit
observed behavior.

Use synthetic homes/configuration and isolated app user data for automated runs.
Use the actual Electron application for IPC, process privileges and packaging.
Renderer tests with a mock bridge have a separate, narrower scope. Exercise real
pointer/keyboard interactions for relevant UI requirements in toolroom-ui.

For each case record pass, fail, blocked or not-run, with revision, transport and
evidence. A suspected issue is not a reproduced failure. Repeat a failure from
clean state, distinguish product/test/environment causes, and do not fix the
product midway through the first run. Missing environment is blocked, not pass.

Return a concise report with executed coverage, reproduced deviations,
ambiguities and limitations. The owner checks evidence, fixes justified issues
under the existing implementation authorization and reruns the affected cases.
Do not create external issues or publish results without explicit authorization.
