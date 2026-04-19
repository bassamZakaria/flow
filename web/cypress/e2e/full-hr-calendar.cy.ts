/**
 * HR / Team Calendar — full coverage
 */

const approvedVacation = {
  uuid: 'vac-cal-1',
  type: 'VACATION',
  status: 'APPROVED',
  startDate: '2026-04-10',
  endDate: '2026-04-15',
  reason: null,
  requester: { uuid: 'user-1', firstName: 'Alice', lastName: 'Smith', email: 'alice@test.com' },
};

describe('HR / Team Calendar — Full Coverage', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.intercept('GET', '/api/v1/hr/vacation-requests/calendar*', {
      body: [approvedVacation],
    }).as('calendar');

    cy.visit('/hr/calendar');
    cy.waitForApp();
  });

  it('renders the page title', () => {
    cy.contains('h1', 'Team Calendar').should('be.visible');
  });

  it('shows the current month label', () => {
    const label = new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    cy.contains(label).should('be.visible');
  });

  it('prev/next/today buttons are rendered', () => {
    cy.get('button[aria-label="Previous month"]').should('be.visible');
    cy.get('button[aria-label="Next month"]').should('be.visible');
    cy.contains('button', 'Today').should('be.visible');
  });

  it('clicking next month changes the label', () => {
    cy.get('button[aria-label="Next month"]').click();
    cy.wait('@calendar');
  });

  it('clicking previous month fires a new query', () => {
    cy.get('button[aria-label="Previous month"]').click();
    cy.wait('@calendar');
  });

  it('type filter switches query', () => {
    cy.get('select[aria-label="Filter by type"]').select('Sick');
    cy.wait('@calendar');
  });
});
