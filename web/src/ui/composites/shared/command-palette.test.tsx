import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { CommandPalette } from './command-palette';
import { tasksApi } from '@/core/api/endpoints/tasks.api';

vi.mock('@/core/api/endpoints/tasks.api', () => ({
  tasksApi: {
    globalSearch: vi.fn(async () => ({ tasks: [], projects: [], comments: [] })),
  },
}));

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('@/ui/composites/demo/conclude-demo-dialog', () => ({
  ConcludeDemoDialog: () => null,
}));

vi.mock('@/core/hooks/use-current-workspace', () => ({
  useCurrentWorkspace: () => ({ workspace: { uuid: 'ws-1' }, workspaces: [], setWorkspace: () => {}, isLoading: false }),
}));

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={qc}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('CommandPalette — navigation coverage (D-003)', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
  });

  /**
   * Each row asserts that the user can reach the route from the empty-query
   * palette. Title is the visible label; route is the destination passed to
   * the navigate handler when the row is activated. The list is the contract
   * the test plan promised: every primary nav target must be reachable.
   */
  const expected: Array<[string, string]> = [
    ['Dashboard', '/dashboard'],
    ['Inbox', '/inbox'],
    ['Search', '/search'],
    ['Everything', '/everything'],
    ['Spaces', '/spaces'],
    ['Timesheets', '/timesheets'],
    ['Workload', '/workload'],
    ['Daily Standup', '/standup'],
    ['Squads', '/squads'],
    ['Members', '/members'],
    ['Workflows', '/workflows'],
    ['My Time Off', '/hr/requests'],
    ['Team Calendar', '/hr/calendar'],
    ['Trash', '/trash'],
    ['Profile & Preferences', '/profile'],
  ];

  it.each(expected)('palette can navigate to %s (route: %s)', (title, route) => {
    render(<CommandPalette open={true} onOpenChange={() => {}} />, { wrapper });
    const item = screen.getByText(title);
    fireEvent.click(item);
    expect(mockNavigate).toHaveBeenCalledWith(route);
  });

  it('exposes the "Create new task" action', () => {
    render(<CommandPalette open={true} onOpenChange={() => {}} />, { wrapper });
    expect(screen.getByText('Create new task')).toBeInTheDocument();
  });

  it('exposes the "Conclude demo" action', () => {
    render(<CommandPalette open={true} onOpenChange={() => {}} />, { wrapper });
    expect(screen.getByText('Conclude demo')).toBeInTheDocument();
  });

  it('every navigation entry has a unique id (no accidental duplicates)', () => {
    render(<CommandPalette open={true} onOpenChange={() => {}} />, { wrapper });
    // One <li>/option per palette item — at least 15 nav + 2 actions = 17 entries
    // (the ClickUp file-import nav entry was removed).
    const options = screen.getAllByRole('option');
    const ids = options.map((el) => el.getAttribute('id'));
    expect(new Set(ids).size).toBe(ids.length);
    expect(options.length).toBeGreaterThanOrEqual(17);
  });

  it('renders a command-palette dialog when open', () => {
    render(<CommandPalette open={true} onOpenChange={() => {}} />, { wrapper });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('renders nothing when closed', () => {
    render(<CommandPalette open={false} onOpenChange={() => {}} />, { wrapper });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('CommandPalette — search', () => {
  it('searches inside the current workspace', async () => {
    render(<CommandPalette open={true} onOpenChange={() => {}} />, { wrapper });
    fireEvent.change(screen.getByPlaceholderText('Search tasks, projects, or navigate...'), { target: { value: 'login' } });
    await waitFor(() => expect(tasksApi.globalSearch).toHaveBeenCalledWith('ws-1', 'login'));
  });
});
