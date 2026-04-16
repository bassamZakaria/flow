describe('Labels Page', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.intercept('GET', '/api/v1/workspaces/*/labels').as('labels');
    cy.intercept('POST', '/api/v1/workspaces/*/labels').as('createLabel');
    cy.intercept('PATCH', '/api/v1/labels/*').as('updateLabel');
    cy.intercept('DELETE', '/api/v1/labels/*').as('deleteLabel');
    cy.visit('/labels');
    cy.waitForApp();
  });

  it('renders the labels page with title', () => {
    cy.contains('h1', 'Labels').should('be.visible');
  });

  it('shows "New label" button', () => {
    cy.contains('button', 'New label').should('be.visible');
  });

  it('opens create label form', () => {
    cy.contains('button', 'New label').click();
    cy.get('input[placeholder="Label name"]').should('be.visible');
    cy.contains('button', 'Create').should('be.visible');
    cy.contains('button', 'Cancel').should('be.visible');
  });

  it('create form has name input and color picker with 10 colors', () => {
    cy.contains('button', 'New label').click();
    cy.get('input[placeholder="Label name"]').should('exist');
    cy.get('form button.rounded-full').should('have.length', 10);
  });

  it('can select a color in create form', () => {
    cy.contains('button', 'New label').click();
    cy.get('form button.rounded-full').eq(0).should('have.class', 'border-slate-900');
    cy.get('form button.rounded-full').eq(3).click();
    cy.get('form button.rounded-full').eq(3).should('have.class', 'border-slate-900');
    cy.get('form button.rounded-full').eq(0).should('not.have.class', 'border-slate-900');
  });

  it('creates a new label with name and color', () => {
    cy.contains('button', 'New label').click();
    cy.get('input[placeholder="Label name"]').type('E2E Test Label');
    cy.get('form button.rounded-full').eq(2).click();
    cy.contains('button', 'Create').click();

    cy.wait('@createLabel').its('response.statusCode').should('be.oneOf', [200, 201]);
  });

  it('validates name is required — empty name keeps form open', () => {
    cy.contains('button', 'New label').click();
    cy.get('input[placeholder="Label name"]').should('have.value', '');
    cy.contains('button', 'Create').click();
    // Form stays open because name is empty
    cy.get('input[placeholder="Label name"]').should('be.visible');
  });

  it('closes create form with Cancel', () => {
    cy.contains('button', 'New label').click();
    cy.get('input[placeholder="Label name"]').should('be.visible');
    cy.contains('button', 'Cancel').click();
    cy.get('input[placeholder="Label name"]').should('not.exist');
  });

  it('displays label cards when labels exist', () => {
    cy.wait('@labels').then((interception) => {
      const labels = interception.response?.body?.items ?? [];
      if (labels.length > 0) {
        labels.forEach((label: { name: string }) => {
          cy.contains(label.name).should('be.visible');
        });
      }
    });
  });

  it('each label shows name and colored indicator', () => {
    cy.wait('@labels').then((interception) => {
      const labels = interception.response?.body?.items ?? [];
      if (labels.length > 0) {
        // Each card has a colored dot (h-4 w-4 rounded-full) and the label name
        cy.get('.h-4.w-4.rounded-full').should('have.length.greaterThan', 0);
        cy.contains(labels[0].name).should('be.visible');
      }
    });
  });

  it('opens inline edit with pre-filled values when clicking edit button', () => {
    cy.wait('@labels').then((interception) => {
      const labels = interception.response?.body?.items ?? [];
      if (labels.length > 0) {
        cy.get('button[aria-label="Edit label"]').first().click();
        // Edit mode shows an input pre-filled with the label name
        cy.get('form input').first().should('have.value', labels[0].name);
        // Color picker is visible in edit mode
        cy.get('form button.rounded-full').should('have.length', 10);
        cy.contains('button', 'Save').should('be.visible');
        cy.contains('button', 'Cancel').should('be.visible');
      }
    });
  });

  it('edit form can update label name', () => {
    cy.wait('@labels').then((interception) => {
      const labels = interception.response?.body?.items ?? [];
      if (labels.length > 0) {
        cy.get('button[aria-label="Edit label"]').first().click();
        cy.get('form input').first().clear().type('Updated Label Name');
        cy.contains('button', 'Save').click();

        cy.wait('@updateLabel').its('response.statusCode').should('be.oneOf', [200, 201]);
      }
    });
  });

  it('cancel closes edit form and restores card view', () => {
    cy.wait('@labels').then((interception) => {
      const labels = interception.response?.body?.items ?? [];
      if (labels.length > 0) {
        cy.get('button[aria-label="Edit label"]').first().click();
        cy.contains('button', 'Save').should('be.visible');
        cy.contains('button', 'Cancel').click();
        // Back to normal card view — edit/delete buttons visible again
        cy.get('button[aria-label="Edit label"]').first().should('be.visible');
      }
    });
  });

  it('shows edit and delete buttons on each label card', () => {
    cy.wait('@labels').then((interception) => {
      const labels = interception.response?.body?.items ?? [];
      if (labels.length > 0) {
        cy.get('button[aria-label="Edit label"]').should('have.length.greaterThan', 0);
        cy.get('button[aria-label="Delete label"]').should('have.length.greaterThan', 0);
      }
    });
  });

  it('clicking delete button removes the label', () => {
    cy.wait('@labels').then((interception) => {
      const labels = interception.response?.body?.items ?? [];
      if (labels.length > 0) {
        cy.get('button[aria-label="Delete label"]').first().click();
        cy.wait('@deleteLabel').its('response.statusCode').should('be.oneOf', [200, 204]);
      }
    });
  });

  it('shows empty state when no labels', () => {
    cy.intercept('GET', '/api/v1/workspaces/*/labels', { body: { items: [] } }).as('emptyLabels');
    cy.visit('/labels');
    cy.waitForApp();
    cy.wait('@emptyLabels');
    cy.contains('No labels yet').should('be.visible');
  });

  it('can create multiple labels with different colors', () => {
    // Create first label
    cy.contains('button', 'New label').click();
    cy.get('input[placeholder="Label name"]').type('Label Alpha');
    cy.get('form button.rounded-full').eq(0).click();
    cy.contains('button', 'Create').click();
    cy.wait('@createLabel');

    // Create second label with a different color
    cy.contains('button', 'New label').click();
    cy.get('input[placeholder="Label name"]').type('Label Beta');
    cy.get('form button.rounded-full').eq(4).click();
    cy.contains('button', 'Create').click();
    cy.wait('@createLabel');
  });

  it('shows label count in header', () => {
    cy.wait('@labels').then((interception) => {
      const labels = interception.response?.body?.items ?? [];
      cy.contains(`(${labels.length})`).should('be.visible');
    });
  });
});
