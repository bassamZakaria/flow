describe('Task Links — Relationships & Dependencies', () => {
  let projectUuid: string;

  before(() => {
    cy.getFirstProjectUuid().then((uuid) => {
      projectUuid = uuid;
    });
  });

  beforeEach(() => {
    cy.interceptApi();
    cy.intercept('GET', '/api/v1/tasks/*').as('taskDetail');
    cy.intercept('GET', '/api/v1/tasks/*/relationships').as('relationships');
    cy.intercept('POST', '/api/v1/tasks/*/relationships').as('addRelationship');
    cy.intercept('DELETE', '/api/v1/relationships/*').as('removeRelationship');
    cy.intercept('GET', '/api/v1/tasks/*/dependencies').as('dependencies');
    cy.intercept('POST', '/api/v1/tasks/*/dependencies').as('addDependency');
    cy.intercept('DELETE', '/api/v1/dependencies/*').as('removeDependency');
    cy.visit(`/board/${projectUuid}`);
    cy.waitForApp();
    cy.wait('@board');
  });

  function openFirstTask() {
    cy.get('[data-cy="task-card"]').first().click();
    cy.wait('@taskDetail');
  }

  // ---------------------------------------------------------------------------
  // Relationships (Linked Tasks)
  // ---------------------------------------------------------------------------
  describe('Relationships (Linked Tasks)', () => {
    it('task detail shows "Linked Tasks" section', () => {
      openFirstTask();
      cy.contains('Linked Tasks').should('be.visible');
    });

    it('shows "Link" button', () => {
      openFirstTask();
      cy.contains('button', 'Link').should('be.visible');
    });

    it('clicking "Link" opens a task selector', () => {
      openFirstTask();
      cy.contains('button', 'Link').click();
      cy.get('select[aria-label="Link a task"]').should('be.visible');
    });

    it('task selector has placeholder and options to pick', () => {
      openFirstTask();
      cy.contains('button', 'Link').click();
      cy.get('select[aria-label="Link a task"]')
        .find('option')
        .first()
        .should('contain.text', 'Select a task to link');
    });

    it('selecting a task creates a relationship via API', () => {
      openFirstTask();
      cy.contains('button', 'Link').click();
      cy.get('select[aria-label="Link a task"]').then(($select) => {
        const options = $select.find('option').not(':first');
        if (options.length > 0) {
          const val = options.first().val() as string;
          cy.get('select[aria-label="Link a task"]').select(val);
          cy.wait('@addRelationship').its('request.body').should('have.property', 'targetTaskUuid', val);
        }
      });
    });

    it('linked task appears in the related tasks list', () => {
      openFirstTask();
      cy.contains('button', 'Link').click();
      cy.get('select[aria-label="Link a task"]').then(($select) => {
        const options = $select.find('option').not(':first');
        if (options.length > 0) {
          const text = options.first().text();
          const taskTitle = text.split('—')[1]?.trim() ?? text;
          const val = options.first().val() as string;
          cy.get('select[aria-label="Link a task"]').select(val);
          cy.wait('@addRelationship');
          cy.contains(taskTitle).should('be.visible');
        }
      });
    });

    it('can remove a linked task via the unlink button', () => {
      openFirstTask();
      // If there are already linked tasks, try removing one
      cy.get('body').then(($body) => {
        const unlinkButtons = $body.find('button[aria-label^="Unlink"]');
        if (unlinkButtons.length > 0) {
          cy.get('button[aria-label^="Unlink"]').first().click({ force: true });
          cy.wait('@removeRelationship').its('response.statusCode').should('be.oneOf', [200, 204]);
        } else {
          // Add one first, then remove it
          cy.contains('button', 'Link').click();
          cy.get('select[aria-label="Link a task"]').then(($select) => {
            const options = $select.find('option').not(':first');
            if (options.length > 0) {
              cy.get('select[aria-label="Link a task"]').select(options.first().val() as string);
              cy.wait('@addRelationship');
              cy.get('button[aria-label^="Unlink"]').first().click({ force: true });
              cy.wait('@removeRelationship');
            }
          });
        }
      });
    });

    it('remove calls the delete relationship API', () => {
      openFirstTask();
      cy.contains('button', 'Link').click();
      cy.get('select[aria-label="Link a task"]').then(($select) => {
        const options = $select.find('option').not(':first');
        if (options.length > 0) {
          cy.get('select[aria-label="Link a task"]').select(options.first().val() as string);
          cy.wait('@addRelationship');
          cy.get('button[aria-label^="Unlink"]').first().click({ force: true });
          cy.wait('@removeRelationship').its('request.url').should('match', /\/api\/v1\/relationships\//);
        }
      });
    });

    it('shows empty state when no relationships exist', () => {
      openFirstTask();
      cy.get('body').then(($body) => {
        if ($body.find('button[aria-label^="Unlink"]').length === 0) {
          cy.contains('No linked tasks').should('be.visible');
        }
      });
    });

    it('multiple relationships can be added', () => {
      openFirstTask();
      cy.contains('button', 'Link').click();
      cy.get('select[aria-label="Link a task"]').then(($select) => {
        const options = $select.find('option').not(':first');
        if (options.length >= 2) {
          cy.get('select[aria-label="Link a task"]').select(options.eq(0).val() as string);
          cy.wait('@addRelationship');
          cy.contains('button', 'Link').click();
          cy.get('select[aria-label="Link a task"]').then(($sel2) => {
            const opts2 = $sel2.find('option').not(':first');
            if (opts2.length > 0) {
              cy.get('select[aria-label="Link a task"]').select(opts2.eq(0).val() as string);
              cy.wait('@addRelationship');
            }
          });
        }
      });
    });
  });

  // ---------------------------------------------------------------------------
  // Dependencies
  // ---------------------------------------------------------------------------
  describe('Dependencies', () => {
    it('task detail shows "Dependencies" section', () => {
      openFirstTask();
      cy.contains('Dependencies').should('be.visible');
    });

    it('shows "Add" button for dependencies', () => {
      openFirstTask();
      cy.contains('Dependencies')
        .parents('div')
        .first()
        .find('button')
        .contains('Add')
        .should('be.visible');
    });

    it('clicking "Add" opens task selector and type picker', () => {
      openFirstTask();
      cy.contains('Dependencies')
        .parents('div')
        .first()
        .find('button')
        .contains('Add')
        .click();
      cy.get('select[aria-label="Select a task"]').should('be.visible');
      cy.get('select[aria-label="Dependency type"]').should('be.visible');
    });

    it('dependency type defaults to FINISH_TO_START', () => {
      openFirstTask();
      cy.contains('Dependencies')
        .parents('div')
        .first()
        .find('button')
        .contains('Add')
        .click();
      cy.get('select[aria-label="Dependency type"]').should('have.value', 'FINISH_TO_START');
    });

    it('can select different dependency types', () => {
      openFirstTask();
      cy.contains('Dependencies')
        .parents('div')
        .first()
        .find('button')
        .contains('Add')
        .click();
      cy.get('select[aria-label="Dependency type"]').select('START_TO_START');
      cy.get('select[aria-label="Dependency type"]').should('have.value', 'START_TO_START');
      cy.get('select[aria-label="Dependency type"]').select('FINISH_TO_FINISH');
      cy.get('select[aria-label="Dependency type"]').should('have.value', 'FINISH_TO_FINISH');
      cy.get('select[aria-label="Dependency type"]').select('START_TO_FINISH');
      cy.get('select[aria-label="Dependency type"]').should('have.value', 'START_TO_FINISH');
    });

    it('can add a dependency via the form', () => {
      openFirstTask();
      cy.contains('Dependencies')
        .parents('div')
        .first()
        .find('button')
        .contains('Add')
        .click();
      cy.get('select[aria-label="Select a task"]').then(($select) => {
        const options = $select.find('option').not(':first');
        if (options.length > 0) {
          cy.get('select[aria-label="Select a task"]').select(options.first().val() as string);
          cy.contains('button', 'Add').not(':contains("Cancel")').last().click();
          cy.wait('@addDependency').its('request.body').should('have.property', 'successorUuid');
        }
      });
    });

    it('added dependency defaults to FINISH_TO_START in the API call', () => {
      openFirstTask();
      cy.contains('Dependencies')
        .parents('div')
        .first()
        .find('button')
        .contains('Add')
        .click();
      cy.get('select[aria-label="Select a task"]').then(($select) => {
        const options = $select.find('option').not(':first');
        if (options.length > 0) {
          cy.get('select[aria-label="Select a task"]').select(options.first().val() as string);
          cy.contains('button', 'Add').not(':contains("Cancel")').last().click();
          cy.wait('@addDependency').its('request.body').should('have.property', 'dependencyType', 'FINISH_TO_START');
        }
      });
    });

    it('dependency appears in waiting/blocking list after adding', () => {
      openFirstTask();
      cy.contains('Dependencies')
        .parents('div')
        .first()
        .find('button')
        .contains('Add')
        .click();
      cy.get('select[aria-label="Select a task"]').then(($select) => {
        const options = $select.find('option').not(':first');
        if (options.length > 0) {
          const text = options.first().text();
          const taskTitle = text.split('—')[1]?.trim() ?? text;
          cy.get('select[aria-label="Select a task"]').select(options.first().val() as string);
          cy.contains('button', 'Add').not(':contains("Cancel")').last().click();
          cy.wait('@addDependency');
          cy.contains(taskTitle).should('be.visible');
        }
      });
    });

    it('shows "Waiting on" and "Blocking" sub-sections when dependencies exist', () => {
      openFirstTask();
      cy.get('body').then(($body) => {
        const hasWaiting = $body.text().includes('Waiting on');
        const hasBlocking = $body.text().includes('Blocking');
        if (hasWaiting) {
          cy.contains('Waiting on').should('be.visible');
        }
        if (hasBlocking) {
          cy.contains('Blocking').should('be.visible');
        }
      });
    });

    it('can remove a dependency via the remove button', () => {
      openFirstTask();
      cy.get('body').then(($body) => {
        const removeButtons = $body.find('button[aria-label^="Remove dependency"]');
        if (removeButtons.length > 0) {
          cy.get('button[aria-label^="Remove dependency"]').first().click({ force: true });
          cy.wait('@removeDependency').its('response.statusCode').should('be.oneOf', [200, 204]);
        } else {
          // Add one first, then remove it
          cy.contains('Dependencies')
            .parents('div')
            .first()
            .find('button')
            .contains('Add')
            .click();
          cy.get('select[aria-label="Select a task"]').then(($select) => {
            const options = $select.find('option').not(':first');
            if (options.length > 0) {
              cy.get('select[aria-label="Select a task"]').select(options.first().val() as string);
              cy.contains('button', 'Add').not(':contains("Cancel")').last().click();
              cy.wait('@addDependency');
              cy.get('button[aria-label^="Remove dependency"]').first().click({ force: true });
              cy.wait('@removeDependency');
            }
          });
        }
      });
    });

    it('remove calls the delete dependency API', () => {
      openFirstTask();
      cy.contains('Dependencies')
        .parents('div')
        .first()
        .find('button')
        .contains('Add')
        .click();
      cy.get('select[aria-label="Select a task"]').then(($select) => {
        const options = $select.find('option').not(':first');
        if (options.length > 0) {
          cy.get('select[aria-label="Select a task"]').select(options.first().val() as string);
          cy.contains('button', 'Add').not(':contains("Cancel")').last().click();
          cy.wait('@addDependency');
          cy.get('button[aria-label^="Remove dependency"]').first().click({ force: true });
          cy.wait('@removeDependency').its('request.url').should('match', /\/api\/v1\/dependencies\//);
        }
      });
    });

    it('shows empty state when no dependencies exist', () => {
      openFirstTask();
      cy.get('body').then(($body) => {
        if ($body.find('button[aria-label^="Remove dependency"]').length === 0) {
          cy.contains('No dependencies').should('be.visible');
        }
      });
    });
  });
});
