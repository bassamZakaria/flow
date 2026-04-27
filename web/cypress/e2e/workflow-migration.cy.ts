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

const PROJECT_PREVIEW = {
  tasks: [
    {
      taskUuid: 'task-1', taskTitle: 'Implement search',
      preview: { kept: [{ from: { name: 'Design' }, to: { name: 'Design' } }], renamed: [], removed: [], added: [{ name: 'Smoke Test' }], currentMappable: true },
    },
    {
      taskUuid: 'task-2', taskTitle: 'Fix login bug',
      preview: { kept: [], renamed: [{ from: { name: 'Develop' }, to: { name: 'Development' } }], removed: [], added: [], currentMappable: true },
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

  it('hides the banner when project is already on the current version', () => {
    cy.intercept('GET', `/api/v1/projects/${PROJECT.uuid}/workflow-assignment`, {
      body: { ...ASSIGNMENT_ON_V1, workflowVersionId: 2, workflowVersion: WORKFLOW.currentVersion },
    }).as('alignedAssignment');

    cy.visit(`/list/${PROJECT.uuid}`);
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');

    cy.contains('Workflow updated').should('not.exist');
  });
});
