#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createFlowApi } from './flow-api';
import { registerFlowTools } from './tools';

async function main(): Promise<void> {
  const apiKey = process.env.FLOW_API_KEY;
  if (!apiKey) {
    console.error('FLOW_API_KEY is required (create one under Workspace settings → Agents).');
    process.exit(1);
  }
  const server = new McpServer({ name: 'flow', version: '0.1.0' });
  registerFlowTools(server, createFlowApi(process.env.FLOW_API_URL ?? 'http://localhost:4000/api/v1', apiKey));
  await server.connect(new StdioServerTransport());
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
