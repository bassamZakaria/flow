import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  closestCenter,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Button, EmptyState, SkeletonCard, Spinner } from '@/ui/primitives';
import { Icon } from '@/ui/atoms';
import { PageHeader } from '@/ui/layouts/page-header';
import { usePrDashboard } from '@/core/hooks/use-pr-dashboard';
import { useWorkspaceMembers } from '@/core/hooks/use-workspaces';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useAuth } from '@/core/hooks/use-auth';
import { useWorkspacePermissions } from '@/core/hooks/use-permissions';
import { PermissionKey } from '@/core/types/permission';
import { usePrLookups } from '@/core/hooks/use-pull-requests';
import { fetchOrgReposDetailed } from '@/core/api/github';
import { tasksApi } from '@/core/api/endpoints/tasks.api';
import {
  loadPrDashboardSettings,
  savePrDashboardSettings,
  PrDashboardSettings,
} from '@/core/utils/pr-dashboard-settings';
import {
  PR_PRIORITY_ORDER,
  type PrMetaMap,
  type PrPriority,
  getMetaFor,
  loadPrMeta,
  prKey,
  reorderPr,
  savePrMeta,
  setPriorityFor,
} from '@/core/utils/pr-meta-store';
import { PrCategory } from '@/core/types/github';
import { SummaryCards } from '@/ui/composites/pr-dashboard/summary-cards';
import { FilterBar } from '@/ui/composites/pr-dashboard/filter-bar';
import { PrRow } from '@/ui/composites/pr-dashboard/pr-row';
import { SettingsDialog } from '@/ui/composites/pr-dashboard/settings-dialog';
import { MapAuthorsDialog } from '@/ui/composites/pr-dashboard/map-authors-dialog';
import {
  OrganizeBar,
  type GroupByMode,
  type SortMode,
} from '@/ui/composites/pr-dashboard/organize-bar';
import { PrGroup } from '@/ui/composites/pr-dashboard/pr-group';
import { LinkTaskDialog } from '@/ui/composites/pr-dashboard/link-task-dialog';
import { CategorizedPr } from '@/core/types/github';
import type { User } from '@/core/types/domain';


function formatLastUpdated(ts: number | undefined): string {
  if (!ts) return '';
  const seconds = Math.round((Date.now() - ts) / 1000);
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  return `${hours}h ago`;
}

