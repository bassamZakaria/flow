describe('Timesheets Page', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/timesheets');
    cy.waitForApp();
  });

  it('renders the timesheets page', () => {
    cy.contains('Timesheets').should('be.visible');
  });

  it('shows date range filter inputs', () => {
    cy.get('input[type="date"]').should('have.length', 2);
  });

  it('shows user filter dropdown', () => {
    cy.get('select').should('have.length.greaterThan', 0);
  });

  it('displays grand total', () => {
    cy.wait('@timeEntries');
    // The page should show some total hours display
    cy.get('[data-cy="main-content"]').then(($main) => {
      // Total might be "0h 0m" or actual time
      const text = $main.text();
      expect(text).to.match(/\d+h|\d+m|Total|Grand/i);
    });
  });

  it('can change date range', () => {
    const today = new Date().toISOString().split('T')[0];
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .split('T')[0];

    cy.get('input[type="date"]').first().clear().type(thirtyDaysAgo);
    cy.get('input[type="date"]').last().clear().type(today);
    cy.wait('@timeEntries');
  });

  it('can filter by user', () => {
    cy.wait('@users');
    cy.wait('@timeEntries');

    cy.get('select').then(($selects) => {
      const userSelect = $selects.filter(':contains("All users"), :has(option:contains("All"))');
      if (userSelect.length > 0) {
        cy.wrap(userSelect.first()).find('option').then(($options) => {
          if ($options.length > 1) {
            cy.wrap(userSelect.first()).select($options.eq(1).val() as string);
            cy.wait('@timeEntries');
          }
        });
      }
    });
  });

  it('shows per-user breakdown when time entries exist', () => {
    cy.wait('@timeEntries').then((interception) => {
      const entries = interception.response?.body?.items ?? interception.response?.body ?? [];
      if (entries.length > 0) {
        // User sections with avatars should be visible
        cy.get('[data-cy="main-content"]').find('button[aria-expanded], details').should('exist');
      }
    });
  });

  it('can expand user time entry details', () => {
    cy.wait('@timeEntries').then((interception) => {
      const entries = interception.response?.body?.items ?? interception.response?.body ?? [];
      if (entries.length > 0) {
        cy.get('[data-cy="main-content"]')
          .find('button[aria-expanded="false"]')
          .first()
          .then(($btn) => {
            if ($btn.length > 0) {
              cy.wrap($btn).click();
              // Expanded content should show table with entries
              cy.get('[data-cy="main-content"]').find('table, .overflow-auto').should('exist');
            }
          });
      }
    });
  });
});
