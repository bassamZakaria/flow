import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { WorkspaceSettingsAgentsPage } from './workspace-settings-agents-page';

const useAgentsMock = vi.fn();
const createMutate = vi.fn();

vi.mock('@/core/hooks/use-agents', () => ({
  useAgents: () => useAgentsMock(),
  useCreateAgent: () => ({ mutate: createMutate, isPending: false, error: null }),
  useCreateAgentKey: () => ({ mutate: vi.fn(), isPending: false, error: null, variables: undefined }),
  useRevokeAgentKey: () => ({ mutate: vi.fn(), isPending: false, error: null, variables: undefined }),
}));
vi.mock('@/core/hooks/use-workspaces', () => ({ useWorkspaceMembers: () => ({ data: [] }) }));
vi.mock('@/core/hooks/use-permissions', () => ({
  useWorkspacePermissions: () => ({ can: () => true }),
}));
vi.mock('@/core/hooks/use-current-workspace', () => ({
  useCurrentWorkspace: () => ({ workspace: { uuid: 'ws-1', name: 'WS' } }),
}));
vi.mock('@/core/hooks/use-auth', () => ({ useAuth: () => ({ user: { uuid: 'u-1' } }) }));
vi.mock('@/ui/composites/shared/confirm-dialog', () => ({
  useConfirm: () => vi.fn().mockResolvedValue(true),
}));

const agent = {
  uuid: 'a-1',
  name: 'Claude Code',
  email: 'claude@agents.flow',
  keys: [
    { uuid: 'k-1', name: 'default', createdAt: '2026-01-01T00:00:00Z', lastUsedAt: null, revoked: false },
    { uuid: 'k-2', name: 'old', createdAt: '2025-01-01T00:00:00Z', lastUsedAt: null, revoked: true },
  ],
};

describe('WorkspaceSettingsAgentsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAgentsMock.mockReturnValue({ data: [agent], isLoading: false, error: null });
  });

  it('renders agents with their keys', () => {
    render(<WorkspaceSettingsAgentsPage />);
    expect(screen.getByText('Claude Code')).toBeInTheDocument();
    expect(screen.getByText('claude@agents.flow')).toBeInTheDocument();
    expect(screen.getByText('Revoked')).toBeInTheDocument();
    expect(screen.getAllByText(/Never used/)).toHaveLength(2);
  });

  it('shows the new key once after creating an agent', async () => {
    createMutate.mockImplementation((_name: string, opts: { onSuccess: (r: unknown) => void }) =>
      opts.onSuccess({ agent, apiKey: 'flow_ak_fake' }),
    );
    render(<WorkspaceSettingsAgentsPage />);
    fireEvent.change(screen.getByLabelText('Agent name'), { target: { value: 'Claude Code' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create agent' }));
    expect(await screen.findByTestId('agent-api-key')).toHaveTextContent('flow_ak_fake');
    expect(screen.getByText(/won't be shown again/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss API key' }));
    await waitFor(() => expect(screen.queryByTestId('agent-api-key')).not.toBeInTheDocument());
  });
});
