# trip-orchestrator

Demo repo for a Claude Code workshop exploring supplier governance,
lifecycle management, and agentic workflows. Mock data, mock MCP servers,
no external dependencies — designed to work offline as a hands-on
playground.

## Quick start

    git clone https://github.com/Aslan11/trip-orchestrator.git
    cd trip-orchestrator
    npm install                # installs the MCP SDK for the mock servers
    cd orchestrator && npm install && npm test

You should see `5/5 pass`.

Then from the repo root, launch Claude:

    cd ..
    claude

Type `/mcp` to verify the four mock MCP servers (`orchestrator`,
`eg-incidents`, `slack`, `eg-jira`) are connected.

## What's inside

- **orchestrator/** — Lifecycle FSM for supplier state transitions (TypeScript)
- **fare-policy/** — Fare & PCI policies (XML)
- **compliance/** — Audit logic that evaluates suppliers against policies
- **suppliers/** — Supplier configuration files (XML)
- **mcp/** — Four mock MCP servers with seeded data
- **.claude/skills/audit-supplier/** — Example skill pre-installed
- **exercise-guide.md** — Self-serve walkthrough for the workshop exercises

## Exercises

Open `exercise-guide.md` and work through the five exercises:

1. Build a skill (`/onboard-supplier`)
2. Build a hook (auto-audit on edit)
3. Define a custom agent (`impact-scanner`)
4. MCP reconcile (cross-system synthesis)
5. Package it all as a plugin (`eg-toolkit`)

## Reset between sessions

    ./reset-demo.sh              # clear attendee-authored artifacts
    ./reset-demo.sh --presenter  # also install the demo's pci-core hook

## License

MIT — see `LICENSE`.
