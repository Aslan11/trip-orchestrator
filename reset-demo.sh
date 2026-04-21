#!/usr/bin/env bash
# Reset to fresh-unzip state. Safe to run between sessions.
# Three sibling dirs (orchestrator/fare-policy/compliance) simulate a polyrepo.
# Tests ship GREEN. /audit-supplier skill + agent-teams env var ship pre-installed
# so attendees need zero setup on first unzip.

set -euo pipefail
cd "$(dirname "$0")"

PRESENTER=0
[[ "${1:-}" == "--presenter" ]] && PRESENTER=1

# MCP servers (mcp/*/server.js) depend on @modelcontextprotocol/sdk at the
# repo root. Without it, claude can't spawn them and the Ex4 reconcile demo
# falls back to whatever user-level MCPs the attendee has registered —
# which is definitely not what we want in a customer demo.
if [[ ! -d node_modules/@modelcontextprotocol ]]; then
  echo "→ Installing MCP SDK (first run only)"
  npm install --silent --no-audit --no-fund
fi

echo "→ Restoring CLAUDE.md to TODO template"
cp .reset-snapshots/CLAUDE.md CLAUDE.md

echo "→ Clearing attendee-authored skills (keeping /audit-supplier)"
find .claude/skills -mindepth 1 -maxdepth 1 -type d ! -name 'audit-supplier' -exec rm -rf {} +

echo "→ Restoring /audit-supplier skill"
mkdir -p .claude/skills/audit-supplier
cp .reset-snapshots/audit-supplier-SKILL.md .claude/skills/audit-supplier/SKILL.md

echo "→ Clearing attendee-authored agents"
rm -f .claude/agents/*.md 2>/dev/null || true

echo "→ Clearing attendee-authored plugin (Ex6)"
rm -rf eg-toolkit/

echo "→ Restoring settings.json (agent-teams env var)"
cp .reset-snapshots/settings.json .claude/settings.json
rm -f .claude/settings.local.json

if [[ $PRESENTER -eq 1 ]]; then
  echo "→ [presenter] Installing settings.json WITH pci-core hook (Demo 3)"
  cp .reset-snapshots/settings-presenter.json .claude/settings.json
fi

echo ""
echo "✓ Reset complete. Verify: cd orchestrator && npm test  (expect: 5/5 pass)"
if [[ $PRESENTER -eq 0 ]]; then
  echo ""
  echo "  Presenter? Run: ./reset-demo.sh --presenter  (adds Demo 3's hook)"
fi
