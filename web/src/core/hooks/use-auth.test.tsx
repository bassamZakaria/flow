import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ApiError } from '../api/client';
import { AuthProvider, useAuth } from './use-auth';

const TOKEN_KEY = 'fp_token';
const USER_KEY = 'fp_user';

const sampleUser = {
  uuid: 'u-1',
  email: 'me@test',
  firstName: 'Me',
  lastName: 'User',
  avatarUrl: null,
};

vi.mock('@/core/api/endpoints/auth.api', () => ({
  authApi: {
    me: vi.fn(),
    loginWithGoogle: vi.fn(),
    loginWithEmail: vi.fn(),
    logout: vi.fn(async () => ({ ok: true })),
  },
}));

import { authApi } from '@/core/api/endpoints/auth.api';

const wrapper = ({ children }: { children: ReactNode }) => <AuthProvider>{children}</AuthProvider>;

describe('useAuth — JWT eviction policy (D-007)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('keeps the JWT and user when /auth/me returns 429 (rate-limited)', async () => {
    localStorage.setItem(TOKEN_KEY, 'cached-token');
    localStorage.setItem(USER_KEY, JSON.stringify(sampleUser));
    (authApi.me as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new ApiError('Too many requests', 'RATE_LIMITED', 429),
    );

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(localStorage.getItem(TOKEN_KEY)).toBe('cached-token');
    expect(result.current.token).toBe('cached-token');
    expect(result.current.user?.email).toBe('me@test');
  });

  it('keeps the JWT when /auth/me returns 500', async () => {
    localStorage.setItem(TOKEN_KEY, 'cached-token');
    localStorage.setItem(USER_KEY, JSON.stringify(sampleUser));
    (authApi.me as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new ApiError('Internal error', 'INTERNAL', 500),
    );

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(localStorage.getItem(TOKEN_KEY)).toBe('cached-token');
    expect(result.current.token).toBe('cached-token');
  });

  it('keeps the JWT on a generic network error (no status)', async () => {
    localStorage.setItem(TOKEN_KEY, 'cached-token');
    (authApi.me as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('Network down'));

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(localStorage.getItem(TOKEN_KEY)).toBe('cached-token');
    expect(result.current.token).toBe('cached-token');
  });

  it('CLEARS the JWT and user only on a real 401', async () => {
    localStorage.setItem(TOKEN_KEY, 'expired-token');
    localStorage.setItem(USER_KEY, JSON.stringify(sampleUser));
    (authApi.me as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new ApiError('Unauthorized', 'UNAUTHORIZED', 401),
    );

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(localStorage.getItem(USER_KEY)).toBeNull();
    expect(result.current.token).toBeNull();
    expect(result.current.user).toBeNull();
  });

  it('updates user when /auth/me succeeds', async () => {
    localStorage.setItem(TOKEN_KEY, 'good-token');
    (authApi.me as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ user: sampleUser });

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.user?.uuid).toBe('u-1');
  });

  it('skips /auth/me entirely when there is no stored token (loading→false immediately)', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(authApi.me as ReturnType<typeof vi.fn>).not.toHaveBeenCalled();
  });

  it('keeps the JWT on 403 (a permission failure is not a session failure)', async () => {
    // 403 = the token is valid but the user lacks permission for this resource.
    // It must NOT log the user out — that was the very class of bug in D-007.
    localStorage.setItem(TOKEN_KEY, 'cached-token');
    (authApi.me as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new ApiError('Forbidden', 'FORBIDDEN', 403),
    );

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(localStorage.getItem(TOKEN_KEY)).toBe('cached-token');
  });
});
