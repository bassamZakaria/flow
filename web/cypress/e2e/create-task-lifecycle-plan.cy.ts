/**
 * Create Task Dialog — required lifecycle plan
 *
 * Verifies that the always-visible plan section:
 *   1. Renders one row per non-Terminal workflow step with the new
 *      avatar-based assignee picker and the estimate stepper.
 *   2. Disables submit until every step has both an assignee and an
 *      estimate > 0.
 *   3. Sends the per-step values via lifecycleSteps[] on submit.
 *   4. The "Assign all empty steps to me" shortcut populates only empty
 *      assignees.
 *
 * Runs against the dev seed (default workflow with steps assigned to seeded
 * projects).
 */
describe('Create Task Dialog — required lifecycle plan', () => {
  let projectUuid: string;

  before(() => {
    cy.getFirstProjectUuid().then((uuid) => {
      projectUuid = uuid;
    });
  });

  beforeEach(() => {
    cy.interceptApi();
    cy.visit(`/board/${projectUuid}`);
    cy.waitForApp();
    cy.wait('@board');
    cy.get('[data-cy="new-task-button"]').click();
    cy.get('[role="dialog"]').should('be.visible');
  });

  it('renders the plan section already expanded with one row per non-Terminal step', () => {
    cy.get('[data-cy="lifecycle-plan-section"]').should('be.visible');
    cy.get('[data-cy="lifecycle-plan-section"]').should('contain.text', 'Lifecycle plan');
    cy.get('[data-cy="lifecycle-plan-total"]').should('contain.text', 'Total 0.0h');
    cy.get('[data-cy="plan-step-row"]').should('have.length.greaterThan', 0);
    cy.get('[data-cy="plan-step-row"]')
      .first()
      .within(() => {
        cy.get('[data-cy="plan-step-assignee"]').should('exist');
        cy.get('[data-cy="plan-step-estimate"]').should('exist');
      });
  });

  it('disables submit until every step has both an assignee and an estimate > 0', () => {
    cy.get('[data-cy="task-title-input"]').type('Required-plan task');
    cy.get('[data-cy="create-task-submit"]').should('be.disabled');

    // Use the bulk shortcut to satisfy assignees in one click.
    cy.get('[data-cy="lifecycle-plan-assign-me"]').click();
    cy.get('[data-cy="create-task-submit"]').should('be.disabled');

    // Now fill estimates for every row.
    cy.get('[data-cy="plan-step-estimate"]').each(($input) => {
      cy.wrap($input).clear().type('1');
    });
    cy.get('[data-cy="lifecycle-plan-incomplete"]').should('not.exist');
    cy.get('[data-cy="create-task-submit"]').should('not.be.disabled');
  });

  it('sends per-step values via lifecycleSteps[] on submit', () => {
    cy.get('[data-cy="task-title-input"]').type('Plan-aware task');
    cy.get('[data-cy="lifecycle-plan-assign-me"]').click();
    cy.get('[data-cy="plan-step-estimate"]').each(($input) => {
      cy.wrap($input).clear().type('1.5');
    });

    cy.intercept('POST', '/api/v1/tasks').as('createTaskPlan');
    cy.get('[data-cy="create-task-submit"]').click();

    cy.wait('@createTaskPlan').then((intercept) => {
      const body = intercept.request.body as Record<string, unknown>;
      expect(body).to.have.property('title', 'Plan-aware task');
      expect(body).to.have.property('lifecycleSteps');
      const lifecycleSteps = body.lifecycleSteps as Array<Record<string, unknown>>;
      expect(lifecycleSteps.length).to.be.greaterThan(0);
      lifecycleSteps.forEach((entry) => {
        expect(entry).to.have.property('stepUuid');
        expect(entry).to.have.property('assigneeUuids');
        expect(entry).to.have.property('estimatedMinutes', 90);
      });
      expect(intercept.response?.statusCode).to.be.oneOf([200, 201]);
    });
  });

  it('shows Required hints on empty controls only after a submit attempt', () => {
    cy.get('[data-cy="task-title-input"]').type('Validation task');
    cy.get('[data-cy="plan-step-row"]').first().should('not.contain.text', 'Required');

    // The submit button is disabled, so trigger a form submit via Enter on the title.
    cy.get('[data-cy="task-title-input"]').type('{enter}');
    cy.get('[data-cy="plan-step-row"]').first().should('contain.text', 'Required');
  });
});
