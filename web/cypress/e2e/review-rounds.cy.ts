/**
 * Review Rounds section on task detail panel (PR11).
 * Backend endpoint: GET /tasks/:uuid/review-rounds.
 * Gated by flags.reviewRoundsEnabled.
 */
import { stubAllApis, PROJECT, TASK_1, USER_1 } from '../support/mock-data';

const ROUND = {
  id: 1,
  uuid: 'round-1',
  taskLifecycleStepId: 3,
  lifecycleStep: { id: 3, uuid: 'step-dr', stepKey: 'DESIGN_REVIEW' },
  roundNumber: 1,
  status: 'IN_REVIEW',
  reviewerId: USER_1.id,
  reviewer: USER_1,
  feedback: null,
  startedAt: '2026-04-20T09:00:00Z',
  completedAt: null,
};

function stubFlag(reviewRoundsEnabled: boolean) {
  cy.intercept('GET', '/api/v1/feature-flags', {
    body: {
      authEnabled: false,
      watchersEnabled: true,
      checklistsEnabled: true,
      attachmentsEnabled: true,
      reviewRoundsEnabled,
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
}

describe('Review Rounds section', () => {
  beforeEach(() => {
    stubAllApis();
  });

  it('renders the section inside the Design phase when the flag is on and rounds exist', () => {
    stubFlag(true);
    cy.intercept('GET', '/api/v1/tasks/*/review-rounds', { body: [ROUND] }).as('rounds');
    cy.visit(`/list/${PROJECT.uuid}`);
    cy.wait('@tasks');
    cy.contains(TASK_1.title).click();
    // Rounds live inside the phase they belong to — expand Design first.
    cy.get('[data-cy="phase-toggle-DESIGN"]').click();
    cy.get('[data-cy="review-rounds-section"]').should('be.visible');
    cy.get(`[data-cy="review-round-row-${ROUND.uuid}"]`).should('be.visible');
    cy.get(`[data-cy="review-round-status-${ROUND.uuid}"]`).should('contain', 'In Review');
    cy.get('[data-cy="review-round-approve"]').should('be.visible');
    cy.get('[data-cy="review-round-request-changes"]').should('be.visible');
  });

  it('stays quiet inside a phase when there are no rounds yet', () => {
    stubFlag(true);
    cy.intercept('GET', '/api/v1/tasks/*/review-rounds', { body: [] }).as('rounds');
    cy.visit(`/list/${PROJECT.uuid}`);
    cy.wait('@tasks');
    cy.contains(TASK_1.title).click();
    cy.get('[data-cy="phase-toggle-DESIGN"]').click();
    cy.get('[data-cy="review-rounds-section"]').should('not.exist');
  });

  it('hides the section entirely when reviewRoundsEnabled is false', () => {
    stubFlag(false);
    cy.visit(`/list/${PROJECT.uuid}`);
    cy.wait('@tasks');
    cy.contains(TASK_1.title).click();
    cy.get('[data-cy="review-rounds-section"]').should('not.exist');
  });

  it('opens the feedback dialog on Request Changes', () => {
    stubFlag(true);
    cy.intercept('GET', '/api/v1/tasks/*/review-rounds', { body: [ROUND] }).as('rounds');
    cy.visit(`/list/${PROJECT.uuid}`);
    cy.wait('@tasks');
    cy.contains(TASK_1.title).click();
    cy.get('[data-cy="phase-toggle-DESIGN"]').click();
    cy.get('[data-cy="review-round-request-changes"]').click();
    cy.get('[data-cy="review-round-feedback-input"]').should('be.visible');
  });
});
