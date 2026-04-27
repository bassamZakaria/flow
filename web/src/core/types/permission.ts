import type { WorkspaceRole } from './domain';

export enum PermissionKey {
  TasksCreate = 'tasks.create',
  TasksEdit = 'tasks.edit',
  TasksDelete = 'tasks.delete',
  TasksStatus = 'tasks.status',
  TasksAssign = 'tasks.assign',
  TasksDependencies = 'tasks.dependencies',
  CommentsWrite = 'comments.write',
  CommentsDeleteOthers = 'comments.deleteOthers',
  SpacesCreate = 'spaces.create',
  SpacesEdit = 'spaces.edit',
  FoldersCreate = 'folders.create',
  CyclesManage = 'cycles.manage',
  CustomFieldsManage = 'customFields.manage',
  MembersInvite = 'members.invite',
  MembersRemove = 'members.remove',
  MembersChangeRole = 'members.changeRole',
  SettingsView = 'settings.view',
  SettingsEdit = 'settings.edit',
  TimeViewOthers = 'time.viewOthers',
  TasksViewAll = 'tasks.viewAll',
  WorkflowsView = 'workflows.view',
  WorkflowsManage = 'workflows.manage',
  WorkflowsAssign = 'workflows.assign',
}

export interface MatrixRow {
  role: WorkspaceRole;
  permissionKey: PermissionKey;
  enabled: boolean;
}

export interface PermissionGroup {
  label: string;
  keys: PermissionKey[];
}

export const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    label: 'Tasks & work',
    keys: [
      PermissionKey.TasksCreate, PermissionKey.TasksEdit, PermissionKey.TasksDelete,
      PermissionKey.TasksStatus, PermissionKey.TasksAssign, PermissionKey.TasksDependencies,
      PermissionKey.CommentsWrite, PermissionKey.CommentsDeleteOthers,
    ],
  },
  {
    label: 'Structure',
    keys: [
      PermissionKey.SpacesCreate, PermissionKey.SpacesEdit, PermissionKey.FoldersCreate,
      PermissionKey.CyclesManage, PermissionKey.CustomFieldsManage,
    ],
  },
  {
    label: 'People & workspace',
    keys: [
      PermissionKey.MembersInvite, PermissionKey.MembersRemove, PermissionKey.MembersChangeRole,
      PermissionKey.SettingsView, PermissionKey.SettingsEdit,
    ],
  },
  {
    label: 'Views',
    keys: [PermissionKey.TimeViewOthers, PermissionKey.TasksViewAll],
  },
  {
    label: 'Workflows',
    keys: [PermissionKey.WorkflowsView, PermissionKey.WorkflowsManage, PermissionKey.WorkflowsAssign],
  },
];

export const PERMISSION_LABELS: Record<PermissionKey, string> = {
  [PermissionKey.TasksCreate]: 'Create tasks',
  [PermissionKey.TasksEdit]: 'Edit any task',
  [PermissionKey.TasksDelete]: 'Delete tasks',
  [PermissionKey.TasksStatus]: 'Change task status / lifecycle step',
  [PermissionKey.TasksAssign]: 'Assign tasks to others',
  [PermissionKey.TasksDependencies]: 'Manage task dependencies',
  [PermissionKey.CommentsWrite]: 'Add and edit comments',
  [PermissionKey.CommentsDeleteOthers]: "Delete others' comments",
  [PermissionKey.SpacesCreate]: 'Create spaces',
  [PermissionKey.SpacesEdit]: 'Edit and delete spaces',
  [PermissionKey.FoldersCreate]: 'Create folders and lists',
  [PermissionKey.CyclesManage]: 'Create and edit cycles',
  [PermissionKey.CustomFieldsManage]: 'Manage custom fields',
  [PermissionKey.MembersInvite]: 'Invite users',
  [PermissionKey.MembersRemove]: 'Remove members',
  [PermissionKey.MembersChangeRole]: 'Change member roles',
  [PermissionKey.SettingsView]: 'View workspace settings',
  [PermissionKey.SettingsEdit]: 'Edit workspace settings',
  [PermissionKey.TimeViewOthers]: 'View time tracked by others',
  [PermissionKey.TasksViewAll]: 'View all tasks (not only assigned)',
  [PermissionKey.WorkflowsView]: 'View workflows',
  [PermissionKey.WorkflowsManage]: 'Create / edit / publish workflows',
  [PermissionKey.WorkflowsAssign]: 'Assign a workflow to a project',
};
