---
name: toolroom-electron
description: Maintain Agent Toolroom Electron process boundaries, IPC, local metadata privileges and packaging. Use for main, preload, inventory-process and desktop build changes.
---

# Electron application boundaries

Read AGENTS.md and docs/architecture.md. When importing the selected template,
record its upstream SHA/licence and verify its original installation/build/smoke
baseline before adaptation. Keep one electron-vite/electron-builder pipeline.
Choose ownership by process and capability,
not by a frontend FSD folder name.

- Main composes lifecycle, windows and verified IPC handlers. Inventory traversal,
  parsing and storage have their own process/module with cancellation.
- Preload exposes named application operations only. Never expose raw IPC,
  generic channel invocation, filesystem primitives or Electron objects.
- Validate sender, payload and response at process boundaries. Treat outside
  values as unknown until the owning schema narrows them. Unsubscribe cleanly.
- Keep renderer Node integration off, context isolation and sandboxing on, and
  production CSP/navigation/permission handling restrictive. Read current
  Electron documentation before changing these settings.
- Select metadata fields before persistence, IPC and diagnostics. Credentials,
  headers, environment values, raw command arguments and auth-bearing URLs must
  not cross those boundaries. Never execute discovered configuration commands.
- Keep scan generation IDs, bounded concurrency and queues. Failure in one source
  is a partial result with evidence, not a successful empty catalogue.
- Verify native dependencies under the actual Electron ABI and a packaged build.
  A Node test or browser preview alone cannot prove Electron integration.
- Keep release hardening distinct from the instrumented Electron E2E harness;
  document the experimental Playwright Electron API boundary.

Primary sources: Electron Process Model, Security and IPC documentation linked
from docs/architecture.md. Verify APIs against installed types before coding.
