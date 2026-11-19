---
name: toolroom-refactor
description: Refactor Agent Toolroom code while preserving observable behavior, module ownership and desktop privileges. Use for extraction, dependency cleanup and structural changes.
---

# Behavior-preserving changes

Identify the actual behavior/contract and affected consumers before editing.
Read public APIs, tests and ownership. State the small structural improvement and
its evidence; do not bundle unrelated cleanup into a feature or fix.

Prefer precise cohesive modules over broad shared abstractions. Domain schemas,
requests and rules stay with their owner. Extract only matching responsibilities
with a small public interface and colocated tests. Use functions for pure work;
objects/services need dependencies, state or lifecycle to justify them.

Preserve identity/evidence semantics, parser compatibility, IPC authorization,
cancellation, watch reconciliation, UI status accents and async geometry. Avoid
unrequested input normalization, flow redesign or scanner scope expansion.

Verify behavior at the layer changed: pure rules, real filesystem fixtures,
SQLite migrations or actual Electron IPC/UI. Run type/lint, architecture,
duplication and applicable Doctor/Sonar checks on the complete task scope.
Inspect diagnostics and the resulting diff. Lower duplication by removing its
cause, not by hiding maintained code or creating an indirection with no owner.
