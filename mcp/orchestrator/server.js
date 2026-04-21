#!/usr/bin/env node
// Mock Orchestrator MCP server — lifecycle state for any supplier.
//
// Auto-registered via .mcp.json — no manual `mcp add` needed.
//
// Tools:
//   get_supplier_state(supplier_id)  → returns current lifecycle state
//   list_suppliers()                  → summary of all known suppliers

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

const server = new Server(
  { name: 'orchestrator', version: '0.1.0' },
  { capabilities: { tools: {} } }
);

// ── Seeded data ───────────────────────────────────────────────────

const SUPPLIERS = {
  'supplier-0001': { id: 'supplier-0001', name: 'rate-validator', state: 'active', lastTransition: '6h ago' },
  'supplier-0037': { id: 'supplier-0037', name: 'booking-router', state: 'draining', lastTransition: '4h ago', note: 'shutdown requested — transition to terminated has not occurred' },
  'supplier-0044': { id: 'supplier-0044', name: 'lodgeco-inventory', state: 'active', lastTransition: '12h ago' },
};

// ── Tools ─────────────────────────────────────────────────────────

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'get_supplier_state',
      description: 'Get the current lifecycle state of a supplier',
      inputSchema: {
        type: 'object',
        properties: { supplier_id: { type: 'string', description: 'Supplier ID, e.g. supplier-0037' } },
        required: ['supplier_id'],
      },
    },
    {
      name: 'list_suppliers',
      description: 'List all known suppliers and their current states',
      inputSchema: { type: 'object', properties: {} },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const { name, arguments: args } = req.params;

  if (name === 'get_supplier_state') {
    const supplier = SUPPLIERS[args.supplier_id];
    if (!supplier) {
      return { content: [{ type: 'text', text: `Unknown supplier: ${args.supplier_id}` }], isError: true };
    }
    const rule = '─'.repeat(50);
    let rendered =
      `[Orchestrator — ${supplier.id}]\n` +
      `${rule}\n` +
      `Name:            ${supplier.name}\n` +
      `Current state:   ${supplier.state}\n` +
      `Last transition: ${supplier.lastTransition}\n`;
    if (supplier.note) rendered += `Note:            ${supplier.note}\n`;
    rendered += rule;
    return { content: [{ type: 'text', text: rendered }] };
  }

  if (name === 'list_suppliers') {
    const rule = '─'.repeat(50);
    const lines = Object.values(SUPPLIERS).map(a =>
      `  ${a.id}  ${a.state.padEnd(12)}  ${a.name}${a.note ? '  ⚠' : ''}`
    );
    const rendered =
      `[Orchestrator — all suppliers]\n` +
      `${rule}\n` +
      lines.join('\n') + '\n' +
      `${rule}\n` +
      `${lines.length} supplier(s)`;
    return { content: [{ type: 'text', text: rendered }] };
  }

  return { content: [{ type: 'text', text: `Unknown tool: ${name}` }], isError: true };
});

// ── Main ──────────────────────────────────────────────────────────

const transport = new StdioServerTransport();
await server.connect(transport);
process.stderr.write('[orchestrator] MCP server listening on stdio\n');
