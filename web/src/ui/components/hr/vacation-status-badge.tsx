import { Badge } from '@/ui/components/shared/badge';
import { VacationStatus } from '@/core/types/domain';

const TONES: Record<VacationStatus, string> = {
  [VacationStatus.Pending]: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  [VacationStatus.Approved]: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  [VacationStatus.Rejected]: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
  [VacationStatus.Cancelled]: 'bg-slate-100 text-slate-700 dark:bg-slate-600/30 dark:text-slate-300',
};

const LABELS: Record<VacationStatus, string> = {
  [VacationStatus.Pending]: 'Pending',
  [VacationStatus.Approved]: 'Approved',
  [VacationStatus.Rejected]: 'Rejected',
  [VacationStatus.Cancelled]: 'Cancelled',
};

export function VacationStatusBadge({ status }: { status: VacationStatus }) {
  return <Badge tone={TONES[status]} className="shrink-0">{LABELS[status]}</Badge>;
}
