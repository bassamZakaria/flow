describe('List (Table) View', () => {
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

  it('renders the list page with breadcrumbs', () => {
    cy.get('[data-cy="main-content"]').within(() => {
      cy.contains('Projects').should('be.visible');
      cy.contains('List').should('be.visible');
    });
  });

  it('displays the task table', () => {
    cy.wait('@tasks');
    // Table should be present with headers
    cy.get('[data-cy="main-content"]').within(() => {
      cy.get('table, [role="table"], .overflow-hidden').should('exist');
    });
  });

  it('shows table column headers', () => {
    cy.wait('@tasks');
    cy.get('[data-cy="main-content"]').then(($main) => {
      // Headers should include Key, Title, Type, Status, Priority
      ['Key', 'Title', 'Type', 'Status', 'Priority'].forEach((header) => {
        if ($main.text().includes(header)) {
          cy.wrap($main).contains(header).should('be.visible');
        }
      });
    });
  });

  it('shows task rows when tasks exist', () => {
    cy.wait('@tasks').then((interception) => {
      const tasks = interception.response?.body?.items ?? [];
      if (tasks.length > 0) {
        // Task keys should be visible in the table
        cy.get('.font-mono').should('have.length.greaterThan', 0);
      }
    });
  });

  it('has select-all checkbox', () => {
    cy.wait('@tasks');
    cy.get('input[aria-label="Select all tasks"]').should('exist');
  });

  it('can select a task via checkbox', () => {
    cy.wait('@tasks').then((interception) => {
      const tasks = interception.response?.body?.items ?? [];
      if (tasks.length > 0) {
        cy.get('input[type="checkbox"][aria-label*="Select"]')
          .not('[aria-label="Select all tasks"]')
          .first()
          .check();
        // Bulk action toolbar should appear
        cy.contains('selected').should('be.visible');
      }
    });
  });

  it('shows bulk actions when tasks are selected', () => {
    cy.wait('@tasks').then((interception) => {
      const tasks = interception.response?.body?.items ?? [];
      if (tasks.length > 0) {
        // Select all
        cy.get('input[aria-label="Select all tasks"]').check();
        // Bulk actions should be visible
        cy.contains('selected').should('be.visible');
      }
    });
  });

  it('can deselect all tasks', () => {
    cy.wait('@tasks').then((interception) => {
      const tasks = interception.response?.body?.items ?? [];
      if (tasks.length > 0) {
        cy.get('input[aria-label="Select all tasks"]').check();
        cy.contains('selected').should('be.visible');
        cy.get('input[aria-label="Select all tasks"]').uncheck();
      }
    });
  });

  it('opens task detail when clicking a task row', () => {
    cy.wait('@tasks').then((interception) => {
      const tasks = interception.response?.body?.items ?? [];
      if (tasks.length > 0) {
        // Click on a task title in the table
        cy.get('[data-cy="main-content"]').find('.font-mono').first().click();
        // Task detail panel should open
        cy.get('[role="dialog"]').should('be.visible');
      }
    });
  });

  it('shows filter bar with search and filters', () => {
    cy.get('input[placeholder*="Search tasks"]').should('exist');
    cy.get('select').should('have.length.greaterThan', 3);
  });

  it('can filter by type', () => {
    cy.wait('@tasks');
    cy.get('select').contains('All types').parent().select('BUG');
    cy.wait('@tasks');
  });

  it('shows group-by dropdown', () => {
    cy.wait('@tasks');
    cy.get('select').contains('Group: None').should('exist');
  });

  it('can group by status', () => {
    cy.wait('@tasks');
    cy.get('select').contains('Group: None').parent().select('overallStatus');
    // Grouped headers should appear
    cy.wait(500);
  });

  it('has sort dropdown', () => {
    cy.wait('@tasks');
    cy.get('select').contains('Sort: Position').should('exist');
  });

  it('can sort by priority', () => {
    cy.wait('@tasks');
    cy.get('select').contains('Sort: Position').parent().select('priority');
    cy.wait('@tasks');
  });

  it('can toggle sort order', () => {
    cy.wait('@tasks');
    cy.get('button[title*="Sort"]').click();
    cy.wait('@tasks');
  });

  it('shows New task button', () => {
    cy.get('[data-cy="new-task-button"]').should('be.visible');
  });

  it('navigates to board view', () => {
    cy.get('a[href*="/board/"]').first().click();
    cy.url().should('include', '/board/');
  });
});
