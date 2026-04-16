describe('Task Detail Panel', () => {
  let projectUuid: string;

  before(() => {
    cy.getFirstProjectUuid().then((uuid) => {
      projectUuid = uuid;
    });
  });

  beforeEach(() => {
    cy.interceptApi();
    cy.intercept('GET', '/api/v1/tasks/*').as('taskDetail');
    cy.intercept('PATCH', '/api/v1/tasks/*').as('updateTask');
    cy.intercept('POST', '/api/v1/tasks/*/comments').as('addComment');
    cy.intercept('GET', '/api/v1/tasks/*/comments').as('comments');
    cy.intercept('DELETE', '/api/v1/comments/*').as('deleteComment');
    cy.intercept('POST', '/api/v1/tasks/*/checklists').as('addChecklist');
    cy.intercept('GET', '/api/v1/tasks/*/checklists').as('checklists');
    cy.intercept('POST', '/api/v1/checklists/*/items').as('addChecklistItem');
    cy.intercept('PATCH', '/api/v1/checklist-items/*').as('updateChecklistItem');
    cy.intercept('DELETE', '/api/v1/checklists/*').as('deleteChecklist');
    cy.intercept('DELETE', '/api/v1/checklist-items/*').as('deleteChecklistItem');
    cy.intercept('GET', '/api/v1/tasks/*/watchers').as('watchers');
    cy.intercept('POST', '/api/v1/tasks/*/watchers').as('addWatcher');
    cy.intercept('DELETE', '/api/v1/tasks/*/watchers/*').as('removeWatcher');
    cy.intercept('POST', '/api/v1/time-entries/start').as('startTimer');
    cy.intercept('POST', '/api/v1/time-entries/*/stop').as('stopTimer');
    cy.visit(`/board/${projectUuid}`);
    cy.waitForApp();
    cy.wait('@board');
  });

  function openFirstTaskDetail() {
    return cy.wait('@tasks').then((interception) => {
      const tasks = interception.response?.body?.items ?? [];
      return { tasks };
    });
  }

  describe('Title & Description', () => {
    it('shows task title in panel', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.get('h3').should('have.length.greaterThan', 0);
            cy.get('h3').first().invoke('text').should('not.be.empty');
          });
        }
      });
    });

    it('can click title to enter edit mode', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.get('h3[title="Click to edit title"]').first().click();
            cy.get('input.text-xl').should('be.visible');
          });
        }
      });
    });

    it('can edit title and save with Enter', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          const originalTitle = tasks[0].title;
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.get('h3[title="Click to edit title"]').first().click();
            cy.get('input.text-xl').clear().type(`${originalTitle} edited{enter}`);
          });
          cy.wait('@updateTask').its('response.statusCode').should('eq', 200);
        }
      });
    });

    it('shows description or placeholder text', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.contains(/Description/i).should('exist');
            // Either has description content or the placeholder
            cy.get('[title="Click to edit"]').should('exist');
          });
        }
      });
    });

    it('can add or edit description', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.get('[title="Click to edit"]').click();
            cy.get('textarea').should('be.visible');
            cy.get('textarea').clear().type('E2E test description');
            cy.contains('button', 'Save').click();
          });
          cy.wait('@updateTask').its('response.statusCode').should('eq', 200);
        }
      });
    });
  });

  describe('Metadata', () => {
    it('shows priority dropdown and can change priority', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.get('select').contains('None').parent().should('exist');
            cy.get('select').first().select('HIGH');
          });
          cy.wait('@updateTask').its('response.statusCode').should('eq', 200);
        }
      });
    });

    it('shows start date input and can set date', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.contains('Start date').should('exist');
            const today = new Date().toISOString().split('T')[0];
            cy.get('input[type="date"]').first().clear().type(today);
          });
          cy.wait('@updateTask').its('response.statusCode').should('eq', 200);
        }
      });
    });

    it('shows due date input and can set date', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.contains('Due date').should('exist');
            const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
              .toISOString()
              .split('T')[0];
            cy.get('input[type="date"]').eq(1).clear().type(nextWeek);
          });
          cy.wait('@updateTask').its('response.statusCode').should('eq', 200);
        }
      });
    });

    it('shows estimate input and can set minutes', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.contains('Estimate').should('exist');
            cy.get('input[type="number"]').clear().type('120');
          });
          cy.wait('@updateTask').its('response.statusCode').should('eq', 200);
        }
      });
    });
  });

  describe('Assignees & Watchers', () => {
    it('shows assignees section', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.contains(/Assignees/i).should('exist');
          });
        }
      });
    });

    it('can open assignee dropdown', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.get('select[aria-label="Add assignee"]').should('exist');
            cy.get('select[aria-label="Add assignee"]')
              .find('option')
              .should('have.length.greaterThan', 0);
          });
        }
      });
    });

    it('shows watchers section with eye icon', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.contains(/Watchers/i).should('exist');
          });
        }
      });
    });

    it('can add a watcher', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.get('select[aria-label="Add watcher"]').then(($select) => {
              const options = $select.find('option');
              // Need at least 2 options (placeholder + a user)
              if (options.length > 1) {
                cy.wrap($select).select(options.eq(1).val() as string);
              }
            });
          });
        }
      });
    });
  });

  describe('Comments Tab', () => {
    it('switches to Comments tab', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.contains('button', 'Comments').click();
            cy.contains('button', 'Comments')
              .should('have.class', 'border-brand-500');
          });
        }
      });
    });

    it('shows comment input area', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.contains('button', 'Comments').click();
            cy.get('textarea').should('exist');
          });
        }
      });
    });

    it('can type and submit a comment', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.contains('button', 'Comments').click();
            cy.get('textarea').type('E2E test comment');
            cy.contains('button', 'Comment').click();
          });
          cy.wait('@addComment').its('response.statusCode').should('be.oneOf', [200, 201]);
        }
      });
    });

    it('comment appears in list after submission', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.contains('button', 'Comments').click();
            cy.get('textarea').type('Visible comment test');
            cy.contains('button', 'Comment').click();
          });
          cy.wait('@addComment');
          cy.get('[role="dialog"]').within(() => {
            cy.contains('Visible comment test', { timeout: 10000 }).should('exist');
          });
        }
      });
    });

    it('can delete a comment', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.contains('button', 'Comments').click();
            // First add a comment to ensure there's something to delete
            cy.get('textarea').type('Comment to delete');
            cy.contains('button', 'Comment').click();
          });
          cy.wait('@addComment');
          cy.get('[role="dialog"]').within(() => {
            // Click the trash icon on the first comment
            cy.get('button[aria-label="Delete comment"]')
              .first()
              .click({ force: true });
          });
          cy.wait('@deleteComment')
            .its('response.statusCode')
            .should('be.oneOf', [200, 204]);
        }
      });
    });
  });

  describe('Checklists', () => {
    it('can create a new checklist', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.contains('button', 'Add checklist').click();
            cy.get('input[placeholder="Checklist name…"]').type('E2E Checklist');
            cy.contains('button', 'Add').click();
          });
          cy.wait('@addChecklist')
            .its('response.statusCode')
            .should('be.oneOf', [200, 201]);
        }
      });
    });

    it('can add item to checklist', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            // Check if checklists exist; if not, create one first
            cy.get('body').then(() => {
              cy.root().then(($dialog) => {
                if ($dialog.find('input[placeholder="Add an item…"]').length === 0) {
                  // Need to open the add item form: click "Add item" link
                  if ($dialog.find(':contains("Add item")').length > 0) {
                    cy.contains('Add item').first().click();
                  } else {
                    // Create a checklist first
                    cy.contains('button', 'Add checklist').click();
                    cy.get('input[placeholder="Checklist name…"]').type('Items CL');
                    cy.contains('button', 'Add').first().click();
                    cy.wait(500);
                    cy.contains('Add item').first().click();
                  }
                }
                cy.get('input[placeholder="Add an item…"]').first().type('E2E item');
                cy.get('input[placeholder="Add an item…"]')
                  .first()
                  .closest('form')
                  .find('button[type="submit"]')
                  .click();
              });
            });
          });
        }
      });
    });

    it('can mark checklist item as done', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.get('input[type="checkbox"]').then(($checkboxes) => {
              if ($checkboxes.length > 0) {
                cy.wrap($checkboxes.first()).click();
              }
            });
          });
        }
      });
    });

    it('shows checklist progress bar', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.contains('Checklists').should('exist');
            // Progress bar is rendered when items exist
            cy.root().then(($dialog) => {
              const hasChecklistItems = $dialog.find('input[type="checkbox"]').length > 0;
              if (hasChecklistItems) {
                // The progress bar is an h-1 div inside a bg-slate-200 container
                cy.get('.h-1.rounded-full').should('have.length.greaterThan', 0);
              }
            });
          });
        }
      });
    });
  });

  describe('Timer', () => {
    it('shows start timer button', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            cy.contains('button', 'Start timer').should('exist');
          });
        }
      });
    });

    it('can start a timer when lifecycle is selected', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').within(() => {
            // Select a lifecycle option from the timer target dropdown
            cy.get('select[aria-label="Log time to"]').then(($select) => {
              const options = $select.find('option').not(':first');
              if (options.length > 0) {
                cy.wrap($select).select(options.first().val() as string);
                cy.contains('button', 'Start timer').click();
              }
            });
          });
        }
      });
    });
  });

  describe('General', () => {
    it('close button closes the panel', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').should('be.visible');
          cy.get('[aria-label="Close dialog"]').click();
          cy.get('[role="dialog"]').should('not.exist');
        }
      });
    });

    it('Escape key closes the panel', () => {
      openFirstTaskDetail().then(({ tasks }) => {
        if (tasks.length > 0) {
          cy.get('[data-cy="task-card"]').first().click();
          cy.get('[role="dialog"]').should('be.visible');
          cy.get('body').type('{esc}');
          cy.get('[role="dialog"]').should('not.exist');
        }
      });
    });
  });
});
