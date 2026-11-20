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
- Let Radix own click-away, focus and keyboard behavior. Render options
  and floating panels through a portal to fit the Electron viewport.
  Preserve existing form actions and data.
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

Pending implementation and native Electron acceptance.
