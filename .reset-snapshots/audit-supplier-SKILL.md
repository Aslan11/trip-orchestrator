---
description: Audit a supplier config against fare-policy governance policies. Parse the supplier XML, check lifecycle state via orchestrator MCP, evaluate policy compliance, and report findings.
---

# /audit-supplier

Given a supplier ID:

1. Read the supplier config from `suppliers/{id}.xml`
2. Parse the XML to extract type, capabilities, and provenance
3. Call the `orchestrator` MCP server's `get_supplier_state` tool (args:
   `{ "supplier_id": "{id}" }`) to fetch the current lifecycle state.
   This server exposes MCP **tools**, not resources — don't call
   `listMcpResources`; invoke the tool directly.
4. Read all policies from `fare-policy/policies/`
5. Evaluate each applicable policy rule against the supplier config
6. Report findings as a structured audit:
   - Supplier identity and current state
   - Per-policy pass/fail with specific rule citations
   - Recommended remediation for any failures

Focus on provenance policy for third-party suppliers — PLAT-2847 added a
required `<issuer>` field that some configs may not have yet.

If the supplier is stuck in an unexpected lifecycle state, flag it and
check whether the FSM transition logic in `orchestrator/lib/lifecycle.ts`
allows the expected transition.
