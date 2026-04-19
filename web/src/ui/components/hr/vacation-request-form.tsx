import { FormEvent, useState } from 'react';
import { Button } from '@/ui/primitives/button';
import { Input, Select, Textarea } from '@/ui/primitives/input';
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
            <label htmlFor="vr-start" className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">
              From
            </label>
            <Input
              id="vr-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Start date"
              required
            />
          </div>
          <div>
            <label htmlFor="vr-end" className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">
              To
            </label>
            <Input
              id="vr-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="End date"
              required
            />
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
