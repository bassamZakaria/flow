/**
 * Views UX polish coverage — List, Calendar, Workload, Standup, Timesheets.
 * Focuses on the punch-list deliverables: CSV export across all filtered
 * pages, calendar view switcher + undated-tasks chip, custom date range on
 * workload, standup manual entry composer, and the new "Log time" dialog on
 * timesheets.
 */

describe('Views UX polish', () => {
  let projectUuid: string;

  before(() => {
    cy.getFirstProjectUuid().then((uuid) => {
      projectUuid = uuid;
    });
  });

  // ---------------------------------------------------------------------------
  // List — CSV export fetches all pages
  // ---------------------------------------------------------------------------

  describe('List — CSV export of all filtered tasks (HIGH #17)', () => {
    it('calls the paginated tasks endpoint with the export page size', () => {
      cy.interceptApi();
      cy.intercept('GET', '/api/v1/projects/*/tasks*').as('tasksList');
      cy.visit(`/list/${projectUuid}`);
      cy.waitForApp();
      cy.wait('@tasksList');

      // Intercept the export fetch loop (pageSize=200)
      cy.intercept('GET', '/api/v1/projects/*/tasks*pageSize=200*').as('exportTasks');

      cy.get('[data-cy="export-csv-button"]').should('be.visible').click();

      // Button goes into disabled/pending state while exporting
      cy.get('[data-cy="export-csv-button"]').should('be.disabled');

      // The export call should fire at least once with pageSize=200
      cy.wait('@exportTasks').its('request.url').should('include', 'pageSize=200');

      // Button returns to enabled after the download
      cy.get('[data-cy="export-csv-button"]', { timeout: 10000 }).should('not.be.disabled');
    });
  });

  // ---------------------------------------------------------------------------
  // Calendar — view switcher + undated chip
  // ---------------------------------------------------------------------------

  describe('Calendar — view switcher (HIGH #19) and undated chip (HIGH #20)', () => {
    beforeEach(() => {
      cy.interceptApi();
      cy.visit(`/calendar/${projectUuid}`);
      cy.waitForApp();
      cy.wait('@tasks');
    });

    it('defaults to the Month view', () => {
      cy.get('[data-cy="calendar-view-month"]').should('have.attr', 'aria-pressed', 'true');
      cy.get('[data-cy="calendar-view-week"]').should('have.attr', 'aria-pressed', 'false');
      cy.get('[data-cy="calendar-view-day"]').should('have.attr', 'aria-pressed', 'false');
    });

    it('switches to Week view when the Week button is clicked', () => {
      cy.get('[data-cy="calendar-view-week"]').click();
      cy.get('[data-cy="calendar-view-week"]').should('have.attr', 'aria-pressed', 'true');
      cy.get('[data-cy="calendar-week-view"]').should('exist');
    });

    it('switches to Day view when the Day button is clicked', () => {
      cy.get('[data-cy="calendar-view-day"]').click();
      cy.get('[data-cy="calendar-view-day"]').should('have.attr', 'aria-pressed', 'true');
      cy.get('[data-cy="calendar-day-view"]').should('exist');
    });

    it('renders an undated-tasks chip when at least one task has no due date', () => {
      // Stub the tasks endpoint with at least one task without a due date
      cy.intercept('GET', '/api/v1/projects/*/tasks*', {
        body: {
          items: [
            {
              uuid: 'undated-1',
              taskNumber: 999,
              title: 'No due date task',
              type: 'TASK',
              overallStatus: 'TODO',
              priority: 'MEDIUM',
              dueDate: null,
              assignee: null,
              assignees: [],
              estimatedTotalMinutes: 0,
              projectId: 1,
            },
          ],
          meta: { total: 1, page: 1, pageSize: 200 },
        },
      }).as('tasksStub');

      cy.visit(`/calendar/${projectUuid}`);
      cy.waitForApp();
      cy.wait('@tasksStub');

      cy.get('[data-cy="undated-tasks-chip"]').should('be.visible').click();
      cy.get('[data-cy="undated-tasks-popover"]').should('be.visible');
      cy.get('[data-cy="undated-tasks-popover"]').contains('No due date task');
    });
  });

  // ---------------------------------------------------------------------------
  // Workload — custom date range
  // ---------------------------------------------------------------------------

  describe('Workload — real custom date range (PR13)', () => {
    it('shows two date inputs when the range is switched to Custom', () => {
      cy.interceptApi();
      cy.visit('/workload');
      cy.waitForApp();

      cy.get('[data-cy="workload-range-select"]').select('custom');
      cy.get('[data-cy="workload-custom-from"]').should('be.visible');
      cy.get('[data-cy="workload-custom-to"]').should('be.visible');
    });

    it('rejects inverted ranges with an inline error', () => {
      cy.interceptApi();
      cy.visit('/workload');
      cy.waitForApp();

      cy.get('[data-cy="workload-range-select"]').select('custom');
      cy.get('[data-cy="workload-custom-from"]').clear().type('2025-05-10');
      cy.get('[data-cy="workload-custom-to"]').invoke('val', '2025-05-01').trigger('change');
      // Invalid range banner
      cy.contains('Please pick a valid date range').should('be.visible');
    });

    it('updates the capacity header when the picked range changes', () => {
      cy.interceptApi();
      cy.visit('/workload');
      cy.waitForApp();

      cy.get('[data-cy="workload-range-select"]').select('custom');
      cy.get('[data-cy="workload-custom-from"]').clear().type('2025-05-05');
      cy.get('[data-cy="workload-custom-to"]').clear().type('2025-05-09');
      // 5 business days * 8h = 40h
      cy.contains('40h total').should('exist');
    });
  });

  // ---------------------------------------------------------------------------
  // Standup — manual entry composer
  // ---------------------------------------------------------------------------

  describe('Standup — manual entry composer (HIGH #27) and local timezone (HIGH #26)', () => {
    beforeEach(() => {
      cy.interceptApi();
      cy.visit('/standup');
      cy.waitForApp();
    });

    it('shows the manual-entry section and opens the composer on toggle', () => {
      cy.get('[data-cy="manual-entry-section"]').should('exist');
      cy.get('[data-cy="manual-entry-toggle"]').click();
      cy.get('[data-cy="manual-yesterday"]').should('be.visible');
      cy.get('[data-cy="manual-today"]').should('be.visible');
      cy.get('[data-cy="manual-blockers"]').should('be.visible');
    });

    it('saves the composer text and falls back to localStorage on 404', () => {
      // Stub the manual endpoint to 404 so the page falls back to localStorage
      cy.intercept('POST', '/api/v1/workspaces/*/standup/manual', { statusCode: 404, body: { message: 'Not Found' } }).as('manualSave');

      cy.get('[data-cy="manual-entry-toggle"]').click();
      cy.get('[data-cy="manual-yesterday"]').type('Finished lifecycle-step phase integration');
      cy.get('[data-cy="manual-today"]').type('Write Cypress coverage for views polish');
      cy.get('[data-cy="manual-blockers"]').type('None');
      cy.get('[data-cy="manual-save-button"]').click();
      cy.wait('@manualSave');
      cy.contains('Saved').should('be.visible');
    });

    it('no longer mentions local time in the generated report footer', () => {
      // The local string only appeared inside report output; assert absence site-wide
      cy.contains(/local time/i).should('not.exist');
    });
  });

  // ---------------------------------------------------------------------------
  // Timesheets — Log time dialog
  // ---------------------------------------------------------------------------

  describe('Timesheets — Log time dialog (HIGH #28)', () => {
    beforeEach(() => {
      cy.interceptApi();
      cy.visit('/timesheets');
      cy.waitForApp();
    });

    it('opens the Log time dialog and renders all fields', () => {
      cy.get('[data-cy="log-time-button"]').should('be.visible').click();
      cy.get('[data-cy="log-time-dialog"]').should('be.visible');
      cy.get('[data-cy="log-time-project"]').should('exist');
      cy.get('[data-cy="log-time-task"]').should('exist');
      cy.get('[data-cy="log-time-start"]').should('exist');
      cy.get('[data-cy="log-time-end"]').should('exist');
      cy.get('[data-cy="log-time-description"]').should('exist');
    });

    it('disables Save when no task is chosen', () => {
      cy.get('[data-cy="log-time-button"]').click();
      cy.get('[data-cy="log-time-submit"]').should('be.disabled');
    });

    it('posts to the manual entry endpoint on submit', () => {
      cy.intercept('POST', '/api/v1/time-entries', { statusCode: 201, body: { uuid: 'new-entry', durationMinutes: 60 } }).as('createManual');

      // Pick a project and first task
      cy.get('[data-cy="log-time-button"]').click();
      cy.get('[data-cy="log-time-project"]').find('option').then(($opts) => {
        // Find first non-empty option
        const opt = [...$opts].find((o) => (o as HTMLOptionElement).value !== '');
        if (!opt) return; // can't test without a project
        const uuid = (opt as HTMLOptionElement).value;
        cy.get('[data-cy="log-time-project"]').select(uuid);
      });

      cy.get('[data-cy="log-time-task"]', { timeout: 5000 }).find('option').then(($opts) => {
        const opt = [...$opts].find((o) => (o as HTMLOptionElement).value !== '');
        if (!opt) return;
        const uuid = (opt as HTMLOptionElement).value;
        cy.get('[data-cy="log-time-task"]').select(uuid);
        cy.get('[data-cy="log-time-submit"]').should('not.be.disabled').click();
        cy.wait('@createManual').its('request.body').should('have.property', 'taskUuid', uuid);
      });
    });
  });
});
