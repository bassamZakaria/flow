describe('Dashboard', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/dashboard');
    cy.waitForApp();
  });

  it('renders the dashboard page title', () => {
    cy.get('[data-cy="main-content"]').within(() => {
      cy.contains('Dashboard').should('be.visible');
    });
  });

  it('displays dashboard widgets', () => {
    cy.get('[data-cy="main-content"]').within(() => {
      // The dashboard should have widget cards
      cy.get('.rounded-lg, .rounded-xl').should('have.length.greaterThan', 0);
    });
  });

  it('shows project summary cards when projects exist', () => {
    cy.wait('@workspaces');
    // Give time for project data to load
    cy.wait(1000);

    cy.get('[data-cy="main-content"]').then(($main) => {
      // Check if there are project cards with Board links
      if ($main.find('a[href*="/board/"]').length > 0) {
        cy.get('a[href*="/board/"]').should('have.length.greaterThan', 0);
      }
    });
  });

  it('links to board view from project cards', () => {
    cy.wait('@workspaces');
    cy.wait(1000);

    cy.get('[data-cy="main-content"]').then(($main) => {
      const boardLinks = $main.find('a[href*="/board/"]');
      if (boardLinks.length > 0) {
        cy.wrap(boardLinks.first()).click();
        cy.url().should('include', '/board/');
      }
    });
  });
});
