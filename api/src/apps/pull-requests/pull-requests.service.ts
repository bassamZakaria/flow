import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { TaskPullRequest, PullRequestStatus } from '@/data-service/entities/task/task-pull-request.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { LinkedTaskSummary } from './dtos/pr.dto';
import { AllowlistsService } from '@/apps/allowlists/allowlists.service';
import type { AuthenticatedUser } from '@/apps/auth/current-user.decorator';

export interface MatchedAuthor {
  uuid: string;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl: string | null;
}

export type TaskPullRequestWithMember = TaskPullRequest & { authorMember: MatchedAuthor | null };

export interface ParsedPrUrl {
  repo: string;
  number: number;
}

export interface GitHubPrPayload {
  action: string;
  pull_request: {
    number: number;
    title: string;
    body?: string | null;
    html_url: string;
    state: string;
    merged: boolean;
    merged_at?: string | null;
    user?: { login: string } | null;
    base?: { repo?: { full_name: string } } | null;
  };
}

@Injectable()
export class PullRequestsService {
  private readonly logger = new Logger(PullRequestsService.name);

  constructor(
    @InjectRepository(TaskPullRequest) private readonly prRepo: Repository<TaskPullRequest>,
    @InjectRepository(Task) private readonly taskRepo: Repository<Task>,
    @InjectRepository(Project) private readonly projectRepo: Repository<Project>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly allowlists: AllowlistsService,
  ) {}

  async listForTask(taskUuid: string): Promise<TaskPullRequestWithMember[]> {
    const task = await this.taskRepo.findOne({ where: { uuid: taskUuid } });
    if (!task) ExceptionUtility.notFound('Task', taskUuid);
    const prs = await this.prRepo.find({
      where: { taskId: task!.id },
      order: { createdAt: 'DESC' },
    });
    return this.attachMatchedMembers(prs);
  }

  /**
   * Resolve `pr.author` (a GitHub login) to a Flow user via `user.github_login`.
   * Returns each PR with `authorMember` — null when no member has claimed the
   * login. Compared case-insensitively on both sides.
   */
  async attachMatchedMembers(prs: TaskPullRequest[]): Promise<TaskPullRequestWithMember[]> {
    const logins = Array.from(
      new Set(
        prs
          .map((p) => p.author?.toLowerCase())
          .filter((v): v is string => !!v && v.length > 0),
      ),
    );
    if (logins.length === 0) {
      return prs.map((p) => Object.assign(p, { authorMember: null as MatchedAuthor | null }));
    }
    const matches = await this.userRepo
      .createQueryBuilder('u')
      .where('LOWER(u.github_login) IN (:...logins)', { logins })
      .getMany();
    const byLogin = new Map<string, MatchedAuthor>();
    for (const u of matches) {
      if (u.githubLogin) {
        byLogin.set(u.githubLogin.toLowerCase(), {
          uuid: u.uuid,
          firstName: u.firstName,
          lastName: u.lastName,
          email: u.email,
          avatarUrl: u.avatarUrl ?? null,
        });
      }
    }
    return prs.map((p) =>
      Object.assign(p, {
        authorMember: p.author ? byLogin.get(p.author.toLowerCase()) ?? null : null,
      }),
    );
  }

  async addToTask(taskUuid: string, url: string): Promise<TaskPullRequest> {
    const task = await this.taskRepo.findOne({ where: { uuid: taskUuid } });
    if (!task) ExceptionUtility.notFound('Task', taskUuid);

    const parsed = this.parsePrUrl(url);
    if (!parsed) ExceptionUtility.badRequest('Invalid GitHub PR URL');

    const existing = await this.prRepo.findOne({
      where: { taskId: task!.id, repo: parsed!.repo, number: parsed!.number },
    });
    if (existing) return existing;

    return this.prRepo.save(
      this.prRepo.create({
        taskId: task!.id,
        url,
        number: parsed!.number,
        repo: parsed!.repo,
        status: PullRequestStatus.Open,
      }),
    );
  }

