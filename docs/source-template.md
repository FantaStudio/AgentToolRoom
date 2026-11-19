# Electron React Boilerplate provenance

Agent Toolroom starts from [Electron React Boilerplate at
`e5b8242d8b21a4290c3a1f18ae3b64167e9de04a`](https://github.com/electron-react-boilerplate/electron-react-boilerplate/tree/e5b8242d8b21a4290c3a1f18ae3b64167e9de04a).
The original [MIT notice](../THIRD_PARTY_LICENSES.md) accompanies the adapted source
and packaged app.

The stock archive was checked on macOS arm64 using Node.js 24.22.3 and npm 10.8.2.
Its locked installation, `npm run build`, three Jest tests and `npm run test:smoke`
passed. The stock smoke test opened Electron and exercised its example IPC.
The upstream [Test run](https://github.com/electron-react-boilerplate/electron-react-boilerplate/actions/runs/35024358057)
records the template's cross-platform checks for that revision.

The adaptation retains the electron-vite entry points and build output under
`release/app/dist/`, the electron-builder application manifest under
`release/app/`, and Jest. It uses one TypeScript compiler, an FSD renderer,
a single named preload operation and a dedicated origin for the packaged
renderer. The package contains compiled bundles. Dependencies compiled into
those bundles live in the root manifest. Future external native dependencies
belong in the application manifest and need an Electron ABI check. Playwright
tests exercise the Agent Toolroom window and its IPC.
