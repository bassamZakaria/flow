import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { workflowsApi } from '@/core/api/endpoints/workflows.api';
import type { WorkflowVersionTree, ValidationReport } from '@/core/types/workflow';

export function useWorkflowEditor(versionUuid: string | undefined) {
  const qc = useQueryClient();
  const queryKey = ['workflow-version', versionUuid] as const;

  const tree = useQuery({
    queryKey,
    queryFn: () => workflowsApi.getTree(versionUuid!),
    enabled: !!versionUuid,
  });

  const [draft, setDraft] = useState<WorkflowVersionTree | null>(null);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (tree.data) setDraft(tree.data); }, [tree.data]);

  const save = useMutation({
    mutationFn: (next: WorkflowVersionTree) =>
      workflowsApi.bulkUpsert(versionUuid!, {
        phases: next.phases,
        steps: next.steps,
        transitions: next.transitions,
        dependencies: next.dependencies,
      }),
    onSuccess: (saved) => {
      qc.setQueryData(queryKey, saved);
      setDraft(saved);
      setDirty(false);
    },
  });

  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);
  function update(next: WorkflowVersionTree) {
    setDraft(next);
    setDirty(true);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => save.mutate(next), 1000);
  }

  const validate = useQuery({
    queryKey: ['workflow-version-validate', versionUuid],
    queryFn: () => workflowsApi.validate(versionUuid!),
    enabled: !!versionUuid && !dirty,
  });

  return {
    tree: draft,
    isLoading: tree.isLoading,
    error: tree.error,
    update,
    dirty,
    isSaving: save.isPending,
    validation: validate.data as ValidationReport | undefined,
  };
}
