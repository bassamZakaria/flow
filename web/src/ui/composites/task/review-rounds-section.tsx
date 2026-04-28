import { useMemo, useState } from 'react';
import { Icon } from '@/ui/atoms';
import { useReviewRounds } from '@/core/hooks/use-review-rounds';
import { useSetReviewRoundCount } from '@/core/hooks/use-lifecycle';
import { Skeleton } from '@/ui/primitives';
import { useConfirm } from '@/ui/composites/shared/confirm-dialog';

interface Props {
  taskUuid: string;
  /**
   * When provided, only review rounds whose lifecycle step's workflowStepUuid
   * is in this set are counted. Pass the UUIDs of the review steps for the
   * current phase to scope the counter.
   */
  reviewStepUuids?: string[];
}

export function ReviewRoundsSection({ taskUuid, reviewStepUuids }: Props) {
  const { data: rounds, isLoading } = useReviewRounds(taskUuid);
  const setCount = useSetReviewRoundCount();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const confirm = useConfirm();

  const count = useMemo(() => {
    const all = rounds ?? [];
    if (!reviewStepUuids || reviewStepUuids.length === 0) return all.length;
    return all.filter((r) => {
      const stepUuid = r.lifecycleStep?.workflowStepUuid;
      return stepUuid ? reviewStepUuids.includes(stepUuid) : false;
    }).length;
  }, [rounds, reviewStepUuids]);

  if (reviewStepUuids !== undefined && reviewStepUuids.length === 0) return null;
  if (!isLoading && count < 2) return null;

  function startEdit() {
    setDraft(String(count));
    setEditing(true);
  }

  async function commit() {
    const parsed = parseInt(draft, 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > count) {
      setEditing(false);
      return;
    }
    if (parsed === count) {
      setEditing(false);
      return;
    }
    const ok = await confirm({
      title: `Override review rounds to ${parsed}?`,
      message: `This deletes ${count - parsed} round(s) and cannot be undone.`,
      confirmLabel: 'Override',
      danger: true,
    });
    if (!ok) {
      setEditing(false);
      return;
    }
    setCount.mutate({ taskUuid, count: parsed }, { onSettled: () => setEditing(false) });
  }

  return (
    <div
      data-cy="review-rounds-section"
      className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400"
    >
      <Icon name="ShieldCheck" size={12} className="shrink-0" />
      <span>Review Rounds</span>
      {isLoading ? (
        <Skeleton className="h-4 w-6" />
      ) : editing ? (
        <input
          type="number"
          data-cy="review-rounds-input"
          min={1}
          max={count}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
            if (e.key === 'Escape') setEditing(false);
          }}
          disabled={setCount.isPending}
          autoFocus
          className="h-5 w-14 rounded border border-slate-300 bg-white px-1 text-xs font-semibold text-slate-700 focus:border-brand-400 focus:outline-none dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200"
          aria-label="Override review round count"
        />
      ) : (
        <button
          type="button"
          data-cy="review-rounds-count"
          onClick={startEdit}
          className="group inline-flex items-center gap-1 rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-slate-600 hover:bg-slate-300 dark:bg-slate-600 dark:text-slate-300 dark:hover:bg-slate-500"
          title="Click to override round count"
        >
          {count}
          <Icon name="Pencil" size={9} className="opacity-0 transition-opacity group-hover:opacity-60" />
        </button>
      )}
    </div>
  );
}
