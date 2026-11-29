import { ApiResponse } from '@/core/types/api';

const BASE_URL = import.meta.env.VITE_API_URL ?? '/api/v1';

export const API_BASE_URL = new URL(BASE_URL, window.location.origin).href.replace(/\/+$/, '');

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: unknown;

  constructor(message: string, code: string, status: number, details?: unknown) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

async function request<T>(
  method: string,
  path: string,
  options: { body?: unknown; query?: Record<string, unknown>; isForm?: boolean } = {},
): Promise<T> {
  const target = path.startsWith('http') ? path : `${BASE_URL}${path}`;
  const url = target.startsWith('http')
    ? new URL(target)
    : new URL(target, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
  if (options.query) {
    Object.entries(options.query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    });
  }

  const headers: Record<string, string> = {};

  const token = localStorage.getItem('fp_token');
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let body: BodyInit | undefined;
  if (options.isForm && options.body instanceof FormData) {
    body = options.body;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  const res = await fetch(url.toString(), {
    method,
    headers,
    body,
  });

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  let parsed: ApiResponse<T>;
  try {
    parsed = text ? JSON.parse(text) : ({} as ApiResponse<T>);
  } catch {
    throw new ApiError(`Non-JSON response: ${text.slice(0, 200)}`, 'INTERNAL', res.status);
  }

  if (!res.ok || !parsed.success) {
    const err = parsed.error ?? { code: 'INTERNAL', message: 'Unknown error' };
    throw new ApiError(err.message, err.code, res.status, err.details);
  }

  return parsed.data as T;
}

export const apiClient = {
  get: <T>(path: string, query?: Record<string, unknown>) =>
    request<T>('GET', path, { query }),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, { body }),
  postForm: <T>(path: string, form: FormData) =>
    request<T>('POST', path, { body: form, isForm: true }),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, { body }),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, { body }),
  delete: <T>(path: string, body?: unknown) => request<T>('DELETE', path, body !== undefined ? { body } : {}),
};
