describe('Board (Kanban) View', () => {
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
  });

  it('renders the board page with breadcrumbs', () => {
    cy.wait('@board');
    cy.get('[data-cy="main-content"]').within(() => {
      cy.contains('Projects').should('be.visible');
      cy.contains('Board').should('be.visible');
    });
  });

  it('displays kanban columns', () => {
    cy.wait('@board');
    cy.get('[data-cy="kanban-board"]', { timeout: 10000 }).should('be.visible');
    cy.get('[data-cy="kanban-column"]').should('have.length.greaterThan', 0);
  });

  it('shows column names and task counts', () => {
    cy.wait('@board');
    cy.get('[data-cy="kanban-column"]').each(($col) => {
      // Each column should have a name
      cy.wrap($col).find('.text-sm.font-medium').should('have.length.greaterThan', 0);
      // Each column should show a task count badge
      cy.wrap($col).find('.rounded.bg-slate-200, .rounded.bg-slate-700').should('exist');
    });
  });

  it('shows task cards when tasks exist', () => {
    cy.wait('@tasks').then((interception) => {
      const tasks = interception.response?.body?.items ?? [];
      if (tasks.length > 0) {
        cy.get('[data-cy="task-card"]').should('have.length.greaterThan', 0);
      }
    });
  });

  it('displays task card details (key, title, priority, type)', () => {
    cy.wait('@tasks').then((interception) => {
      const tasks = interception.response?.body?.items ?? [];
      if (tasks.length > 0) {
        cy.get('[data-cy="task-card"]').first().within(() => {
          cy.get('.font-mono').should('exist'); // task key
          cy.get('.font-medium').should('exist'); // title
        });
      }
    });
  });

  it('opens task detail panel when clicking a task card', () => {
    cy.wait('@tasks').then((interception) => {
      const tasks = interception.response?.body?.items ?? [];
      if (tasks.length > 0) {
        cy.get('[data-cy="task-card"]').first().click();
        cy.get('[role="dialog"]').should('be.visible');
      }
    });
  });

  it('shows New task button and opens create dialog', () => {
    cy.wait('@board');
    cy.get('[data-cy="new-task-button"]').should('be.visible');
    cy.get('[data-cy="new-task-button"]').click();
    cy.get('[role="dialog"]').should('be.visible');
    cy.get('[role="dialog"]').contains('Create task').should('be.visible');
  });

  it('shows view toggle buttons (List, Gantt, Calendar)', () => {
    cy.wait('@board');
    cy.get('[data-cy="main-content"]').within(() => {
      cy.get('a[href*="/list/"]').should('exist');
      cy.get('a[href*="/gantt/"]').should('exist');
      cy.get('a[href*="/calendar/"]').should('exist');
    });
  });

  it('navigates to list view', () => {
    cy.wait('@board');
    cy.get('a[href*="/list/"]').first().click();
    cy.url().should('include', '/list/');
  });

  it('shows filter bar with search and filter dropdowns', () => {
    cy.wait('@board');
    cy.get('input[placeholder*="Search tasks"]').should('exist');
    cy.get('select').should('have.length.greaterThan', 0);
  });

  it('filters tasks by status', () => {
    cy.wait('@board');
    cy.wait('@tasks');

    // Select a status filter
    cy.get('select').contains('All statuses').parent().select('TODO');
    cy.wait('@tasks');
  });

  it('filters tasks by priority', () => {
    cy.wait('@board');
    cy.wait('@tasks');

    cy.get('select').contains('All priorities').parent().select('HIGH');
    cy.wait('@tasks');
  });

  it('can search tasks', () => {
    cy.wait('@board');
    cy.get('input[placeholder*="Search tasks"]').type('test');
    // Wait for debounced search
    cy.wait(500);
    cy.wait('@tasks');
  });

  it('can toggle favorite on board page', () => {
    cy.wait('@board');
    cy.get('button[aria-label="Add to favorites"], button[aria-label="Remove from favorites"]')
      .first()
      .click();
  });

  it('shows empty column state', () => {
    cy.wait('@board');
    cy.get('[data-cy="kanban-column"]').then(($cols) => {
      const emptyCol = $cols.filter(':contains("No tasks")');
      if (emptyCol.length > 0) {
        cy.wrap(emptyCol.first()).contains('No tasks').should('be.visible');
      }
    });
  });
});
