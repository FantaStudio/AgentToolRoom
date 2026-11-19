---
name: toolroom-fsd
description: Place and review Agent Toolroom React renderer code using incremental FSD. Use for slice ownership, extraction, public APIs and renderer dependency changes.
---

# Renderer FSD

Apply FSD to src/renderer only. Read docs/architecture.md and the current owners
before moving code. Main, preload, inventory and contracts use process/domain
boundaries rather than frontend layers.

Start with app, pages and shared. Page-specific UI, API calls, model and tests
remain in the page. Introduce an entity, feature or widget only when an actual
stable responsibility needs that boundary; two consumers alone are not proof.

Imports move to lower layers through precise public APIs. Same-layer slices stay
independent. Avoid whole-layer barrels, wildcard exports, generic utils folders,
empty layers and arbitrary cross-import escape hatches.

Before shared extraction, identify real consumers, matching contracts and the
owner of schemas, requests and business rules. Keep domain-specific work with its
owner. Pure transformations are functions; dependencies/state/lifecycle may
justify a service or object. Keep implementation, tests and a small public API
together under a name that explains the responsibility.

Run the installed Steiger on the renderer and dependency checks on the complete
application. A warning must be reviewed; never lower severity or disable a rule
to legitimize misplaced code. Installed public APIs/types are the source of truth.

Primary references: https://feature-sliced.design/docs/get-started/overview and
https://feature-sliced.design/docs/reference/layers. These instructions are
project-authored guidance, not a redistributed third-party skill.
