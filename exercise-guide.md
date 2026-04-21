# Exercise Guide

Self-serve walkthrough for all five exercises. Open this when you get stuck.
Each exercise has a **why** (what you're learning) and a **how** (the steps).

All commands assume your working directory is `trip-orchestrator/`.
Confirm with `ls` — you should see `orchestrator/`, `fare-policy/`,
`compliance/`, and `suppliers/` as siblings.

**First-time setup.** Run this once, from the repo root, before launching
Claude for the first time:

    npm install

That pulls the MCP SDK the four mock servers (`orchestrator`,
`eg-incidents`, `slack`, `eg-jira`) depend on. Skip it and every project
MCP will fail to connect — check with `/mcp` inside Claude.

---

## Exercise 1 — Build a skill (12 min)

**Why:** The demo showed `/audit-supplier` checking an existing supplier — reading
its XML, evaluating it against policies, reporting compliance. Now you build
the inverse: `/onboard-supplier` scaffolds a *new* supplier config from scratch.
It creates the XML, sets provenance (required for third-party suppliers), registers
it, and then runs `/audit-supplier` to verify its own output. Same fare-policy
rules, constructive direction. The skill that checks and the skill that creates
are two sides of the same domain expertise.

**Done when:** `/onboard-supplier rate-shopper --third-party` creates a valid
`suppliers/rate-shopper.xml` AND `/audit-supplier rate-shopper` passes on it.

### Step 1: Study the shape

Before writing the skill, learn what a valid supplier config looks like and
what the audit actually checks.

**The shipped skill** — same structure yours will follow:

    cat .claude/skills/audit-supplier/SKILL.md

Note the frontmatter, the numbered `## Steps`, the `## Constraints`, and the
`## References`.

**An internal supplier** (minimal required fields):

    cat suppliers/supplier-0037.xml

**A third-party supplier** (provenance shape):

    cat suppliers/supplier-0044.xml

**The audit rules** — what your output has to satisfy:

    cat compliance/lib/audit.ts

Read the regex checks. Two rules apply: `pci-core` requires a `<capabilities>`
block with at least one `<capability>`. `provenance` (PLAT-2847) requires
third-party suppliers to declare both `<origin>` and `<issuer>` inside
`<provenance>`.

### Step 2: Create the skill directory

    mkdir -p .claude/skills/onboard-supplier

### Step 3: Write the skill

Create `.claude/skills/onboard-supplier/SKILL.md` with this content:

    ---
    name: onboard-supplier
    description: Scaffold and register a new supplier configuration
    ---

    Given a supplier name (arg 1) and optional `--third-party` flag, create
    a compliant supplier configuration that passes `/audit-supplier`.

    ## Steps

    1. Create `suppliers/{{$1}}.xml` following the template below.
    2. Set `<type>` based on whether `--third-party` is in the args:
       - no flag → `<type>internal</type>`, provenance origin `internal`,
         issuer `platform-eng`
       - `--third-party` → `<type>third-party</type>`, provenance origin
         `vendor`, issuer **must be provided** — prompt the user for it if
         not supplied
    3. Pick two plausible `<capability>` entries based on the supplier
       name (e.g. `rate-shopper` → `shop-rates`, `compare-partners`).
    4. Set `<initialState>registered</initialState>` — never any other state.
    5. Run `/audit-supplier {{$1}}` immediately and report the result.

    ## Template

    ```xml
    <?xml version="1.0" encoding="UTF-8"?>
    <supplier id="{{$1}}">
      <name>{{$1}}</name>
      <type>internal|third-party</type>
      <capabilities>
        <capability>...</capability>
        <capability>...</capability>
      </capabilities>
      <provenance>
        <origin>internal|vendor</origin>
        <issuer>...</issuer>
      </provenance>
      <initialState>registered</initialState>
    </supplier>
    ```

    ## Constraints

    - Third-party suppliers without `<issuer>` WILL fail `/audit-supplier`
      (PLAT-2847 regression — don't skip the field).
    - Supplier `id` and `<name>` must match the filename stem, kebab-case.
    - Never set `<initialState>` to anything except `registered`.
    - Never invent fields outside the template — only `<origin>` and
      `<issuer>` live inside `<provenance>`. No `<certified-date>`, no
      `<scope>`, nothing the audit doesn't recognize.

    ## References

    - suppliers/supplier-0001.xml  (internal example)
    - suppliers/supplier-0044.xml  (third-party example — missing issuer, deliberately)
    - compliance/lib/audit.ts      (the regex checks your output has to pass)
    - orchestrator/lib/types.ts    (SupplierConfig TypeScript interface)

### Step 4: Try it

    /onboard-supplier rate-shopper --third-party

Claude should prompt you for an issuer (or pick one like `rate-partners`),
write `suppliers/rate-shopper.xml`, then automatically invoke
`/audit-supplier` to confirm it passes.

### Step 5: Verify independently

    /audit-supplier rate-shopper

Should report all policies `pass` with no violations.

**Stuck?**

- Skill not autocompleting → restart Claude in the `trip-orchestrator/` directory.
- Wrong location → must be `.claude/skills/onboard-supplier/SKILL.md` (a directory
  with SKILL.md inside), NOT `.claude/skills/onboard-supplier.md`.
- Frontmatter missing → the `---` block at the top is required. Without it,
  Claude won't recognize the file as a skill.
- Skill creates the XML but doesn't self-verify → tighten step 4 in your
  SKILL.md — make the `/audit-supplier` call explicit, not optional.

---

## Exercise 2 — Build a hook (8 min)

**Why:** The demo's hook was a wall — `PreToolUse` that blocked edits to
policy files before they happened. Now you build the other side: `PostToolUse`
that verifies *after*. Every time a supplier XML is edited, your hook
automatically fires `/audit-supplier` on that file. Not a gate — a safety net.
The edit goes through, but compliance is verified immediately.

**Done when:** Edit any `suppliers/*.xml` → see `/audit-supplier` fire automatically
in the transcript.

### Step 1: Open settings

    cat .claude/settings.json

Fresh unzip ships just `{"env": {...}}` — no `hooks` block yet. If the demo
already ran with `--presenter`, you'll also see a `PreToolUse` block guarding
`pci-core.xml` — that's fine, you're adding `PostToolUse` alongside it.

### Step 2: Add the PostToolUse hook

Edit `.claude/settings.json` and add a top-level `"hooks"` object (or extend
the existing one) so it contains a `PostToolUse` entry. The hook should:

- Match the `Edit` tool via `matcher`
- Filter to paths ending in `suppliers/.*\.xml$` via the command body
- Emit an `additionalContext` hint so Claude runs `/audit-supplier` next turn

Full block — copy this verbatim:

    "hooks": {
      "PostToolUse": [
        {
          "matcher": "Edit",
          "hooks": [
            {
              "type": "command",
              "command": "jq -r '.tool_input.file_path // empty' | grep -q 'suppliers/.*\\.xml$' && echo '{\"additionalContext\":\"The file just edited is a supplier config. Run /audit-supplier on it to verify compliance.\"}' || echo '{}'"
            }
          ]
        }
      ]
    }

**Why this shape:** the matcher is tool-name only — file-path filtering has
to happen inside the command. `jq` pulls `.tool_input.file_path` from the
hook's stdin JSON. `grep -q` matches paths ending in `suppliers/*.xml`
(absolute paths from CC include the dir prefix, so no `^` anchor). On a
match, we emit JSON with `additionalContext`; Claude reads that on the next
turn and typically acts on it. On a miss, we emit `{}` — a no-op.

Mirror-image of the demo: that hook emitted `{"decision":"block", ...}` to
stop a write. Yours emits `{"additionalContext": ...}` to suggest a
follow-up. Same wrapper, different payload.

### Step 3: Restart Claude

    exit

Then relaunch:

    claude

Hooks load at session start. If you edit `settings.json` mid-session, the
change won't take effect until you restart.

### Step 4: Test it

Ask Claude to make a small edit to any supplier XML:

    > Add a comment to suppliers/supplier-0037.xml

Watch the transcript — after the edit completes, you should see `/audit-supplier`
fire automatically.

**Stuck?**

- Hook not firing → did you restart Claude after editing `settings.json`?
  Hooks only load at session start.
- Pattern doesn't match → remember, Claude Code passes **absolute** file
  paths (e.g., `/Users/you/trip-orchestrator/suppliers/supplier-0037.xml`). Your
  pattern `suppliers/.*\.xml$` needs to match the END of the path. Don't
  anchor with `^`.
- JSON syntax error → run `cat .claude/settings.json | python3 -m json.tool`
  to validate the JSON before restarting.

---

## Exercise 3 — Define a custom agent (10 min)

**Why:** The skill you built in Exercise 1 runs when you *type its name*.
Agents run when Claude *reads your question* and decides a specialist is the
right tool for the job. You invoke a skill; Claude delegates to an agent.
Different muscle.

The task: build an `impact-scanner` agent that answers *"if we change this
rule, who fails?"* It reads the proposed policy change, fans out across every
supplier in the fleet, and returns a blast-radius report. With three
suppliers on disk it's a toy; imagine three hundred and you see why it's an
agent and not a skill. You don't want every supplier's XML in your main
context — you just want the verdict.

**Done when:** You ask Claude to run `impact-scanner` against a proposed
rule change and the subagent reads every supplier and returns a PASS /
FAIL / BORDERLINE list.

### Step 1: Create the agent file

    mkdir -p .claude/agents

Create `.claude/agents/impact-scanner.md` with this content:

    ---
    name: impact-scanner
    description: Assess the blast radius of a proposed fare-policy or pci-core rule change. Given a hypothetical tightening or loosening of a policy, reads every supplier config in suppliers/ and reports which ones would pass, which would fail, and which sit on the edge. Use when someone asks "if we change X, who breaks?" or "what's the impact of requiring Y?" or "who in the fleet doesn't satisfy Z?"
    tools: Read, Grep
    ---

    You are the impact-scanner agent. Given a proposed change to a
    fare-policy or pci-core rule, determine the blast radius: which
    suppliers pass under the new rule, which fail, and which sit on the
    edge needing human judgment.

    ## Steps
    1. Restate the proposed change in one sentence so it's unambiguous
       (e.g. "Require `<certified-date>` on every supplier where
       `<type>` is `third-party`").
    2. Read the relevant existing policy in
       `fare-policy/policies/` (usually `pci-core.xml` or
       `provenance.xml`) to understand the current baseline.
    3. Read EVERY file in `suppliers/` — use Grep to enumerate, then
       Read each. Do not sample; do not read just one.
    4. Evaluate each supplier against the proposed rule.
    5. Partition the fleet:
       - **PASS** — already compliant, no change needed
       - **FAIL** — would violate the new rule; cite the missing/conflicting field
       - **BORDERLINE** — rule applicability is ambiguous (optional field
         interpreted strictly, unusual `<type>`, etc.) — flag for review
    6. For each FAIL, suggest the minimum edit that would bring the
       supplier into compliance.

    ## Output format

    Keep it compact — return exactly this shape:

        Proposed change: <one-sentence restatement>

        PASS (N):   supplier-0001, supplier-0037, ...
        FAIL (M):
          - supplier-0044  missing <certified-date>; add inside <provenance>
          - ...
        BORDERLINE (K):
          - supplier-0091  <type> is "partner" — not covered by current rule wording
          - ...

        Verdict: M suppliers need changes before this lands.

### Step 2: Test it — run the agent by name

    > Use the impact-scanner agent: if we require <certified-date> on every
    > third-party supplier, who in the fleet would fail?

Watch for the subagent spawn indicator in the UI. When it returns, you
should see the fleet partitioned into PASS / FAIL / BORDERLINE with
concrete fix suggestions.

### Step 3: Bonus — natural-language delegation

The `description:` field is how Claude *picks* an agent when you don't
name one. Prove yours works by asking the same question without naming
the agent:

    > If we require <certified-date> on every third-party supplier, who
    > in the fleet would fail?

If your description is good, Claude reads it, matches the question, and
spawns `impact-scanner` on its own — no slash command, no agent name.
**This is the difference between a skill and an agent.** A skill waits
for you to type its name. An agent gets picked up when you ask a
question that fits its description. Both invocation paths work.

If Claude *doesn't* auto-delegate, your description is too narrow or too
vague — rewrite it with more of the phrases a reviewer would actually
ask ("who breaks", "blast radius", "impact of requiring X").

**Stuck?**

- Agent not found → must be `.claude/agents/impact-scanner.md` (not
  `.claude/skills/`). Agents and skills live in different directories.
- Claude not auto-delegating → the `description:` is how Claude decides
  when to spawn the agent. If yours just says "scan suppliers," Claude
  won't connect it to a question phrased as "who fails?". Put the
  natural-language phrases you want to trigger on INTO the description
  — reviewer questions like "what's the impact," "who breaks," "blast
  radius."
- Claude reads one supplier and answers → the prompt body didn't insist
  on the full fan-out. Tighten step 3 ("Do not sample; read every file
  in suppliers/").
- Output too long → prompt body says "keep it compact" and shows the
  exact shape. Claude usually honors format examples — if it's
  verbose, your example shape isn't concrete enough.

Keep this agent — you'll package it into your `eg-toolkit` plugin in Exercise 5.

---

## Exercise 4 — MCP reconcile (12 min)

**Why:** This is the real value of MCP — cross-system synthesis. Three systems
each have a piece of the puzzle. EG Incidents has the *what* (compliance
failures started 2 hours ago). Slack has the *hunch* (someone shipped a
provenance change). EG Jira has the *why* (the story, the PR, the new required
field). No single source gets you to root cause. Claude pulls from all three
and assembles the picture.

**Done when:** Claude names the EG Jira story (PLAT-2847), identifies the new
required `provenance.issuer` field that caused the regression, and proposes
either adding it to `supplier-0044.xml` or relaxing the compliance check.

### Step 1: Confirm MCP servers are loaded

The three MCP servers — `eg-incidents`, `slack`, and `eg-jira` — are wired
via `.mcp.json` (shipped in the zip). MCP servers only connect at session
start, so restart Claude:

    exit
    claude

Verify they're connected:

    > What MCP servers are available?

You should see all three listed.

### Step 2: Paste the prompt

    EG Incidents shows supplier-0044 compliance failures —
    started ~2h ago. Check Slack for any recent discussion about
    compliance changes, pull the relevant EG Jira story, tell me
    what shipped that broke this, and propose a fix.

Watch the tool calls — Claude should hit all three MCP servers, not read
local files. The alert isn't in a file — it's in the external systems.

### Step 3: Evaluate the synthesis

Claude should connect the dots:
- **EG Incidents** → supplier-0044 failing compliance checks since ~2h ago
- **Slack** → someone mentions shipping a provenance schema change
- **EG Jira** → PLAT-2847 added a required `provenance.issuer` field
- **Synthesis** → supplier-0044's XML predates the new requirement; it
  doesn't have `issuer` in its provenance block

The fix is either adding the field to the supplier's XML or making it
optional in the compliance check (depending on policy).

**Stuck?**

- `.mcp.json` not loaded → restart Claude (`exit` then `claude`). MCP
  servers only connect at session start.
- Claude reads files instead of calling MCP → nudge it: *"the alert isn't
  in a file — check EG Incidents via MCP."* The data lives in the mock
  servers, not on disk.
- Only hitting one server → the prompt asks for all three explicitly. If
  Claude shortcuts, ask: *"what does Slack say about this?"* or *"is there
  an EG Jira story?"*

---

## Exercise 5 — Package it (8 min)

**Why:** You built a skill, a hook, a custom agent. Right now they live in
`.claude/` — local to this repo, local to you. A plugin bundles them so the
next engineer gets your two and a half hours of work with one
`claude plugin install`. This is the EG Platform Guild mechanism: encode →
distribute → curate. You're doing step two right now.

**Done when:** `claude plugin validate eg-toolkit` returns a green check, and
the plugin contains your `onboard-supplier` skill and `impact-scanner` agent.

### Step 1: Scaffold the plugin directory

    mkdir -p eg-toolkit/.claude-plugin eg-toolkit/skills eg-toolkit/agents

Plugins are auto-discovered by directory structure — `skills/`, `agents/`,
`hooks/`, `mcp/` are found automatically. No registration files.

### Step 2: Copy your skill

    cp -r .claude/skills/onboard-supplier eg-toolkit/skills/

### Step 3: Copy your custom agent

    cp .claude/agents/impact-scanner.md eg-toolkit/agents/

### Step 4: Write the manifest

Create `eg-toolkit/.claude-plugin/plugin.json`:

    {
      "name": "eg-toolkit",
      "description": "Supplier governance + audit workflow for trip-orchestrator",
      "author": { "name": "EG Platform Guild" }
    }

Three fields. That's the whole manifest. Everything else is auto-discovered
from the folder structure.

### Step 5: Validate

    claude plugin validate eg-toolkit

Green check → you have a shippable plugin.

**Stuck?**

- `validate` not found → make sure you're running this from the
  `trip-orchestrator/` directory (where `eg-toolkit/` is a child).
- Skill not detected → check the path is `eg-toolkit/skills/onboard-supplier/SKILL.md`
  (a directory with SKILL.md inside, mirroring `.claude/skills/`).
- Agent not detected → must end in `.md` and live directly in `eg-toolkit/agents/`.
- `plugin.json` rejected → check it's valid JSON. Trailing commas break it.

**Next (Monday):** Your PostToolUse hook from Exercise 2 lives inline in
`.claude/settings.json`. Plugins ship hooks as shell scripts in
`eg-toolkit/hooks/`. Extract the command into `eg-toolkit/hooks/auto-audit.sh`,
add a `hooks.json` reference, ship v1.1. The next engineer inherits your
governance safety net by default.
