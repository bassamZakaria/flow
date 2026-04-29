import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { usePermissionsMatrix, useWorkspacePermissions } from './use-permissions';
import { WorkspaceRole } from '../types/domain';
import { PermissionKey } from '../types/permission';

vi.mock('@/core/api/endpoints/permissions.api', () => ({
  permissionsApi: {
    get: vi.fn(),
    update: vi.fn(),
  },
}));

import { permissionsApi } from '@/core/api/endpoints/permissions.api';

function makeWrapper() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

const sampleMatrix = {
  matrix: [
    { role: WorkspaceRole.Admin, permissionKey: PermissionKey.MembersChangeRole, enabled: true },
    { role: WorkspaceRole.Member, permissionKey: PermissionKey.MembersChangeRole, enabled: false },
    { role: WorkspaceRole.Viewer, permissionKey: PermissionKey.MembersChangeRole, enabled: false },
  ],
};

describe('usePermissionsMatrix — admin-only fetch (D-004)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('fires the request for Owner', async () => {
    (permissionsApi.get as ReturnType<typeof vi.fn>).mockResolvedValueOnce(sampleMatrix);
    renderHook(() => usePermissionsMatrix('ws-uuid', WorkspaceRole.Owner), { wrapper: makeWrapper() });
    await waitFor(() => expect(permissionsApi.get).toHaveBeenCalledWith('ws-uuid'));
  });

  it('fires the request for Admin', async () => {
    (permissionsApi.get as ReturnType<typeof vi.fn>).mockResolvedValueOnce(sampleMatrix);
    renderHook(() => usePermissionsMatrix('ws-uuid', WorkspaceRole.Admin), { wrapper: makeWrapper() });
    await waitFor(() => expect(permissionsApi.get).toHaveBeenCalledTimes(1));
  });

  it('does NOT fire for Member', async () => {
    renderHook(() => usePermissionsMatrix('ws-uuid', WorkspaceRole.Member), { wrapper: makeWrapper() });
    await new Promise((r) => setTimeout(r, 50));
    expect(permissionsApi.get).not.toHaveBeenCalled();
  });

  it('does NOT fire for Viewer', async () => {
    renderHook(() => usePermissionsMatrix('ws-uuid', WorkspaceRole.Viewer), { wrapper: makeWrapper() });
    await new Promise((r) => setTimeout(r, 50));
    expect(permissionsApi.get).not.toHaveBeenCalled();
  });

  it('fires the request when role is undefined (dev-mode / FEATURE_AUTH_ENABLED=false)', async () => {
    (permissionsApi.get as ReturnType<typeof vi.fn>).mockResolvedValueOnce(sampleMatrix);
    renderHook(() => usePermissionsMatrix('ws-uuid', undefined), { wrapper: makeWrapper() });
    await waitFor(() => expect(permissionsApi.get).toHaveBeenCalledTimes(1));
  });

  it('does NOT fire when workspace UUID is missing', async () => {
    renderHook(() => usePermissionsMatrix(undefined, WorkspaceRole.Owner), { wrapper: makeWrapper() });
    await new Promise((r) => setTimeout(r, 50));
    expect(permissionsApi.get).not.toHaveBeenCalled();
  });
});

describe('useWorkspacePermissions.can() (D-004)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('Owner short-circuits to true for every key', async () => {
    const { result } = renderHook(
      () => useWorkspacePermissions('ws-uuid', WorkspaceRole.Owner),
      { wrapper: makeWrapper() },
    );
    expect(result.current.can(PermissionKey.MembersChangeRole)).toBe(true);
    expect(result.current.can(PermissionKey.SettingsEdit)).toBe(true);
  });

  it('undefined role short-circuits to true (dev mode)', async () => {
    const { result } = renderHook(
      () => useWorkspacePermissions('ws-uuid', undefined),
      { wrapper: makeWrapper() },
    );
    expect(result.current.can(PermissionKey.MembersChangeRole)).toBe(true);
  });

  it('Admin uses the loaded matrix', async () => {
    (permissionsApi.get as ReturnType<typeof vi.fn>).mockResolvedValueOnce(sampleMatrix);
    const { result } = renderHook(
      () => useWorkspacePermissions('ws-uuid', WorkspaceRole.Admin),
      { wrapper: makeWrapper() },
    );
    await waitFor(() => expect(result.current.matrix.length).toBeGreaterThan(0));
    expect(result.current.can(PermissionKey.MembersChangeRole)).toBe(true);
  });

  it('Member with empty matrix denies by default (conservative fallback)', async () => {
    const { result } = renderHook(
      () => useWorkspacePermissions('ws-uuid', WorkspaceRole.Member),
      { wrapper: makeWrapper() },
    );
    // No fetch fired; matrix stays empty; can() defaults to false.
    expect(result.current.can(PermissionKey.MembersChangeRole)).toBe(false);
    expect(result.current.can(PermissionKey.MembersRemove)).toBe(false);
  });

  it('Viewer with empty matrix denies by default', async () => {
    const { result } = renderHook(
      () => useWorkspacePermissions('ws-uuid', WorkspaceRole.Viewer),
      { wrapper: makeWrapper() },
    );
    expect(result.current.can(PermissionKey.MembersChangeRole)).toBe(false);
  });
});
