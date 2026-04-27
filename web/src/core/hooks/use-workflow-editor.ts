import { useCallback, useEffect, useRef, useState } from 'react';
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
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  useEffect(() => {
    if (tree.data) {
      setDraft(tree.data);
      setLastSavedAt(Date.now());
    }
  }, [tree.data]);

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
      setLastSavedAt(Date.now());
    },
  });

  const timer = useRef<number | null>(null);
  const pendingDraftRef = useRef<WorkflowVersionTree | null>(null);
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
    pendingDraftRef.current = next;
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => save.mutate(next), 1000);
  }

  const saveNow = useCallback(() => {
    const pending = pendingDraftRef.current;
    if (!pending || !dirty) return;
    if (timer.current) window.clearTimeout(timer.current);
    save.mutate(pending);
  }, [dirty, save]);

  // ⌘S / Ctrl+S triggers a manual save
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveNow();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [saveNow]);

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
    saveNow,
    dirty,
    isSaving: save.isPending,
    saveError: save.error as Error | null,
    lastSavedAt,
    validation: validate.data as ValidationReport | undefined,
  };
}
