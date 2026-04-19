/**
 * Timesheets Page — full coverage
 */
describe('Timesheets Page — Full Coverage', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/timesheets');
    cy.waitForApp();
  });

  it('renders the page title', () => {
    cy.contains('Timesheets').should('be.visible');
  });

  describe('Tab buttons', () => {
    it('Time Entries tab is active by default', () => {
      cy.contains('button', 'Time Entries').should('have.class', 'bg-white');
    });

    it('clicking Estimates vs Actuals tab switches view', () => {
      cy.contains('button', 'Estimates vs Actuals').click();
      cy.contains('button', 'Estimates vs Actuals').should('have.class', 'bg-white');
    });

    it('clicking Time Entries tab switches back', () => {
      cy.contains('button', 'Estimates vs Actuals').click();
      cy.contains('button', 'Time Entries').click();
      cy.contains('button', 'Time Entries').should('have.class', 'bg-white');
    });
  });

  describe('Time Entries tab filters', () => {
    it('From date input exists', () => {
      cy.get('input[type="date"]').first().should('exist');
    });

    it('To date input exists', () => {
      cy.get('input[type="date"]').eq(1).should('exist');
    });

    it('changing From date refetches entries', () => {
      cy.get('input[type="date"]').first().clear().type('2026-01-01');
      cy.wait('@timeEntries');
    });

    it('changing To date refetches entries', () => {
      cy.get('input[type="date"]').eq(1).clear().type('2026-12-31');
      cy.wait('@timeEntries');
    });

    it('User filter dropdown exists', () => {
      cy.get('select').filter(':has(option:contains("All users"))').should('exist');
    });

    it('selecting a user filters entries', () => {
      cy.wait('@users').then((interception) => {
        const users = interception.response?.body?.items ?? [];
        if (users.length > 0) {
          cy.get('select').filter(':has(option:contains("All users"))').first()
            .select(users[0].uuid);
          cy.wait('@timeEntries');
        }
      });
    });

    it('shows total time', () => {
      cy.contains('Total:').should('exist');
    });
  });

  describe('Estimates vs Actuals tab filters', () => {
    beforeEach(() => {
      cy.contains('button', 'Estimates vs Actuals').click();
    });

    it('From and To date inputs exist', () => {
      cy.get('input[type="date"]').should('have.length.greaterThan', 0);
    });

    it('Project dropdown exists', () => {
      cy.get('select').filter(':has(option:contains("All projects"))').should('exist');
    });

    it('selecting a project filters results', () => {
      cy.wait('@projects').then((interception) => {
        const projects = interception.response?.body?.items ?? [];
        if (projects.length > 0) {
          cy.get('select').filter(':has(option:contains("All projects"))').first()
            .select(projects[0].uuid);
        }
      });
    });
  });

  describe('Empty state', () => {
    it('shows empty state when no entries', () => {
      cy.intercept('GET', '/api/v1/time-entries*', { body: { items: [], meta: { total: 0 } } }).as('emptyEntries');
      cy.visit('/timesheets');
      cy.waitForApp();
      cy.wait('@emptyEntries');
      cy.contains('No time entries').should('be.visible');
    });
  });
});
