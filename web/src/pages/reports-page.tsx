import { useMemo, useState } from 'react';
import { Button, Card, EmptyState, SkeletonCard } from '@/ui/primitives';
import { Stack, Inline, Icon } from '@/ui/atoms';
import { PageHeader } from '@/ui/layouts/page-header';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import {
  useCreateSavedReport,
  useDeleteSavedReport,
  useReportDefinitions,
  useRunReport,
  useSavedReports,
  useUpdateSavedReport,
} from '@/core/hooks/use-reports';
import type { ReportDefinition, ReportResult, SavedReport } from '@/core/types/reports';
import { ReportCatalogCard } from '@/ui/composites/reports/report-catalog-card';
import { SavedReportRow } from '@/ui/composites/reports/saved-report-row';
import { RunnerView } from '@/ui/composites/reports/runner-view';
import '@/ui/composites/reports/register-views';

type Tab = 'catalog' | 'saved';

interface RunnerState {
  definition: ReportDefinition;
  savedReport?: SavedReport;
  initialParams?: Record<string, unknown>;
  initialName?: string;
}

export function ReportsPage() {
  const { workspace } = useCurrentWorkspace();
  const workspaceUuid = workspace?.uuid;

  const definitionsQuery = useReportDefinitions();
  const savedQuery = useSavedReports(workspaceUuid);

  const runMutation = useRunReport(workspaceUuid);
  const createMutation = useCreateSavedReport(workspaceUuid);
  const updateMutation = useUpdateSavedReport(workspaceUuid);
  const deleteMutation = useDeleteSavedReport(workspaceUuid);

  const [tab, setTab] = useState<Tab>('catalog');
  const [runner, setRunner] = useState<RunnerState | null>(null);
  const [result, setResult] = useState<ReportResult | undefined>(undefined);
  const [error, setError] = useState<Error | null>(null);

  const definitions = definitionsQuery.data ?? [];
  const definitionsByKey = useMemo(
    () => new Map(definitions.map((d) => [d.key, d])),
    [definitions],
  );

  const grouped = useMemo(() => {
    const map = new Map<string, ReportDefinition[]>();
    for (const d of definitions) {
      const arr = map.get(d.category) ?? [];
      arr.push(d);
      map.set(d.category, arr);
    }
    return Array.from(map.entries());
  }, [definitions]);

  function openCatalogReport(def: ReportDefinition) {
    setRunner({ definition: def });
    setResult(undefined);
    setError(null);
  }

  function openSavedReport(saved: SavedReport) {
    const def = definitionsByKey.get(saved.key);
    if (!def) {
      setError(new Error(`Saved report references unknown definition: ${saved.key}`));
      return;
    }
    setRunner({
      definition: def,
      savedReport: saved,
      initialParams: saved.params,
      initialName: saved.name,
    });
    setResult(undefined);
    setError(null);
  }

  async function runWith(params: Record<string, unknown>) {
    if (!runner) return;
    setError(null);
    try {
      const r = await runMutation.mutateAsync({ key: runner.definition.key, params });
      setResult(r);
    } catch (e: unknown) {
      setError(e instanceof Error ? e : new Error(String(e)));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Reports' }]}
        subtitle="Run and save reports across your workspace"
      />

      {!runner && (
        <>
          <Inline gap="xs" className="border-b border-slate-200 dark:border-slate-700">
            <TabButton active={tab === 'catalog'} onClick={() => setTab('catalog')} label="Catalog" />
            <TabButton
              active={tab === 'saved'}
              onClick={() => setTab('saved')}
              label={`Saved${savedQuery.data ? ` (${savedQuery.data.length})` : ''}`}
            />
          </Inline>

          {tab === 'catalog' && (
            <CatalogPane
              isLoading={definitionsQuery.isLoading}
              grouped={grouped}
              onSelect={openCatalogReport}
            />
          )}

          {tab === 'saved' && (
            <SavedPane
              isLoading={savedQuery.isLoading}
              saved={savedQuery.data ?? []}
              definitionsByKey={definitionsByKey}
              onOpen={openSavedReport}
              onDelete={(s) => deleteMutation.mutate(s.uuid)}
              isDeleting={deleteMutation.isPending}
            />
          )}
        </>
      )}

      {runner && workspaceUuid && (
        <RunnerView
          definition={runner.definition}
          initialParams={runner.initialParams}
          initialName={runner.initialName}
          savedReport={runner.savedReport}
          isRunning={runMutation.isPending}
          result={result}
          error={error}
          onRun={runWith}
          onSaveNew={async (name, params) => {
            await createMutation.mutateAsync({ key: runner.definition.key, name, params });
            setTab('saved');
            setRunner(null);
          }}
          onUpdateSaved={async (uuid, name, params) => {
            await updateMutation.mutateAsync({ uuid, body: { name, params } });
          }}
          isSaving={createMutation.isPending || updateMutation.isPending}
          onBack={() => {
            setRunner(null);
            setResult(undefined);
            setError(null);
          }}
        />
      )}
    </div>
  );
}

function TabButton({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition ${
        active
          ? 'border-brand-500 text-brand-600 dark:text-brand-300'
          : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
      }`}
    >
      {label}
    </button>
  );
}

function CatalogPane({
  isLoading,
  grouped,
  onSelect,
}: {
  isLoading: boolean;
  grouped: Array<[string, ReportDefinition[]]>;
  onSelect: (def: ReportDefinition) => void;
}) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}
      </div>
    );
  }
  if (grouped.length === 0) {
    return (
      <EmptyState
        title="No reports yet"
        description="The report engine is in place — concrete reports will appear here as they are added to the registry."
      />
    );
  }
  return (
    <Stack gap="lg">
      {grouped.map(([category, defs]) => (
        <Stack key={category} gap="sm">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {category}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {defs.map((d) => (
              <ReportCatalogCard key={d.key} definition={d} onSelect={onSelect} />
            ))}
          </div>
        </Stack>
      ))}
    </Stack>
  );
}

function SavedPane({
  isLoading,
  saved,
  definitionsByKey,
  onOpen,
  onDelete,
  isDeleting,
}: {
  isLoading: boolean;
  saved: SavedReport[];
  definitionsByKey: Map<string, ReportDefinition>;
  onOpen: (s: SavedReport) => void;
  onDelete: (s: SavedReport) => void;
  isDeleting: boolean;
}) {
  if (isLoading) {
    return (
      <Stack gap="sm">
        {Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={i} />)}
      </Stack>
    );
  }
  if (saved.length === 0) {
    return (
      <EmptyState
        title="No saved reports"
        description="Run a report from the catalog and click 'Save as…' to keep its parameters."
      />
    );
  }
  return (
    <Stack gap="sm">
      {saved.map((s) => (
        <SavedReportRow
          key={s.uuid}
          saved={s}
          definitionName={definitionsByKey.get(s.key)?.name}
          onOpen={onOpen}
          onDelete={(s2) => {
            if (!isDeleting) onDelete(s2);
          }}
        />
      ))}
    </Stack>
  );
}

export default ReportsPage;
