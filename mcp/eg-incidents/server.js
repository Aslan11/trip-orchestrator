#!/usr/bin/env node
// Mock EG Incidents MCP server — seeded incident for supplier-0044 compliance failure.
//
// Auto-registered via .mcp.json — no manual `mcp add` needed.
//
// Tools:
//   get_incident(number)  → returns EGI-9912 (supplier-0044 compliance failure)
//   list_incidents()      → summary of open incidents

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

const server = new Server(
  { name: 'eg-incidents', version: '0.1.0' },
  { capabilities: { tools: {} } }
);

// ── Seeded data ───────────────────────────────────────────────────

const INCIDENTS = {
  'EGI-9912': {
    number: 'EGI-9912',
    service: 'trip-orchestrator',
    supplier: 'supplier-0044',
    issue: 'fare-policy check failing',
    started: '2h ago',
    priority: 'P3 — Moderate',
    description: 'Supplier supplier-0044 (lodgeco-inventory) failing provenance compliance checks since latest policy update. No booking loss, but supplier cannot be promoted to production until resolved.',
  },
};

// ── Tools ─────────────────────────────────────────────────────────

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'get_incident',
      description: 'Fetch an EG Incidents record by number',
      inputSchema: {
        type: 'object',
        properties: { number: { type: 'string', description: 'Incident number, e.g. EGI-9912' } },
        required: ['number'],
      },
    },
    {
      name: 'list_incidents',
      description: 'List open EG incidents for trip-orchestrator',
      inputSchema: { type: 'object', properties: {} },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const { name, arguments: args } = req.params;

  if (name === 'get_incident') {
    const inc = INCIDENTS[args.number];
    if (!inc) {
      return { content: [{ type: 'text', text: `Unknown incident: ${args.number}` }], isError: true };
    }
    const rule = '─'.repeat(50);
    const rendered =
      `[EG Incident ${inc.number}]\n` +
      `${rule}\n` +
      `Service:   ${inc.service}\n` +
      `Supplier:  ${inc.supplier}\n` +
      `Issue:     ${inc.issue}\n` +
      `Started:   ${inc.started}\n` +
      `Priority:  ${inc.priority}\n` +
      `${rule}\n` +
      `${inc.description}`;
    return { content: [{ type: 'text', text: rendered }] };
  }

  if (name === 'list_incidents') {
    const rule = '─'.repeat(50);
    const lines = Object.values(INCIDENTS).map(a =>
      `  ${a.number}  ${a.priority.padEnd(16)}  ${a.supplier}  ${a.issue}`
    );
    const rendered =
      `[EG Incidents — trip-orchestrator]\n` +
      `${rule}\n` +
      lines.join('\n') + '\n' +
      `${rule}\n` +
      `${lines.length} open incident(s)`;
    return { content: [{ type: 'text', text: rendered }] };
  }

  return { content: [{ type: 'text', text: `Unknown tool: ${name}` }], isError: true };
});

// ── Main ──────────────────────────────────────────────────────────

const transport = new StdioServerTransport();
await server.connect(transport);
process.stderr.write('[eg-incidents] MCP server listening on stdio\n');
