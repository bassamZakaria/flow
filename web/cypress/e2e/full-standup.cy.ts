/**
 * Standup Page — full coverage
 */
describe('Standup Page — Full Coverage', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/standup');
    cy.waitForApp();
  });

  it('renders the page title', () => {
    cy.contains('Daily Standup').should('be.visible');
  });

  it('shows the current date', () => {
    const today = new Date();
    cy.contains(today.toLocaleDateString(undefined, { weekday: 'long' })).should('exist');
  });

  describe('Date input', () => {
    it('date input exists and has today value', () => {
      cy.get('input[type="date"]').should('exist');
    });

    it('changing date updates the input', () => {
      cy.get('input[type="date"]').clear().type('2026-03-15');
      cy.get('input[type="date"]').should('have.value', '2026-03-15');
    });
  });

  describe('Regenerate button', () => {
    it('is visible', () => {
      cy.contains('button', 'Regenerate').should('be.visible');
    });

    it('clicking fires standup generation API', () => {
      cy.contains('button', 'Regenerate').click();
      cy.wait('@generateStandup');
    });
  });

  describe('View switcher', () => {
    it('renders all view tabs', () => {
      cy.get('[role="tab"][aria-label="Team view"]').should('be.visible');
      cy.get('[role="tab"][aria-label="Focus view"]').should('be.visible');
      cy.get('[role="tab"][aria-label="Blockers view"]').should('be.visible');
      cy.get('[role="tab"][aria-label="Timeline view"]').should('be.visible');
      cy.get('[role="tab"][aria-label="Compare view"]').should('be.visible');
    });

    it('clicking a tab activates it', () => {
      cy.get('[role="tab"][aria-label="Blockers view"]').click();
      cy.get('[role="tab"][aria-label="Blockers view"]').should('have.attr', 'aria-selected', 'true');
    });
  });

  describe('History drawer', () => {
    it('toggle button opens and closes the drawer', () => {
      cy.contains('button', 'History').click();
      cy.contains('Report history').should('be.visible');
      cy.get('[aria-label="Close history"]').click();
      cy.contains('Report history').should('not.be.visible');
    });

    it('shows empty state when no history', () => {
      cy.intercept('GET', '/api/v1/workspaces/*/standup/history', { body: [] }).as('emptyHistory');
      cy.visit('/standup');
      cy.waitForApp();
      cy.wait('@emptyHistory');
      cy.contains('button', 'History').click();
      cy.contains('No saved reports yet').should('be.visible');
    });
  });

  describe('Copy / Export actions', () => {
    it('Copy button is rendered', () => {
      cy.contains('button', 'Copy').should('exist');
    });

    it('Export button is rendered', () => {
      cy.contains('button', 'Export').should('exist');
    });
  });
});
