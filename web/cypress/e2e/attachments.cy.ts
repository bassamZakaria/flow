import { stubAllApis, ATTACHMENT_1 } from '../support/mock-data';

/**
 * Attachments section on the task detail panel.
 * Gated behind the `attachmentsEnabled` feature flag.
 */
describe('Task attachments', () => {
  beforeEach(() => {
    stubAllApis();
    cy.visit('/board/proj-1');
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
    cy.get('[data-cy="task-card"]', { timeout: 10000 }).first().click();
    cy.get('[role="dialog"]').should('be.visible');
  });

  it('renders existing attachments from GET /tasks/*/attachments', () => {
    cy.wait('@attachments');
    cy.get('[data-cy="attachments-section"]').should('be.visible');
    cy.get('[data-cy="attachments-list"]').should('be.visible');
    cy.get('[data-cy="attachment-row"]').should('have.length', 1);
    cy.get('[data-cy="attachment-link"]').should('contain.text', ATTACHMENT_1.fileName);
  });

  it('choosing a file triggers POST /tasks/*/attachments', () => {
    cy.wait('@attachments');
    cy.get('[data-cy="attachments-file-input"]').selectFile(
      {
        contents: Cypress.Buffer.from('hello world'),
        fileName: 'notes.txt',
        mimeType: 'text/plain',
      },
      { force: true },
    );
    cy.wait('@uploadAttachment').its('request.headers.content-type').should('include', 'multipart/form-data');
  });

  it('delete button triggers DELETE /attachments/*', () => {
    cy.wait('@attachments');
    cy.get('[data-cy="attachment-delete"]').first().click({ force: true });
    cy.wait('@deleteAttachment');
  });

  it('hides section when attachmentsEnabled=false', () => {
    cy.intercept('GET', '/api/v1/feature-flags', {
      body: {
        authEnabled: false,
        watchersEnabled: true,
        checklistsEnabled: true,
        attachmentsEnabled: false,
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
    }).as('featureFlagsOff');
    cy.visit('/board/proj-1');
    cy.get('[data-cy="task-card"]', { timeout: 10000 }).first().click();
    cy.get('[role="dialog"]').should('be.visible');
    cy.get('[data-cy="attachments-section"]').should('not.exist');
  });
});
