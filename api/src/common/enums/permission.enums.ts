// api/src/common/enums/permission.enums.ts
// Single source of truth for role-permission matrix keys.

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

export const ALL_PERMISSION_KEYS: PermissionKey[] = Object.values(PermissionKey);
