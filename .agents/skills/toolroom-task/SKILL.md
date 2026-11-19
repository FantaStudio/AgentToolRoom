---
name: toolroom-task
description: Carry an Agent Toolroom development task from original requirements through implementation, evidence and a local Git milestone. Use for project implementation and fixes, without external tracker or publication actions.
---

# Local task workflow

Read AGENTS.md, docs/workflow.md, the current task and original user corrections.
Reuse the current task/approval; do not create another record for every related
experiment. Keep acceptance conditions concrete and scope grounded in owning code.

Small clear changes need a short scope statement. Material unknowns in process,
data or user-flow contracts need a concise decision proposal. Reuse approvals;
reassess only when the scope/uncertainty actually changes. A requirements decision
does not select an unsettled new UI layout.

Implement a coherent increment with the relevant toolroom-electron, toolroom-fsd,
toolroom-ui or toolroom-refactor guidance. Verify meaningful behavior and project gates
on the final whole task diff. Audit the original requirements before toolroom-qa
independent acceptance. Fix justified findings and retest affected behavior.

Preserve local Git milestones before long phases and at least every 30 minutes
of editing. Label unfinished checkpoints, honor normal hooks and report actual
check status. No remote/push/issues/release are authorized for this project.

Final handoff names changed behavior, evidence, limitations and local SHA. Missing
tools, partial analysis and relevant findings block a ready claim. Do not present
planned commands, browser mocks or documentation-only checks as a tested product.
