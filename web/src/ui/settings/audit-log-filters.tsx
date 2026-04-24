import { useState } from 'react';
import type { AuditLogFilters } from '@/core/types/audit';
import { Input } from '@/ui/primitives/input';
import { Button } from '@/ui/primitives/button';

interface Props {
  value: AuditLogFilters;
  onChange: (next: AuditLogFilters) => void;
}

export function AuditLogFiltersBar({ value, onChange }: Props) {
  const [local, setLocal] = useState<AuditLogFilters>(value);

  const apply = () => onChange({ ...local, page: 1 });
  const clear = () => {
    const cleared: AuditLogFilters = { page: 1, pageSize: value.pageSize };
    setLocal(cleared);
    onChange(cleared);
  };

  return (
    <div className="flex flex-wrap items-end gap-2 border-b border-slate-200 py-3 dark:border-slate-700">
      <Field label="Action">
        <Input
          value={local.action ?? ''}
          onChange={(e) => setLocal({ ...local, action: e.target.value })}
          placeholder="e.g. task.deleted"
          className="w-48"
          aria-label="Action filter"
        />
      </Field>
      <Field label="Resource type">
        <Input
          value={local.resourceType ?? ''}
          onChange={(e) => setLocal({ ...local, resourceType: e.target.value })}
          placeholder="e.g. Task"
          className="w-32"
          aria-label="Resource type filter"
        />
      </Field>
      <Field label="Actor UUID">
        <Input
          value={local.actorUserUuid ?? ''}
          onChange={(e) => setLocal({ ...local, actorUserUuid: e.target.value })}
          placeholder="user uuid"
          className="w-48"
          aria-label="Actor UUID filter"
        />
      </Field>
      <Field label="From">
        <input
          type="date"
          value={local.from ?? ''}
          onChange={(e) => setLocal({ ...local, from: e.target.value })}
          className="h-9 rounded-md border border-transparent bg-slate-50 px-3 text-sm text-slate-900 shadow-[inset_0_0_0_1px_rgb(226_232_240)] focus:outline-none dark:bg-slate-800/60 dark:text-slate-100 dark:shadow-[inset_0_0_0_1px_rgb(51_65_85)]"
          aria-label="From date filter"
        />
      </Field>
      <Field label="To">
        <input
          type="date"
          value={local.to ?? ''}
          onChange={(e) => setLocal({ ...local, to: e.target.value })}
          className="h-9 rounded-md border border-transparent bg-slate-50 px-3 text-sm text-slate-900 shadow-[inset_0_0_0_1px_rgb(226_232_240)] focus:outline-none dark:bg-slate-800/60 dark:text-slate-100 dark:shadow-[inset_0_0_0_1px_rgb(51_65_85)]"
          aria-label="To date filter"
        />
      </Field>
      <Button onClick={apply} className="whitespace-nowrap shrink-0">
        Apply
      </Button>
      <Button variant="ghost" onClick={clear} className="whitespace-nowrap shrink-0">
        Clear
      </Button>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-slate-500 dark:text-slate-400">{label}</span>
      {children}
    </label>
  );
}
