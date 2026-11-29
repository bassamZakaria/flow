import { INestApplication, RawBodyRequest } from '@nestjs/common';
import { createHmac } from 'crypto';
import { Request } from 'express';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { TasksService } from '@/apps/tasks/tasks.service';
import { PullRequestsService, GitHubPrPayload } from '@/apps/pull-requests/pull-requests.service';
import { PullRequestsController } from '@/apps/pull-requests/pull-requests.controller';
import { PullRequestStatus } from '@/data-service/entities/task/task-pull-request.entity';
import { getEnv } from '@/environments';

let app: INestApplication;
let users: UsersService;
let workspaces: WorkspacesService;
let projects: ProjectsService;
let spaces: SpacesService;
let tasks: TasksService;
let prs: PullRequestsService;

let counter = 0;
const ue = (p: string) => `${p}-${++counter}@test.local`;

function makeLetterKey(prefix: string): string {
  const base = prefix.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 3);
  const suffix = String.fromCharCode(65 + (counter % 26)) + String.fromCharCode(65 + ((counter / 26) | 0) % 26);
  return (base + suffix).slice(0, 5);
}

async function seedTask(prefix: string) {
  const user = await users.create({ email: ue(prefix), firstName: prefix, lastName: 'User' });
  const ws = await workspaces.create({ name: `${prefix} WS`, ownerUuid: user.uuid });
  const wsSpaces = await spaces.listForWorkspace(ws.uuid, { page: 1, pageSize: 10, skip: 0, take: 10 });
  const defaultSpace = wsSpaces.items[0];
  const key = makeLetterKey(prefix);
  const project = await projects.create({ workspaceUuid: ws.uuid, spaceUuid: defaultSpace.uuid, name: `${prefix} Project`, key });
  const task = await tasks.create({ projectUuid: project.uuid, title: `${prefix} task` });
  return { user, ws, project, task, key };
}

beforeAll(async () => {
  app = await createTestApp();
  users = app.get(UsersService);
  workspaces = app.get(WorkspacesService);
  projects = app.get(ProjectsService);
  spaces = app.get(SpacesService);
  tasks = app.get(TasksService);
  prs = app.get(PullRequestsService);
});

afterAll(async () => {
  await app.close();
});

