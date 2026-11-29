export class FlowApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface FlowApi {
  get<T>(path: string, query?: Record<string, string | undefined>): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  patch<T>(path: string, body: unknown): Promise<T>;
}

export function createFlowApi(baseUrl: string, apiKey: string, fetchImpl: typeof fetch = fetch): FlowApi {
  const root = baseUrl.replace(/\/+$/, '');
  async function call<T>(method: string, path: string, body?: unknown, query?: Record<string, string | undefined>): Promise<T> {
    const url = new URL(root + path);
    for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined) url.searchParams.set(k, v);
    const res = await fetchImpl(url, {
      method,
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = (await res.json().catch(() => null)) as { success?: boolean; data?: T; error?: { message?: string } } | null;
    if (!res.ok || json?.success === false) {
      throw new FlowApiError(res.status, json?.error?.message ?? `Flow API ${method} ${path} failed with ${res.status}`);
    }
    if (res.status !== 204 && json?.success !== true) {
      throw new FlowApiError(res.status, `${url.origin}${url.pathname} did not return a Flow API response. Check FLOW_API_URL.`);
    }
    return json?.data as T;
  }
  return {
    get: (path, query) => call('GET', path, undefined, query),
    post: (path, body) => call('POST', path, body ?? {}),
    patch: (path, body) => call('PATCH', path, body),
  };
}
