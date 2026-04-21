/**
 * Shared mock data for deterministic Cypress tests.
 * Every test that needs data should use these fixtures so tests
 * never skip due to "no data found".
 */

export const WORKSPACE = {
  id: 1,
  uuid: 'ws-1',
  name: 'Test Workspace',
  slug: 'test-workspace',
  color: '#6366f1',
  ownerId: 1,
};

export const USER_1 = {
  id: 1,
  uuid: 'user-1',
  email: 'alice@test.com',
  firstName: 'Alice',
  lastName: 'Smith',
  avatarUrl: null,
  isActive: true,
};

export const USER_2 = {
  id: 2,
  uuid: 'user-2',
  email: 'bob@test.com',
  firstName: 'Bob',
  lastName: 'Jones',
  avatarUrl: null,
  isActive: true,
};

export const SPACE = {
  id: 1,
  uuid: 'space-1',
  workspaceId: 1,
  name: 'Engineering',
  description: null,
  color: '#6366f1',
  icon: null,
  position: 0,
};

export const FOLDER = {
  id: 1,
  uuid: 'folder-1',
  spaceId: 1,
  name: 'Sprint 1',
  description: null,
  position: 0,
};

export const PROJECT = {
  id: 1,
  uuid: 'proj-1',
  name: 'API Service',
  key: 'API',
  color: '#3b82f6',
  workspaceId: 1,
  spaceId: 1,
  folderId: null,
  defaultBoardId: 1,
};

export const BOARD = {
  id: 1,
  uuid: 'board-1',
  name: 'Default Board',
  isDefault: true,
  columns: [
    { id: 1, uuid: 'col-1', name: 'To Do', color: '#94a3b8', position: 0, wipLimit: null, boardId: 1 },
    { id: 2, uuid: 'col-2', name: 'In Progress', color: '#3b82f6', position: 1, wipLimit: null, boardId: 1 },
    { id: 3, uuid: 'col-3', name: 'Done', color: '#22c55e', position: 2, wipLimit: null, boardId: 1 },
  ],
};

export const LABEL_1 = {
  id: 1,
  uuid: 'label-1',
  name: 'Frontend',
  color: '#3b82f6',
  workspaceId: 1,
};

export const LABEL_2 = {
  id: 2,
  uuid: 'label-2',
  name: 'Backend',
  color: '#22c55e',
  workspaceId: 1,
};

export const TASK_1 = {
  id: 1,
  uuid: 'task-1',
  projectId: 1,
  boardColumnId: 1,
  boardColumn: { id: 1, uuid: 'col-1', name: 'To Do', color: '#94a3b8', position: 0, wipLimit: null, boardId: 1 },
  taskNumber: 1,
  title: 'Implement login',
  description: 'Build the login page',
  type: 'TASK',
  overallStatus: 'TODO',
  lifecycleStatus: 'RESEARCH',
  priority: 'HIGH',
  assigneeId: 1,
  assignee: USER_1,
  assignees: [USER_1],
  estimatedTotalMinutes: 120,
  position: 0,
  dueDate: '2026-05-15',
  originalDueDate: '2026-05-15',
  startDate: '2026-04-20',
  originalStartDate: '2026-04-20',
  labels: [LABEL_1],
  subtasks: [],
  subtaskCount: 0,
  currentPhase: 'DESIGN',
  currentDevAttempt: 1,
};

export const TASK_2 = {
  id: 2,
  uuid: 'task-2',
  projectId: 1,
  boardColumnId: 2,
  boardColumn: { id: 2, uuid: 'col-2', name: 'In Progress', color: '#3b82f6', position: 1, wipLimit: null, boardId: 1 },
  taskNumber: 2,
  title: 'Build REST API',
  description: null,
  type: 'TASK',
  overallStatus: 'ACTIVE',
  lifecycleStatus: 'DEVELOPMENT',
  priority: 'MEDIUM',
  assigneeId: 2,
  assignee: USER_2,
  assignees: [USER_2],
  estimatedTotalMinutes: 240,
  position: 1,
  dueDate: '2026-06-01',
  originalDueDate: '2026-06-01',
  startDate: null,
  originalStartDate: null,
  labels: [],
  subtasks: [],
  subtaskCount: 0,
  currentPhase: 'DESIGN',
  currentDevAttempt: 1,
};

