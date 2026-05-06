import { useEffect, useMemo, useState } from 'react';
import { Button, EmptyState, SkeletonCard, Spinner } from '@/ui/primitives';
import { Icon } from '@/ui/atoms';
import { PageHeader } from '@/ui/layouts/page-header';
import { usePrDashboard } from '@/core/hooks/use-pr-dashboard';
import { loadPrDashboardSettings, savePrDashboardSettings, PrDashboardSettings } from '@/core/utils/pr-dashboard-settings';
import { PrCategory } from '@/core/types/github';
import { SummaryCards } from '@/ui/composites/pr-dashboard/summary-cards';
import { FilterBar } from '@/ui/composites/pr-dashboard/filter-bar';
import { PrRow } from '@/ui/composites/pr-dashboard/pr-row';
import { SettingsDialog } from '@/ui/composites/pr-dashboard/settings-dialog';
import { OrganizeBar, type GroupByMode } from '@/ui/composites/pr-dashboard/organize-bar';
import { PrGroup } from '@/ui/composites/pr-dashboard/pr-group';
import { CategorizedPr } from '@/core/types/github';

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
  const [activeCategory, setActiveCategory] = useState<PrCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [authorFilter, setAuthorFilter] = useState('');
  const [repoFilter, setRepoFilter] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState<GroupByMode>('repo');
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [hideDrafts, setHideDrafts] = useState(false);

  const { data, isLoading, isFetching, error, refetch, dataUpdatedAt, enabled } = usePrDashboard(
    settings.token,
    settings.entries,
  );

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
    for (const item of filteredPrs) {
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
  }, [filteredPrs, groupBy]);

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
    if (filteredPrs.length === 0) {
      return (
        <EmptyState
          icon="Filter"
          title="Nothing matches these filters"
          description="Try clearing filters or picking a different category."
          action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
        />
      );
    }
    if (groupBy === 'none') {
      return (
        <div className="space-y-2">
          {filteredPrs.map((item) => (
            <PrRow key={`${item.repo}#${item.pr.number}`} item={item} />
          ))}
        </div>
      );
    }
    return (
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
          />
        ))}
      </div>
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
      />
    </div>
  );
}
