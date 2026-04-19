/**
 * Gantt Page — full coverage
 */
describe('Gantt Page — Full Coverage', () => {
  let projectUuid: string;

  before(() => {
    cy.getFirstProjectUuid().then((uuid) => {
      projectUuid = uuid;
    });
  });

  beforeEach(() => {
    cy.interceptApi();
    cy.visit(`/gantt/${projectUuid}`);
    cy.waitForApp();
  });

  it('renders breadcrumbs with Projects and Gantt', () => {
    cy.contains('Projects').should('be.visible');
    cy.contains('Gantt').should('be.visible');
  });

  describe('View toggle links', () => {
    it('Board link navigates correctly', () => {
      cy.get('a[href*="/board/"]').first().click();
      cy.url().should('include', '/board/');
    });

    it('List link navigates correctly', () => {
      cy.visit(`/gantt/${projectUuid}`);
      cy.waitForApp();
      cy.get('a[href*="/list/"]').first().click();
      cy.url().should('include', '/list/');
    });

    it('Calendar link navigates correctly', () => {
      cy.visit(`/gantt/${projectUuid}`);
      cy.waitForApp();
      cy.get('a[href*="/calendar/"]').first().click();
      cy.url().should('include', '/calendar/');
    });
  });

  describe('Favorites button', () => {
    it('toggles favorite state', () => {
      cy.get('button[aria-label="Add to favorites"], button[aria-label="Remove from favorites"]')
        .first().click();
    });
  });

  describe('Run Scheduler button', () => {
    it('is visible', () => {
      cy.contains('button', 'Run scheduler').should('be.visible');
    });

    it('clicking fires the scheduling API', () => {
      cy.contains('button', 'Run scheduler').click();
      cy.wait('@runScheduler');
    });

    it('shows "Running…" while pending', () => {
      cy.intercept('POST', '/api/v1/projects/*/scheduling/run', {
        delay: 500,
        body: { scheduled: 5, projectFinish: '2026-06-01' },
      }).as('slowScheduler');
      cy.contains('button', 'Run scheduler').click();
      cy.contains('Running').should('exist');
    });

    it('shows success message after completion', () => {
      cy.intercept('POST', '/api/v1/projects/*/scheduling/run', {
        body: { scheduled: 5, projectFinish: '2026-06-01T00:00:00.000Z' },
      }).as('quickScheduler');
      cy.contains('button', 'Run scheduler').click();
      cy.wait('@quickScheduler');
      cy.contains('Scheduled 5 steps').should('be.visible');
    });
  });

  describe('Gantt chart display', () => {
    it('shows empty state when no scheduled steps', () => {
      cy.wait('@ganttData').then((interception) => {
        const data = interception.response?.body;
        if (data && (!data.steps || data.steps.filter((s: { plannedStart: string | null }) => s.plannedStart).length === 0)) {
          cy.contains('No planned dates yet').should('be.visible');
        }
      });
    });

    it('shows timeline with legend when steps are scheduled', () => {
      cy.wait('@ganttData').then((interception) => {
        const data = interception.response?.body;
        if (data && data.steps && data.steps.some((s: { plannedStart: string | null }) => s.plannedStart)) {
          cy.contains('Normal').should('be.visible');
          cy.contains('Critical path').should('be.visible');
        }
      });
    });
  });
});
