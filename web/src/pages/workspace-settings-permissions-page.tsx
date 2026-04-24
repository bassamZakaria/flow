import { useAuth } from '@/core/hooks/use-auth';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useWorkspaceMembers } from '@/core/hooks/use-workspaces';
import {
  usePermissionsMatrix,
  useUpdatePermissions,
  useWorkspacePermissions,
} from '@/core/hooks/use-permissions';
import { PermissionKey } from '@/core/types/permission';
import { PermissionsMatrix } from '@/ui/settings/permissions-matrix';

export function WorkspaceSettingsPermissionsPage() {
  const { user } = useAuth();
  const { workspace } = useCurrentWorkspace();
  const { data: members } = useWorkspaceMembers(workspace?.uuid);
  const currentMember = members?.find((m) => m.user?.uuid === user?.uuid);

  const { data, isLoading } = usePermissionsMatrix(workspace?.uuid);
  const updateMutation = useUpdatePermissions(workspace?.uuid ?? '');
  const { can } = useWorkspacePermissions(workspace?.uuid, currentMember?.role);

  const canView = can(PermissionKey.SettingsView);
  const canEdit = can(PermissionKey.SettingsEdit);

  if (!workspace) return null;
  if (!canView) {
    return (
      <div className="p-6">
        <p className="text-sm text-gray-600 dark:text-gray-400">
          You don't have permission to view workspace settings.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold">Permissions</h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Control what each role can do in this workspace. Owners always have full access.
        </p>
      </header>
      <PermissionsMatrix
        matrix={data?.matrix ?? []}
        isLoading={isLoading}
        canEdit={canEdit}
        onSave={async (updates) => {
          await updateMutation.mutateAsync(updates);
        }}
        isSaving={updateMutation.isPending}
      />
    </div>
  );
}
