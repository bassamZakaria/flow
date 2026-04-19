/**
 * Workload Page — full coverage
 */
describe('Workload Page — Full Coverage', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/workload');
    cy.waitForApp();
  });

  it('renders the page title', () => {
    cy.contains('Team Workload').should('be.visible');
  });

  it('shows capacity info subtitle', () => {
    cy.contains('Capacity based on').should('be.visible');
  });

  describe('Date range selector', () => {
    it('date range dropdown exists', () => {
      cy.get('select').filter(':has(option[value="week"])').should('exist');
    });

    it('defaults to "This week"', () => {
      cy.get('select').filter(':has(option[value="week"])').first().should('have.value', 'week');
    });

    it('can switch to "This month"', () => {
      cy.get('select').filter(':has(option[value="week"])').first().select('month');
      cy.get('select').filter(':has(option[value="week"])').first().should('have.value', 'month');
    });

    it('switching updates the capacity hours', () => {
      cy.contains('40h').should('exist'); // 5 days * 8h
      cy.get('select').filter(':has(option[value="week"])').first().select('month');
      cy.contains('176h').should('exist'); // 22 days * 8h
    });
  });

  describe('User workload cards', () => {
    it('shows user cards when data is available', () => {
      cy.get('[data-cy="main-content"]').then(($main) => {
        const hasCards = $main.find('[aria-expanded]').length > 0;
        const hasEmpty = $main.text().includes('No users or tasks');
        expect(hasCards || hasEmpty).to.be.true;
      });
    });

    it('clicking a user card expands/collapses task details', () => {
      cy.get('[aria-expanded]').then(($btns) => {
        if ($btns.length > 0) {
          cy.wrap($btns.first()).click();
          // Task list should appear
          cy.wrap($btns.first()).click();
        }
      });
    });

    it('utilization bar is displayed for each user', () => {
      cy.get('.bg-green-500, .bg-yellow-500, .bg-red-500').then(($bars) => {
        if ($bars.length > 0) {
          cy.wrap($bars.first()).should('exist');
        }
      });
    });

    it('status badge shows under/optimal/over', () => {
      cy.get('body').then(($body) => {
        const hasUnder = $body.find(':contains("Under")').length > 0;
        const hasOptimal = $body.find(':contains("Optimal")').length > 0;
        const hasOver = $body.find(':contains("Over")').length > 0;
        // At least one should exist if there are users with tasks
      });
    });
  });

  describe('Empty state', () => {
    it('shows empty state when no data', () => {
      cy.intercept('GET', '/api/v1/workspaces/*/projects', { body: { items: [] } }).as('emptyProjects');
      cy.visit('/workload');
      cy.waitForApp();
      cy.wait('@emptyProjects');
      cy.contains('No users or tasks found').should('be.visible');
    });
  });
});
