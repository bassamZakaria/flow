import { useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, MessageSquare, ShieldCheck, XCircle } from 'lucide-react';
import clsx from 'clsx';
import { LifecycleStepKey, PhaseType, ReviewRound, ReviewRoundStatus } from '@/core/types/domain';
import { useReviewRounds } from '@/core/hooks/use-review-rounds';
import { useLifecycleTransition } from '@/core/hooks/use-lifecycle';
import { Badge } from '../shared/badge';
import { Avatar } from '../shared/avatar';
import { Button } from '@/ui/primitives/button';
import { Dialog } from '@/ui/primitives/dialog';
import { Textarea } from '@/ui/primitives/input';
import { Skeleton } from '../shared/skeleton';
import { useToast } from '../shared/toast';

interface Props {
  taskUuid: string;
  /**
   * If provided, only rounds belonging to this phase are rendered. DESIGN_REVIEW
   * rounds live in DESIGN, PR_REVIEW rounds live in DEVELOPMENT.
   */
  phaseType?: PhaseType;
}

const PHASE_STEP_KEYS: Record<PhaseType, LifecycleStepKey[]> = {
  [PhaseType.Design]: [LifecycleStepKey.DesignReview],
  [PhaseType.Development]: [LifecycleStepKey.PrReview],
  [PhaseType.Demo]: [],
  [PhaseType.Done]: [],
};

const STATUS_BADGE: Record<ReviewRoundStatus, { tone: string; label: string }> = {
  PENDING: {
    tone: 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300',
    label: 'Pending',
  },
  IN_REVIEW: {
    tone: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
    label: 'In Review',
  },
  CHANGES_REQUESTED: {
    tone: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
    label: 'Changes Requested',
  },
  APPROVED: {
    tone: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
    label: 'Approved',
  },
};

function relativeTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const then = new Date(iso).getTime();
  const diffMs = Date.now() - then;
  const sec = Math.round(diffMs / 1000);
  if (sec < 60) return 'just now';
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.round(hr / 24);
  if (day < 30) return `${day}d ago`;
  const mon = Math.round(day / 30);
  if (mon < 12) return `${mon}mo ago`;
  return `${Math.round(mon / 12)}y ago`;
}

/**
 * Map the review step to the lifecycle steps used for Approve / Request Changes.
 * Approve advances past the review, Request Changes routes to the fix step.
 */
function resolveTransitionTargets(stepKey: string | null | undefined): {
  approveTo: LifecycleStepKey | null;
  changesTo: LifecycleStepKey | null;
} {
  if (stepKey === LifecycleStepKey.DesignReview) {
    return {
      approveTo: LifecycleStepKey.PendingDevelopment,
      changesTo: LifecycleStepKey.FixDesignComments,
    };
  }
  if (stepKey === LifecycleStepKey.PrReview) {
    return {
      approveTo: LifecycleStepKey.PendingDemo,
      changesTo: LifecycleStepKey.FixReviewComments,
    };
  }
  return { approveTo: null, changesTo: null };
}