describe('PullRequests', () => {
  describe('url parsing', () => {
    it('parses a valid GitHub PR URL', () => {
      expect(prs.parsePrUrl('https://github.com/acme/repo/pull/42')).toEqual({
        repo: 'acme/repo',
        number: 42,
      });
    });

    it('returns null for a non-GitHub URL', () => {
      expect(prs.parsePrUrl('https://example.com/pulls/1')).toBeNull();
    });

    it('extracts TASK keys from free text', () => {
      const keys = prs.extractTaskKeys('Fixes ABC-12 and XY-7 (ignore abc-1 lowercase)');
      expect(keys).toEqual([
        { projectKey: 'ABC', taskNumber: 12 },
        { projectKey: 'XY', taskNumber: 7 },
      ]);
    });
  });

  describe('addToTask', () => {
    it('links a PR to a task', async () => {
      const { task } = await seedTask('prA');
      const pr = await prs.addToTask(task.uuid, 'https://github.com/acme/repo/pull/10');
      expect(pr.number).toBe(10);
      expect(pr.repo).toBe('acme/repo');
      expect(pr.status).toBe(PullRequestStatus.Open);
    });

    it('is idempotent on the same PR url', async () => {
      const { task } = await seedTask('prB');
      const a = await prs.addToTask(task.uuid, 'https://github.com/acme/repo/pull/20');
      const b = await prs.addToTask(task.uuid, 'https://github.com/acme/repo/pull/20');
      expect(a.uuid).toBe(b.uuid);
    });

    it('rejects a malformed URL', async () => {
      const { task } = await seedTask('prC');
      await expect(prs.addToTask(task.uuid, 'not-a-url')).rejects.toThrow();
    });

    it('rejects when task does not exist', async () => {
      await expect(
        prs.addToTask('00000000-0000-0000-0000-000000000000', 'https://github.com/a/b/pull/1'),
      ).rejects.toThrow();
    });
  });

  describe('list / remove', () => {
    it('lists PRs for a task', async () => {
      const { task } = await seedTask('prD');
      await prs.addToTask(task.uuid, 'https://github.com/acme/repo/pull/100');
      await prs.addToTask(task.uuid, 'https://github.com/acme/repo/pull/101');
      const list = await prs.listForTask(task.uuid);
      expect(list).toHaveLength(2);
    });

    it('removes a PR by uuid', async () => {
      const { task } = await seedTask('prE');
      const pr = await prs.addToTask(task.uuid, 'https://github.com/acme/repo/pull/200');
      await prs.removeFromTask(pr.uuid);
      const list = await prs.listForTask(task.uuid);
      expect(list).toHaveLength(0);
    });
  });

  describe('handleGitHubWebhook', () => {
    it('links a PR to a task referenced by task key in the title', async () => {
      const { task, key } = await seedTask('prWH');
      const payload: GitHubPrPayload = {
        action: 'opened',
        pull_request: {
          number: 500,
          title: `Feat: resolves ${key}-${task.taskNumber}`,
          body: null,
          html_url: 'https://github.com/acme/repo/pull/500',
          state: 'open',
          merged: false,
          merged_at: null,
          user: { login: 'octodev' },
          base: { repo: { full_name: 'acme/repo' } },
        },
      };
      const result = await prs.handleGitHubWebhook(payload);
      expect(result.linked).toBe(1);

      const list = await prs.listForTask(task.uuid);
      expect(list).toHaveLength(1);
      expect(list[0].number).toBe(500);
      expect(list[0].author).toBe('octodev');
    });

    it('returns linked=0 when no task keys are in the PR text', async () => {
      const payload: GitHubPrPayload = {
        action: 'opened',
        pull_request: {
          number: 999,
          title: 'misc cleanup',
          body: 'nothing to see',
          html_url: 'https://github.com/acme/repo/pull/999',
          state: 'open',
          merged: false,
          merged_at: null,
          user: null,
          base: { repo: { full_name: 'acme/repo' } },
        },
      };
      const result = await prs.handleGitHubWebhook(payload);
      expect(result.linked).toBe(0);
    });
  });

  describe('webhook replay dedup', () => {
    function signedWebhookCall(payload: GitHubPrPayload, deliveryId: string) {
      const controller = app.get(PullRequestsController);
      const raw = Buffer.from(JSON.stringify(payload));
      const signature =
        'sha256=' + createHmac('sha256', getEnv().GITHUB_WEBHOOK_SECRET).update(raw).digest('hex');
      const req = { rawBody: raw } as RawBodyRequest<Request>;
      return controller.githubWebhook(signature, 'pull_request', deliveryId, req, payload);
    }

    it('ignores a replayed X-GitHub-Delivery id', async () => {
      const { task, key } = await seedTask('prDup');
      const payload: GitHubPrPayload = {
        action: 'opened',
        pull_request: {
          number: 600,
          title: `Fix: ${key}-${task.taskNumber}`,
          body: null,
          html_url: 'https://github.com/acme/repo/pull/600',
          state: 'open',
          merged: false,
          merged_at: null,
          user: { login: 'octodev' },
          base: { repo: { full_name: 'acme/repo' } },
        },
      };

      const first = await signedWebhookCall(payload, 'delivery-dup-1');
      expect(first).toEqual({ linked: 1 });

      const second = await signedWebhookCall(payload, 'delivery-dup-1');
      expect(second).toEqual({ skipped: true, reason: 'duplicate delivery' });

      const list = await prs.listForTask(task.uuid);
      expect(list).toHaveLength(1);
    });

    it('processes a distinct delivery id normally', async () => {
      const { task, key } = await seedTask('prDup2');
      const makePayload = (number: number): GitHubPrPayload => ({
        action: 'opened',
        pull_request: {
          number,
          title: `Fix: ${key}-${task.taskNumber}`,
          body: null,
          html_url: `https://github.com/acme/repo/pull/${number}`,
          state: 'open',
          merged: false,
          merged_at: null,
          user: { login: 'octodev' },
          base: { repo: { full_name: 'acme/repo' } },
        },
      });

      const first = await signedWebhookCall(makePayload(601), 'delivery-a');
      const second = await signedWebhookCall(makePayload(602), 'delivery-b');
      expect(first).toEqual({ linked: 1 });
      expect(second).toEqual({ linked: 1 });
      const list = await prs.listForTask(task.uuid);
      expect(list).toHaveLength(2);
    });

    it('processes a redelivery with the same GUID after the first attempt fails', async () => {
      const { task, key } = await seedTask('prRetry');
      const payload: GitHubPrPayload = {
        action: 'opened',
        pull_request: {
          number: 603,
          title: `Fix: ${key}-${task.taskNumber}`,
          body: null,
          html_url: 'https://github.com/acme/repo/pull/603',
          state: 'open',
          merged: false,
          merged_at: null,
          user: { login: 'octodev' },
          base: { repo: { full_name: 'acme/repo' } },
        },
      };

      const spy = jest
        .spyOn(prs, 'handleGitHubWebhook')
        .mockRejectedValueOnce(new Error('transient processing failure'));
      try {
        await expect(signedWebhookCall(payload, 'delivery-retry-1')).rejects.toThrow(
          'transient processing failure',
        );
      } finally {
        spy.mockRestore();
      }

      const redelivery = await signedWebhookCall(payload, 'delivery-retry-1');
      expect(redelivery).toEqual({ linked: 1 });

      const list = await prs.listForTask(task.uuid);
      expect(list).toHaveLength(1);
      expect(list[0].number).toBe(603);
    });
  });
});
