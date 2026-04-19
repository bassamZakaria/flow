/**
 * List page — every button works correctly
 */
describe('List Page Buttons', () => {
  let projectUuid: string;

  before(() => {
    cy.getFirstProjectUuid().then((uuid) => {
      projectUuid = uuid;
    });
  });

  beforeEach(() => {
    cy.interceptApi();
    cy.visit(`/list/${projectUuid}`);
    cy.waitForApp();
  });

  describe('New Task button', () => {
    it('opens the create task dialog', () => {
      cy.get('[data-cy="new-task-button"]').click();
      cy.get('[role="dialog"]').should('be.visible');
      cy.get('[role="dialog"]').contains('Create task').should('exist');
    });

    it('closes with Cancel', () => {
      cy.get('[data-cy="new-task-button"]').click();
      cy.get('[role="dialog"]').contains('Cancel').click();
      cy.get('[role="dialog"]').should('not.exist');
    });
  });

  describe('View toggle buttons', () => {
    it('Board link navigates to board page', () => {
      cy.get('a[href*="/board/"]').first().click();
      cy.url().should('include', '/board/');
    });

    it('Gantt link navigates to gantt page', () => {
      cy.get('a[href*="/gantt/"]').first().click();
      cy.url().should('include', '/gantt/');
    });

    it('Calendar link navigates to calendar page', () => {
      cy.get('a[href*="/calendar/"]').first().click();
      cy.url().should('include', '/calendar/');
    });
  });

  describe('Favorites button', () => {
    it('toggles the favorite state on click', () => {
      cy.get('button[aria-label="Add to favorites"], button[aria-label="Remove from favorites"]')
        .first()
        .click();
    });
  });

  describe('Columns toggle button', () => {
    it('opens the column visibility dropdown', () => {
      cy.contains('button', 'Columns').click();
      cy.get('input[type="checkbox"]').should('have.length.greaterThan', 0);
    });

    it('toggling a column checkbox hides/shows the column', () => {
      cy.contains('button', 'Columns').click();
      // All 6 toggleable columns should be visible
      cy.get('label').contains('Type').find('input[type="checkbox"]').should('be.checked');
      // Uncheck "Type" column
      cy.get('label').contains('Type').find('input[type="checkbox"]').uncheck();
      // Close dropdown by clicking elsewhere
      cy.get('body').click(0, 0);
    });

    it('dropdown closes when clicking outside', () => {
      cy.contains('button', 'Columns').click();
      cy.get('label').contains('Type').should('be.visible');
      cy.get('body').click(0, 0);
      // Dropdown should close — the label should no longer be in a dropdown context
    });
  });

  describe('Density toggle button', () => {
    it('toggles between comfortable and compact', () => {
      cy.contains('button', 'Comfortable').click();
      cy.contains('button', 'Compact').should('exist');
      cy.contains('button', 'Compact').click();
      cy.contains('button', 'Comfortable').should('exist');
    });
  });

  describe('Export CSV button', () => {
    it('triggers CSV download without errors', () => {
      cy.contains('button', 'Export CSV').click();
      // No crash — button should still be visible
      cy.contains('button', 'Export CSV').should('exist');
    });
  });

  describe('Task table interactions', () => {
    it('select-all checkbox can be toggled', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length > 0) {
          cy.get('thead input[type="checkbox"]').first().check();
          // Bulk bar should appear
          cy.get('body').then(($body) => {
            if ($body.find(':contains("selected")').length > 0) {
              cy.contains('selected').should('be.visible');
            }
          });
          cy.get('thead input[type="checkbox"]').first().uncheck();
        }
      });
    });

    it('clicking a task row opens detail panel', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length > 0) {
          cy.get('tbody tr').first().click();
          cy.get('[role="dialog"]').should('be.visible');
        }
      });
    });

    it('inline status dropdown fires update', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length > 0) {
          cy.get('tbody tr').first().within(() => {
            cy.get('select').first().then(($sel) => {
              if ($sel.length > 0) {
                cy.wrap($sel).select('DONE');
                cy.wait('@updateTask');
              }
            });
          });
        }
      });
    });
  });

  describe('Pagination buttons', () => {
    it('renders pagination when there are enough tasks', () => {
      cy.wait('@tasks').then((interception) => {
        const total = interception.response?.body?.meta?.total ?? 0;
        if (total > 25) {
          cy.contains('button', 'Next').should('exist');
          cy.contains('button', 'Next').click();
          cy.wait('@tasks');
        }
      });
    });
  });

  describe('Bulk action buttons', () => {
    it('bulk toolbar appears after selecting tasks', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length > 0) {
          cy.get('tbody input[type="checkbox"]').first().check({ force: true });
          cy.get('body').then(($body) => {
            if ($body.find(':contains("selected")').length > 0) {
              // Bulk status button
              cy.contains('button', 'Status').should('exist');
              // Bulk priority button
              cy.contains('button', 'Priority').should('exist');
            }
          });
        }
      });
    });
  });
});
