import { describe, expect, it } from 'vitest';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { FlowApi, createFlowApi } from '../src/flow-api';
import { htmlToText, registerFlowTools, textToHtml } from '../src/tools';

type Call = { method: string; path: string; body?: unknown; query?: Record<string, string | undefined> };
type Route = unknown | ((call: Call) => unknown);

function fakeApi(routes: Record<string, Route>) {
  const calls: Call[] = [];
  const respond = (call: Call) => {
    calls.push(call);
    const route = routes[`${call.method} ${call.path}`];
    return Promise.resolve(typeof route === 'function' ? (route as (c: Call) => unknown)(call) : route ?? {});
  };
  const api: FlowApi = {
    get: (path, query) => respond({ method: 'GET', path, query }) as never,
    post: (path, body) => respond({ method: 'POST', path, body }) as never,
    patch: (path, body) => respond({ method: 'PATCH', path, body }) as never,
  };
  return { api, calls };
}

const row = (uuid: string, stepUuid: string, name: string, status: string, behaviorKind = 'PLAIN') => ({
  uuid,
  status,
  workflowStep: { uuid: stepUuid, name, behaviorKind },
});
const lifecycle = (current: string, rows: ReturnType<typeof row>[]) => ({
  currentStepUuid: current,
  phases: [{ phaseName: 'All', steps: rows }],
});
const task = (overallStatus = 'TODO') => ({ uuid: 't-1', title: 'Hero', taskNumber: 3, projectId: 7, overallStatus, priority: 'HIGH' });

const base: Record<string, Route> = {
  'GET /auth/me': { user: { uuid: 'me-1', email: 'bot@agents.flow.local', firstName: 'Bot' }, workspace: { uuid: 'ws-1', name: 'Acme', slug: 'acme' } },
  'GET /workspaces/ws-1/projects': { items: [{ id: 7, uuid: 'p-1', key: 'WEB', name: 'Website' }] },
  'GET /workspaces/ws-1/search': { tasks: [{ uuid: 't-1', title: 'Hero', taskNumber: 3, projectKey: 'WEB' }] },
  'GET /tasks/t-1': task(),
};

async function connect(routes: Record<string, Route>) {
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

const has = (calls: Call[], method: string, path: string) => calls.some((c) => c.method === method && c.path === path);

describe('move_task', () => {
  it('starts the current stage when it has not started, without moving', async () => {
    const { call, calls } = await connect({
      'GET /tasks/t-1/lifecycle': lifecycle('s-1', [row('r-1', 's-1', 'Design', 'TODO'), row('r-2', 's-2', 'Development', 'TODO')]),
      'PATCH /tasks/t-1': task('ACTIVE'),
    });
    const out = JSON.parse((await call('move_task', { task: 'web-3' })).text);
    expect(out).toMatchObject({ key: 'WEB-3', stage: 'Design', started: true, status: 'ACTIVE' });
    expect(has(calls, 'POST', '/tasks/t-1/lifecycle/transition')).toBe(false);
    expect(has(calls, 'POST', '/lifecycle-steps/r-1/start')).toBe(true);
  });

  it('moves to a named stage and starts the row the server landed on', async () => {
    const { call, calls } = await connect({
      'GET /tasks/t-1/lifecycle': lifecycle('s-1', [row('r-1', 's-1', 'Design', 'ACTIVE'), row('r-2', 's-2', 'Development', 'TODO')]),
      'POST /tasks/t-1/lifecycle/transition': lifecycle('s-2', [row('r-1', 's-1', 'Design', 'DONE'), row('r-2', 's-2', 'Development', 'TODO')]),
    });
    const out = JSON.parse((await call('move_task', { task: 'WEB-3', stage: 'development' })).text);
    expect(out).toMatchObject({ stage: 'Development', started: true });
    expect(calls.find((c) => c.path === '/tasks/t-1/lifecycle/transition')?.body).toEqual({ toStep: 's-2' });
    expect(has(calls, 'POST', '/lifecycle-steps/r-2/start')).toBe(true);
  });

  it('advances to the next stage when the current one is already active', async () => {
    const { call, calls } = await connect({
      'GET /tasks/t-1/lifecycle': lifecycle('s-1', [row('r-1', 's-1', 'Design', 'ACTIVE'), row('r-2', 's-2', 'Development', 'TODO')]),
      'POST /tasks/t-1/lifecycle/transition': lifecycle('s-2', [row('r-1', 's-1', 'Design', 'DONE'), row('r-2', 's-2', 'Development', 'TODO')]),
      'GET /tasks/t-1': task('ACTIVE'),
    });
    const out = JSON.parse((await call('move_task', { task: 'WEB-3' })).text);
    expect(out).toMatchObject({ stage: 'Development', started: true, status: 'ACTIVE' });
    expect(calls.find((c) => c.path === '/tasks/t-1/lifecycle/transition')?.body).toEqual({ toStep: 's-2' });
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);
  });

  it('does not start or reopen a final stage', async () => {
    const { call, calls } = await connect({
      'GET /tasks/t-1/lifecycle': lifecycle('s-1', [row('r-1', 's-1', 'Review', 'ACTIVE'), row('r-9', 's-9', 'Deployed', 'TODO', 'TERMINAL')]),
      'POST /tasks/t-1/lifecycle/transition': lifecycle('s-9', [row('r-1', 's-1', 'Review', 'DONE'), row('r-9', 's-9', 'Deployed', 'DONE', 'TERMINAL')]),
      'GET /tasks/t-1': (() => {
        let n = 0;
        return () => task(n++ === 0 ? 'ACTIVE' : 'DONE');
      })(),
    });
    const out = JSON.parse((await call('move_task', { task: 'WEB-3', stage: 'Deployed' })).text);
    expect(out).toMatchObject({ stage: 'Deployed', started: false, status: 'DONE' });
    expect(calls.some((c) => c.path.startsWith('/lifecycle-steps/'))).toBe(false);
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);
  });

  it('reports unknown stages, unknown keys and bad references as tool errors', async () => {
    const { call } = await connect({ 'GET /tasks/t-1/lifecycle': lifecycle('s-1', [row('r-1', 's-1', 'Design', 'TODO')]) });
    expect((await call('move_task', { task: 'WEB-3', stage: 'Nope' })).text).toContain('Stages: Design');
    expect((await call('get_task', { task: 'WEB-99' })).text).toContain('No task with key WEB-99');
    expect((await call('get_task', { task: '../workspaces/ws-1' })).error).toBe(true);
  });
});

