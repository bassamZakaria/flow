import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useProjectWorkflowAssignment } from './use-project-workflow';

vi.mock('@/core/api/endpoints/workflows.api', () => ({
  workflowsApi: {
    getProjectAssignment: vi.fn(),
    previewProjectMigration: vi.fn(),
    migrateProjectTasks: vi.fn(),
  },
}));

import { workflowsApi } from '@/core/api/endpoints/workflows.api';

function makeWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

describe('useProjectWorkflowAssignment — gated by `enabled` (D-006)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('fires the request when enabled defaults to true', async () => {
    (workflowsApi.getProjectAssignment as ReturnType<typeof vi.fn>).mockResolvedValueOnce({});
    renderHook(() => useProjectWorkflowAssignment('proj-uuid'), { wrapper: makeWrapper() });
    await waitFor(() => expect(workflowsApi.getProjectAssignment).toHaveBeenCalledWith('proj-uuid'));
  });

  it('does NOT fire when enabled=false (caller lacks WorkflowsView permission)', async () => {
    renderHook(() => useProjectWorkflowAssignment('proj-uuid', false), { wrapper: makeWrapper() });
    await new Promise((r) => setTimeout(r, 50));
    expect(workflowsApi.getProjectAssignment).not.toHaveBeenCalled();
  });

  it('does NOT fire when projectUuid is missing', async () => {
    renderHook(() => useProjectWorkflowAssignment(undefined, true), { wrapper: makeWrapper() });
    await new Promise((r) => setTimeout(r, 50));
    expect(workflowsApi.getProjectAssignment).not.toHaveBeenCalled();
  });

  it('does NOT fire when both projectUuid is missing AND enabled=false', async () => {
    renderHook(() => useProjectWorkflowAssignment(undefined, false), { wrapper: makeWrapper() });
    await new Promise((r) => setTimeout(r, 50));
    expect(workflowsApi.getProjectAssignment).not.toHaveBeenCalled();
  });

  it('fires when enabled=true is passed explicitly', async () => {
    (workflowsApi.getProjectAssignment as ReturnType<typeof vi.fn>).mockResolvedValueOnce({});
    renderHook(() => useProjectWorkflowAssignment('proj-uuid', true), { wrapper: makeWrapper() });
    await waitFor(() => expect(workflowsApi.getProjectAssignment).toHaveBeenCalledTimes(1));
  });
});