export const GROUPED_LIFECYCLE = {
  currentPhase: 'DEVELOPMENT',
  currentDevAttempt: 2,
  phases: [
    {
      phaseType: 'DESIGN',
      currentAttempt: 1,
      status: 'COMPLETED',
      totalTimeMinutes: 270,
      steps: [
        { id: 1, uuid: 'step-r', taskId: 1, stepKey: 'RESEARCH', phaseType: 'DESIGN', attemptNumber: 1, status: 'DONE', position: 0, timeSpentMinutes: 30, estimatedMinutes: 30, enteredAt: '2026-04-15T09:00:00Z', completedAt: '2026-04-15T09:30:00Z', assigneeId: null, assignee: null },
        { id: 2, uuid: 'step-pd', taskId: 1, stepKey: 'PENDING_DESIGN', phaseType: 'DESIGN', attemptNumber: 1, status: 'DONE', position: 1, timeSpentMinutes: 0, estimatedMinutes: null, enteredAt: null, completedAt: null, assigneeId: null, assignee: null },
        { id: 3, uuid: 'step-d', taskId: 1, stepKey: 'DESIGN', phaseType: 'DESIGN', attemptNumber: 1, status: 'DONE', position: 2, timeSpentMinutes: 240, estimatedMinutes: 180, enteredAt: '2026-04-16T09:00:00Z', completedAt: '2026-04-16T13:00:00Z', assigneeId: null, assignee: null },
      ],
    },
    {
      phaseType: 'DEVELOPMENT',
      currentAttempt: 2,
      status: 'ACTIVE',
      totalTimeMinutes: 45,
      steps: [
        { id: 10, uuid: 'step-pdv2', taskId: 1, stepKey: 'PENDING_DEVELOPMENT', phaseType: 'DEVELOPMENT', attemptNumber: 2, status: 'ACTIVE', position: 14, timeSpentMinutes: 45, estimatedMinutes: null, enteredAt: '2026-04-19T09:00:00Z', completedAt: null, assigneeId: null, assignee: null },
        { id: 11, uuid: 'step-dv2', taskId: 1, stepKey: 'DEVELOPMENT', phaseType: 'DEVELOPMENT', attemptNumber: 2, status: 'TODO', position: 15, timeSpentMinutes: 0, estimatedMinutes: null, enteredAt: null, completedAt: null, assigneeId: null, assignee: null },
      ],
      previousAttempts: [
        {
          attemptNumber: 1,
          startedAt: '2026-04-17T09:00:00Z',
          completedAt: '2026-04-18T17:00:00Z',
          totalTimeMinutes: 320,
          bouncedFromStep: 'DEMO',
          bouncedReason: 'Logo placement is off',
          steps: [
            { id: 4, uuid: 'step-pdv1', taskId: 1, stepKey: 'PENDING_DEVELOPMENT', phaseType: 'DEVELOPMENT', attemptNumber: 1, status: 'DONE', position: 7, timeSpentMinutes: 0, estimatedMinutes: null, enteredAt: null, completedAt: null, assigneeId: null, assignee: null },
            { id: 5, uuid: 'step-dv1', taskId: 1, stepKey: 'DEVELOPMENT', phaseType: 'DEVELOPMENT', attemptNumber: 1, status: 'DONE', position: 8, timeSpentMinutes: 320, estimatedMinutes: 240, enteredAt: '2026-04-17T09:00:00Z', completedAt: '2026-04-18T17:00:00Z', assigneeId: null, assignee: null },
          ],
        },
      ],
    },
    {
      phaseType: 'DEMO',
      currentAttempt: 1,
      status: 'PENDING',
      totalTimeMinutes: 0,
      steps: [
        { id: 6, uuid: 'step-pdemo', taskId: 1, stepKey: 'PENDING_DEMO', phaseType: 'DEMO', attemptNumber: 1, status: 'TODO', position: 13, timeSpentMinutes: 0, estimatedMinutes: null, enteredAt: null, completedAt: null, assigneeId: null, assignee: null },
        { id: 7, uuid: 'step-demo', taskId: 1, stepKey: 'DEMO', phaseType: 'DEMO', attemptNumber: 1, status: 'TODO', position: 14, timeSpentMinutes: 0, estimatedMinutes: null, enteredAt: null, completedAt: null, assigneeId: null, assignee: null },
      ],
    },
  ],
};

/** @deprecated — kept for older tests that haven't migrated to GROUPED_LIFECYCLE */
export const LIFECYCLE_STEPS = GROUPED_LIFECYCLE.phases.flatMap((p) => p.steps);