export function ReviewRoundsSection({ taskUuid, phaseType }: Props) {
  const { data: rounds, isLoading } = useReviewRounds(taskUuid);
  const transition = useLifecycleTransition();
  const { error } = useToast();
  const [expanded, setExpanded] = useState(true);
  const [feedbackDialogOpen, setFeedbackDialogOpen] = useState(false);
  const [feedbackDraft, setFeedbackDraft] = useState('');
  const [pendingRound, setPendingRound] = useState<ReviewRound | null>(null);

  const allowedKeys = phaseType ? PHASE_STEP_KEYS[phaseType] : null;
  const list = useMemo(() => {
    const all = rounds ?? [];
    if (!allowedKeys) return all;
    return all.filter((r) => {
      const key = r.lifecycleStep?.stepKey;
      return key ? (allowedKeys as string[]).includes(key) : false;
    });
  }, [rounds, allowedKeys]);
  const activeRound = useMemo(
    () => list.find((r) => r.status === 'IN_REVIEW') ?? null,
    [list],
  );

  // When scoped to a phase that has no review step, render nothing.
  if (allowedKeys && allowedKeys.length === 0) return null;
  // If scoped and there are no rounds for that phase yet, stay quiet (the
  // rounds appear automatically once the task enters review).
  if (allowedKeys && !isLoading && list.length === 0) return null;

  function handleApprove(round: ReviewRound) {
    const { approveTo } = resolveTransitionTargets(round.lifecycleStep?.stepKey);
    if (!approveTo) {
      error('Cannot approve — unknown review step');
      return;
    }
    transition.mutate({ taskUuid, toStep: approveTo });
  }

  function handleRequestChanges(round: ReviewRound) {
    setPendingRound(round);
    setFeedbackDraft('');
    setFeedbackDialogOpen(true);
  }

  function submitRequestChanges() {
    if (!pendingRound) return;
    const { changesTo } = resolveTransitionTargets(pendingRound.lifecycleStep?.stepKey);
    if (!changesTo) {
      error('Cannot request changes — unknown review step');
      return;
    }
    transition.mutate(
      { taskUuid, toStep: changesTo },
      {
        onSuccess: () => {
          setFeedbackDialogOpen(false);
          setPendingRound(null);
          setFeedbackDraft('');
        },
      },
    );
  }

  return (
    <div data-cy="review-rounds-section">
      <button
        type="button"
        data-cy="review-rounds-toggle"
        onClick={() => setExpanded((v) => !v)}
        className="mb-1.5 flex w-full items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
        aria-expanded={expanded}
      >
        {expanded ? (
          <ChevronDown size={12} className="shrink-0" />
        ) : (
          <ChevronRight size={12} className="shrink-0" />
        )}
        <ShieldCheck size={12} className="shrink-0" />
        Review Rounds
        {list.length > 0 && (
          <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-slate-600 dark:bg-slate-600 dark:text-slate-300">
            {list.length}
          </span>
        )}
      </button>

      {expanded && (
        <>
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : list.length === 0 ? (
            <div
              data-cy="review-rounds-empty"
              className="rounded-md border border-dashed border-slate-200 p-3 text-center text-xs text-slate-400 dark:border-slate-600 dark:text-slate-500"
            >
              No review rounds yet. Rounds are created automatically when the task enters Design Review or PR Review.
            </div>
          ) : (
            <ul className="space-y-2" role="list">
              {list.map((round) => (
                <ReviewRoundRow
                  key={round.uuid}
                  round={round}
                  isCurrent={activeRound?.uuid === round.uuid}
                  isPending={transition.isPending}
                  onApprove={() => handleApprove(round)}
                  onRequestChanges={() => handleRequestChanges(round)}
                />
              ))}
            </ul>
          )}
        </>
      )}

      <Dialog
        open={feedbackDialogOpen}
        onOpenChange={(open) => {
          setFeedbackDialogOpen(open);
          if (!open) {
            setPendingRound(null);
            setFeedbackDraft('');
          }
        }}
        title="Request Changes"
      >
        <div className="space-y-4">
          <div>
            <label
              htmlFor="review-round-feedback"
              className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400"
            >
              Feedback (optional)
            </label>
            <Textarea
              id="review-round-feedback"
              data-cy="review-round-feedback-input"
              value={feedbackDraft}
              onChange={(e) => setFeedbackDraft(e.target.value)}
              placeholder="What needs to change?"
              rows={4}
              autoFocus
            />
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              This will route the task to the fix step for the reviewer's comments.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setFeedbackDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              data-cy="review-round-request-changes-submit"
              type="button"
              variant="danger"
              disabled={transition.isPending}
              onClick={submitRequestChanges}
            >
              {transition.isPending ? 'Sending…' : 'Request Changes'}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

interface RowProps {
  round: ReviewRound;
  isCurrent: boolean;
  isPending: boolean;
  onApprove: () => void;
  onRequestChanges: () => void;
}

function ReviewRoundRow({ round, isCurrent, isPending, onApprove, onRequestChanges }: RowProps) {
  const [showFullFeedback, setShowFullFeedback] = useState(false);
  const statusMeta = STATUS_BADGE[round.status];
  const reviewer = round.reviewer;
  const feedback = round.feedback ?? '';
  const feedbackTooLong = feedback.length > 160;
  const feedbackToShow = showFullFeedback || !feedbackTooLong ? feedback : feedback.slice(0, 160) + '…';

  return (
    <li
      data-cy={`review-round-row-${round.uuid}`}
      className={clsx(
        'rounded-md border p-3 text-sm',
        isCurrent
          ? 'border-brand-200 bg-brand-50 dark:border-brand-800 dark:bg-brand-900/20'
          : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800',
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="shrink-0 font-semibold text-slate-900 dark:text-white">
          Round #{round.roundNumber}
        </span>
        <Badge
          tone={statusMeta.tone}
          data-cy={`review-round-status-${round.uuid}`}
          className="text-[10px]"
        >
          {statusMeta.label}
        </Badge>
        {reviewer ? (
          <span className="flex shrink-0 items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
            <Avatar
              name={`${reviewer.firstName} ${reviewer.lastName}`}
              src={reviewer.avatarUrl}
              size="sm"
            />
            <span className="truncate">
              {reviewer.firstName} {reviewer.lastName}
            </span>
          </span>
        ) : (
          <span className="shrink-0 text-xs italic text-slate-400">Unassigned</span>
        )}
        <span className="ml-auto shrink-0 text-xs text-slate-500 dark:text-slate-400">
          {round.startedAt ? `Started ${relativeTime(round.startedAt)}` : '—'}
        </span>
      </div>

      {feedback && (
        <div className="mt-2 flex gap-1.5 text-xs text-slate-600 dark:text-slate-400">
          <MessageSquare size={12} className="mt-0.5 shrink-0 text-slate-400" />
          <div className="min-w-0 flex-1">
            <span className="whitespace-pre-wrap break-words">{feedbackToShow}</span>
            {feedbackTooLong && (
              <button
                type="button"
                data-cy="review-round-toggle-feedback"
                onClick={() => setShowFullFeedback((v) => !v)}
                className="ml-1 text-brand-600 hover:underline dark:text-brand-400"
              >
                {showFullFeedback ? 'Show less' : 'Show more'}
              </button>
            )}
          </div>
        </div>
      )}

      {isCurrent && (
        <div className="mt-2 flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="primary"
            data-cy="review-round-approve"
            disabled={isPending}
            onClick={onApprove}
            className="shrink-0 whitespace-nowrap"
          >
            <CheckCircle2 size={12} /> Approve
          </Button>
          <Button
            size="sm"
            variant="secondary"
            data-cy="review-round-request-changes"
            disabled={isPending}
            onClick={onRequestChanges}
            className="shrink-0 whitespace-nowrap"
          >
            <XCircle size={12} /> Request Changes
          </Button>
        </div>
      )}
    </li>
  );
}
