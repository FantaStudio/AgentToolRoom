# Connect Agent Toolroom to AI clients

## Goal and scope

A person who installs Agent Toolroom can give an AI assistant the product
context and let a local MCP client consult public marketplace data on demand.
The example question asks for popular skills over the last week. The user
delegated the integration and interface choices. See the existing
[marketplace requirements](marketplace.md) for ordering and source semantics.

## Requirements

- **R1** Open **Настройки → ИИ-агенты**. Choose Codex, Cursor, VS Code or
  Claude Code and copy setup for the current app executable. Show where the
  copied command or configuration goes and confirm the copy. Copy standalone
  Markdown product context for a chat that accepts pasted text.
- **R2** A configured local MCP client launches the packaged executable as a
  subprocess and discovers read-only tools. The MCP session works with the
  desktop window open or closed and ends when the client disconnects. Remove
  the temporary runtime profile at normal exit, including early disconnects.
  Keep the connection available for a supported protocol-version retry. The
  normal desktop instance keeps its independent lifecycle.
- **R3** Expose `toolroom_context`, `toolroom_marketplace_search` and
  `toolroom_weekly_skills`. The context explains library discovery, provider
  setup, skill actions, marketplace installation and what each tool can answer.
  Search returns a bounded selection of public packages by search term and
  package type with available source metrics, a link per result and source
  failures. Search for MCP servers requires at least three characters, as the
  registries require. Tool input cannot specify a path, command or URL to fetch.
- **R4** The weekly tool ranks the entries with valid weekly charts on the
  initial public skills.sh all-time leaderboard page by the latest published
  weekly bucket. Return the publisher, installs, listing link, coverage,
  number of entries compared and fetch time. Distinguish this published
  sample from a complete leaderboard and its bucket from a rolling seven-day
  window. Report unavailable or rate-limited data explicitly.
- **R5** Keep the exported context static and generic. MCP data access covers
  public catalogue information. Settings copy a connection only after user
  action. Native client installation and Toolroom installation actions keep
  their existing confirmation flows.

## Decisions and reasons

- Use the official TypeScript MCP server SDK and stdio. The UI and remote
  clients can share the public adapters. A local client can start it without
  opening Toolroom or installing an additional runtime. Electron packaging
  keeps its existing fuses. A separately hosted HTTP gateway would need a
  deployment and account model. Clipboard context serves clients that only
  need the product guide.
  [MCP transports](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports)
- On macOS, Chromium can write `Local State` during native teardown after
  Electron's quit event. Reclaim the generated profile after the process has
  exited. Cleanup uses a fixed bounded command and receives only the owning
  process ID and its generated temporary directory.
- Put the connection in the existing Settings sheet. Codex, VS Code and Claude
  Code get the client's documented add command. Cursor gets `mcpServers` JSON.
  Setup is scoped to the local installation and preserves existing client
  settings until the user applies it. Keep the setup panel within its current
  native sheet and use its existing fields and buttons.
  [Codex](https://developers.openai.com/codex/mcp),
  [Cursor](https://cursor.com/docs/mcp),
  [VS Code](https://code.visualstudio.com/docs/agents/reference/mcp-configuration),
  [Claude Code](https://code.claude.com/docs/en/mcp)
- Reuse `MarketplaceDiscovery` and the verified chart parser. A bounded
  read of the public all-time page supplies many weekly charts in one response.
  The public trending list represents 24-hour activity. The documented v1 API
  requires a Vercel OIDC token. Preserve the actual source and sampling scope
  in MCP output and rate-limit repeated reads.
  [skills.sh leaderboard](https://www.skills.sh/),
  [skills.sh API](https://www.skills.sh/docs/api)

## Acceptance scenarios

- **AC-01** covers R1 and R5. Use the native Settings sheet at desktop and
  400 × 430 px. The integration card encloses its actions while the sheet
  scrolls. Select each client with mouse and keyboard, copy its setup, and
  verify its format with a path containing spaces and shell punctuation.
  Change client and verify copy feedback belongs to the selected client.
  Verify the context copy and Escape/focus return with no app data in the text.
- **AC-02** covers R2 and R3. Launch the signed executable as a real MCP
  subprocess with the window closed, then while the desktop is running. Do a
  handshake and list the tools. Read context and search. Verify stdout is
  protocol messages, launch settings stay scoped and end-of-input stops the
  subprocess. Reject a two-character query scoped to MCP servers. Confirm
  normal window startup and process isolation. Disconnect as soon as the tool
  list arrives and verify the temporary profile directory is removed. Retry an
  unsupported protocol version with a supported one on the same connection.
- **AC-03** covers R3–R5. Rank a fixture with different total and weekly order,
  zero, bad and duplicate charts. Reject bad limits and expose an outage
  explicitly. Include charted rows through the end of the bounded page, even
  when the strongest entry is past the 250th row. Read the live public ranks
  and verify chosen entries with their charts and links. Confirm the response
  says which entries it covers.

## Verification

Pending implementation and acceptance.
