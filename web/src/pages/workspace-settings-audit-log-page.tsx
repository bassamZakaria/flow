import { useState } from 'react';
import { useAuth } from '@/core/hooks/use-auth';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useWorkspaceMembers } from '@/core/hooks/use-workspaces';
import { useWorkspacePermissions } from '@/core/hooks/use-permissions';
import { useAuditLog } from '@/core/hooks/use-audit';
import { PermissionKey } from '@/core/types/permission';
import type { AuditLogFilters } from '@/core/types/audit';
import { AuditLogFiltersBar } from '@/ui/settings/audit-log-filters';
import { AuditLogTable } from '@/ui/settings/audit-log-table';
import { Button } from '@/ui/primitives/button';

export function WorkspaceSettingsAuditLogPage() {
  const { user } = useAuth();
  const { workspace } = useCurrentWorkspace();
  const { data: members } = useWorkspaceMembers(workspace?.uuid);
  const currentMember = members?.find((m) => m.user?.uuid === user?.uuid);
  const { can } = useWorkspacePermissions(workspace?.uuid, currentMember?.role);

  const [filters, setFilters] = useState<AuditLogFilters>({ page: 1, pageSize: 25 });
  const { data, isLoading, isFetching, isError } = useAuditLog(workspace?.uuid, filters);

  if (!workspace) return null;

  if (!can(PermissionKey.SettingsView)) {
    return (
      <div className="p-6">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          You don't have permission to view workspace settings.
        </p>
      </div>
    );
  }

  const total = data?.total ?? 0;
  const page = data?.page ?? filters.page ?? 1;
  const pageSize = data?.pageSize ?? filters.pageSize ?? 25;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-6">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold">Audit log</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Every action taken by users in this workspace.
        </p>
      </header>

      <AuditLogFiltersBar value={filters} onChange={setFilters} />

      {isError && (
        <p className="text-sm text-red-600 dark:text-red-400">Failed to load audit log.</p>
      )}

      <AuditLogTable items={data?.items ?? []} isLoading={isLoading} />

      <div className="flex items-center justify-between pt-2">
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {total} event{total === 1 ? '' : 's'}
          {isFetching ? ' · refreshing…' : ''}
        </span>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            disabled={page <= 1}
            onClick={() => setFilters({ ...filters, page: page - 1 })}
            className="whitespace-nowrap shrink-0"
          >
            Previous
          </Button>
          <span className="text-xs text-slate-600 dark:text-slate-400">
            Page {page} / {totalPages}
          </span>
          <Button
            variant="ghost"
            disabled={page >= totalPages}
            onClick={() => setFilters({ ...filters, page: page + 1 })}
            className="whitespace-nowrap shrink-0"
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
