import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWorkflows, usePatchWorkflow, useDeleteWorkflow } from '@/core/hooks/use-workflows';
import type { WorkflowStatus } from '@/core/types/workflow';
import { Button } from '@/ui/primitives/button';
import { Input } from '@/ui/primitives/input';
import { Skeleton } from '@/ui/primitives/skeleton';
import { Icon } from '@/ui/atoms/icon';
import { PageHeader } from '@/ui/layouts/page-header';
import { WorkflowCard } from '@/ui/composites/workflow/workflow-card';
import { NewWorkflowDialog } from '@/ui/composites/workflow/new-workflow-dialog';
import { useConfirm } from '@/ui/composites/shared/confirm-dialog';
import { useToast } from '@/ui/composites/shared/toast';

export function WorkflowsPage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const { data: workflows, isLoading } = useWorkflows();
  const patchWorkflow = usePatchWorkflow();
  const deleteWorkflow = useDeleteWorkflow();
  const confirm = useConfirm();
  const toast = useToast();

  const filtered = (workflows ?? []).filter(wf =>
    wf.name.toLowerCase().includes(query.toLowerCase()) ||
    (wf.description ?? '').toLowerCase().includes(query.toLowerCase()),
  );

  function handleToggleStatus(uuid: string, next: WorkflowStatus) {
    patchWorkflow.mutate({ uuid, patch: { status: next } });
  }

  async function handleDelete(uuid: string, name: string) {
    const ok = await confirm({
      title: `Delete workflow "${name}"?`,
      message: 'This cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    deleteWorkflow.mutate(uuid, {
      onError: (err) => {
        const message = err instanceof Error ? err.message : 'Failed to delete workflow';
        toast.error(message);
      },
    });
  }

  return (
    <div className="flex h-full flex-col">
      <div className="px-6 pt-6">
        <PageHeader
          breadcrumbs={[{ label: 'Workflows' }]}
          subtitle="Manage how tasks move through stages"
          primaryAction={
            <Button onClick={() => setDialogOpen(true)} className="shrink-0 whitespace-nowrap" size="sm">
              <Icon name="Plus" size="sm" /> New workflow
            </Button>
          }
        />
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-6 py-3 dark:border-slate-700">
        <div className="relative min-w-0 flex-1">
          <Icon name="Search" size="sm" className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            className="pl-7"
            placeholder="Search workflows…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search workflows"
          />
        </div>
      </div>
      <div className="flex-1 overflow-auto p-6">
        {isLoading ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-lg" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2">
            <p className="text-sm text-slate-500 dark:text-slate-400">No workflows yet</p>
            <Button onClick={() => setDialogOpen(true)}>
              <Icon name="Plus" size="sm" /> Create your first workflow
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {filtered.map(wf => (
              <WorkflowCard
                key={wf.uuid}
                workflow={wf}
                onClick={() => navigate(`/workflows/${wf.uuid}`)}
                onToggleStatus={(next) => handleToggleStatus(wf.uuid, next)}
                onDelete={() => handleDelete(wf.uuid, wf.name)}
              />
            ))}
          </div>
        )}
      </div>
      <NewWorkflowDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onCreated={(uuid) => navigate(`/workflows/${uuid}`)}
      />
    </div>
  );
}
