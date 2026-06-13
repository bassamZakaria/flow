import { Injectable } from '@nestjs/common';

const BASE = 'https://api.clickup.com/api/v2';

export class ClickupApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export interface CuStatus {
  status: string;
  type: string;
  color?: string;
}

export interface CuList {
  id: string;
  name: string;
  statuses?: CuStatus[];
}

export interface CuFolder {
  id: string;
  name: string;
  lists: CuList[];
}

export interface CuSpace {
  id: string;
  name: string;
}

export interface CuAssignee {
  id: number;
  email?: string;
  username?: string;
}

export interface CuCustomField {
  id: string;
  name: string;
  type: string;
  value?: unknown;
  type_config?: { options?: Array<{ id: string; name?: string; label?: string; orderindex?: number }> };
}

export interface CuTask {
  id: string;
  name: string;
  description?: string | null;
  text_content?: string | null;
  status?: CuStatus;
  priority?: { priority: string } | null;
  assignees?: CuAssignee[];
  creator?: CuAssignee | null;
  parent?: string | null;
  custom_item_id?: number | null;
  start_date?: string | null;
  due_date?: string | null;
  time_estimate?: number | null;
  custom_fields?: CuCustomField[];
  archived?: boolean;
  date_updated?: string;
}

export interface CuComment {
  id: string;
  comment_text: string;
  user?: { email?: string };
  date?: string;
}

export interface CuTimeEntry {
  id: string;
  task?: { id: string };
  user?: { id: number; email?: string; username?: string };
  start?: string;
  end?: string | null;
  duration?: string; // ms (may be negative for running timers)
  description?: string;
}

@Injectable()
export class ClickupApiClient {
  private async request<T>(
    token: string,
    path: string,
    query?: Record<string, string>,
  ): Promise<T> {
    const url = new URL(`${BASE}${path}`);
    Object.entries(query ?? {}).forEach(([k, v]) => url.searchParams.set(k, v));
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(url, { headers: { Authorization: token } });
      if (res.status === 429 && attempt < 3) {
        const retryAfter = Number(res.headers.get('Retry-After') ?? 1);
        await new Promise((r) => setTimeout(r, Math.min(retryAfter, 30) * 1000));
        continue;
      }
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new ClickupApiError(
          `ClickUp API ${res.status} on ${path}: ${body.slice(0, 200)}`,
          res.status,
        );
      }
      return (await res.json()) as T;
    }
  }

  async getAuthorizedTeams(token: string): Promise<Array<{ id: string; name: string }>> {
    const data = await this.request<{ teams: Array<{ id: string; name: string }> }>(token, '/team');
    return data.teams;
  }

  async getSpaces(token: string, teamId: string): Promise<CuSpace[]> {
    return (
      await this.request<{ spaces: CuSpace[] }>(token, `/team/${teamId}/space`, {
        archived: 'false',
      })
    ).spaces;
  }

  async getFolders(token: string, spaceId: string): Promise<CuFolder[]> {
    return (
      await this.request<{ folders: CuFolder[] }>(token, `/space/${spaceId}/folder`, {
        archived: 'false',
      })
    ).folders;
  }

  async getFolderlessLists(token: string, spaceId: string): Promise<CuList[]> {
    return (
      await this.request<{ lists: CuList[] }>(token, `/space/${spaceId}/list`, {
        archived: 'false',
      })
    ).lists;
  }

  async getList(token: string, listId: string): Promise<CuList> {
    return this.request<CuList>(token, `/list/${listId}`);
  }

  /** All tasks updated since `since` (or all when undefined), paginated. */
  async getTasksUpdatedSince(token: string, listId: string, since?: Date): Promise<CuTask[]> {
    const all: CuTask[] = [];
    for (let page = 0; ; page++) {
      const query: Record<string, string> = {
        page: String(page),
        include_closed: 'true',
        subtasks: 'true',
        order_by: 'updated',
      };
      if (since) query.date_updated_gt = String(since.getTime());
      const data = await this.request<{ tasks: CuTask[]; last_page?: boolean }>(
        token,
        `/list/${listId}/task`,
        query,
      );
      all.push(...data.tasks);
      if (data.last_page !== false || data.tasks.length === 0) break;
    }
    return all;
  }

  /** Lightweight full ID sweep for deletion/archive detection. */
  async getAllTaskIds(token: string, listId: string): Promise<Set<string>> {
    const ids = new Set<string>();
    for (let page = 0; ; page++) {
      const data = await this.request<{ tasks: CuTask[]; last_page?: boolean }>(
        token,
        `/list/${listId}/task`,
        { page: String(page), include_closed: 'true', subtasks: 'true' },
      );
      data.tasks.forEach((t) => ids.add(t.id));
      if (data.last_page !== false || data.tasks.length === 0) break;
    }
    return ids;
  }

  async getTaskComments(token: string, taskId: string): Promise<CuComment[]> {
    return (await this.request<{ comments: CuComment[] }>(token, `/task/${taskId}/comment`))
      .comments;
  }

  /** Time entries logged against a task (ClickUp scopes time entries per team). */
  async getTaskTimeEntries(token: string, teamId: string, taskId: string): Promise<CuTimeEntry[]> {
    const data = await this.request<{ data: CuTimeEntry[] }>(
      token,
      `/team/${teamId}/time_entries`,
      { task_id: taskId },
    );
    return data.data ?? [];
  }
}
