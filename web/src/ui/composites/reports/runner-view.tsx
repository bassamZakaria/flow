import { useEffect, useMemo, useState } from 'react';
import { Button, Card, EmptyState, Input, SkeletonTable } from '@/ui/primitives';
import { Stack, Inline, Icon } from '@/ui/atoms';
import type { ReportDefinition, ReportResult, SavedReport } from '@/core/types/reports';

import { JsonSchemaForm } from './json-schema-form';
import { GenericTableView } from './views/generic-table-view';
import { getReportView } from './view-registry';

interface RunnerViewProps {
  definition: ReportDefinition;
  initialParams?: Record<string, unknown>;
  initialName?: string;
  savedReport?: SavedReport;
  isRunning: boolean;
  result: ReportResult | undefined;
  error: Error | null;
  onRun: (params: Record<string, unknown>) => void;
  onSaveNew?: (name: string, params: Record<string, unknown>) => Promise<void> | void;
  onUpdateSaved?: (uuid: string, name: string, params: Record<string, unknown>) => Promise<void> | void;
  isSaving?: boolean;
  onBack: () => void;
}

export function RunnerView({
  definition,
  initialParams,
  initialName,
  savedReport,
  isRunning,
  result,
  error,
  onRun,
  onSaveNew,
  onUpdateSaved,
  isSaving = false,
  onBack,
}: RunnerViewProps) {
  const [params, setParams] = useState<Record<string, unknown>>(initialParams ?? definition.defaultParams ?? {});
  const [name, setName] = useState(initialName ?? definition.name);
  const [showSaveAs, setShowSaveAs] = useState(false);
  const [saveAsName, setSaveAsName] = useState(definition.name);

  useEffect(() => {
    setParams(initialParams ?? definition.defaultParams ?? {});
    setName(initialName ?? definition.name);
  }, [definition, initialParams, initialName]);

  const ViewComponent = useMemo(() => getReportView(definition.key) ?? GenericTableView, [definition.key]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
      <aside className="space-y-4">
        <Inline gap="xs" align="center">
          <Button variant="ghost" size="sm" onClick={onBack} aria-label="Back to catalog">
            <Icon name="arrow-left" size="sm" />
            <span>Back</span>
          </Button>
        </Inline>

        <Card className="p-4">
          <Stack gap="md">
            <Stack gap="xs">
              <h3 className="truncate text-base font-semibold text-slate-900 dark:text-white">
                {definition.name}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">{definition.description}</p>
            </Stack>

            <div className="space-y-1">
              <label htmlFor="report-name" className="text-sm font-medium text-slate-800 dark:text-slate-100">
                Report name
              </label>
              <Input
                id="report-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-label="Report name"
              />
            </div>

            <JsonSchemaForm schema={definition.paramsSchema} value={params} onChange={setParams} />

            <Inline gap="sm" wrap>
              <Button onClick={() => onRun(params)} disabled={isRunning}>
                {isRunning ? 'Running…' : 'Run report'}
              </Button>
              {savedReport && onUpdateSaved && (
                <Button
                  variant="secondary"
                  disabled={isSaving}
                  onClick={() => onUpdateSaved(savedReport.uuid, name, params)}
                >
                  Save changes
                </Button>
              )}
              {!savedReport && onSaveNew && (
                <Button
                  variant="secondary"
                  disabled={isSaving}
                  onClick={() => {
                    setSaveAsName(name);
                    setShowSaveAs(true);
                  }}
                >
                  Save as…
                </Button>
              )}
            </Inline>

            {showSaveAs && onSaveNew && (
              <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-700 dark:bg-slate-800/40">
                <label htmlFor="save-as-name" className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  Saved-report name
                </label>
                <Input
                  id="save-as-name"
                  value={saveAsName}
                  onChange={(e) => setSaveAsName(e.target.value)}
                />
                <Inline gap="sm">
                  <Button
                    onClick={async () => {
                      await onSaveNew(saveAsName, params);
                      setShowSaveAs(false);
                    }}
                    disabled={isSaving || !saveAsName.trim()}
                  >
                    Save
                  </Button>
                  <Button variant="ghost" onClick={() => setShowSaveAs(false)} disabled={isSaving}>
                    Cancel
                  </Button>
                </Inline>
              </div>
            )}
          </Stack>
        </Card>
      </aside>

      <section className="min-w-0">
        {isRunning && <SkeletonTable rows={8} />}
        {!isRunning && error && (
          <Card className="p-4">
            <p className="text-sm text-red-600 dark:text-red-400">
              {error.message ?? 'Failed to run report.'}
            </p>
          </Card>
        )}
        {!isRunning && !error && !result && (
          <EmptyState
            title="Run the report to see results"
            description="Adjust parameters on the left, then press Run."
          />
        )}
        {!isRunning && !error && result && <ViewComponent result={result} />}
      </section>
    </div>
  );
}
