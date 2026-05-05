/**
 * Create Task Dialog — lifecycle plan section
 *
 * Verifies that the "Plan this task" collapsible section:
 *   1. Renders rows dynamically based on the selected project's workflow.
 *   2. Submits per-step assignee + estimate values that the backend persists.
 *
 * Runs against the dev seed (default workflow with steps assigned to seeded
 * projects). Does not require any test-specific seeding.
 */
describe('Create Task Dialog — Lifecycle plan', () => {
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

  it('renders the plan section header collapsed by default with a step counter', () => {
    cy.get('[data-cy="plan-this-task-toggle"]').should('be.visible');
    cy.get('[data-cy="plan-this-task-toggle"]').should('contain.text', 'Plan this task');
    cy.get('[data-cy="plan-this-task-toggle"]').should('contain.text', 'steps planned');
    cy.get('[data-cy="plan-this-task-toggle"]').should('have.attr', 'aria-expanded', 'false');
    // Rows should not be visible while collapsed.
    cy.get('[data-cy="plan-step-row"]').should('not.exist');
  });

  it('expands to reveal one row per non-Terminal workflow step', () => {
    cy.get('[data-cy="plan-this-task-toggle"]').click();
    cy.get('[data-cy="plan-this-task-toggle"]').should('have.attr', 'aria-expanded', 'true');
    cy.get('[data-cy="plan-step-row"]').should('have.length.greaterThan', 0);
    // Each row has both controls.
    cy.get('[data-cy="plan-step-row"]').first().within(() => {
      cy.get('[data-cy="plan-step-assignee"]').should('exist');
      cy.get('[data-cy="plan-step-estimate"]').should('exist');
    });
  });

  it('submits per-step assignee + estimate via lifecycleSteps[]', () => {
    cy.get('[data-cy="task-title-input"]').type('Plan-aware task');
    cy.get('[data-cy="plan-this-task-toggle"]').click();

    // Pick the first member from the assignee select on the first step row.
    cy.get('[data-cy="plan-step-row"]').first().within(() => {
      cy.get('[data-cy="plan-step-assignee"]').then(($select) => {
        // The first <option> is the placeholder "Assignee…"; pick index 1 if present.
        const opts = $select.find('option');
        if (opts.length > 1) {
          cy.wrap($select).select((opts[1] as HTMLOptionElement).value);
        }
      });
      cy.get('[data-cy="plan-step-estimate"]').type('1.5');
    });

    // Capture the create request to inspect its payload.
    cy.intercept('POST', '/api/v1/tasks').as('createTaskPlan');

    cy.get('[data-cy="create-task-submit"]').click();

    cy.wait('@createTaskPlan').then((intercept) => {
      const body = intercept.request.body as Record<string, unknown>;
      expect(body).to.have.property('title', 'Plan-aware task');
      expect(body).to.have.property('lifecycleSteps');
      const lifecycleSteps = body.lifecycleSteps as Array<Record<string, unknown>>;
      expect(lifecycleSteps).to.have.length(1);
      expect(lifecycleSteps[0]).to.have.property('stepUuid');
      // Estimate input was 1.5h → 90 minutes.
      expect(lifecycleSteps[0]).to.have.property('estimatedMinutes', 90);
      expect(intercept.response?.statusCode).to.be.oneOf([200, 201]);
    });
  });

  it('omits lifecycleSteps from the payload when no per-step values were entered', () => {
    cy.get('[data-cy="task-title-input"]').type('No-plan task');

    cy.intercept('POST', '/api/v1/tasks').as('createTaskNoPlan');
    cy.get('[data-cy="create-task-submit"]').click();

    cy.wait('@createTaskNoPlan').then((intercept) => {
      const body = intercept.request.body as Record<string, unknown>;
      expect(body).to.have.property('title', 'No-plan task');
      // The dialog must NOT send an empty lifecycleSteps array — it should omit the field.
      expect(body).to.not.have.property('lifecycleSteps');
      expect(intercept.response?.statusCode).to.be.oneOf([200, 201]);
    });
  });
});