export const COMMENT_1 = {
  id: 1,
  uuid: 'comment-1',
  taskId: 1,
  content: 'Looks good so far',
  authorId: 1,
  author: USER_1,
  createdAt: new Date(Date.now() - 3600000).toISOString(),
  updatedAt: new Date(Date.now() - 3600000).toISOString(),
};

export const CHECKLIST = {
  id: 1,
  uuid: 'checklist-1',
  taskId: 1,
  name: 'QA Checklist',
  position: 0,
  items: [
    { id: 1, uuid: 'cli-1', checklistId: 1, name: 'Unit tests', resolved: true, assigneeId: null, assignee: null, position: 0 },
    { id: 2, uuid: 'cli-2', checklistId: 1, name: 'Integration tests', resolved: false, assigneeId: null, assignee: null, position: 1 },
  ],
};

export const ATTACHMENT_1 = {
  id: 1,
  uuid: 'att-1',
  taskId: 1,
  uploadedById: 1,
  uploadedBy: USER_1,
  fileName: 'spec.pdf',
  fileUrl: '/uploads/att-1.pdf',
  fileSize: 204800,
  mimeType: 'application/pdf',
  createdAt: new Date(Date.now() - 3600000).toISOString(),
  updatedAt: new Date(Date.now() - 3600000).toISOString(),
};

export const PR_1 = {
  id: 1,
  uuid: 'pr-1',
  taskId: 1,
  url: 'https://github.com/org/repo/pull/42',
  title: 'feat: login page',
  number: 42,
  repo: 'org/repo',
  status: 'OPEN',
  author: 'alice',
  mergedAt: null,
};

export const DEPENDENCY = {
  id: 1,
  uuid: 'dep-1',
  predecessorTaskId: 2,
  successorTaskId: 1,
  predecessorTask: TASK_2,
  successorTask: TASK_1,
  type: 'FINISH_TO_START',
  lagMinutes: 0,
};

export const RELATIONSHIP = {
  uuid: 'rel-1',
  label: null,
  task: TASK_2,
};

export const SQUAD = {
  id: 1,
  uuid: 'squad-1',
  name: 'Alpha Team',
  description: 'Frontend squad',
  color: '#6366F1',
  workspaceId: 1,
};

export const SQUAD_MEMBER = {
  id: 1,
  uuid: 'sm-1',
  squadId: 1,
  userId: 1,
  role: 'LEAD',
  user: USER_1,
};

export const MEMBER_1 = {
  id: 1,
  uuid: 'wm-1',
  workspaceId: 1,
  userId: 1,
  user: USER_1,
  role: 'OWNER',
};

export const MEMBER_2 = {
  id: 2,
  uuid: 'wm-2',
  workspaceId: 1,
  userId: 2,
  user: USER_2,
  role: 'MEMBER',
};

export const HIERARCHY = {
  spaces: [{
    ...SPACE,
    folders: [{
      ...FOLDER,
      projects: [PROJECT],
    }],
    projects: [],
  }],
};

export const TIME_ENTRY = {
  id: 1,
  uuid: 'te-1',
  taskId: 1,
  task: TASK_1,
  lifecycleStepKey: 'DEVELOPMENT',
  category: null,
  userId: 1,
  description: 'Working on login',
  startTime: new Date(Date.now() - 7200000).toISOString(),
  endTime: new Date(Date.now() - 3600000).toISOString(),
  durationMinutes: 60,
  isManual: false,
};

export const VIEW_1 = {
  uuid: 'view-1',
  name: 'Active High Priority',
  filters: JSON.stringify({ q: '', status: 'ACTIVE', priority: 'HIGH', type: '', assignee: '', label: '', sort: '', order: 'ASC', groupBy: '' }),
  isDefault: false,
  icon: null,
  color: null,
};

export const ACTIVITY_ENTRY = {
  uuid: 'act-1',
  entityType: 'task',
  entityId: 1,
  action: 'STATUS_CHANGED',
  oldValue: 'TODO',
  newValue: 'ACTIVE',
  metadata: null,
  actorId: 1,
  actor: USER_1,
  createdAt: new Date(Date.now() - 1800000).toISOString(),
};

/**
 * Set up all intercepts with mock data so tests never skip due to missing data.
 */
