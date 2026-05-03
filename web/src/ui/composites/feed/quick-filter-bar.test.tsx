import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { PresetCounts } from '@/core/api/endpoints/tasks.api';
import type { SavedView } from '@/core/types/view';
import { QuickFilterBar } from './quick-filter-bar';

const counts: PresetCounts = {
  myOpen: 12,
  overdue: 3,
  inReview: 1,
  blocked: 0,
  recentlyUpdated: 7,
};

function pinnedView(uuid: string, name: string): SavedView {
  return {
    id: 1,
    uuid,
    scope: 'project',
    projectId: 1,
    workspaceId: null,
    ownerId: null,
    name,
    description: null,
    viewType: 'list',
    config: {
      filters: {},
      sort: { field: 'position', order: 'ASC' },
      groupBy: '',
      pinnedAsChip: true,
    },
    visibility: 'private',
    isPinned: false,
    isDefault: false,
    position: 0,
    icon: null,
    color: null,
    createdAt: '',
    updatedAt: '',
  };
}

describe('QuickFilterBar', () => {
  it('renders all 5 built-in smart presets with their counts', () => {
    render(
      <QuickFilterBar
        activePresetId={null}
        onPresetChange={() => {}}
        counts={counts}
        pinnedViews={[]}
        activeViewUuid={undefined}
        onPinnedViewClick={() => {}}
      />,
    );
    expect(screen.getByText('My open')).toBeInTheDocument();
    expect(screen.getByText('Overdue')).toBeInTheDocument();
    expect(screen.getByText('In review')).toBeInTheDocument();
    expect(screen.getByText('Blocked')).toBeInTheDocument();
    expect(screen.getByText('Recently updated')).toBeInTheDocument();
    // The counts render adjacent to the chip labels.
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('clicking an inactive preset selects it; clicking the active preset clears it', () => {
    const onPresetChange = vi.fn();
    const { rerender } = render(
      <QuickFilterBar
        activePresetId={null}
        onPresetChange={onPresetChange}
        counts={counts}
        pinnedViews={[]}
        activeViewUuid={undefined}
        onPinnedViewClick={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Overdue/ }));
    expect(onPresetChange).toHaveBeenLastCalledWith('overdue');

    rerender(
      <QuickFilterBar
        activePresetId="overdue"
        onPresetChange={onPresetChange}
        counts={counts}
        pinnedViews={[]}
        activeViewUuid={undefined}
        onPinnedViewClick={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Overdue/ }));
    expect(onPresetChange).toHaveBeenLastCalledWith(null);
  });

  it('renders pinned saved views after the smart presets and dispatches on click', () => {
    const onPinnedViewClick = vi.fn();
    const view = pinnedView('view-1', 'Sprint 23');
    render(
      <QuickFilterBar
        activePresetId={null}
        onPresetChange={() => {}}
        counts={counts}
        pinnedViews={[view]}
        activeViewUuid={undefined}
        onPinnedViewClick={onPinnedViewClick}
      />,
    );
    const chip = screen.getByRole('button', { name: /Sprint 23/ });
    fireEvent.click(chip);
    expect(onPinnedViewClick).toHaveBeenCalledWith(view);
  });

  it('shows a dash when counts are not yet loaded', () => {
    render(
      <QuickFilterBar
        activePresetId={null}
        onPresetChange={() => {}}
        counts={undefined}
        pinnedViews={[]}
        activeViewUuid={undefined}
        onPinnedViewClick={() => {}}
      />,
    );
    // Five dashes — one per preset.
    const dashes = screen.getAllByText('–');
    expect(dashes.length).toBe(5);
  });
});
