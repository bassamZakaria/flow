export enum AuditAction {
  // Auth
  AuthLogin = 'auth.login',
  AuthLogout = 'auth.logout',
  AuthLoginFailed = 'auth.loginFailed',
  AuthDemoLogin = 'auth.demoLogin',

  // Agents
  AgentCreated = 'agent.created',
  AgentKeyCreated = 'agent.keyCreated',
  AgentKeyRevoked = 'agent.keyRevoked',

  // Invitations
  InvitationSent = 'invitation.sent',
  InvitationPreRegistered = 'invitation.preRegistered',
  InvitationAccepted = 'invitation.accepted',
  InvitationRevoked = 'invitation.revoked',
  InvitationExpired = 'invitation.expired',
  InvitationResent = 'invitation.resent',

  // Members / workspace
  MemberAdded = 'member.added',
  MemberRemoved = 'member.removed',
  MemberRoleChanged = 'member.roleChanged',
  MemberAutoAdmitted = 'member.autoAdmitted',
  MemberGithubLinkChanged = 'member.githubLinkChanged',
  WorkspaceSettingsUpdated = 'workspace.settingsUpdated',

  // Permissions
  PermissionUpdated = 'permission.updated',

  // Allowlists
  AllowlistAdded = 'allowlist.added',
  AllowlistRemoved = 'allowlist.removed',

  // Tasks
  TaskCreated = 'task.created',
  TaskUpdated = 'task.updated',
  TaskDeleted = 'task.deleted',
  TaskStatusChanged = 'task.statusChanged',
  TaskAssigned = 'task.assigned',

  // Comments
  CommentCreated = 'comment.created',
  CommentUpdated = 'comment.updated',
  CommentDeleted = 'comment.deleted',

  // Hierarchy
  SpaceCreated = 'space.created',
  SpaceUpdated = 'space.updated',
  SpaceDeleted = 'space.deleted',
  ProjectCreated = 'project.created',
  ProjectUpdated = 'project.updated',
  ProjectDeleted = 'project.deleted',
  ProjectRestored = 'project.restored',
  ListCreated = 'list.created',
  ListUpdated = 'list.updated',
  ListDeleted = 'list.deleted',
}
