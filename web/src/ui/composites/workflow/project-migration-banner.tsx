import { useState } from 'react';
import { Icon } from '@/ui/atoms';
import { useProjectWorkflowAssignment, useProjectMigrationPreview } from '@/core/hooks/use-project-workflow';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useWorkspaceMembers } from '@/core/hooks/use-workspaces';
import { useAuth } from '@/core/hooks/use-auth';
import { useWorkspacePermissions } from '@/core/hooks/use-permissions';
import { PermissionKey } from '@/core/types/permission';
import { ProjectMigrationDialog } from './project-migration-dialog';

interface Props {
  projectUuid: string;
}

export function ProjectMigrationBanner({ projectUuid }: Props) {
  const { workspace } = useCurrentWorkspace();
  const { user } = useAuth();
  const { data: members } = useWorkspaceMembers(workspace?.uuid);
  const currentMember = members?.find((m) => m.user?.uuid === user?.uuid);
  const { can } = useWorkspacePermissions(workspace?.uuid, currentMember?.role);
  const canViewWorkflows = can(PermissionKey.WorkflowsView);
  const { data: assignment } = useProjectWorkflowAssignment(projectUuid, canViewWorkflows);
  const targetVersionUuid = assignment?.workflow?.currentVersion?.uuid;
  const isMismatched = !!targetVersionUuid && targetVersionUuid !== assignment?.workflowVersion?.uuid;
  const preview = useProjectMigrationPreview(projectUuid, targetVersionUuid, isMismatched);
  const [open, setOpen] = useState(false);

  if (!assignment || !isMismatched) return null;
  const taskCount = preview.data?.tasks.length ?? 0;
  if (taskCount === 0 && !preview.isLoading) return null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 border-b border-amber-200 bg-amber-50 px-6 py-2 dark:border-amber-800/40 dark:bg-amber-900/20">
        <Icon name="ArrowUpRight" size="sm" className="shrink-0 text-amber-600 dark:text-amber-400" />
        <span className="text-xs text-amber-800 dark:text-amber-300">
          Workflow updated to v{assignment.workflow.currentVersion!.versionNumber}.{' '}
          {taskCount} task(s) still on v{assignment.workflowVersion.versionNumber}.
        </span>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="ml-auto inline-flex shrink-0 items-center gap-1 rounded bg-amber-600 px-2 py-1 text-xs font-semibold whitespace-nowrap text-white hover:bg-amber-700"
        >
          Review migration
        </button>
      </div>
      {open && (
        <ProjectMigrationDialog
          projectUuid={projectUuid}
          targetVersionUuid={targetVersionUuid!}
          targetVersionNumber={assignment.workflow.currentVersion!.versionNumber}
          sourceVersionNumber={assignment.workflowVersion.versionNumber}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
