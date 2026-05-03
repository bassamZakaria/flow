import { Badge } from '@/ui/primitives';
import { vacationTypeColors } from '@/ui/tokens';
import { VacationType } from '@/core/types/domain';

const TONES: Record<VacationType, string> = {
  [VacationType.Vacation]: 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
  [VacationType.Sick]: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
  [VacationType.Personal]: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  [VacationType.Unpaid]: 'bg-slate-100 text-slate-700 dark:bg-slate-600/30 dark:text-slate-300',
};

const LABELS: Record<VacationType, string> = {
  [VacationType.Vacation]: 'Vacation',
  [VacationType.Sick]: 'Sick',
  [VacationType.Personal]: 'Personal',
  [VacationType.Unpaid]: 'Unpaid',
};

export function VacationTypeBadge({ type }: { type: VacationType }) {
  return <Badge tone={TONES[type]} className="shrink-0">{LABELS[type]}</Badge>;
}

export function vacationTypeColor(type: VacationType): string {
  switch (type) {
    case VacationType.Vacation:
      return vacationTypeColors.annual;
    case VacationType.Sick:
      return vacationTypeColors.sick;
    case VacationType.Personal:
      return vacationTypeColors.unpaid;
    case VacationType.Unpaid:
      return vacationTypeColors.other;
  }
}
