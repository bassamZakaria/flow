/**
 * Review Rounds section on task detail panel (PR11).
 * Backend endpoint: GET /tasks/:uuid/review-rounds.
 * Gated by flags.reviewRoundsEnabled.
 */
import { stubAllApis, PROJECT, TASK_1, USER_1 } from '../support/mock-data';

const ROUND_1 = {
  id: 1,
  uuid: 'round-1',
  taskLifecycleStepId: 3,
  lifecycleStep: { id: 3, uuid: 'step-dr', stepKey: 'DESIGN_REVIEW' },
  roundNumber: 1,
  status: 'CHANGES_REQUESTED',
  reviewerId: USER_1.id,
  reviewer: USER_1,
  feedback: 'Please tighten the spacing',
  startedAt: '2026-04-19T09:00:00Z',
  completedAt: '2026-04-19T17:00:00Z',
};

const ROUND_2 = {
  id: 2,
  uuid: 'round-2',
  taskLifecycleStepId: 3,
  lifecycleStep: { id: 3, uuid: 'step-dr', stepKey: 'DESIGN_REVIEW' },
  roundNumber: 2,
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

  it('renders the section once a review cycle has happened (2+ rounds)', () => {
    stubFlag(true);
    cy.intercept('GET', '/api/v1/tasks/*/review-rounds', { body: [ROUND_1, ROUND_2] }).as('rounds');
    cy.visit(`/list/${PROJECT.uuid}`);
    cy.wait('@tasks');
    cy.contains(TASK_1.title).click();
    // Rounds live inside the phase they belong to — expand Design first.
    cy.get('[data-cy="phase-toggle-DESIGN"]').click();
    cy.get('[data-cy="review-rounds-section"]').should('be.visible');
    cy.get(`[data-cy="review-round-row-${ROUND_1.uuid}"]`).should('be.visible');
    cy.get(`[data-cy="review-round-row-${ROUND_2.uuid}"]`).should('be.visible');
    cy.get(`[data-cy="review-round-status-${ROUND_2.uuid}"]`).should('contain', 'In Review');
    cy.get('[data-cy="review-round-approve"]').should('not.exist');
    cy.get('[data-cy="review-round-request-changes"]').should('be.visible');
  });

  it('stays hidden while only the implicit first round exists', () => {
    stubFlag(true);
    cy.intercept('GET', '/api/v1/tasks/*/review-rounds', { body: [ROUND_2] }).as('rounds');
    cy.visit(`/list/${PROJECT.uuid}`);
    cy.wait('@tasks');
    cy.contains(TASK_1.title).click();
    cy.get('[data-cy="phase-toggle-DESIGN"]').click();
    cy.get('[data-cy="review-rounds-section"]').should('not.exist');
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
    cy.intercept('GET', '/api/v1/tasks/*/review-rounds', { body: [ROUND_1, ROUND_2] }).as('rounds');
    cy.visit(`/list/${PROJECT.uuid}`);
    cy.wait('@tasks');
    cy.contains(TASK_1.title).click();
    cy.get('[data-cy="phase-toggle-DESIGN"]').click();
    cy.get('[data-cy="review-round-request-changes"]').click();
    cy.get('[data-cy="review-round-feedback-input"]').should('be.visible');
  });
});
