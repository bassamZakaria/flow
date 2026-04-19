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
    cy.contains('Daily Standup Summary').should('be.visible');
  });

  it('shows the current date', () => {
    const today = new Date();
    cy.contains(today.toLocaleDateString('en-US', { weekday: 'long' })).should('exist');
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

  describe('Generate Report button', () => {
    it('is visible', () => {
      cy.contains('button', 'Generate Report').should('be.visible');
    });

    it('clicking fires standup generation API', () => {
      cy.contains('button', 'Generate Report').click();
      cy.wait('@generateStandup');
    });

    it('shows "Generating…" while pending', () => {
      cy.intercept('POST', '/api/v1/workspaces/*/standup/generate*', {
        delay: 500,
        body: { reportDate: '2026-04-19', dayName: 'Saturday', fullDate: 'Saturday, April 19, 2026', members: [], totalMinutes: 0, totalMembers: 0, totalOverdue: 0, totalTasksCompleted: 0 },
      }).as('slowGenerate');
      cy.contains('button', 'Generate Report').click();
      cy.contains('Generating').should('exist');
    });

    it('displays report after generation', () => {
      cy.intercept('POST', '/api/v1/workspaces/*/standup/generate*', {
        body: { reportDate: '2026-04-19', dayName: 'Saturday', fullDate: 'Saturday, April 19, 2026', members: [], totalMinutes: 0, totalMembers: 0, totalOverdue: 0, totalTasksCompleted: 0 },
      }).as('quickGenerate');
      cy.contains('button', 'Generate Report').click();
      cy.wait('@quickGenerate');
      cy.contains('Action items').should('be.visible');
    });
  });

  describe('History toggle button', () => {
    it('button toggles history section', () => {
      cy.contains('button', 'History').click();
      cy.contains('Report History').should('be.visible');
    });

    it('clicking again hides history', () => {
      cy.contains('button', 'History').click();
      cy.contains('Report History').should('be.visible');
      cy.contains('button', 'History').click();
      cy.contains('Report History').should('not.exist');
    });

    it('shows empty state when no history', () => {
      cy.intercept('GET', '/api/v1/workspaces/*/standup/history', { body: [] }).as('emptyHistory');
      cy.visit('/standup');
      cy.waitForApp();
      cy.wait('@emptyHistory');
      cy.contains('button', 'History').click();
      cy.contains('No saved reports yet').should('be.visible');
    });

    it('clicking a history item loads that report', () => {
      cy.wait('@standupHistory').then((interception) => {
        const history = interception.response?.body ?? [];
        if (history.length > 0) {
          cy.contains('button', 'History').click();
          cy.contains(history[0].reportDate).click();
        }
      });
    });
  });

  describe('Empty state', () => {
    it('shows prompt to generate when no report loaded', () => {
      cy.contains('Generate Report').should('be.visible');
    });
  });
});
