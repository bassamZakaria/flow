/**
 * Labels page — every button works correctly
 */
describe('Labels Page Buttons', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/labels');
    cy.waitForApp();
  });

  describe('New label button', () => {
    it('opens the create label form', () => {
      cy.contains('button', 'New label').click();
      cy.get('input[placeholder="Label name"]').should('be.visible');
    });

    it('shows 10 color picker buttons', () => {
      cy.contains('button', 'New label').click();
      cy.get('button.rounded-full[aria-label]').should('have.length', 10);
    });

    it('color picker changes selection', () => {
      cy.contains('button', 'New label').click();
      cy.get('button.rounded-full[aria-label]').eq(3).click();
      cy.get('button.rounded-full[aria-label]').eq(3).should('have.class', 'border-slate-900');
    });

    it('Cancel button closes the form', () => {
      cy.contains('button', 'New label').click();
      cy.get('input[placeholder="Label name"]').should('be.visible');
      cy.contains('button', 'Cancel').click();
      cy.get('input[placeholder="Label name"]').should('not.exist');
    });

    it('Create button is disabled when name is empty', () => {
      cy.contains('button', 'New label').click();
      cy.contains('button', 'Create').should('be.disabled');
    });

    it('Create button submits label creation', () => {
      cy.contains('button', 'New label').click();
      cy.get('input[placeholder="Label name"]').type('E2E Test Label');
      cy.contains('button', 'Create').click();
      cy.wait('@createLabel');
    });
  });

  describe('Label card buttons', () => {
    it('Edit button opens inline edit form', () => {
      cy.wait('@labels').then((interception) => {
        const labels = interception.response?.body?.items ?? interception.response?.body ?? [];
        if (labels.length > 0) {
          cy.get('button[aria-label="Edit label"]').first().click();
          cy.get('input').first().should('be.visible');
          cy.contains('button', 'Save').should('be.visible');
        }
      });
    });

    it('Edit form Cancel button closes inline edit', () => {
      cy.wait('@labels').then((interception) => {
        const labels = interception.response?.body?.items ?? interception.response?.body ?? [];
        if (labels.length > 0) {
          cy.get('button[aria-label="Edit label"]').first().click();
          cy.contains('button', 'Cancel').click();
          cy.contains('button', 'Save').should('not.exist');
        }
      });
    });

    it('Edit form Save button sends update', () => {
      cy.wait('@labels').then((interception) => {
        const labels = interception.response?.body?.items ?? interception.response?.body ?? [];
        if (labels.length > 0) {
          cy.get('button[aria-label="Edit label"]').first().click();
          cy.get('input').first().clear().type('Updated Label');
          cy.contains('button', 'Save').click();
          cy.wait('@updateLabel');
        }
      });
    });

    it('Edit form color picker changes the label color', () => {
      cy.wait('@labels').then((interception) => {
        const labels = interception.response?.body?.items ?? interception.response?.body ?? [];
        if (labels.length > 0) {
          cy.get('button[aria-label="Edit label"]').first().click();
          cy.get('button.rounded-full[aria-label]').eq(5).click();
          cy.get('button.rounded-full[aria-label]').eq(5).should('have.class', 'border-slate-900');
        }
      });
    });

    it('Delete button sends delete request', () => {
      cy.wait('@labels').then((interception) => {
        const labels = interception.response?.body?.items ?? interception.response?.body ?? [];
        if (labels.length > 0) {
          cy.get('button[aria-label="Delete label"]').first().click();
          cy.wait('@deleteLabel');
        }
      });
    });
  });
});
