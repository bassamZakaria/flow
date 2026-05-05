/**
 * E2E for the per-project workflow migration banner + dialog.
 * Login user: alex@example.com (matches dev-login flow used elsewhere).
 *
 * Stubs are used so the test runs without a live backend. The real wire-up:
 * project assigned to workflow v1, but workflow.currentVersion is v2 → banner
 * shows "Workflow updated to v2. 2 task(s) still on v1. [Review migration]".
 */
import { stubAllApis, PROJECT } from '../support/mock-data';

const WORKFLOW = {
  uuid: 'wf-default',
  name: 'Default (Web App)',
  description: 'Standard 4-phase software workflow',
  color: '#6366F1',
  iconName: null,
  status: 'ACTIVE',
  isSystem: true,
  currentVersion: {
    uuid: 'wfv-2',
    versionNumber: 2,
    status: 'PUBLISHED',
    publishedAt: '2026-04-27T15:00:00.000Z',
    notes: null,
  },
};

const ASSIGNMENT_ON_V1 = {
  uuid: 'wfa-1',
  projectId: PROJECT.id,
  workflowId: 1,
  workflowVersionId: 1,
  workflow: WORKFLOW,
  workflowVersion: { uuid: 'wfv-1', versionNumber: 1, status: 'ARCHIVED', publishedAt: '2026-04-01T00:00:00.000Z', notes: null },
};

// Matches the BE ProjectMigrationPreview shape: { aggregateRemovedWithUsage, tasks }.
// `targetSteps` and per-task `removedWithUsage` are populated minimally —
// just what the FE composite reads.
const PROJECT_PREVIEW = {
  aggregateRemovedWithUsage: [],
  tasks: [
    {
      taskUuid: 'task-1',
      taskTitle: 'Implement search',
      preview: {
        kept: [{ from: { uuid: 's1', name: 'Design' }, to: { uuid: 's1', name: 'Design' } }],
        renamed: [],
        removed: [],
        added: [{ uuid: 's2', name: 'Smoke Test' }],
        currentMappable: true,
        targetSteps: [
          { uuid: 's1', name: 'Design', position: 0 },
          { uuid: 's2', name: 'Smoke Test', position: 1 },
        ],
        removedWithUsage: [],
      },
    },
    {
      taskUuid: 'task-2',
      taskTitle: 'Fix login bug',
      preview: {
        kept: [],
        renamed: [
          { from: { uuid: 's3', name: 'Develop' }, to: { uuid: 's3', name: 'Development' } },
        ],
        removed: [],
        added: [],
        currentMappable: true,
        targetSteps: [{ uuid: 's3', name: 'Development', position: 0 }],
        removedWithUsage: [],
      },
    },
  ],
};

// Exercises the bug we are fixing: tasks[0] has no per-task removedWithUsage
// of its own (it's auto-migratable), but the project-wide aggregate does. The
// picker must still render rows by reading from `aggregateRemovedWithUsage`.
const PROJECT_PREVIEW_AGGREGATE = {
  aggregateRemovedWithUsage: [
    { step: { uuid: 'sr1', name: 'Pending Demo', position: 5 }, taskCount: 1 },
  ],
  tasks: [
    {
      taskUuid: 'task-clean',
      taskTitle: 'Auto-migratable task',
      preview: {
        kept: [{ from: { uuid: 's1', name: 'Design' }, to: { uuid: 's1', name: 'Design' } }],
        renamed: [],
        removed: [{ uuid: 'sr1', name: 'Pending Demo', position: 5 }],
        added: [],
        currentMappable: true,
        targetSteps: [
          { uuid: 's1', name: 'Design', position: 0 },
          { uuid: 's3', name: 'Development', position: 1 },
        ],
        removedWithUsage: [],
      },
    },
    {
      taskUuid: 'task-stuck',
      taskTitle: 'Parked on removed step',
      preview: {
        kept: [],
        renamed: [],
        removed: [{ uuid: 'sr1', name: 'Pending Demo', position: 5 }],
        added: [],
        currentMappable: false,
        targetSteps: [
          { uuid: 's1', name: 'Design', position: 0 },
          { uuid: 's3', name: 'Development', position: 1 },
        ],
        removedWithUsage: [
          { step: { uuid: 'sr1', name: 'Pending Demo', position: 5 }, taskCount: 1 },
        ],
      },
    },
  ],
};

