import { stubAllApis } from '../support/mock-data';

/**
 * Task Detail Panel — UX polish (punch-list items #11, #13, #14).
 */
describe('Task Detail Panel — UX polish', () => {
  beforeEach(() => {
    stubAllApis();
  });

  function openTask() {
    cy.visit('/board/proj-1');
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
    cy.get('[data-cy="task-card"]', { timeout: 10000 }).first().click();
    cy.get('[role="dialog"]').should('be.visible');
  }

  // ── HIGH #11 — error toast on failed task update ──
  it('shows an error toast when task update fails', () => {
    cy.intercept('PATCH', '/api/v1/tasks/*', {
      statusCode: 500,
      body: { error: { code: 'INTERNAL', message: 'Server exploded' } },
    }).as('updateTaskError');

    openTask();

    cy.get('[data-cy="task-title"]').click();
    cy.get('[data-cy="task-title-input"]').clear().type('Will fail{enter}');
    cy.wait('@updateTaskError');
    cy.get('[role="alert"]').should('be.visible').and('contain.text', 'Server exploded');
  });

  // ── HIGH #13 — title cancel button ──
  it('title inline edit exposes a Cancel button that reverts the draft', () => {
    openTask();

    cy.get('[data-cy="task-title"]').then(($el) => {
      const original = $el.text();
      cy.wrap($el).click();
      cy.get('[data-cy="task-title-input"]').clear().type('Unsaved change');
      cy.get('[data-cy="task-title-cancel"]').should('be.visible').click();
      cy.get('[data-cy="task-title-input"]').should('not.exist');
      cy.get('[data-cy="task-title"]').should('have.text', original);
    });
  });

  it('title inline edit Save button commits via PATCH /tasks/*', () => {
    openTask();
    cy.get('[data-cy="task-title"]').click();
    cy.get('[data-cy="task-title-input"]').clear().type('Saved via button');
    cy.get('[data-cy="task-title-save"]').click();
    cy.wait('@updateTask').its('request.body').should('have.property', 'title', 'Saved via button');
  });

  // ── HIGH #14 — description unsaved-changes warning ──
  it('warns via window.confirm when navigating away with an unsaved description', () => {
    openTask();

    cy.get('[data-cy="task-description-view"]').click();
    cy.get('[data-cy="task-description-input"]').clear().type('Draft in progress');

    cy.window().then((win) => {
      cy.stub(win, 'confirm').as('confirmStub').returns(false);
      win.history.pushState({}, '', '/board/proj-2');
      win.dispatchEvent(new PopStateEvent('popstate'));
    });

    cy.get('@confirmStub').should('have.been.called');
  });

  it('registers a beforeunload handler while the description has unsaved changes', () => {
    openTask();

    cy.get('[data-cy="task-description-view"]').click();
    cy.get('[data-cy="task-description-input"]').clear().type('Dirty draft');

    cy.window().then((win) => {
      const event = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;
      const prevented = !win.dispatchEvent(event);
      expect(prevented || event.defaultPrevented).to.equal(true);
    });
  });
});
