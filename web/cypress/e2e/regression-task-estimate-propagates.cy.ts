/**
 * Regression for the 2026-04-21 bug: editing a lifecycle step estimate
 * updates the backend's task.estimatedTotalMinutes, but the task detail
 * panel's displayed total stayed stale because the ['task', uuid] cache
 * was never invalidated.
 *
 * See: docs/ux-punch-list.md — CRITICAL #6 / PR4.
 */
import { stubAllApis, PROJECT, TASK_1 } from '../support/mock-data';

describe('Regression — step estimate propagates to task detail panel', () => {
  beforeEach(() => {
    stubAllApis();
  });

  it('re-fetches the single task after a step estimate edit', () => {
    // First response to GET /tasks/:uuid carries the stale total; second
    // response (post-invalidation) carries the updated total.
    let taskFetchCount = 0;
    cy.intercept('GET', `/api/v1/tasks/${TASK_1.uuid}`, (req) => {
      taskFetchCount += 1;
      req.reply({
        body: { ...TASK_1, estimatedTotalMinutes: taskFetchCount === 1 ? 120 : 240 },
      });
    }).as('taskDetailRefetch');

    cy.intercept('PATCH', '/api/v1/lifecycle-steps/*', (req) => {
      req.reply({ body: { ...req.body, estimatedMinutes: 240 } });
    }).as('stepPatch');

    cy.visit(`/list/${PROJECT.uuid}`);
    cy.wait('@tasks');
    cy.contains(TASK_1.title).click();
    cy.wait('@taskDetailRefetch');

    // Click an estimate button to open the inline edit input, then save.
    cy.get('[data-cy="lifecycle-step-estimate-button"]').first().click();
    cy.get('[data-cy="lifecycle-step-estimate-input"]').clear().type('240{enter}');
    cy.wait('@stepPatch');

    // Cache invalidation should trigger a re-fetch of the single task.
    cy.wait('@taskDetailRefetch');
    cy.then(() => {
      expect(taskFetchCount).to.be.greaterThan(1);
    });
  });
});
