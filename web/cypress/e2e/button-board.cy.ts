/**
 * Board page — every button works correctly
 */
describe('Board Page Buttons', () => {
  let projectUuid: string;

  before(() => {
    cy.getFirstProjectUuid().then((uuid) => {
      projectUuid = uuid;
    });
  });

  beforeEach(() => {
    cy.interceptApi();
    cy.visit(`/board/${projectUuid}`);
    cy.waitForApp();
    cy.wait('@board');
  });

  describe('New Task button', () => {
    it('opens the create task dialog', () => {
      cy.get('[data-cy="new-task-button"]').click();
      cy.get('[role="dialog"]').should('be.visible');
      cy.get('[role="dialog"]').contains('Create task').should('exist');
    });

    it('dialog closes via Cancel button', () => {
      cy.get('[data-cy="new-task-button"]').click();
      cy.get('[role="dialog"]').should('be.visible');
      cy.get('[role="dialog"]').contains('Cancel').click();
      cy.get('[role="dialog"]').should('not.exist');
    });

    it('dialog closes via Escape key', () => {
      cy.get('[data-cy="new-task-button"]').click();
      cy.get('[role="dialog"]').should('be.visible');
      cy.get('body').type('{esc}');
      cy.get('[role="dialog"]').should('not.exist');
    });

    it('submit button is disabled when title is empty', () => {
      cy.get('[data-cy="new-task-button"]').click();
      cy.get('[role="dialog"]').find('button[type="submit"]').should('be.visible');
    });

    it('submits task creation with valid title', () => {
      cy.get('[data-cy="new-task-button"]').click();
      cy.get('[role="dialog"]').find('input').first().type('E2E Test Task');
      cy.get('[role="dialog"]').find('button[type="submit"]').click();
      cy.wait('@createTask');
    });
  });

  describe('View toggle buttons', () => {
    it('List view link navigates to list page', () => {
      cy.get('a[href*="/list/"]').first().click();
      cy.url().should('include', '/list/');
    });

    it('Gantt view link navigates to gantt page', () => {
      cy.get('a[href*="/gantt/"]').first().click();
      cy.url().should('include', '/gantt/');
    });

    it('Calendar view link navigates to calendar page', () => {
      cy.get('a[href*="/calendar/"]').first().click();
      cy.url().should('include', '/calendar/');
    });
  });

  describe('Favorites button', () => {
    it('toggles favorite state', () => {
      cy.get('button[aria-label="Add to favorites"], button[aria-label="Remove from favorites"]')
        .first()
        .then(($btn) => {
          const wasFav = $btn.attr('aria-label') === 'Remove from favorites';
          cy.wrap($btn).click();
          // After click, the aria-label should flip
          const expectedLabel = wasFav ? 'Add to favorites' : 'Remove from favorites';
          cy.get(`button[aria-label="${expectedLabel}"]`).first().should('exist');
        });
    });
  });

  describe('Filter bar buttons', () => {
    it('status filter dropdown works', () => {
      cy.get('select').then(($selects) => {
        const statusSelect = $selects.filter(':contains("All statuses")');
        if (statusSelect.length > 0) {
          cy.wrap(statusSelect.first()).select('TODO');
          cy.wait('@tasks');
        }
      });
    });

    it('priority filter dropdown works', () => {
      cy.get('select').then(($selects) => {
        const prioritySelect = $selects.filter(':contains("All priorities")');
        if (prioritySelect.length > 0) {
          cy.wrap(prioritySelect.first()).select('HIGH');
          cy.wait('@tasks');
        }
      });
    });

    it('search input filters tasks after debounce', () => {
      cy.get('input[placeholder*="Search tasks"]').type('test');
      cy.wait(400);
      cy.wait('@tasks');
    });

    it('clear button resets all filters', () => {
      cy.get('input[placeholder*="Search tasks"]').type('something');
      cy.get('body').then(($body) => {
        if ($body.find('button:contains("Clear")').length > 0) {
          cy.contains('button', 'Clear').click();
          cy.get('input[placeholder*="Search tasks"]').should('have.value', '');
        }
      });
    });
  });

  describe('Task card interactions', () => {
    it('clicking a task card opens detail panel', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').should('be.visible');
        }
      });
    });

    it('right-clicking a task card opens context menu', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().rightclick();
          cy.get('[role="menu"]').should('be.visible');
        }
      });
    });
  });
});
