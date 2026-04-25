import { Fragment, useMemo, useState } from 'react';
import { Button } from '@/ui/primitives/button';
import { Checkbox } from '@/ui/primitives/checkbox';
import { Skeleton } from '@/ui/components/shared/skeleton';
import {
  PermissionKey,
  PERMISSION_GROUPS,
  PERMISSION_LABELS,
  type MatrixRow,
} from '@/core/types/permission';
import { WorkspaceRole } from '@/core/types/domain';

const STORED_ROLES: WorkspaceRole[] = [WorkspaceRole.Admin, WorkspaceRole.Member, WorkspaceRole.Viewer];

interface Props {
  matrix: MatrixRow[];
  isLoading: boolean;
  canEdit: boolean;
  onSave: (updates: MatrixRow[]) => Promise<unknown> | void;
  isSaving: boolean;
}

export function PermissionsMatrix({ matrix, isLoading, canEdit, onSave, isSaving }: Props) {
  const index = useMemo(() => {
    const m = new Map<string, boolean>();
    for (const row of matrix) m.set(`${row.role}:${row.permissionKey}`, row.enabled);
    return m;
  }, [matrix]);

  const [draft, setDraft] = useState<Map<string, boolean>>(new Map());

  const lookup = (role: WorkspaceRole, key: PermissionKey): boolean => {
    const k = `${role}:${key}`;
    if (draft.has(k)) return draft.get(k)!;
    return index.get(k) ?? false;
  };

  const toggle = (role: WorkspaceRole, key: PermissionKey) => {
    if (!canEdit) return;
    const k = `${role}:${key}`;
    const current = lookup(role, key);
    const next = new Map(draft);
    const original = index.get(k) ?? false;
    if (!current === original) next.delete(k);
    else next.set(k, !current);
    setDraft(next);
  };

  const updates: MatrixRow[] = Array.from(draft.entries()).map(([k, enabled]) => {
    const [role, permissionKey] = k.split(':') as [WorkspaceRole, PermissionKey];
    return { role, permissionKey, enabled };
  });

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const colCount = 2 + STORED_ROLES.length;

  function handleGridKeyDown(e: React.KeyboardEvent<HTMLTableSectionElement>) {
    const key = e.key;
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) return;
    const target = e.target as HTMLElement;
    if (target.tagName !== 'INPUT') return;
    const cell = target.closest('td');
    const row = cell?.parentElement as HTMLTableRowElement | null;
    const tbody = row?.parentElement as HTMLTableSectionElement | null;
    if (!cell || !row || !tbody) return;
    const cells = Array.from(row.children) as HTMLTableCellElement[];
    const colIndex = cells.indexOf(cell);
    const rows = Array.from(tbody.querySelectorAll('tr')).filter(
      (r) => r.querySelector('input[type="checkbox"]'),
    );
    const rowIndex = rows.indexOf(row);
    let nextRow = rowIndex;
    let nextCol = colIndex;
    if (key === 'ArrowUp') nextRow = Math.max(0, rowIndex - 1);
    if (key === 'ArrowDown') nextRow = Math.min(rows.length - 1, rowIndex + 1);
    if (key === 'ArrowLeft') nextCol = Math.max(1, colIndex - 1);
    if (key === 'ArrowRight') nextCol = Math.min(cells.length - 1, colIndex + 1);
    if (nextRow === rowIndex && nextCol === colIndex) return;
    e.preventDefault();
    const targetRow = rows[nextRow];
    const targetCells = Array.from(targetRow.children) as HTMLTableCellElement[];
    const input = targetCells[nextCol]?.querySelector<HTMLInputElement>('input[type="checkbox"]');
    input?.focus();
  }

  return (
    <div className="space-y-6">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-white dark:bg-gray-900">
            <tr className="border-b border-gray-200 dark:border-gray-700">
              <th className="sticky left-0 z-10 bg-white py-2 text-left font-medium text-gray-700 dark:bg-gray-900 dark:text-gray-300">Permission</th>
              <th className="w-20 py-2 text-center font-medium text-gray-500 dark:text-gray-400 md:w-24">Owner</th>
              {STORED_ROLES.map((r) => (
                <th key={r} className="w-20 py-2 text-center font-medium text-gray-700 dark:text-gray-300 md:w-24">
                  {r.charAt(0) + r.slice(1).toLowerCase()}
                </th>
              ))}
            </tr>
          </thead>
          <tbody onKeyDown={handleGridKeyDown}>
            {PERMISSION_GROUPS.map((group) => (
              <Fragment key={group.label}>
                <tr>
                  <td
                    colSpan={colCount}
                    className="bg-white pt-5 pb-2 text-xs uppercase tracking-wide text-gray-500 dark:bg-gray-900 dark:text-gray-400"
                  >
                    {group.label}
                  </td>
                </tr>
                {group.keys.map((key) => (
                  <tr key={key} className="border-b border-gray-100 dark:border-gray-800">
                    <td className="sticky left-0 bg-white py-2 pr-4 dark:bg-gray-900" title={key}>
                      {PERMISSION_LABELS[key]}
                    </td>
                    <td className="py-2 text-center">
                      <Checkbox checked readOnly disabled aria-label={`Owner ${key}`} />
                    </td>
                    {STORED_ROLES.map((role) => (
                      <td key={role} className="py-2 text-center">
                        <Checkbox
                          aria-label={`${role} ${key}`}
                          checked={lookup(role, key)}
                          disabled={!canEdit || isSaving}
                          onChange={() => toggle(role, key)}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-end gap-2">
        <Button
          variant="ghost"
          className="whitespace-nowrap shrink-0"
          disabled={draft.size === 0 || isSaving}
          onClick={() => setDraft(new Map())}
        >
          Discard changes
        </Button>
        <Button
          className="whitespace-nowrap shrink-0"
          disabled={draft.size === 0 || isSaving || !canEdit}
          onClick={async () => {
            await onSave(updates);
            setDraft(new Map());
          }}
        >
          {isSaving ? 'Saving…' : `Save ${draft.size} change${draft.size === 1 ? '' : 's'}`}
        </Button>
      </div>
    </div>
  );
}
