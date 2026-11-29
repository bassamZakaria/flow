import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { FlowApi } from './flow-api';

export enum TaskPriority {
  Urgent = 'URGENT',
  High = 'HIGH',
  Medium = 'MEDIUM',
  Low = 'LOW',
  None = 'NONE',
}

export enum TaskStatus {
  Todo = 'TODO',
  Active = 'ACTIVE',
  Done = 'DONE',
  Cancelled = 'CANCELLED',
}

interface Me { uuid: string; email: string; firstName: string }
interface Workspace { uuid: string; name: string; slug: string }
interface Project { id: number; uuid: string; key: string; name: string }
interface Task {
  uuid: string;
  title: string;
  taskNumber: number;
  projectId: number;
  overallStatus: string;
  priority: string;
  description?: string | null;
  dueDate?: string | null;
}
interface SearchHit { uuid: string; title: string; taskNumber: number; projectKey: string }
interface LifecycleRow { uuid: string; status: string; workflowStep: { uuid: string; name: string } }
interface Lifecycle {
  currentStepUuid: string | null;
  phases: Array<{ phaseName: string; steps: LifecycleRow[] }>;
}
interface Comment { uuid: string; content: string; createdAt: string; author?: { firstName: string; lastName: string; email: string } | null }
interface PullRequest { url: string; title?: string | null; state?: string | null }

const TASK_KEY = /^[A-Za-z][A-Za-z0-9_]*-\d+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function textToHtml(text: string): string {
  const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return text
    .split(/\n{2,}/)
    .map((para) => `<p>${escape(para).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

export function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
}

const result = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }] });

export class FlowContext {
  private me?: Me;
  private workspace?: Workspace;
  private projects?: Project[];

  constructor(private readonly api: FlowApi) {}

  async whoami(): Promise<{ me: Me; workspace: Workspace }> {
    if (!this.me || !this.workspace) {
      const { user, workspace } = await this.api.get<{ user: Me; workspace?: Workspace }>('/auth/me');
      if (!workspace) throw new Error('FLOW_API_KEY must be an agent API key (flow_ak_…).');
      this.me = { uuid: user.uuid, email: user.email, firstName: user.firstName };
      this.workspace = workspace;
    }
    return { me: this.me, workspace: this.workspace };
  }

  async listProjects(): Promise<Project[]> {
    if (!this.projects) {
      const { workspace } = await this.whoami();
      this.projects = (await this.api.get<{ items: Project[] }>(`/workspaces/${workspace.uuid}/projects`)).items;
    }
    return this.projects;
  }

  async resolveTask(ref: string): Promise<Task> {
    const trimmed = ref.trim();
    if (!TASK_KEY.test(trimmed)) return this.api.get<Task>(`/tasks/${trimmed}`);
    const { workspace } = await this.whoami();
    const { tasks } = await this.api.get<{ tasks: SearchHit[] }>(`/workspaces/${workspace.uuid}/search`, { q: trimmed });
    const hit = tasks.find((t) => `${t.projectKey}-${t.taskNumber}`.toUpperCase() === trimmed.toUpperCase());
    if (!hit) throw new Error(`No task with key ${trimmed}.`);
    return this.api.get<Task>(`/tasks/${hit.uuid}`);
  }

  async keyOf(task: Task): Promise<string> {
    const project = (await this.listProjects()).find((p) => p.id === task.projectId);
    return project ? `${project.key}-${task.taskNumber}` : `#${task.taskNumber}`;
  }

  async summary(task: Task) {
    return { key: await this.keyOf(task), uuid: task.uuid, title: task.title, status: task.overallStatus, priority: task.priority };
  }
}

function flattenStages(lifecycle: Lifecycle) {
  const rows = lifecycle.phases.flatMap((p) => p.steps.map((s) => ({ phase: p.phaseName, ...s })));
  const currentIndex = rows.findIndex((r) => r.workflowStep.uuid === lifecycle.currentStepUuid);
  return { rows, currentIndex };
}

