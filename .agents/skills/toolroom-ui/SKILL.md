---
name: toolroom-ui
description: Design and verify Agent Toolroom catalogue UI, filters, source editors and details using the installed kit. Use for user-facing UI changes and rendered interaction fixes.
---

# Product UI acceptance

Read the task, current shell and installed kit types/tokens. For an unsettled new
collection, show realistic inspectable alternatives on the same records and
viewport. Record the selected direction before production layout changes.

Establish readable title/section/label/value hierarchy and deliberate accents.
Represent finite domain states with consistent localized labels, semantic icons
and tones. Keep unknown/missing, zero/false, loading, error and inaccessible
distinct. No ornamental dot separators or duplicated facts/counters.

Use native public components by value semantics, including specialized inputs
where supported. Preserve fragment-search behavior. Domain schema validation owns
full-value requirements; avoid accidental browser validation or input coercion.

Icon-only actions need a separate accessible name and exactly one kit tooltip:
pointer hover, keyboard focus, Escape dismissal and normal activation/focus
return. Keep tooltip copy brief. Do not initially focus an incidental close/help
action. Decorative icons next to labels are hidden from assistive technology.

Bound repeated content with an intentional scroll owner. Reserve content/footer
geometry through initial/loading/results/empty/error states. Large filter sets
need a compact applied summary and a bounded editor with draft/apply/cancel.
Personalizable tables need useful order/visibility/reset, stable/required columns
and persistence. One searchable list owns column editing.

Inspect the actual Electron composition at useful widths. Measure computed
spacing/type/rectangles and SVG artwork/stroke bounds, verify contrast, hover,
focus, Escape, keyboard actions and async transitions. Use kit APIs instead of
private DOM/CSS patches. Preserve screenshots and measurements for the inspected
revision. Types or a screenshot alone do not prove interaction acceptance.

Run applicable project checks, React Doctor and independent local Sonar. Relevant
findings or missing/partial analysis block readiness; never hide them behind a
numeric score. Browser mocks prove renderer behavior only, not desktop privileges.
