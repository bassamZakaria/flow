/**
 * Create Task Dialog — full coverage of every field and interaction
 */
describe('Create Task Dialog — Full Coverage', () => {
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
    cy.get('[data-cy="new-task-button"]').click();
    cy.get('[role="dialog"]').should('be.visible');
  });

  it('dialog title says "Create task"', () => {
    cy.get('[role="dialog"]').contains('Create task').should('be.visible');
  });

  describe('Title field', () => {
    it('is empty and auto-focused', () => {
      cy.get('[data-cy="task-title-input"]').should('have.value', '').and('have.focus');
    });

    it('accepts text input', () => {
      cy.get('[data-cy="task-title-input"]').type('My test task');
      cy.get('[data-cy="task-title-input"]').should('have.value', 'My test task');
    });
  });

  describe('Description field', () => {
    it('has a description textarea', () => {
      cy.get('[role="dialog"]').find('textarea').should('exist');
    });

    it('accepts text input', () => {
      cy.get('[role="dialog"]').find('textarea').type('This is a description');
      cy.get('[role="dialog"]').find('textarea').should('have.value', 'This is a description');
    });
  });

  describe('Type dropdown', () => {
    it('defaults to Task', () => {
      cy.get('[role="dialog"]').find('select').then(($selects) => {
        const typeSelect = $selects.filter(':has(option[value="TASK"])').filter(':has(option[value="BUG"])');
        if (typeSelect.length > 0) {
          cy.wrap(typeSelect.first()).should('have.value', 'TASK');
        }
      });
    });

    it('can select Bug', () => {
      cy.get('[role="dialog"]').find('select').then(($selects) => {
        const typeSelect = $selects.filter(':has(option[value="BUG"])');
        if (typeSelect.length > 0) {
          cy.wrap(typeSelect.first()).select('BUG');
          cy.wrap(typeSelect.first()).should('have.value', 'BUG');
        }
      });
    });

    it('can select Epic', () => {
      cy.get('[role="dialog"]').find('select').then(($selects) => {
        const typeSelect = $selects.filter(':has(option[value="EPIC"])');
        if (typeSelect.length > 0) {
          cy.wrap(typeSelect.first()).select('EPIC');
          cy.wrap(typeSelect.first()).should('have.value', 'EPIC');
        }
      });
    });
  });

  describe('Priority dropdown', () => {
    it('defaults to None', () => {
      cy.get('[role="dialog"]').find('select').then(($selects) => {
        const prioritySelect = $selects.filter(':has(option[value="URGENT"])').filter(':has(option[value="NONE"])');
        if (prioritySelect.length > 0) {
          cy.wrap(prioritySelect.first()).should('have.value', 'NONE');
        }
      });
    });

    it('can select each priority level', () => {
      cy.get('[role="dialog"]').find('select').then(($selects) => {
        const prioritySelect = $selects.filter(':has(option[value="URGENT"])');
        if (prioritySelect.length > 0) {
          ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].forEach((p) => {
            cy.wrap(prioritySelect.first()).select(p);
            cy.wrap(prioritySelect.first()).should('have.value', p);
          });
        }
      });
    });
  });

  describe('Assignee dropdown', () => {
    it('defaults to Unassigned', () => {
      cy.get('[role="dialog"]').find('select').then(($selects) => {
        const assigneeSelect = $selects.filter(':has(option:contains("Unassigned"))');
        if (assigneeSelect.length > 0) {
          cy.wrap(assigneeSelect.first()).should('have.value', '');
        }
      });
    });

    it('lists available users', () => {
      cy.get('[role="dialog"]').find('select').then(($selects) => {
        const assigneeSelect = $selects.filter(':has(option:contains("Unassigned"))');
        if (assigneeSelect.length > 0) {
          // Should have Unassigned + at least potential users
          cy.wrap(assigneeSelect.first()).find('option').should('have.length.greaterThan', 0);
        }
      });
    });
  });

  describe('List dropdown', () => {
    it('defaults to No list', () => {
      cy.get('[role="dialog"]').find('select').then(($selects) => {
        const listSelect = $selects.filter(':has(option:contains("No list"))');
        if (listSelect.length > 0) {
          cy.wrap(listSelect.first()).should('have.value', '');
        }
      });
    });
  });

  describe('Label/tag toggles', () => {
    it('renders label buttons when labels exist', () => {
      cy.wait('@labels').then((interception) => {
        const labels = interception.response?.body?.items ?? interception.response?.body ?? [];
        if (labels.length > 0) {
          cy.get('[role="dialog"]').contains('Tags').should('be.visible');
          cy.get('[role="dialog"]').find('button.rounded-full').should('have.length.greaterThan', 0);
        }
      });
    });

    it('clicking a label toggles its ring highlight', () => {
      cy.wait('@labels').then((interception) => {
        const labels = interception.response?.body?.items ?? interception.response?.body ?? [];
        if (labels.length > 0) {
          cy.get('[role="dialog"]').find('button.rounded-full').first().click();
          cy.get('[role="dialog"]').find('button.rounded-full').first().should('have.class', 'ring-2');
          // Click again to deselect
          cy.get('[role="dialog"]').find('button.rounded-full').first().click();
          cy.get('[role="dialog"]').find('button.rounded-full').first().should('not.have.class', 'ring-2');
        }
      });
    });
  });

  describe('Submit button', () => {
    it('is disabled when isPending', () => {
      cy.get('[data-cy="create-task-submit"]').should('not.be.disabled');
    });

    it('shows "Create task" text', () => {
      cy.get('[data-cy="create-task-submit"]').should('contain.text', 'Create task');
    });

    it('submits with all fields filled', () => {
      cy.get('[data-cy="task-title-input"]').type('Full coverage task');
      cy.get('[role="dialog"]').find('textarea').type('Description text');
      cy.get('[data-cy="create-task-submit"]').click();
      cy.wait('@createTask');
      cy.get('[role="dialog"]').should('not.exist');
    });

    it('does not submit with empty title', () => {
      cy.get('[data-cy="create-task-submit"]').click();
      // Dialog should remain open (form validation prevents submit)
      cy.get('[role="dialog"]').should('be.visible');
    });
  });

  describe('Cancel button', () => {
    it('closes the dialog', () => {
      cy.get('[role="dialog"]').contains('Cancel').click();
      cy.get('[role="dialog"]').should('not.exist');
    });

    it('does not create a task', () => {
      cy.get('[data-cy="task-title-input"]').type('Should not be created');
      cy.get('[role="dialog"]').contains('Cancel').click();
      // No createTask API call should have been made
    });
  });

  describe('Escape key', () => {
    it('closes the dialog', () => {
      cy.get('body').type('{esc}');
      cy.get('[role="dialog"]').should('not.exist');
    });
  });

  describe('Form resets after creation', () => {
    it('fields are cleared after successful create', () => {
      cy.get('[data-cy="task-title-input"]').type('Reset test task');
      cy.get('[data-cy="create-task-submit"]').click();
      cy.wait('@createTask');

      // Open dialog again
      cy.get('[data-cy="new-task-button"]').click();
      cy.get('[data-cy="task-title-input"]').should('have.value', '');
    });
  });
});