function stubProjectWorkflowApis() {
  cy.intercept('GET', `/api/v1/projects/${PROJECT.uuid}/workflow-assignment`, {
    body: ASSIGNMENT_ON_V1,
  }).as('projectAssignment');

  cy.intercept('GET', `/api/v1/projects/${PROJECT.uuid}/migration-preview*`, {
    body: PROJECT_PREVIEW,
  }).as('migrationPreview');

  cy.intercept('POST', `/api/v1/projects/${PROJECT.uuid}/migrate-tasks`, (req) => {
    req.reply({
      statusCode: 200,
      body: { migrated: req.body.taskUuids?.length ?? 0 },
    });
  }).as('migrateTasks');
}

describe('Project workflow migration banner', () => {
  beforeEach(() => {
    // Login fixture uses alex@example.com for the dev-login flow.
    cy.window().then((win) => {
      win.localStorage.setItem('flow.session.user', JSON.stringify({ email: 'alex@example.com' }));
    });
    stubAllApis();
    stubProjectWorkflowApis();
  });

  it('renders the migration banner when project workflow version differs from current', () => {
    cy.visit(`/list/${PROJECT.uuid}`);
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');

    cy.contains('Workflow updated to v2').should('exist');
    cy.contains('2 task(s) still on v1').should('exist');
    cy.contains('button', 'Review migration').should('exist');
  });

  it('opens the migration dialog and lists per-task previews', () => {
    cy.visit(`/list/${PROJECT.uuid}`);
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
    cy.contains('button', 'Review migration').click();

    cy.contains('Migrate project tasks to v2').should('exist');
    cy.contains('Implement search').should('exist');
    cy.contains('Fix login bug').should('exist');
    cy.contains('renamed').should('exist');
  });

  it('applies migration for selected tasks and posts taskUuids', () => {
    cy.visit(`/list/${PROJECT.uuid}`);
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
    cy.contains('button', 'Review migration').click();

    // Both tasks default to selected. Click Migrate.
    cy.contains('button', /Migrate \d+ task/).click();

    cy.wait('@migrateTasks').its('request.body').should((body: { targetVersionUuid: string; taskUuids: string[] }) => {
      expect(body.targetVersionUuid).to.eq('wfv-2');
      expect(body.taskUuids).to.have.length(2);
    });
  });

  it('renders picker rows from aggregateRemovedWithUsage even when tasks[0] has none', () => {
    // Regression guard for the bug where the FE used to read removedWithUsage
    // from tasks[0].preview, missing rows used by other tasks in the project.
    cy.intercept('GET', `/api/v1/projects/${PROJECT.uuid}/migration-preview*`, {
      body: PROJECT_PREVIEW_AGGREGATE,
    }).as('aggregatePreview');

    cy.visit(`/list/${PROJECT.uuid}`);
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
    cy.contains('button', 'Review migration').click();

    // The picker section header from MapRemovedSteps.
    cy.contains('Map removed steps').should('exist');
    // The removed step name from the aggregate — even though tasks[0] has
    // empty removedWithUsage, the picker should render this row.
    cy.contains('Pending Demo').should('exist');
  });

  it('hides the banner when project is already on the current version', () => {
    cy.intercept('GET', `/api/v1/projects/${PROJECT.uuid}/workflow-assignment`, {
      body: { ...ASSIGNMENT_ON_V1, workflowVersionId: 2, workflowVersion: WORKFLOW.currentVersion },
    }).as('alignedAssignment');

    cy.visit(`/list/${PROJECT.uuid}`);
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');

    cy.contains('Workflow updated').should('not.exist');
  });
});
