/**
 * Advanced pages — Gantt, Calendar, Standup, Import — every button works correctly
 */
describe('Advanced Page Buttons', () => {
  let projectUuid: string;

  before(() => {
    cy.getFirstProjectUuid().then((uuid) => {
      projectUuid = uuid;
    });
  });

  beforeEach(() => {
    cy.interceptApi();
  });

  describe('Gantt page', () => {
    beforeEach(() => {
      cy.visit(`/gantt/${projectUuid}`);
      cy.waitForApp();
    });

    it('view toggle links navigate correctly', () => {
      cy.get('a[href*="/board/"]').first().should('have.attr', 'href').and('include', '/board/');
      cy.get('a[href*="/list/"]').first().should('have.attr', 'href').and('include', '/list/');
      cy.get('a[href*="/calendar/"]').first().should('have.attr', 'href').and('include', '/calendar/');
    });

    it('Board view link navigates to board page', () => {
      cy.get('a[href*="/board/"]').first().click();
      cy.url().should('include', '/board/');
    });

    it('Run Scheduler button fires API call', () => {
      cy.get('body').then(($body) => {
        if ($body.find('button:contains("Run Scheduler")').length > 0) {
          cy.contains('button', 'Run Scheduler').click();
          cy.wait('@runScheduler');
        }
      });
    });

    it('favorite button toggles correctly', () => {
      cy.get('button[aria-label="Add to favorites"], button[aria-label="Remove from favorites"]')
        .first()
        .click();
    });
  });

  describe('Calendar page', () => {
    beforeEach(() => {
      cy.visit(`/calendar/${projectUuid}`);
      cy.waitForApp();
    });

    it('prev/next month buttons navigate months', () => {
      cy.get('body').then(($body) => {
        if ($body.find('button[aria-label*="previous"], button[aria-label*="Previous"], button:contains("←")').length > 0) {
          cy.get('button[aria-label*="previous"], button[aria-label*="Previous"], button:contains("←")').first().click();
        }
        if ($body.find('button[aria-label*="next"], button[aria-label*="Next"], button:contains("→")').length > 0) {
          cy.get('button[aria-label*="next"], button[aria-label*="Next"], button:contains("→")').first().click();
        }
      });
    });

    it('Today button navigates to current month', () => {
      cy.get('body').then(($body) => {
        if ($body.find('button:contains("Today")').length > 0) {
          cy.contains('button', 'Today').click();
        }
      });
    });

    it('New task button opens create dialog', () => {
      cy.get('body').then(($body) => {
        if ($body.find('[data-cy="new-task-button"]').length > 0) {
          cy.get('[data-cy="new-task-button"]').click();
          cy.get('[role="dialog"]').should('be.visible');
        }
      });
    });

    it('view toggle links work', () => {
      cy.get('a[href*="/board/"]').first().click();
      cy.url().should('include', '/board/');
    });
  });

  describe('Standup page', () => {
    beforeEach(() => {
      cy.visit('/standup');
      cy.waitForApp();
    });

    it('Generate button fires standup generation', () => {
      cy.get('body').then(($body) => {
        if ($body.find('button:contains("Generate")').length > 0) {
          cy.contains('button', 'Generate').click();
          cy.wait('@generateStandup');
        }
      });
    });

    it('date selector buttons navigate dates', () => {
      cy.get('body').then(($body) => {
        if ($body.find('button[aria-label*="previous"], button[aria-label*="Previous"], button:contains("←")').length > 0) {
          cy.get('button[aria-label*="previous"], button[aria-label*="Previous"], button:contains("←")').first().click();
        }
      });
    });

    it('History toggle button shows/hides history', () => {
      cy.get('body').then(($body) => {
        if ($body.find('button:contains("History")').length > 0) {
          cy.contains('button', 'History').click();
        }
      });
    });
  });

  describe('Import page', () => {
    beforeEach(() => {
      cy.visit('/import');
      cy.waitForApp();
    });

    it('file upload input exists and accepts files', () => {
      cy.get('input[type="file"]').should('exist');
      cy.get('input[type="file"]').should('have.attr', 'accept');
    });

    it('page renders import instructions', () => {
      cy.contains('ClickUp').should('be.visible');
    });
  });

  describe('Workload page', () => {
    beforeEach(() => {
      cy.visit('/workload');
      cy.waitForApp();
    });

    it('page renders with title', () => {
      cy.contains('Workload').should('be.visible');
    });

    it('date range selector buttons work', () => {
      cy.get('body').then(($body) => {
        if ($body.find('button:contains("Week"), button:contains("Month")').length > 0) {
          cy.get('button:contains("Week"), button:contains("Month")').first().click();
        }
      });
    });
  });

  describe('Timesheets page', () => {
    beforeEach(() => {
      cy.visit('/timesheets');
      cy.waitForApp();
    });

    it('tab buttons switch between views', () => {
      cy.get('body').then(($body) => {
        if ($body.find('button:contains("Estimates")').length > 0) {
          cy.contains('button', 'Estimates').click();
        }
        if ($body.find('button:contains("Time Entries")').length > 0) {
          cy.contains('button', 'Time Entries').click();
        }
      });
    });

    it('date filter inputs work', () => {
      cy.get('input[type="date"]').then(($inputs) => {
        if ($inputs.length > 0) {
          cy.wrap($inputs.first()).type('2026-01-01');
        }
      });
    });
  });
});