export function registerFlowTools(server: McpServer, api: FlowApi): void {
  const ctx = new FlowContext(api);
  const taskRef = z
    .string()
    .trim()
    .refine((v) => TASK_KEY.test(v) || UUID.test(v), 'Use a task key like "WEB-12" or a task UUID')
    .describe('Task key like "WEB-12" or the task UUID');

  server.registerTool(
    'whoami',
    { title: 'Who am I', description: 'The Flow account and workspace this API key acts as.', inputSchema: {} },
    async () => result(await ctx.whoami()),
  );

  server.registerTool(
    'list_projects',
    { title: 'List projects', description: 'Projects in the workspace, with the key used in task keys.', inputSchema: {} },
    async () => result((await ctx.listProjects()).map((p) => ({ key: p.key, name: p.name, uuid: p.uuid }))),
  );

  server.registerTool(
    'list_my_tasks',
    {
      title: 'List my tasks',
      description: 'Tasks assigned to this account. Defaults to open tasks.',
      inputSchema: { status: z.nativeEnum(TaskStatus).optional() },
    },
    async ({ status }) => {
      const { me, workspace } = await ctx.whoami();
      const page = await api.get<{ items: Task[] }>(`/workspaces/${workspace.uuid}/tasks`, {
        assigneeUuid: me.uuid,
        status,
        pageSize: '100',
        topLevelOnly: 'true',
      });
      const open = status ? page.items : page.items.filter((t) => t.overallStatus === TaskStatus.Todo || t.overallStatus === TaskStatus.Active);
      return result(await Promise.all(open.map((t) => ctx.summary(t))));
    },
  );

  server.registerTool(
    'search_tasks',
    { title: 'Search tasks', description: 'Search task titles, keys and comments.', inputSchema: { query: z.string().min(2) } },
    async ({ query }) => {
      const { workspace } = await ctx.whoami();
      const { tasks } = await api.get<{ tasks: SearchHit[] }>(`/workspaces/${workspace.uuid}/search`, { q: query });
      return result(tasks.map((t) => ({ key: `${t.projectKey}-${t.taskNumber}`, uuid: t.uuid, title: t.title })));
    },
  );

  server.registerTool(
    'get_task',
    {
      title: 'Get task',
      description: 'Full task: description, workflow stages with the current one, comments and linked pull requests.',
      inputSchema: { task: taskRef },
    },
    async ({ task }) => {
      const t = await ctx.resolveTask(task);
      const [lifecycle, comments, prs] = await Promise.all([
        api.get<Lifecycle>(`/tasks/${t.uuid}/lifecycle`),
        api.get<Comment[]>(`/tasks/${t.uuid}/comments`),
        api.get<PullRequest[]>(`/tasks/${t.uuid}/pull-requests`),
      ]);
      const { rows, currentIndex } = flattenStages(lifecycle);
      return result({
        ...(await ctx.summary(t)),
        description: htmlToText(t.description ?? ''),
        dueDate: t.dueDate ?? null,
        currentStage: rows[currentIndex] ? { name: rows[currentIndex].workflowStep.name, status: rows[currentIndex].status } : null,
        stages: rows.map((r) => `${r.phase} / ${r.workflowStep.name} (${r.status})`),
        comments: comments.map((c) => ({ uuid: c.uuid, author: c.author ? `${c.author.firstName} ${c.author.lastName}`.trim() : null, at: c.createdAt, text: htmlToText(c.content) })),
        pullRequests: prs.map((p) => ({ url: p.url, title: p.title ?? null, state: p.state ?? null })),
      });
    },
  );

  server.registerTool(
    'create_task',
    {
      title: 'Create task',
      description: 'Create a task in a project. Assigned to this account unless assignToMe is false.',
      inputSchema: {
        projectKey: z.string().describe('Project key, e.g. "WEB"'),
        title: z.string().min(1).max(500),
        description: z.string().optional().describe('Plain text; blank lines separate paragraphs'),
        priority: z.nativeEnum(TaskPriority).optional(),
        assignToMe: z.boolean().optional(),
      },
    },
    async ({ projectKey, title, description, priority, assignToMe }) => {
      const project = (await ctx.listProjects()).find((p) => p.key.toUpperCase() === projectKey.toUpperCase());
      if (!project) throw new Error(`No project with key ${projectKey}. Use list_projects.`);
      const { me } = await ctx.whoami();
      const created = await api.post<Task>('/tasks', {
        projectUuid: project.uuid,
        title,
        description: description ? textToHtml(description) : undefined,
        priority,
        assigneeUuid: assignToMe === false ? undefined : me.uuid,
      });
      return result(await ctx.summary(created));
    },
  );

  server.registerTool(
    'update_task',
    {
      title: 'Update task',
      description: 'Change title, description, priority or overall status.',
      inputSchema: {
        task: taskRef,
        title: z.string().min(1).max(500).optional(),
        description: z.string().optional(),
        priority: z.nativeEnum(TaskPriority).optional(),
        status: z.nativeEnum(TaskStatus).optional(),
      },
    },
    async ({ task, title, description, priority, status }) => {
      const t = await ctx.resolveTask(task);
      const updated = await api.patch<Task>(`/tasks/${t.uuid}`, {
        title,
        description: description === undefined ? undefined : textToHtml(description),
        priority,
        overallStatus: status,
      });
      return result(await ctx.summary({ ...t, ...updated }));
    },
  );

  server.registerTool(
    'move_task',
    {
      title: 'Move task to a stage',
      description: 'Move a task to the next workflow stage, or to a named stage, and start it so it shows as in progress.',
      inputSchema: {
        task: taskRef,
        stage: z.string().optional().describe('Stage name, e.g. "PR Review". Omit for the next stage.'),
        start: z.boolean().optional().describe('Start the stage after moving (default true)'),
      },
    },
    async ({ task, stage, start }) => {
      const t = await ctx.resolveTask(task);
      const before = flattenStages(await api.get<Lifecycle>(`/tasks/${t.uuid}/lifecycle`));
      const target = stage
        ? before.rows.find((r) => r.workflowStep.name.toLowerCase() === stage.toLowerCase())
        : before.rows[before.currentIndex + 1];
      if (!target) throw new Error(stage ? `No stage named "${stage}". Stages: ${before.rows.map((r) => r.workflowStep.name).join(', ')}` : 'Task is already at its last stage.');
      if (target.workflowStep.uuid !== before.rows[before.currentIndex]?.workflowStep.uuid) {
        await api.post(`/tasks/${t.uuid}/lifecycle/transition`, { toStep: target.workflowStep.uuid });
      }
      if (start !== false) await api.post(`/lifecycle-steps/${target.uuid}/start`);
      const status = t.overallStatus === TaskStatus.Todo ? TaskStatus.Active : t.overallStatus;
      if (status !== t.overallStatus) await api.patch(`/tasks/${t.uuid}`, { overallStatus: status });
      return result({ ...(await ctx.summary({ ...t, overallStatus: status })), stage: target.workflowStep.name, started: start !== false });
    },
  );

  server.registerTool(
    'list_comments',
    { title: 'List comments', description: 'Comments on a task, oldest first, as plain text.', inputSchema: { task: taskRef } },
    async ({ task }) => {
      const t = await ctx.resolveTask(task);
      const comments = await api.get<Comment[]>(`/tasks/${t.uuid}/comments`);
      return result(comments.map((c) => ({ uuid: c.uuid, author: c.author ? `${c.author.firstName} ${c.author.lastName}`.trim() : null, at: c.createdAt, text: htmlToText(c.content) })));
    },
  );

  server.registerTool(
    'add_comment',
    { title: 'Add comment', description: 'Post a comment on a task (plain text).', inputSchema: { task: taskRef, text: z.string().min(1).max(20_000) } },
    async ({ task, text }) => {
      const t = await ctx.resolveTask(task);
      const comment = await api.post<Comment>(`/tasks/${t.uuid}/comments`, { content: textToHtml(text) });
      return result({ uuid: comment.uuid, task: await ctx.keyOf(t) });
    },
  );

  server.registerTool(
    'link_pull_request',
    { title: 'Link pull request', description: 'Attach a GitHub pull request URL to a task.', inputSchema: { task: taskRef, url: z.string().url() } },
    async ({ task, url }) => {
      const t = await ctx.resolveTask(task);
      await api.post(`/tasks/${t.uuid}/pull-requests`, { url });
      return result({ task: await ctx.keyOf(t), linked: url });
    },
  );

  server.registerPrompt(
    'work_on_task',
    {
      title: 'Work on a task',
      description: 'Pick up a Flow task, implement it, open a PR, and keep the task updated.',
      argsSchema: { task: z.string().describe('Task key, e.g. "WEB-12"') },
    },
    ({ task }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Work on Flow task ${task}.`,
              `1. Call get_task("${task}") and read the description, current stage and every comment.`,
              `2. Call move_task("${task}") to move it to the next stage (or a named stage such as "Development") so the team sees it in progress.`,
              '3. Implement the change in the repository and open a pull request.',
              `4. Call link_pull_request("${task}", <url>) and add_comment("${task}", <short summary of what changed and how it was tested>).`,
              `5. When review comments arrive, call list_comments("${task}"), address each one, reply with add_comment, then move_task to the review stage again.`,
            ].join('\n'),
          },
        },
      ],
    }),
  );
}
