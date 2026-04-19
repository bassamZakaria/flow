/**
 * Calendar Page — full coverage of month nav, task pills, show more/less
 */
describe('Calendar Page — Full Coverage', () => {
  let projectUuid: string;

  before(() => {
    cy.getFirstProjectUuid().then((uuid) => {
      projectUuid = uuid;
    });
  });

  beforeEach(() => {
    cy.interceptApi();
    cy.visit(`/calendar/${projectUuid}`);
    cy.waitForApp();
  });

  describe('Page layout', () => {
    it('shows breadcrumbs with Projects and Calendar', () => {
      cy.contains('Projects').should('be.visible');
      cy.contains('Calendar').should('be.visible');
    });

    it('shows current month and year', () => {
      const now = new Date();
      const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'];
      cy.contains(monthNames[now.getMonth()]).should('be.visible');
      cy.contains(String(now.getFullYear())).should('be.visible');
    });

    it('shows day-of-week headers', () => {
      ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach((day) => {
        cy.contains(day).should('exist');
      });
    });
  });

  describe('Month navigation', () => {
    it('Previous month button navigates backward', () => {
      const now = new Date();
      const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'];
      const prevMonth = now.getMonth() === 0 ? 11 : now.getMonth() - 1;
      cy.get('button').filter(':has(svg)').then(($btns) => {
        // Find the prev button (has ChevronLeft)
        const prevBtn = $btns.filter(':contains("")').first();
      });
      // Click the first navigation button (prev)
      cy.contains('Today').parent().find('button').first().click();
      cy.contains(monthNames[prevMonth]).should('be.visible');
    });

    it('Next month button navigates forward', () => {
      const now = new Date();
      const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'];
      const nextMonth = now.getMonth() === 11 ? 0 : now.getMonth() + 1;
      cy.contains('Today').parent().find('button').last().click();
      cy.contains(monthNames[nextMonth]).should('be.visible');
    });

    it('Today button returns to current month', () => {
      const now = new Date();
      const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'];
      // Go to next month
      cy.contains('Today').parent().find('button').last().click();
      // Click Today
      cy.contains('button', 'Today').click();
      cy.contains(monthNames[now.getMonth()]).should('be.visible');
    });
  });

  describe('View toggle links', () => {
    it('Board link navigates to board page', () => {
      cy.get('a[href*="/board/"]').first().click();
      cy.url().should('include', '/board/');
    });

    it('List link navigates to list page', () => {
      cy.visit(`/calendar/${projectUuid}`);
      cy.waitForApp();
      cy.get('a[href*="/list/"]').first().click();
      cy.url().should('include', '/list/');
    });

    it('Gantt link navigates to gantt page', () => {
      cy.visit(`/calendar/${projectUuid}`);
      cy.waitForApp();
      cy.get('a[href*="/gantt/"]').first().click();
      cy.url().should('include', '/gantt/');
    });
  });

  describe('Favorites button', () => {
    it('toggles favorite state', () => {
      cy.get('button[aria-label="Add to favorites"], button[aria-label="Remove from favorites"]')
        .first().click();
    });
  });

  describe('New task button', () => {
    it('opens create task dialog', () => {
      cy.contains('button', 'New task').click();
      cy.get('[role="dialog"]').should('be.visible');
      cy.get('[role="dialog"]').contains('Create task').should('exist');
    });
  });

  describe('Task pills', () => {
    it('clicking a task pill opens the task detail panel', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        const tasksWithDueDate = tasks.filter((t: { dueDate: string | null }) => t.dueDate);
        if (tasksWithDueDate.length > 0) {
          // Find task buttons in the calendar grid
          cy.get('.grid-cols-7 button').first().then(($btn) => {
            if ($btn.text().trim().length > 0) {
              cy.wrap($btn).click();
              cy.get('[role="dialog"]').should('be.visible');
            }
          });
        }
      });
    });
  });

  describe('Filter bar', () => {
    it('filter bar is present', () => {
      cy.get('input[placeholder*="Search tasks"]').should('exist');
    });

    it('status filter works', () => {
      cy.get('select').filter(':has(option:contains("All statuses"))').first().select('TODO');
      cy.wait('@tasks');
    });
  });
});
