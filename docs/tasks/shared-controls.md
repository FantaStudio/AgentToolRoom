# Shared selection fields and dismissible panels

## Requirements

- **R1** Use one selection field for the provider in Sources, both fields
  in Copy to provider, and the package, provider and destination fields in
  Marketplace. Preserve their labels, options, selected values, disabled
  states and dependent destination resets.
- **R2** Give the trigger an inset chevron and the options a single visual
  treatment. Keep the label and current value readable. Fit the list to
  the viewport with scrolling for longer lists and wrapped paths. Support
  pointer selection and Radix keyboard selection.
- **R3** Dismiss an open selection list and both floating library source
  panels with an outside click or Escape. Preserve interaction inside
  the open surface. Escape restores focus to the trigger. An outside
  action in the library remains usable.
- **R4** Clicking outside the idle copy window dismisses it and returns
  focus to the originating action inside the inspector. When a selection
  list is open, the first outside dismissal closes the list and leaves
  the copy form available.

## Decisions

- Use the existing shadcn setup and the installed Radix Select primitive
  in a shared field. Use the existing Radix Popover behavior for the
  floating source diagnostics and attached-project list. Native disclosure
  remains appropriate for resources displayed inline.
- Use Radix click-away, focus and keyboard behavior for the option lists
  and floating source panels. Render them through a portal to fit the
  Electron viewport. Preserve existing form actions and data.
- Handle the copy dialog's own backdrop explicitly. An interaction that
  starts while a selection list is open belongs to the list. Once the list
  is closed, clicking the backing surface of the idle dialog closes it.

## Acceptance scenarios

- **AC-01** Open Sources and Copy to provider at 400 and 1,040 px.
  Confirm matching trigger geometry and an inset chevron. Use pointer
  and keyboard to choose a provider and a destination. Verify the
  underlying copy and source registration use the selected value.
- **AC-02** Install a package through Marketplace using the same field.
  Select one package from a multi-skill repository, then a provider
  and a project. Confirm the selected values survive the expected
  preview and switching behavior.
- **AC-03** Open diagnostics and attached folders. Click on the panel,
  click outside, and reopen with the keyboard. Verify no clipping at
  400 px, outside dismissal, Escape focus return and continued access
  to the underlying library. Exercise the same actions for a select
  list inside Sources or Copy to provider.
- **AC-04** Open the copy window at 400 px. Click the bottom part of its
  backdrop after dismissing the selection list and verify that
  the inspector stays open and focus returns to its copy action.
  Verify dismissal from an open nested list closes it first.

## Verification

Product source revision `6197f9d`. Native tests ran in Electron 45.3.4
on macOS arm64 with isolated application profiles and temporary files.

- **AC-01 passed.** Sources and Copy use the same styled field. Verified
  the inset chevron, pointer and keyboard selection, source registration
  and provider-dependent destination reset. Long paths fit the field and
  remain available in the option list.
- **AC-02 passed.** Independent acceptance selected the second package
  with the keyboard and confirmed its provider, project and precise
  installed file. The form retained its selection on a tab switch.
- **AC-03 passed.** Independent acceptance at 400 and 1,040 px checked
  the complete labels, floating panel bounds, clicks inside and outside,
  Escape, and focus returned to the trigger. Clicks on other library
  controls still activate those controls.
- **AC-04 passed.** The independent retest clicked the same lower
  backdrop point that reproduced the original problem at 400 px.
  It verified dismissal and focus return. With the Select open, the
  first outside click closed the list and the next dismissed Copy.
  The order also passed at 1,040 px. A confirmed copy wrote the expected
  bytes to the selected temporary destination.

See the [desktop regressions](../../tests/desktop/shell.spec.ts) for
the keyboard, geometry, pointer target and filesystem assertions.

The final `npm run check` passed 39 Jest tests along with strict types,
lint, formatting and architecture checks. Playwright passed all 13
Electron scenarios on the production build. React Doctor 0.9.23
reported zero diagnostics. Standalone Sonar checked 53 source and
test files against `de7afe2` with zero findings. Markdown is outside
the supported analysis languages. The local macOS arm64 bundle passed
`codesign --verify --deep --strict` and started with an isolated profile.
