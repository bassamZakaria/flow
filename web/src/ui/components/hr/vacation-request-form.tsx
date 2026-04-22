import { FormEvent, useState } from 'react';
import { Button } from '@/ui/primitives/button';
import { Select, Textarea } from '@/ui/primitives/input';
import { DateField } from '@/ui/components/shared/form-fields';
import { VacationType } from '@/core/types/domain';

export interface VacationFormSubmit {
  type: VacationType;
  startDate: string;
  endDate: string;
  reason?: string;
}

interface Props {
  onSubmit: (values: VacationFormSubmit) => void;
  submitting?: boolean;
  submitLabel?: string;
  initial?: Partial<VacationFormSubmit>;
}

export function VacationRequestForm({ onSubmit, submitting, submitLabel = 'Submit request', initial }: Props) {
  const [type, setType] = useState<VacationType>(initial?.type ?? VacationType.Vacation);
  const [startDate, setStartDate] = useState(initial?.startDate ?? today());
  const [endDate, setEndDate] = useState(initial?.endDate ?? today());
  const [reason, setReason] = useState(initial?.reason ?? '');
  const [err, setErr] = useState<string | null>(null);

  function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErr(null);
    if (new Date(endDate) < new Date(startDate)) {
      setErr('End date must be on or after start date');
      return;
    }
    onSubmit({ type, startDate, endDate, reason: reason.trim() || undefined });
  }

  return (
    <form onSubmit={handle} className="space-y-4" aria-label="Vacation request form">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="vr-type" className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">
            Type
          </label>
          <Select
            id="vr-type"
            value={type}
            onChange={(e) => setType(e.target.value as VacationType)}
            aria-label="Vacation type"
          >
            <option value={VacationType.Vacation}>Vacation</option>
            <option value={VacationType.Sick}>Sick</option>
            <option value={VacationType.Personal}>Personal</option>
            <option value={VacationType.Unpaid}>Unpaid</option>
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <div className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">
              From
            </div>
            <div className="flex h-9 items-center rounded-md border border-slate-200 bg-white px-2 dark:border-slate-700 dark:bg-slate-800">
              <DateField
                value={startDate}
                onChange={(next) => setStartDate(next ?? '')}
                placeholder="Start date"
                ariaLabel="Start date"
              />
            </div>
          </div>
          <div>
            <div className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">
              To
            </div>
            <div className="flex h-9 items-center rounded-md border border-slate-200 bg-white px-2 dark:border-slate-700 dark:bg-slate-800">
              <DateField
                value={endDate}
                onChange={(next) => setEndDate(next ?? '')}
                placeholder="End date"
                ariaLabel="End date"
              />
            </div>
          </div>
        </div>
      </div>

      <div>
        <label htmlFor="vr-reason" className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">
          Reason (optional)
        </label>
        <Textarea
          id="vr-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Short note for your manager"
          maxLength={1000}
          aria-label="Reason"
        />
      </div>

      {err && <div className="text-sm text-red-600 dark:text-red-400">{err}</div>}

      <div className="flex justify-end">
        <Button type="submit" disabled={submitting} className="whitespace-nowrap shrink-0">
          {submitting ? 'Submitting...' : submitLabel}
        </Button>
      </div>
    </form>
  );
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}