export function stubAllApis() {
  // Feature flags
  cy.intercept('GET', '/api/v1/feature-flags', {
    body: {
      authEnabled: false,
      watchersEnabled: true,
      checklistsEnabled: true,
      attachmentsEnabled: true,
      reviewRoundsEnabled: true,
      ganttEnabled: true,
      schedulerEnabled: true,
      workloadEnabled: true,
      standupEnabled: true,
      timesheetsEnabled: true,
      squadsEnabled: true,
      hrEnabled: true,
      importEnabled: true,
    },
  }).as('featureFlags');

  // Workspace
  cy.intercept('GET', '/api/v1/workspaces', { body: { items: [WORKSPACE] } }).as('workspaces');
  cy.intercept('GET', '/api/v1/workspaces/ws-1', { body: WORKSPACE }).as('workspace');
  cy.intercept('POST', '/api/v1/workspaces', { body: WORKSPACE }).as('createWorkspace');

  // Hierarchy
  cy.intercept('GET', '/api/v1/workspaces/*/hierarchy', { body: HIERARCHY }).as('hierarchy');
  cy.intercept('GET', '/api/v1/workspaces/*/spaces', { body: [SPACE] }).as('spaces');

  // Projects
  cy.intercept('GET', '/api/v1/workspaces/*/projects', { body: { items: [PROJECT], meta: { total: 1 } } }).as('projects');
  cy.intercept('GET', '/api/v1/projects/proj-1', { body: PROJECT }).as('project');
  cy.intercept('POST', '/api/v1/projects', { body: PROJECT }).as('createProject');

  // Boards
  cy.intercept('GET', '/api/v1/projects/*/boards', { body: [BOARD] }).as('boards');
  cy.intercept('GET', '/api/v1/boards/board-1', { body: BOARD }).as('board');

  // Tasks
  cy.intercept('GET', '/api/v1/projects/*/tasks*', { body: { items: [TASK_1, TASK_2], meta: { total: 2 } } }).as('tasks');
  cy.intercept('GET', '/api/v1/tasks/task-1', { body: TASK_1 }).as('taskDetail');
  cy.intercept('GET', '/api/v1/tasks/task-2', { body: TASK_2 }).as('taskDetail2');
  cy.intercept('POST', '/api/v1/tasks', { body: TASK_1 }).as('createTask');
  cy.intercept('PATCH', '/api/v1/tasks/*', { body: TASK_1 }).as('updateTask');
  cy.intercept('DELETE', '/api/v1/tasks/*', { statusCode: 204, body: '' }).as('deleteTask');
  cy.intercept('POST', '/api/v1/tasks/*/move', { body: TASK_1 }).as('moveTask');
  cy.intercept('POST', '/api/v1/tasks/*/convert-to-epic', { body: { ...TASK_1, type: 'EPIC' } }).as('convertToEpic');
  cy.intercept('GET', '/api/v1/tasks/*/subtasks', { body: [] }).as('subtasks');

  // Lifecycle
  cy.intercept('GET', '/api/v1/tasks/*/lifecycle', { body: GROUPED_LIFECYCLE }).as('lifecycle');
  cy.intercept('POST', '/api/v1/tasks/*/lifecycle/transition', { body: GROUPED_LIFECYCLE }).as('transitionLifecycle');
  cy.intercept('POST', '/api/v1/tasks/*/lifecycle/bounce-from-demo', { body: GROUPED_LIFECYCLE }).as('bounceFromDemo');
  cy.intercept('PATCH', '/api/v1/lifecycle-steps/*', { body: LIFECYCLE_STEPS[1] }).as('updateStep');

  // Comments
  cy.intercept('GET', '/api/v1/tasks/*/comments', { body: [COMMENT_1] }).as('comments');
  cy.intercept('POST', '/api/v1/tasks/*/comments', { body: COMMENT_1 }).as('addComment');
  cy.intercept('DELETE', '/api/v1/comments/*', { statusCode: 204, body: '' }).as('deleteComment');

  // Checklists
  cy.intercept('GET', '/api/v1/tasks/*/checklists', { body: [CHECKLIST] }).as('checklists');
  cy.intercept('POST', '/api/v1/tasks/*/checklists', { body: CHECKLIST }).as('addChecklist');
  cy.intercept('POST', '/api/v1/checklists/*/items', { body: CHECKLIST.items[0] }).as('addChecklistItem');
  cy.intercept('PATCH', '/api/v1/checklist-items/*', { body: { ...CHECKLIST.items[1], resolved: true } }).as('updateChecklistItem');
  cy.intercept('DELETE', '/api/v1/checklist-items/*', { statusCode: 204, body: '' }).as('deleteChecklistItem');

  // Relationships
  cy.intercept('GET', '/api/v1/tasks/*/relationships', { body: [RELATIONSHIP] }).as('relationships');
  cy.intercept('POST', '/api/v1/tasks/*/relationships', { body: RELATIONSHIP }).as('addRelationship');
  cy.intercept('DELETE', '/api/v1/relationships/*', { statusCode: 204, body: '' }).as('removeRelationship');

  // Dependencies
  cy.intercept('GET', '/api/v1/tasks/*/dependencies', { body: [DEPENDENCY] }).as('dependencies');
  cy.intercept('POST', '/api/v1/tasks/*/dependencies', { body: DEPENDENCY }).as('addDependency');
  cy.intercept('DELETE', '/api/v1/dependencies/*', { statusCode: 204, body: '' }).as('removeDependency');

  // Watchers
  cy.intercept('GET', '/api/v1/tasks/*/watchers', { body: [USER_2] }).as('watchers');
  cy.intercept('POST', '/api/v1/tasks/*/watchers', { body: USER_1 }).as('addWatcher');
  cy.intercept('DELETE', '/api/v1/tasks/*/watchers/*', { statusCode: 204, body: '' }).as('removeWatcher');

  // Attachments
  cy.intercept('GET', '/api/v1/tasks/*/attachments', { body: [ATTACHMENT_1] }).as('attachments');
  cy.intercept('POST', '/api/v1/tasks/*/attachments', { body: ATTACHMENT_1 }).as('uploadAttachment');
  cy.intercept('DELETE', '/api/v1/attachments/*', { statusCode: 204, body: '' }).as('deleteAttachment');

  // Review rounds
  cy.intercept('GET', '/api/v1/tasks/*/review-rounds', { body: [] }).as('reviewRounds');

  // Pull Requests
  cy.intercept('GET', '/api/v1/tasks/*/pull-requests', { body: [PR_1] }).as('pullRequests');
  cy.intercept('POST', '/api/v1/tasks/*/pull-requests', { body: PR_1 }).as('addPullRequest');
  cy.intercept('DELETE', '/api/v1/pull-requests/*', { statusCode: 204, body: '' }).as('removePullRequest');

  // Users
  cy.intercept('GET', '/api/v1/users', { body: { items: [USER_1, USER_2] } }).as('users');
  cy.intercept('PATCH', '/api/v1/users/*', { body: USER_1 }).as('updateUser');

  // Labels
  cy.intercept('GET', '/api/v1/workspaces/*/labels', { body: { items: [LABEL_1, LABEL_2] } }).as('labels');
  cy.intercept('POST', '/api/v1/workspaces/*/labels', { body: LABEL_1 }).as('createLabel');
  cy.intercept('PATCH', '/api/v1/labels/*', { body: LABEL_1 }).as('updateLabel');
  cy.intercept('DELETE', '/api/v1/labels/*', { statusCode: 204, body: '' }).as('deleteLabel');

  // Members
  cy.intercept('GET', '/api/v1/workspaces/*/members', { body: { items: [MEMBER_1, MEMBER_2] } }).as('members');
  cy.intercept('POST', '/api/v1/workspaces/*/members', { body: MEMBER_2 }).as('addMember');
  cy.intercept('PATCH', '/api/v1/workspaces/*/members/*', { body: MEMBER_2 }).as('updateMember');
  cy.intercept('DELETE', '/api/v1/workspaces/*/members/*', { statusCode: 204, body: '' }).as('removeMember');

  // Squads
  cy.intercept('GET', '/api/v1/workspaces/*/squads', { body: { items: [SQUAD] } }).as('squads');
  cy.intercept('POST', '/api/v1/squads', { body: SQUAD }).as('createSquad');
  cy.intercept('PATCH', '/api/v1/squads/*', { body: SQUAD }).as('updateSquad');
  cy.intercept('DELETE', '/api/v1/squads/*', { statusCode: 204, body: '' }).as('deleteSquad');
  cy.intercept('GET', '/api/v1/squads/*/members', { body: [SQUAD_MEMBER] }).as('squadMembers');
  cy.intercept('POST', '/api/v1/squads/*/members', { body: SQUAD_MEMBER }).as('addSquadMember');
  cy.intercept('PATCH', '/api/v1/squads/*/members/*', { body: SQUAD_MEMBER }).as('updateSquadMember');
  cy.intercept('DELETE', '/api/v1/squads/*/members/*', { statusCode: 204, body: '' }).as('removeSquadMember');

  // Views
  cy.intercept('GET', '/api/v1/projects/*/views', { body: [VIEW_1] }).as('views');
  cy.intercept('POST', '/api/v1/projects/*/views', { body: VIEW_1 }).as('createView');
  cy.intercept('DELETE', '/api/v1/views/*', { statusCode: 204, body: '' }).as('deleteView');

  // Activity
  cy.intercept('GET', '/api/v1/activity*', { body: { items: [ACTIVITY_ENTRY], meta: { total: 1 } } }).as('activity');

  // Time tracking
  cy.intercept('GET', '/api/v1/time-entries*', { body: { items: [TIME_ENTRY], meta: { total: 1 } } }).as('timeEntries');
  cy.intercept('POST', '/api/v1/time-entries/start', { body: { ...TIME_ENTRY, endTime: null } }).as('startTimer');
  cy.intercept('POST', '/api/v1/time-entries/*/stop', { body: TIME_ENTRY }).as('stopTimer');
  cy.intercept('GET', '/api/v1/time-entries/running*', { body: null }).as('runningTimer');
  cy.intercept('GET', '/api/v1/time-entries/reports/estimates-vs-actuals*', {
    body: {
      items: [{ taskUuid: 'task-1', taskTitle: 'Implement login', estimatedMinutes: 120, actualMinutes: 85, variance: 35, variancePercent: 29 }],
      totals: { estimatedMinutes: 120, actualMinutes: 85, variance: 35, variancePercent: 29 },
    },
  }).as('estimatesVsActuals');

  // Scheduling / Gantt
  cy.intercept('POST', '/api/v1/projects/*/scheduling/run', { body: { scheduled: 4, projectFinish: '2026-06-15T00:00:00.000Z' } }).as('runScheduler');
  cy.intercept('GET', '/api/v1/projects/*/scheduling/gantt', {
    body: {
      project: PROJECT,
      steps: [{
        stepUuid: 'gs-1', taskUuid: 'task-1', taskNumber: 1, taskTitle: 'Implement login',
        phaseType: 'DESIGN', stepKey: 'RESEARCH', plannedStart: '2026-04-20T09:00:00Z',
        plannedFinish: '2026-04-20T12:00:00Z', isCritical: false, estimatedMinutes: 30,
      }],
      dependencies: [],
    },
  }).as('ganttData');

  // Standup
  cy.intercept('POST', '/api/v1/workspaces/*/standup/generate*', {
    body: {
      reportDate: '2026-04-19', dayName: 'Saturday', fullDate: 'Saturday, April 19, 2026',
      members: [{ user: USER_1, totalMinutes: 360, entries: [{ taskTitle: 'Implement login', taskNumber: 1, projectKey: 'API', durationMinutes: 360, description: null }], activeTasks: [], overdueTasks: [], todayTasks: [], missingDataTasks: [] }],
      totalMinutes: 360, totalMembers: 1, totalOverdue: 0, totalTasksCompleted: 1,
    },
  }).as('generateStandup');
  cy.intercept('GET', '/api/v1/workspaces/*/standup/history', { body: [{ uuid: 'report-1', reportDate: '2026-04-18', generatedAt: '2026-04-18T10:00:00Z', totalMembers: 1, totalMinutesLogged: 300, totalOverdue: 0 }] }).as('standupHistory');

  // Import
  cy.intercept('POST', '/api/v1/import/clickup', { body: { counts: { spaces: { created: 1, updated: 0 }, tasks: { created: 5, updated: 0 } }, errors: [] } }).as('importClickup');

  // Spaces CRUD
  cy.intercept('POST', '/api/v1/workspaces/*/spaces', { body: SPACE }).as('createSpace');
  cy.intercept('PATCH', '/api/v1/spaces/*', { body: SPACE }).as('updateSpace');
  cy.intercept('DELETE', '/api/v1/spaces/*', { statusCode: 204, body: '' }).as('deleteSpace');

  // Folders CRUD
  cy.intercept('POST', '/api/v1/spaces/*/folders', { body: FOLDER }).as('createFolder');
  cy.intercept('PATCH', '/api/v1/folders/*', { body: FOLDER }).as('updateFolder');
  cy.intercept('DELETE', '/api/v1/folders/*', { statusCode: 204, body: '' }).as('deleteFolder');

  // Project lists
  cy.intercept('GET', '/api/v1/projects/*/lists', { body: [] }).as('projectLists');

  // Search
  cy.intercept('GET', '/api/v1/search*', { body: { items: [TASK_1] } }).as('search');
}