  async lookupTasksForPr(
    repo: string,
    number: number,
    caller?: AuthenticatedUser,
  ): Promise<LinkedTaskSummary[]> {
    if (!caller?.workspaceId) ExceptionUtility.forbidden('This request is not tied to a workspace');
    const hidden = await this.allowlists.hiddenProjectIdsFor(caller);
    const qb = this.prRepo
      .createQueryBuilder('pr')
      .innerJoin(Task, 'task', 'task.id = pr.task_id')
      .innerJoin(Project, 'project', 'project.id = task.project_id')
      .where('pr.repo = :repo', { repo })
      .andWhere('pr.number = :number', { number })
      .andWhere('task.deleted_at IS NULL')
      .andWhere('project.deleted_at IS NULL')
      .andWhere('project.workspace_id = :workspaceId', { workspaceId: caller!.workspaceId });
    if (hidden.length > 0) qb.andWhere('project.id NOT IN (:...hidden)', { hidden });
    const rows = await qb
      .select([
        'task.uuid AS task_uuid',
        'task.title AS task_title',
        'task.task_number AS task_number',
        'task.type AS task_type',
        'task.overall_status AS task_overall_status',
        'task.priority AS task_priority',
        'project.uuid AS project_uuid',
        'project.key AS project_key',
      ])
      .orderBy('pr.created_at', 'DESC')
      .getRawMany<{
        task_uuid: string;
        task_title: string;
        task_number: number;
        task_type: string;
        task_overall_status: string;
        task_priority: string;
        project_uuid: string;
        project_key: string;
      }>();
    const seen = new Set<string>();
    const out: LinkedTaskSummary[] = [];
    for (const r of rows) {
      if (seen.has(r.task_uuid)) continue;
      seen.add(r.task_uuid);
      out.push({
        uuid: r.task_uuid,
        title: r.task_title,
        taskNumber: r.task_number,
        type: r.task_type,
        overallStatus: r.task_overall_status,
        priority: r.task_priority,
        projectUuid: r.project_uuid,
        projectKey: r.project_key,
      });
    }
    return out;
  }

  async removeFromTask(uuid: string): Promise<void> {
    const pr = await this.prRepo.findOne({ where: { uuid } });
    if (!pr) ExceptionUtility.notFound('TaskPullRequest', uuid);
    await this.prRepo.remove(pr!);
  }

  async handleGitHubWebhook(payload: GitHubPrPayload): Promise<{ linked: number }> {
    const pr = payload.pull_request;
    const repo = pr.base?.repo?.full_name ?? '';
    const prNumber = pr.number;
    const title = pr.title ?? '';
    const body = pr.body ?? '';
    const url = pr.html_url;
    const author = pr.user?.login ?? null;

    let status = PullRequestStatus.Open;
    if (pr.merged) status = PullRequestStatus.Merged;
    else if (pr.state === 'closed') status = PullRequestStatus.Closed;

    const taskKeys = this.extractTaskKeys(`${title} ${body}`);
    if (taskKeys.length === 0) return { linked: 0 };

    let linked = 0;
    for (const { projectKey, taskNumber } of taskKeys) {
      // Project keys are not globally unique (they can repeat across workspaces)
      // and the webhook payload carries no tenant context, so a bare
      // findOne-by-key could attach the PR to another workspace's task. Only
      // auto-link when the key resolves to exactly one project; on ambiguity,
      // skip and warn rather than guess and cross-link tenants.
      const projects = await this.projectRepo.find({ where: { key: projectKey } });
      if (projects.length === 0) continue;
      if (projects.length > 1) {
        this.logger.warn(
          `Webhook: PR #${prNumber} references ambiguous key "${projectKey}" (${projects.length} projects) — skipping to avoid cross-workspace mislink`,
        );
        continue;
      }
      const project = projects[0];

      const task = await this.taskRepo.findOne({
        where: { projectId: project.id, taskNumber },
      });
      if (!task) continue;

      const existing = await this.prRepo.findOne({
        where: { taskId: task.id, repo, number: prNumber },
      });

      if (existing) {
        existing.status = status;
        existing.title = title;
        existing.author = author;
        existing.mergedAt = pr.merged_at ? new Date(pr.merged_at) : null;
        await this.prRepo.save(existing);
      } else {
        await this.prRepo.save(
          this.prRepo.create({
            taskId: task.id,
            url,
            title,
            number: prNumber,
            repo,
            status,
            author,
            mergedAt: pr.merged_at ? new Date(pr.merged_at) : null,
          }),
        );
        linked++;
      }
    }

    this.logger.log(`Webhook: PR #${prNumber} on ${repo} — linked to ${linked} task(s)`);
    return { linked };
  }

  parsePrUrl(url: string): ParsedPrUrl | null {
    const match = url.match(/github\.com\/([^/]+\/[^/]+)\/pull\/(\d+)/);
    if (!match) return null;
    return { repo: match[1], number: parseInt(match[2], 10) };
  }

  extractTaskKeys(text: string): Array<{ projectKey: string; taskNumber: number }> {
    const regex = /\b([A-Z]{2,10})-(\d+)\b/g;
    const results: Array<{ projectKey: string; taskNumber: number }> = [];
    const seen = new Set<string>();
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      const key = `${m[1]}-${m[2]}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({ projectKey: m[1], taskNumber: parseInt(m[2], 10) });
      }
    }
    return results;
  }
}
