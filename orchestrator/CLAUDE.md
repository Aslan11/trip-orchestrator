# orchestrator

The lifecycle FSM for supplier state management.

States: `registered → active → draining → terminated` (one-way, no backward
transitions, no skipping states).

Transition rules live in `lib/lifecycle.ts`. Tests: `npm test`.

## orchestrator MCP server

The sibling `mcp/orchestrator/` directory exposes the current state of
every supplier via MCP. Auto-wired through `.mcp.json`.

Exposes **tools** (not resources) — call directly, skip
`listMcpResources`:
- `get_supplier_state(supplier_id)` → current lifecycle state + last
  transition + any notes
- `list_suppliers()` → one-line summary of every known supplier
<!-- What states can a supplier be in? What transitions are valid? -->
<!-- Where do the transition rules live? -->
<!-- How do you run the tests? -->
