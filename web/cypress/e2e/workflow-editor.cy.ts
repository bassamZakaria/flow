/**
 * Smoke tests for the workflow editor.
 * Uses API stubs so no dev server is needed.
 */
import { stubAllApis, WORKSPACE } from '../support/mock-data';

const WORKFLOW = {
  uuid: 'wf-1',
  name: 'Default (Web App)',
  description: 'System workflow for web tasks',
  color: '#6366f1',
  iconName: null,
  status: 'ACTIVE',
  isSystem: true,
  currentVersion: {
    uuid: 'wfv-1',
    versionNumber: 1,
    status: 'PUBLISHED',
    publishedAt: '2026-01-01T00:00:00.000Z',
    notes: null,
  },
};

const WORKFLOW_TREE = {
  version: WORKFLOW.currentVersion,
  phases: [
    { uuid: 'phase-design', name: 'Design', color: '#a855f7', position: 0 },
    { uuid: 'phase-dev', name: 'Development', color: '#3b82f6', position: 1 },
  ],
  steps: [
    { uuid: 'step-1', phaseUuid: 'phase-design', name: 'Design', behaviorKind: 'PLAIN', position: 0, defaultEstimatedMinutes: null, defaultAssigneeRole: null, config: {}, canvasX: null, canvasY: null },
    { uuid: 'step-2', phaseUuid: 'phase-dev', name: 'Development', behaviorKind: 'PLAIN', position: 0, defaultEstimatedMinutes: null, defaultAssigneeRole: null, config: {}, canvasX: null, canvasY: null },
  ],
  transitions: [],
  dependencies: [],
};

function stubWorkflowApis() {
  cy.intercept('GET', `/api/v1/workspaces/${WORKSPACE.uuid}/workflows*`, {
    body: [WORKFLOW],
  }).as('workflows');
  cy.intercept('GET', `/api/v1/workflows/${WORKFLOW.uuid}`, {
    body: WORKFLOW,
  }).as('workflow');
  cy.intercept('GET', `/api/v1/workflow-versions/${WORKFLOW.currentVersion.uuid}`, {
    body: WORKFLOW_TREE,
  }).as('workflowTree');
  cy.intercept('GET', `/api/v1/workflow-versions/${WORKFLOW.currentVersion.uuid}/validate`, {
    body: { errors: [], warnings: [] },
  }).as('validateWorkflow');
  cy.intercept('GET', `/api/v1/workflows/${WORKFLOW.uuid}/versions`, {
    body: [WORKFLOW.currentVersion],
  }).as('workflowVersions');
}

describe('Workflow editor', () => {
  beforeEach(() => {
    stubAllApis();
    stubWorkflowApis();
  });

  it('opens the workflows page and shows the seeded Default workflow', () => {
    cy.visit('/workflows');
    cy.waitForApp();
    cy.contains('Default (Web App)').should('exist');
  });

  it('navigates into the workflow editor', () => {
    cy.visit('/workflows');
    cy.waitForApp();
    cy.get(`[data-cy="workflow-card-${WORKFLOW.uuid}"]`).click();
    cy.url().should('include', `/workflows/${WORKFLOW.uuid}`);
    cy.contains('Default (Web App)').should('exist');
  });

  it('switches between editor views', () => {
    cy.visit(`/workflows/${WORKFLOW.uuid}`);
    cy.waitForApp();
    cy.get('[data-cy=workflow-view-list]').click();
    cy.get('[data-cy=workflow-view-phases]').click();
    cy.get('[data-cy=workflow-view-timeline]').click();
    cy.get('[data-cy=workflow-view-graph]').click();
  });
});
