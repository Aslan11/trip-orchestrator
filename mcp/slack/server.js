#!/usr/bin/env node
// Mock Slack MCP server — seeded Platform Engineering thread about provenance tightening.
//
// Auto-registered via .mcp.json — no manual `mcp add` needed.
//
// Tools:
//   search(query)           → returns matching messages
//   read_channel(channel)   → recent messages from a channel

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

const server = new Server(
  { name: 'slack', version: '0.1.0' },
  { capabilities: { tools: {} } }
);

// ── Seeded data ───────────────────────────────────────────────────

const MESSAGES = [
  {
    channel: 'platform-engineering',
    user: '@jordan',
    time: '2h ago',
    text: 'heads up — we just shipped the provenance-validation tightening (PLAT-2847). might be stricter than we thought, seeing some suppliers fail that passed before.',
    thread: [
      { user: '@casey', time: '1h 45m ago', text: 'which suppliers? anything in prod?' },
      { user: '@jordan', time: '1h 30m ago', text: 'not sure yet. the new check requires <issuer> inside <provenance> for all third-party suppliers. some configs might not have it.' },
    ],
  },
  {
    channel: 'platform-engineering',
    user: '@alex',
    time: '4h ago',
    text: 'supplier-0037 shutdown requested but it\'s stuck in draining. anyone seen this before?',
    thread: [
      { user: '@jordan', time: '3h 50m ago', text: 'weird — the FSM should allow draining → terminated. might be a bug in the transition map.' },
    ],
  },
];

// ── Tools ─────────────────────────────────────────────────────────

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'search',
      description: 'Search Slack messages by keyword',
      inputSchema: {
        type: 'object',
        properties: { query: { type: 'string', description: 'Search query' } },
        required: ['query'],
      },
    },
    {
      name: 'read_channel',
      description: 'Read recent messages from a Slack channel',
      inputSchema: {
        type: 'object',
        properties: { channel: { type: 'string', description: 'Channel name, e.g. platform-engineering' } },
        required: ['channel'],
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const { name, arguments: args } = req.params;

  if (name === 'search') {
    const q = (args.query || '').toLowerCase();
    const hits = MESSAGES.filter(m =>
      m.text.toLowerCase().includes(q) ||
      m.thread.some(t => t.text.toLowerCase().includes(q))
    );
    if (hits.length === 0) {
      return { content: [{ type: 'text', text: `No results for "${args.query}"` }] };
    }
    const rule = '─'.repeat(50);
    const rendered = hits.map(m => {
      let out = `[#${m.channel}, ${m.time}, ${m.user}]\n${m.text}`;
      if (m.thread.length > 0) {
        out += '\n  Thread:';
        for (const t of m.thread) {
          out += `\n    ${t.user} (${t.time}): ${t.text}`;
        }
      }
      return out;
    }).join(`\n${rule}\n`);
    return { content: [{ type: 'text', text: rendered }] };
  }

  if (name === 'read_channel') {
    const ch = (args.channel || '').replace(/^#/, '');
    const hits = MESSAGES.filter(m =>
      m.channel.toLowerCase() === ch.toLowerCase()
    );
    if (hits.length === 0) {
      return { content: [{ type: 'text', text: `No messages in #${ch}` }] };
    }
    const rule = '─'.repeat(50);
    const rendered = hits.map(m => {
      let out = `[${m.time}, ${m.user}]\n${m.text}`;
      if (m.thread.length > 0) {
        out += `\n  ${m.thread.length} replies`;
      }
      return out;
    }).join(`\n${rule}\n`);
    return { content: [{ type: 'text', text: `[#${ch}]\n${rule}\n${rendered}\n${rule}` }] };
  }

  return { content: [{ type: 'text', text: `Unknown tool: ${name}` }], isError: true };
});

// ── Main ──────────────────────────────────────────────────────────

const transport = new StdioServerTransport();
await server.connect(transport);
process.stderr.write('[slack] MCP server listening on stdio\n');