describe('other tools', () => {
  it('creates tasks assigned to the agent and finds projects with a large page size', async () => {
    const { call, calls } = await connect({
      'POST /tasks': { uuid: 't-9', title: 'New', taskNumber: 9, projectId: 7, overallStatus: 'TODO', priority: 'NONE' },
    });
    const out = JSON.parse((await call('create_task', { projectKey: 'web', title: 'New', description: 'a <b>\n\nb' })).text);
    expect(out.key).toBe('WEB-9');
    expect(calls.find((c) => c.path === '/tasks')?.body).toMatchObject({ projectUuid: 'p-1', assigneeUuid: 'me-1', description: '<p>a &lt;b&gt;</p><p>b</p>' });
    expect(calls.find((c) => c.path === '/workspaces/ws-1/projects')?.query).toEqual({ pageSize: '200' });
  });

  it('lists open tasks with one call per status and flags truncation', async () => {
    const { call, calls } = await connect({
      'GET /workspaces/ws-1/tasks': (c: Call) =>
        c.query?.status === 'ACTIVE' ? { items: [task('ACTIVE')], meta: { total: 1 } } : { items: [], meta: { total: 300 } },
    });
    const out = JSON.parse((await call('list_my_tasks', {})).text);
    expect(out.tasks).toHaveLength(1);
    expect(out.truncated).toBe(true);
    expect(calls.filter((c) => c.path === '/workspaces/ws-1/tasks').map((c) => c.query?.status).sort()).toEqual(['ACTIVE', 'TODO']);
  });
});

describe('text conversion and API client', () => {
  it('round-trips plain text and flattens rich comments', () => {
    expect(htmlToText(textToHtml('one\ntwo\n\n<three> & co'))).toBe('one\ntwo\n\n<three> & co');
    expect(htmlToText('<ul><li><p>Fix null check</p></li><li><p>See <a href="https://x.test/1">docs</a></p></li></ul>')).toBe(
      '- Fix null check\n- See docs (https://x.test/1)',
    );
  });

  it('rejects responses that are not the Flow envelope', async () => {
    const html = (async () => new Response('<html></html>', { status: 200 })) as typeof fetch;
    await expect(createFlowApi('https://app.test/api/v1', 'flow_ak_x', html).get('/auth/me')).rejects.toThrow('Check FLOW_API_URL');
  });
});
