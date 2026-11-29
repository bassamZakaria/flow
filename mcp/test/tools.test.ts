import { describe, expect, it } from 'vitest';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { FlowApi } from '../src/flow-api';
import { htmlToText, registerFlowTools, textToHtml } from '../src/tools';

type Call = { method: string; path: string; body?: unknown };

function fakeApi(routes: Record<string, unknown>) {
  const calls: Call[] = [];
  const respond = (method: string, path: string, body?: unknown) => {
    calls.push({ method, path, body });
    const key = `${method} ${path}`;
    if (!(key in routes)) return Promise.resolve({});
    return Promise.resolve(routes[key]);
  };
  const api: FlowApi = {
    get: (path) => respond('GET', path) as never,
    post: (path, body) => respond('POST', path, body) as never,
    patch: (path, body) => respond('PATCH', path, body) as never,
  };
  return { api, calls };
}

const base = {
  'GET /auth/me': {
    user: { uuid: 'me-1', email: 'bot@agents.flow.local', firstName: 'Bot' },
    workspace: { uuid: 'ws-1', name: 'Acme', slug: 'acme' },
  },
  'GET /workspaces/ws-1/projects': { items: [{ id: 7, uuid: 'p-1', key: 'WEB', name: 'Website' }] },
  'GET /workspaces/ws-1/search': { tasks: [{ uuid: 't-1', title: 'Hero', taskNumber: 3, projectKey: 'WEB' }] },
  'GET /tasks/t-1': { uuid: 't-1', title: 'Hero', taskNumber: 3, projectId: 7, overallStatus: 'TODO', priority: 'HIGH' },
  'GET /tasks/t-1/lifecycle': {
    currentStepUuid: 's-1',
    phases: [
      { phaseName: 'Design', steps: [{ uuid: 'row-1', status: 'TODO', workflowStep: { uuid: 's-1', name: 'Design' } }] },
      { phaseName: 'Dev', steps: [{ uuid: 'row-2', status: 'TODO', workflowStep: { uuid: 's-2', name: 'Development' } }] },
    ],
  },
};

async function connect(routes: Record<string, unknown>) {
  const { api, calls } = fakeApi({ ...base, ...routes });
  const server = new McpServer({ name: 'flow', version: 'test' });
  registerFlowTools(server, api);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: 'test' });
  await Promise.all([server.connect(a), client.connect(b)]);
  const call = async (name: string, args: Record<string, unknown>) => {
    const r = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: Array<{ text: string }> };
    return { error: !!r.isError, text: r.content[0].text };
  };
  return { call, calls };
}

describe('flow MCP tools', () => {
  it('resolves task keys and moves to the next stage, starting it and marking the task active', async () => {
    const { call, calls } = await connect({});
    const out = await call('move_task', { task: 'web-3' });
    expect(out.error).toBe(false);
    expect(JSON.parse(out.text)).toMatchObject({ key: 'WEB-3', stage: 'Development', status: 'ACTIVE', started: true });
    expect(calls).toContainEqual({ method: 'POST', path: '/tasks/t-1/lifecycle/transition', body: { toStep: 's-2' } });
    expect(calls).toContainEqual(expect.objectContaining({ method: 'POST', path: '/lifecycle-steps/row-2/start' }));
    expect(calls).toContainEqual({ method: 'PATCH', path: '/tasks/t-1', body: { overallStatus: 'ACTIVE' } });
  });

  it('reports unknown stages and keys as tool errors', async () => {
    const { call } = await connect({});
    expect((await call('move_task', { task: 'WEB-3', stage: 'Nope' })).text).toContain('Stages: Design, Development');
    expect((await call('get_task', { task: 'WEB-99' })).text).toContain('No task with key WEB-99');
    expect((await call('get_task', { task: '../workspaces/ws-1' })).error).toBe(true);
  });

  it('creates tasks assigned to the agent with HTML description', async () => {
    const { call, calls } = await connect({
      'POST /tasks': { uuid: 't-9', title: 'New', taskNumber: 9, projectId: 7, overallStatus: 'TODO', priority: 'NONE' },
    });
    const out = JSON.parse((await call('create_task', { projectKey: 'web', title: 'New', description: 'a <b>\n\nb' })).text);
    expect(out.key).toBe('WEB-9');
    expect(calls.find((c) => c.path === '/tasks')?.body).toMatchObject({ projectUuid: 'p-1', assigneeUuid: 'me-1', description: '<p>a &lt;b&gt;</p><p>b</p>' });
  });

  it('round-trips comment text', () => {
    expect(htmlToText(textToHtml('one\ntwo\n\n<three> & co'))).toBe('one\ntwo\n\n<three> & co');
  });
});
