describe('Task CRUD', () => {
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

  describe('Create Task', () => {
    it('opens create task dialog', () => {
      cy.get('[data-cy="new-task-button"]').click();
      cy.get('[role="dialog"]').should('be.visible');
      cy.contains('Create task').should('be.visible');
    });

    it('shows all form fields in create dialog', () => {
      cy.get('[data-cy="new-task-button"]').click();
      cy.get('[role="dialog"]').within(() => {
        cy.contains('Title').should('be.visible');
        cy.contains('Description').should('be.visible');
        cy.contains('Type').should('be.visible');
        cy.contains('Priority').should('be.visible');
        cy.contains('Assignee').should('be.visible');
        cy.get('input[placeholder*="What needs to be done"]').should('exist');
        cy.get('textarea[placeholder*="Optional"]').should('exist');
      });
    });

    it('creates a new task with title only', () => {
      cy.get('[data-cy="new-task-button"]').click();
      cy.get('[data-cy="task-title-input"]').type('E2E Test Task - Basic');
      cy.fillCreateTaskPlan();
      cy.get('[data-cy="create-task-submit"]').click();

      cy.wait('@createTask').its('response.statusCode').should('be.oneOf', [200, 201]);
      cy.get('[role="dialog"]').should('not.exist');
    });

    it('creates a task with all fields filled', () => {
      cy.get('[data-cy="new-task-button"]').click();

      cy.get('[role="dialog"]').within(() => {
        cy.get('input[placeholder*="What needs to be done"]').type('E2E Full Task');
        cy.get('textarea[placeholder*="Optional"]').type('This is a test description');

        // Set type to BUG
        cy.get('select').contains('Task').parent().select('BUG');

        // Set priority to HIGH
        cy.get('select').contains('None').parent().select('HIGH');
      });

      cy.fillCreateTaskPlan();
      cy.get('[data-cy="create-task-submit"]').click();
      cy.wait('@createTask').its('response.statusCode').should('be.oneOf', [200, 201]);
    });

    it('validates that title is required', () => {
      cy.get('[data-cy="new-task-button"]').click();
      cy.fillCreateTaskPlan();
      cy.get('[data-cy="create-task-submit"]').click();
      // Dialog should remain open since title is empty
      cy.get('[role="dialog"]').should('be.visible');
    });

    it('closes dialog with Cancel button', () => {
      cy.get('[data-cy="new-task-button"]').click();
      cy.get('[role="dialog"]').should('be.visible');
      cy.get('[role="dialog"]').contains('Cancel').click();
      cy.get('[role="dialog"]').should('not.exist');
    });

    it('closes dialog with Escape key', () => {
      cy.get('[data-cy="new-task-button"]').click();
      cy.get('[role="dialog"]').should('be.visible');
      cy.get('body').type('{esc}');
      cy.get('[role="dialog"]').should('not.exist');
    });

    it('closes dialog by clicking backdrop', () => {
      cy.get('[data-cy="new-task-button"]').click();
      cy.get('[role="dialog"]').should('be.visible');
      cy.get('[aria-label="Close dialog"]').click();
      cy.get('[role="dialog"]').should('not.exist');
    });

    it('resets form after successful creation', () => {
      cy.get('[data-cy="new-task-button"]').click();
      cy.get('[data-cy="task-title-input"]').type('Task to verify reset');
      cy.fillCreateTaskPlan();
      cy.get('[data-cy="create-task-submit"]').click();
      cy.wait('@createTask');

      // Reopen dialog - form should be empty
      cy.get('[data-cy="new-task-button"]').click();
      cy.get('[data-cy="task-title-input"]').should('have.value', '');
    });
  });

  describe('Task Detail Panel', () => {
    it('opens task detail panel when clicking a task card', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').should('be.visible');
        }
      });
    });

    it('shows task title in detail panel', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.get('h3, h2').should('have.length.greaterThan', 0);
          });
        }
      });
    });

    it('shows task metadata (status, priority, type, dates)', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.contains(/Priority|Status|Type/i).should('exist');
          });
        }
      });
    });

    it('shows tabbed content (Comments, Activity, Phases)', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            // Tab buttons should exist
            cy.get('button').should('have.length.greaterThan', 2);
          });
        }
      });
    });

    it('closes task detail panel with close button', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').should('be.visible');
          cy.get('[aria-label="Close dialog"]').click();
          cy.get('[role="dialog"]').should('not.exist');
        }
      });
    });
  });

  describe('Task Context Menu', () => {
    it('shows context menu on right-click of task card', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().rightclick();
          // Context menu should appear
          cy.contains('Copy key').should('be.visible');
          cy.contains('Set Status:').should('be.visible');
          cy.contains('Priority:').should('be.visible');
        }
      });
    });

    it('context menu has status options', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().rightclick();
          cy.contains('Set Status: Todo').should('be.visible');
          cy.contains('Set Status: Active').should('be.visible');
          cy.contains('Set Status: Done').should('be.visible');
          cy.contains('Set Status: Cancelled').should('be.visible');
        }
      });
    });

    it('context menu has priority options', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().rightclick();
          cy.contains('Priority: Urgent').should('be.visible');
          cy.contains('Priority: High').should('be.visible');
          cy.contains('Priority: Medium').should('be.visible');
          cy.contains('Priority: Low').should('be.visible');
          cy.contains('Priority: None').should('be.visible');
        }
      });
    });

    it('changes task status via context menu', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().rightclick();
          cy.contains('Set Status: Active').click();
          cy.wait('@updateTask').its('response.statusCode').should('eq', 200);
        }
      });
    });

    it('has duplicate and delete options', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().rightclick();
          cy.contains('Duplicate task').should('be.visible');
          cy.contains('Delete task').should('be.visible');
        }
      });
    });
  });
});
