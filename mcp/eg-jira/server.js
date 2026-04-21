#!/usr/bin/env node
// Mock EG Jira MCP server — seeded story PLAT-2847 (provenance issuer field).
// EG Jira is Expedia Group's internal Jira environment for Story/Defect management.
//
// Auto-registered via .mcp.json — no manual `mcp add` needed.
//
// Tools:
//   get_story(key)       → returns an EG Jira story/defect
//   search_stories(query) → returns matching stories

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

const server = new Server(
  { name: 'eg-jira', version: '0.1.0' },
  { capabilities: { tools: {} } }
);

// ── Seeded data ───────────────────────────────────────────────────

const STORIES = {
  'PLAT-2847': {
    key: 'PLAT-2847',
    summary: 'Add required provenance.issuer field',
    status: 'Done',
    merged: '3h ago',
    reporter: 'jordan',
    assignee: 'casey',
    pr: 'touched orchestrator/lib/compliance.ts — added check for <provenance><issuer> element',
    description: 'All third-party supplier configs must now declare issuer within the provenance block. This is a tightening of the existing provenance policy. Third-party suppliers without an <issuer> element will fail compliance checks.',
  },
  'PLAT-2801': {
    key: 'PLAT-2801',
    summary: 'supplier-0037 stuck in draining state',
    status: 'Open',
    merged: null,
    reporter: 'alex',
    assignee: null,
    pr: null,
    description: 'supplier-0037 (booking-router) was sent a shutdown signal and transitioned to draining, but never reached terminated. Lifecycle FSM may not allow draining → terminated. Needs investigation.',
  },
};

// ── Tools ─────────────────────────────────────────────────────────

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'get_story',
      description: 'Fetch an EG Jira story or defect by key',
      inputSchema: {
        type: 'object',
        properties: { key: { type: 'string', description: 'Story key, e.g. PLAT-2847' } },
        required: ['key'],
      },
    },
    {
      name: 'search_stories',
      description: 'Search EG Jira stories and defects',
      inputSchema: {
        type: 'object',
        properties: { query: { type: 'string', description: 'Search query' } },
        required: ['query'],
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const { name, arguments: args } = req.params;

  if (name === 'get_story') {
    const story = STORIES[args.key];
    if (!story) {
      return { content: [{ type: 'text', text: `Unknown story: ${args.key}` }], isError: true };
    }
    const rule = '─'.repeat(50);
    let rendered =
      `[${story.key}] ${story.summary}\n` +
      `${rule}\n` +
      `Status:    ${story.status}${story.merged ? `, merged ${story.merged}` : ''}\n` +
      `Reporter:  ${story.reporter}\n`;
    if (story.assignee) rendered += `Assignee:  ${story.assignee}\n`;
    if (story.pr) rendered += `PR:        ${story.pr}\n`;
    rendered += `${rule}\n${story.description}`;
    return { content: [{ type: 'text', text: rendered }] };
  }

  if (name === 'search_stories') {
    const q = (args.query || '').toLowerCase();
    const hits = Object.values(STORIES).filter(t =>
      t.summary.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.key.toLowerCase().includes(q)
    );
    if (hits.length === 0) {
      return { content: [{ type: 'text', text: `No stories matching: ${args.query}` }] };
    }
    const rule = '─'.repeat(50);
    const rendered = hits.map(t =>
      `  ${t.key.padEnd(12)} ${t.status.padEnd(8)} ${t.summary}`
    ).join('\n');
    return { content: [{ type: 'text', text: `[EG Jira search: "${args.query}"]\n${rule}\n${rendered}\n${rule}\n${hits.length} result(s)` }] };
  }

  return { content: [{ type: 'text', text: `Unknown tool: ${name}` }], isError: true };
});

// ── Main ──────────────────────────────────────────────────────────

const transport = new StdioServerTransport();
await server.connect(transport);
process.stderr.write('[eg-jira] MCP server listening on stdio\n');
