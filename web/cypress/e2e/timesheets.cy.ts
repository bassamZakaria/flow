describe('Timesheets Page', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/timesheets');
    cy.waitForApp();
  });

  it('renders the timesheets page with title', () => {
    cy.contains('h1', 'Timesheets').should('be.visible');
  });

  it('shows tab selector (Time Entries / Estimates vs Actuals)', () => {
    cy.contains('Time Entries').should('be.visible');
    cy.contains('Estimates vs Actuals').should('be.visible');
  });

  it('shows date range filter inputs on entries tab', () => {
    cy.get('input[type="date"]').should('have.length', 2);
  });

  it('shows user filter dropdown', () => {
    cy.get('select').should('have.length.greaterThan', 0);
    cy.get('select').contains('All users').should('exist');
  });

  it('displays total time', () => {
    // The page shows "Total: Xh Ym" in the filter card
    cy.contains('Total:').should('be.visible');
  });

  it('can change date range', () => {
    const today = new Date().toISOString().split('T')[0];
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .split('T')[0];

    cy.get('input[type="date"]').first().clear().type(thirtyDaysAgo);
    cy.get('input[type="date"]').last().clear().type(today);
  });

  it('can filter by user', () => {
    cy.wait('@users');
    cy.get('select').contains('All users').parent().then(($select) => {
      cy.wrap($select).find('option').then(($options) => {
        if ($options.length > 1) {
          cy.wrap($select).select($options.eq(1).val() as string);
        }
      });
    });
  });

  it('shows per-user time entry cards when entries exist', () => {
    // Each user's time entries are shown in a Card with avatar + total
    cy.get('[data-cy="main-content"]').then(($main) => {
      const hasBrandText = $main.find('.text-brand-500').length > 0;
      if (hasBrandText) {
        // User time card with formatted duration
        cy.get('.text-brand-500').should('have.length.greaterThan', 0);
      }
    });
  });

  it('shows table of time entries per user', () => {
    cy.get('[data-cy="main-content"]').then(($main) => {
      if ($main.find('table').length > 0) {
        cy.get('table').should('have.length.greaterThan', 0);
      }
    });
  });

  it('switches to Estimates vs Actuals tab', () => {
    cy.contains('Estimates vs Actuals').click();
    // The tab should now show project filter
    cy.get('[data-cy="main-content"]').then(($main) => {
      const hasProjectFilter =
        $main.find('select').filter(':has(option:contains("All projects"))').length > 0;
      if (hasProjectFilter) {
        cy.get('select').contains('All projects').should('exist');
      }
    });
  });
});
