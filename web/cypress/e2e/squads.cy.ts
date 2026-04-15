describe('Squads Page', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/squads');
    cy.waitForApp();
  });

  it('renders the squads page', () => {
    cy.contains('h1', 'Squads').should('be.visible');
    cy.contains('Organize your team into squads').should('be.visible');
  });

  it('shows New Squad button', () => {
    cy.get('[data-cy="new-squad-button"]').should('be.visible');
  });

  it('opens create squad dialog', () => {
    cy.get('[data-cy="new-squad-button"]').click();
    cy.get('[role="dialog"]').should('be.visible');
    cy.get('[role="dialog"]').contains('Create Squad').should('be.visible');
  });

  it('create squad dialog has name, description, and color fields', () => {
    cy.get('[data-cy="new-squad-button"]').click();
    cy.get('[role="dialog"]').within(() => {
      cy.contains('Name').should('be.visible');
      cy.contains('Description').should('be.visible');
      cy.contains('Color').should('be.visible');
      cy.get('input[placeholder*="Design Squad"]').should('exist');
      cy.get('input[placeholder*="What does this squad"]').should('exist');
      // Color picker buttons
      cy.get('button.rounded-full').should('have.length', 10);
    });
  });

  it('can select a color in create dialog', () => {
    cy.get('[data-cy="new-squad-button"]').click();
    cy.get('[role="dialog"]').within(() => {
      // Click a different color
      cy.get('button.rounded-full').eq(3).click();
      cy.get('button.rounded-full').eq(3).should('have.class', 'scale-110');
    });
  });

  it('creates a new squad', () => {
    cy.get('[data-cy="new-squad-button"]').click();
    cy.get('[role="dialog"]').within(() => {
      cy.get('input[placeholder*="Design Squad"]').type('E2E Test Squad');
      cy.get('input[placeholder*="What does this squad"]').type('Testing squad creation');
    });
    cy.get('[role="dialog"]').contains('button', 'Create').click();

    cy.wait('@createSquad').its('response.statusCode').should('be.oneOf', [200, 201]);
    cy.get('[role="dialog"]').should('not.exist');
  });

  it('closes create dialog with Cancel', () => {
    cy.get('[data-cy="new-squad-button"]').click();
    cy.get('[role="dialog"]').should('be.visible');
    cy.get('[role="dialog"]').contains('Cancel').click();
    cy.get('[role="dialog"]').should('not.exist');
  });

  it('displays squad cards when squads exist', () => {
    cy.wait('@squads').then((interception) => {
      const squads = interception.response?.body?.items ?? [];
      if (squads.length > 0) {
        squads.forEach((squad: { name: string }) => {
          cy.contains(squad.name).should('be.visible');
        });
      }
    });
  });

  it('can expand a squad to show members', () => {
    cy.wait('@squads').then((interception) => {
      const squads = interception.response?.body?.items ?? [];
      if (squads.length > 0) {
        cy.get('button[aria-expanded]').first().click();
        cy.get('button[aria-expanded="true"]').should('exist');
      }
    });
  });

  it('shows Add member button when squad is expanded', () => {
    cy.wait('@squads').then((interception) => {
      const squads = interception.response?.body?.items ?? [];
      if (squads.length > 0) {
        cy.get('button[aria-expanded]').first().click();
        cy.contains('Add member').should('be.visible');
      }
    });
  });

  it('shows edit and delete buttons on squad cards', () => {
    cy.wait('@squads').then((interception) => {
      const squads = interception.response?.body?.items ?? [];
      if (squads.length > 0) {
        cy.get('button[aria-label="Edit squad"]').should('have.length.greaterThan', 0);
        cy.get('button[aria-label="Delete squad"]').should('have.length.greaterThan', 0);
      }
    });
  });

  it('opens edit dialog when clicking edit button', () => {
    cy.wait('@squads').then((interception) => {
      const squads = interception.response?.body?.items ?? [];
      if (squads.length > 0) {
        cy.get('button[aria-label="Edit squad"]').first().click();
        cy.get('[role="dialog"]').should('be.visible');
        cy.get('[role="dialog"]').contains('Edit Squad').should('be.visible');
      }
    });
  });

  it('opens delete confirmation when clicking delete button', () => {
    cy.wait('@squads').then((interception) => {
      const squads = interception.response?.body?.items ?? [];
      if (squads.length > 0) {
        cy.get('button[aria-label="Delete squad"]').first().click();
        cy.get('[role="dialog"]').should('be.visible');
        cy.get('[role="dialog"]').contains('Delete Squad').should('be.visible');
        cy.get('[role="dialog"]').contains('cannot be undone').should('be.visible');
      }
    });
  });

  it('cancel closes delete confirmation', () => {
    cy.wait('@squads').then((interception) => {
      const squads = interception.response?.body?.items ?? [];
      if (squads.length > 0) {
        cy.get('button[aria-label="Delete squad"]').first().click();
        cy.get('[role="dialog"]').contains('Cancel').click();
        cy.get('[role="dialog"]').should('not.exist');
      }
    });
  });

  it('shows empty state when no squads', () => {
    cy.intercept('GET', '/api/v1/workspaces/*/squads', { body: { items: [] } }).as('emptySquads');
    cy.visit('/squads');
    cy.waitForApp();
    cy.wait('@emptySquads');
    cy.contains('No squads yet').should('be.visible');
    cy.contains('Create Squad').should('be.visible');
  });
});