export function PullRequestsPage() {
  const [settings, setSettings] = useState<PrDashboardSettings>(() => loadPrDashboardSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mapAuthorsOpen, setMapAuthorsOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<PrCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [authorFilter, setAuthorFilter] = useState('');
  const [repoFilter, setRepoFilter] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState<GroupByMode>('repo');
  const [sortMode, setSortMode] = useState<SortMode>('updated');
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [hideDrafts, setHideDrafts] = useState(false);
  const [meta, setMeta] = useState<PrMetaMap>(() => loadPrMeta());
  const [linkTarget, setLinkTarget] = useState<CategorizedPr | null>(null);
  const [flatLimit, setFlatLimit] = useState(50);

  // Single key capturing every filter input — resets both the flat-mode
  // limit and each group's show-more limit when filtering changes.
  const filterKey = useMemo(
    () =>
      [search, authorFilter, repoFilter.join(','), hideDrafts, activeCategory, groupBy].join('|'),
    [search, authorFilter, repoFilter, hideDrafts, activeCategory, groupBy],
  );

  useEffect(() => {
    setFlatLimit(50);
  }, [filterKey]);

  const updateMeta = (updater: (prev: PrMetaMap) => PrMetaMap) => {
    setMeta((prev) => {
      const next = updater(prev);
      savePrMeta(next);
      return next;
    });
  };

  const { data, isLoading, isFetching, error, refetch, dataUpdatedAt, enabled } = usePrDashboard(
    settings.token,
    settings.entries,
  );

  const { workspace } = useCurrentWorkspace();
  const workspaceUuid = workspace?.uuid;
  const searchTasksForLink = useCallback(
    async (query: string) => (workspaceUuid ? (await tasksApi.globalSearch(workspaceUuid, query)).tasks : []),
    [workspaceUuid],
  );
  const { user: authUser } = useAuth();
  const { data: workspaceMembers } = useWorkspaceMembers(workspace?.uuid);
  const myMember = useMemo(
    () => (workspaceMembers ?? []).find((m) => m.user.uuid === authUser?.uuid),
    [workspaceMembers, authUser?.uuid],
  );
  const { can } = useWorkspacePermissions(workspace?.uuid, myMember?.role);
  const canMapAuthors = can(PermissionKey.MembersChangeRole);

  const githubMemberMap = useMemo(() => {
    const map = new Map<string, User>();
    for (const m of workspaceMembers ?? []) {
      if (m.user.githubLogin) {
        map.set(m.user.githubLogin.toLowerCase(), m.user);
      }
    }
    return map;
  }, [workspaceMembers]);

  // Bulk-fetch reverse-lookup results so each row can render its linked-task
  // chips. Disabled when the dashboard is empty so we don't fire pointless
  // requests on first paint.
  const lookupKeys = useMemo(
    () => (data?.prs ?? []).map((p) => ({ repo: p.repo, number: p.pr.number })),
    [data],
  );
  const { map: linkedMap } = usePrLookups(workspaceUuid, lookupKeys, lookupKeys.length > 0);

  useEffect(() => {
    if (settings.entries.length === 0 && !settingsOpen) {
      setSettingsOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.entries.length]);

  const handleSaveSettings = (next: PrDashboardSettings) => {
    setSettings(next);
    savePrDashboardSettings(next);
  };

  const draftCount = useMemo(
    () => (data?.prs ?? []).reduce((acc, p) => (p.category === 'draft' ? acc + 1 : acc), 0),
    [data],
  );

  const filteredPrs = useMemo(() => {
    if (!data) return [];
    const term = search.trim().toLowerCase();
    const author = authorFilter.trim().toLowerCase();
    return data.prs.filter((p) => {
      if (hideDrafts && p.category === 'draft') return false;
      if (activeCategory !== 'all' && p.category !== activeCategory) return false;
      if (repoFilter.length > 0 && !repoFilter.includes(p.repo)) return false;
      if (author && !(p.pr.user?.login.toLowerCase().includes(author))) return false;
      if (term) {
        const haystack = `${p.pr.title} ${p.pr.head.ref}`.toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      return true;
    });
  }, [data, activeCategory, repoFilter, authorFilter, search, hideDrafts]);

  const sortedPrs = useMemo(() => {
    const list = [...filteredPrs];
    if (sortMode === 'priority') {
      list.sort((a, b) => {
        const ra = PR_PRIORITY_ORDER[getMetaFor(meta, a.repo, a.pr.number).priority];
        const rb = PR_PRIORITY_ORDER[getMetaFor(meta, b.repo, b.pr.number).priority];
        if (ra !== rb) return ra - rb;
        // Tie-breaker: more recently updated PRs first.
        return a.pr.updated_at > b.pr.updated_at ? -1 : 1;
      });
    } else if (sortMode === 'manual') {
      list.sort((a, b) => {
        const ma = getMetaFor(meta, a.repo, a.pr.number).manualOrder;
        const mb = getMetaFor(meta, b.repo, b.pr.number).manualOrder;
        // PRs without a manual order fall to the end, ordered by updated_at.
        if (ma == null && mb == null) {
          return a.pr.updated_at > b.pr.updated_at ? -1 : 1;
        }
        if (ma == null) return 1;
        if (mb == null) return -1;
        return ma - mb;
      });
    }
    // Default: list is already sorted by updated_at desc from usePrDashboard.
    return list;
  }, [filteredPrs, sortMode, meta]);

  const toggleRepo = (repo: string) => {
    setRepoFilter((prev) => {
      if (prev.length === 0) {
        const others = (data?.byRepo ?? []).map((r) => r.repo).filter((r) => r !== repo);
        return others;
      }
      if (prev.includes(repo)) return prev.filter((r) => r !== repo);
      return [...prev, repo];
    });
  };

  interface PrGrouping {
    id: string;
    label: string;
    kind: 'repo' | 'org';
    items: CategorizedPr[];
    repoCount?: number;
  }

  const groups: PrGrouping[] = useMemo(() => {
    if (groupBy === 'none') return [];
    const map = new Map<string, { items: CategorizedPr[]; repos: Set<string> }>();
    for (const item of sortedPrs) {
      const id = groupBy === 'repo' ? item.repo : (item.repo.split('/')[0] || item.repo);
      const bucket = map.get(id) ?? { items: [], repos: new Set<string>() };
      bucket.items.push(item);
      bucket.repos.add(item.repo);
      map.set(id, bucket);
    }
    return Array.from(map.entries())
      .map(([id, bucket]) => ({
        id,
        label: id,
        kind: (groupBy === 'org' ? 'org' : 'repo') as 'repo' | 'org',
        items: bucket.items,
        repoCount: groupBy === 'org' ? bucket.repos.size : undefined,
      }))
      .sort((a, b) => (a.items.length === b.items.length ? a.label.localeCompare(b.label) : b.items.length - a.items.length));
  }, [sortedPrs, groupBy]);

  const toggleGroup = (id: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const expandAll = () => setCollapsedGroups(new Set());
  const collapseAll = () => setCollapsedGroups(new Set(groups.map((g) => g.id)));

  const hasFilters = search !== '' || authorFilter !== '' || repoFilter.length > 0 || hideDrafts;
  const clearFilters = () => {
    setSearch('');
    setAuthorFilter('');
    setRepoFilter([]);
    setHideDrafts(false);
  };

  const handleSelectCategory = (next: PrCategory | 'all') => {
    setActiveCategory(next);
    if (next === 'draft') setHideDrafts(false);
  };

  const handleHideDraftsChange = (next: boolean) => {
    setHideDrafts(next);
    if (next && activeCategory === 'draft') setActiveCategory('all');
  };

  const getPriority = (item: CategorizedPr): PrPriority =>
    getMetaFor(meta, item.repo, item.pr.number).priority;

  const setPriority = (item: CategorizedPr, next: PrPriority) => {
    updateMeta((prev) => setPriorityFor(prev, item.repo, item.pr.number, next));
  };

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    // The dragged PR's id is `${repo}#${number}`. Resolve repo+number from
    // sortedPrs since the same id is used for the SortableContext.
    const activeId = String(active.id);
    const overId = String(over.id);

    // Find the group that the drag happened within so reordering a single
    // group doesn't reshuffle the rest of the list.
    const findGroupItems = (): CategorizedPr[] | null => {
      if (groupBy === 'none') return sortedPrs;
      for (const g of groups) {
        if (g.items.some((it) => `${it.repo}#${it.pr.number}` === activeId)) {
          return g.items;
        }
      }
      return null;
    };
    const groupItems = findGroupItems();
    if (!groupItems) return;

    const fromIdx = groupItems.findIndex((it) => `${it.repo}#${it.pr.number}` === activeId);
    const toIdx = groupItems.findIndex((it) => `${it.repo}#${it.pr.number}` === overId);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;

    const draggedItem = groupItems[fromIdx];
    const withoutDragged = groupItems.filter((_, i) => i !== fromIdx);
    const neighbours = withoutDragged.map((it) => ({
      repo: it.repo,
      number: it.pr.number,
      manualOrder: getMetaFor(meta, it.repo, it.pr.number).manualOrder,
    }));
    updateMeta((prev) =>
      reorderPr(prev, draggedItem.repo, draggedItem.pr.number, neighbours, toIdx),
    );
    if (sortMode !== 'manual') {
      // Switch to manual sort so the user immediately sees their drag take
      // effect (otherwise the list re-snaps to updated_at order).
      setSortMode('manual');
    }
  };

  const dndDraggable = sortMode === 'manual';

  const renderBody = () => {
    if (!enabled) {
      return (
        <EmptyState
          icon="GitPullRequest"
          title="Connect GitHub to load your PRs"
          description="Add a personal access token and at least one repository to start tracking pull-request status across orgs."
          action={
            <Button onClick={() => setSettingsOpen(true)}>
              <Icon name="Settings" size="sm" /> Open settings
            </Button>
          }
        />
      );
    }
    if (isLoading) {
      return (
        <div className="space-y-2">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      );
    }
    if (error) {
      return (
        <EmptyState
          icon="AlertTriangle"
          title="Couldn't load pull requests"
          description={error.message}
          action={<Button onClick={() => refetch()}>Retry</Button>}
        />
      );
    }
    if (!data || data.prs.length === 0) {
      return (
        <EmptyState
          icon="CheckCircle2"
          title="No open pull requests"
          description="All clear across the repos you're tracking."
        />
      );
    }
    if (sortedPrs.length === 0) {
      return (
        <EmptyState
          icon="Filter"
          title="Nothing matches these filters"
          description="Try clearing filters or picking a different category."
          action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
        />
      );
    }

    const visibleFlat = sortedPrs.slice(0, flatLimit);
    const flatRemaining = sortedPrs.length - visibleFlat.length;

    const flatBody =
      groupBy === 'none' ? (
        <div className="space-y-2">
          {visibleFlat.map((item) => (
            <PrRow
              key={`${item.repo}#${item.pr.number}`}
              item={item}
              draggable={dndDraggable}
              priority={getPriority(item)}
              onPriorityChange={(next) => setPriority(item, next)}
              linkedTasks={linkedMap.get(prKey(item.repo, item.pr.number))}
              onLinkClick={() => setLinkTarget(item)}
              githubMemberMap={githubMemberMap}
            />
          ))}
          {flatRemaining > 0 && (
            <div className="flex justify-center pt-1">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setFlatLimit((l) => l + 50)}
                aria-label={`Show more pull requests (${flatRemaining} remaining)`}
              >
                Show more ({flatRemaining} remaining)
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {groups.map((g) => (
            <PrGroup
              key={g.id}
              id={g.id}
              label={g.label}
              kind={g.kind}
              items={g.items}
              collapsed={collapsedGroups.has(g.id)}
              onToggle={toggleGroup}
              repoCount={g.repoCount}
              draggable={dndDraggable}
              getPriority={getPriority}
              onPriorityChange={setPriority}
              getLinkedTasks={(item) => linkedMap.get(prKey(item.repo, item.pr.number))}
              onLinkClick={(item) => setLinkTarget(item)}
              githubMemberMap={githubMemberMap}
              filterKey={filterKey}
            />
          ))}
        </div>
      );

    if (!dndDraggable) return flatBody;

    // Manual sort: wrap the body in a single DndContext. Each group already
    // hosts its own SortableContext, and the flat-mode body needs one too.
    if (groupBy === 'none') {
      const ids = visibleFlat.map((p) => `${p.repo}#${p.pr.number}`);
      return (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableFlatBody ids={ids}>{flatBody}</SortableFlatBody>
        </DndContext>
      );
    }
    return (
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        {flatBody}
      </DndContext>
    );
  };

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        breadcrumbs={[{ label: 'Pull Requests' }]}
        subtitle="Live status across the GitHub repos you've connected — drafts, ready, changes requested, approved."
        favorite={{ path: '/pull-requests', label: 'Pull Requests' }}
        actions={
          <div className="flex items-center gap-2">
            {dataUpdatedAt > 0 && (
              <span className="hidden text-xs text-slate-500 dark:text-slate-400 sm:inline">
                Updated {formatLastUpdated(dataUpdatedAt)}
              </span>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => refetch()}
              disabled={!enabled || isFetching}
            >
              {isFetching ? <Spinner size="sm" /> : <Icon name="RefreshCw" size="sm" />}
              Refresh
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setMapAuthorsOpen(true)}
              disabled={!enabled || !workspace}
              title={!workspace ? 'Pick a workspace first' : 'Map GitHub authors to Flow members'}
            >
              <Icon name="Users" size="sm" /> Map authors
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSettingsOpen(true)}
            >
              <Icon name="Settings" size="sm" /> Settings
            </Button>
          </div>
        }
      />
      <div className="flex-1 space-y-6 overflow-y-auto p-4 sm:p-6">
        {enabled && data && (
          <>
            <SummaryCards
              prs={data.prs}
              totalRepos={data.totalRepos}
              failedRepos={data.failedRepos}
              activeCategory={activeCategory}
              onSelectCategory={handleSelectCategory}
            />
            <FilterBar
              search={search}
              onSearchChange={setSearch}
              authorFilter={authorFilter}
              onAuthorChange={setAuthorFilter}
              repoFilter={repoFilter}
              availableRepos={data.byRepo.map((r) => r.repo)}
              onToggleRepo={toggleRepo}
              hideDrafts={hideDrafts}
              onHideDraftsChange={handleHideDraftsChange}
              draftCount={draftCount}
              hasFilters={hasFilters}
              onClear={clearFilters}
            />
            <OrganizeBar
              groupBy={groupBy}
              onGroupByChange={setGroupBy}
              sort={sortMode}
              onSortChange={setSortMode}
              groupCount={groups.length}
              onExpandAll={expandAll}
              onCollapseAll={collapseAll}
            />
          </>
        )}
        {renderBody()}
      </div>
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        initial={settings}
        onSave={handleSaveSettings}
        loadRepos={fetchOrgReposDetailed}
      />
      {workspace && (
        <MapAuthorsDialog
          open={mapAuthorsOpen}
          onOpenChange={setMapAuthorsOpen}
          prs={data?.prs ?? []}
          members={workspaceMembers ?? []}
          workspaceUuid={workspace.uuid}
          canEdit={canMapAuthors}
        />
      )}
      <LinkTaskDialog
        open={linkTarget !== null}
        onOpenChange={(o) => {
          if (!o) setLinkTarget(null);
        }}
        pr={linkTarget}
        searchTasks={searchTasksForLink}
      />
    </div>
  );
}

function SortableFlatBody({
  ids,
  children,
}: {
  ids: string[];
  children: React.ReactNode;
}) {
  return (
    <SortableContext items={ids} strategy={verticalListSortingStrategy}>
      {children}
    </SortableContext>
  );
}
