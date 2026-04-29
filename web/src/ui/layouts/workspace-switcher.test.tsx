import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WorkspaceSwitcher } from './workspace-switcher';

vi.mock('@/core/hooks/use-current-workspace', () => ({
  useCurrentWorkspace: vi.fn(),
}));
vi.mock('@/core/hooks/use-workspaces', () => ({
  useCreateWorkspace: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock('@/core/hooks/use-auth', () => ({
  useAuth: () => ({ user: { uuid: 'u-1' } }),
}));
vi.mock('@/ui/composites/shared/toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}));

import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';

describe('WorkspaceSwitcher — placeholder when workspace undefined (D-012)', () => {
  it('shows "Loading…" instead of the misleading literal "Flow" while workspaces are loading', () => {
    (useCurrentWorkspace as ReturnType<typeof vi.fn>).mockReturnValue({
      workspace: undefined,
      workspaces: [],
      setWorkspace: vi.fn(),
      isLoading: true,
    });

    render(<WorkspaceSwitcher />);
    expect(screen.queryByText('Flow')).not.toBeInTheDocument();
    expect(screen.getByText(/Loading/i)).toBeInTheDocument();
  });

  it('aria-label reads "Switch workspace" (no name) while loading, not "currently Flow"', () => {
    (useCurrentWorkspace as ReturnType<typeof vi.fn>).mockReturnValue({
      workspace: undefined,
      workspaces: [],
      setWorkspace: vi.fn(),
      isLoading: true,
    });

    render(<WorkspaceSwitcher />);
    const btn = screen.getByRole('button', { name: 'Switch workspace' });
    expect(btn).toBeInTheDocument();
  });

  it('shows the workspace name once loaded', () => {
    (useCurrentWorkspace as ReturnType<typeof vi.fn>).mockReturnValue({
      workspace: { uuid: 'w-1', name: 'Acme' },
      workspaces: [{ uuid: 'w-1', name: 'Acme' }],
      setWorkspace: vi.fn(),
      isLoading: false,
    });

    render(<WorkspaceSwitcher />);
    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Switch workspace, currently Acme' })).toBeInTheDocument();
  });

  it('renders initials avatar based on the active workspace name', () => {
    (useCurrentWorkspace as ReturnType<typeof vi.fn>).mockReturnValue({
      workspace: { uuid: 'w-1', name: 'Acme Corp' },
      workspaces: [{ uuid: 'w-1', name: 'Acme Corp' }],
      setWorkspace: vi.fn(),
      isLoading: false,
    });

    render(<WorkspaceSwitcher />);
    expect(screen.getByText('AC')).toBeInTheDocument();
  });

  it('renders an ellipsis avatar when the workspace is not yet known', () => {
    (useCurrentWorkspace as ReturnType<typeof vi.fn>).mockReturnValue({
      workspace: undefined,
      workspaces: [],
      setWorkspace: vi.fn(),
      isLoading: true,
    });

    render(<WorkspaceSwitcher />);
    expect(screen.getByText('…')).toBeInTheDocument();
  });
});
