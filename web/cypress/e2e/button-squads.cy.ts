/**
 * Squads page — every interactive element works correctly under the tree-table redesign.
 */
describe('Squads Page Buttons', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/squads');
    cy.waitForApp();
  });

  describe('New Squad button', () => {
    it('opens create squad dialog', () => {
      cy.get('[data-cy="new-squad-button"]').click();
      cy.get('[role="dialog"]').should('be.visible');
      cy.get('[role="dialog"]').contains('Create Squad').should('exist');
    });

    it('dialog has name, description, and color picker fields', () => {
      cy.get('[data-cy="new-squad-button"]').click();
      cy.get('[role="dialog"]').find('input').should('have.length.greaterThan', 0);
      cy.get('[role="dialog"]').find('button.rounded-full').should('have.length.greaterThan', 0);
    });

    it('Cancel button closes the dialog', () => {
      cy.get('[data-cy="new-squad-button"]').click();
      cy.get('[role="dialog"]').contains('Cancel').click();
      cy.get('[role="dialog"]').should('not.exist');
    });

    it('Create button is disabled when name is empty', () => {
      cy.get('[data-cy="new-squad-button"]').click();
      cy.get('[role="dialog"]').contains('button', 'Create').should('be.disabled');
    });

    it('color picker buttons change the selected color', () => {
      cy.get('[data-cy="new-squad-button"]').click();
      cy.get('[role="dialog"]').find('button.rounded-full').eq(3).click();
      cy.get('[role="dialog"]').find('button.rounded-full').eq(3).should('have.class', 'border-slate-900');
    });

    it('creates a squad successfully', () => {
      cy.get('[data-cy="new-squad-button"]').click();
      cy.get('[role="dialog"]').find('input').first().type('E2E Test Squad');
      cy.get('[role="dialog"]').contains('button', 'Create').click();
      cy.wait('@createSquad');
    });
  });

  describe('Tree-table row actions', () => {
    it('expand toggle reveals member content', () => {
      cy.wait('@squadsTree').then((interception) => {
        const items = interception.response?.body?.items ?? [];
        if (items.length === 0) return;
        cy.get('[data-cy="squad-row-toggle"]').first().click();
        cy.get('[aria-expanded="true"]').should('exist');
        cy.get('[data-cy="squad-row-toggle"]').first().click();
        cy.get('[aria-expanded="false"]').first().should('exist');
      });
    });

    it('row pencil button starts inline rename', () => {
      cy.wait('@squadsTree').then((interception) => {
        const items = interception.response?.body?.items ?? [];
        if (items.length === 0) return;
        cy.get('[data-cy="squad-row"]').first().trigger('mouseover');
        cy.get('[data-cy="squad-row-rename"]').first().click({ force: true });
        cy.get('[data-cy="squad-rename-input"]').should('be.focused');
      });
    });

    it('overflow menu opens with Add member, Move under, and Delete', () => {
      cy.wait('@squadsTree').then((interception) => {
        const items = interception.response?.body?.items ?? [];
        if (items.length === 0) return;
        cy.get('[data-cy="squad-row"]').first().trigger('mouseover');
        cy.get('[data-cy="squad-row-menu"]').first().click({ force: true });
        cy.get('[data-cy="squad-menu-add-member"]').should('be.visible');
        cy.get('[data-cy="squad-move-top-level"]').should('be.visible');
        cy.get('[data-cy="squad-menu-delete"]').should('be.visible');
      });
    });

    it('Delete menu item opens confirmation dialog', () => {
      cy.wait('@squadsTree').then((interception) => {
        const items = interception.response?.body?.items ?? [];
        if (items.length === 0) return;
        cy.get('[data-cy="squad-row"]').first().trigger('mouseover');
        cy.get('[data-cy="squad-row-menu"]').first().click({ force: true });
        cy.get('[data-cy="squad-menu-delete"]').click();
        cy.get('[role="dialog"]').contains('Delete Squad').should('be.visible');
        cy.get('[role="dialog"]').contains('cannot be undone').should('be.visible');
      });
    });

    it('Delete confirmation Cancel keeps the squad', () => {
      cy.wait('@squadsTree').then((interception) => {
        const items = interception.response?.body?.items ?? [];
        if (items.length === 0) return;
        cy.get('[data-cy="squad-row"]').first().trigger('mouseover');
        cy.get('[data-cy="squad-row-menu"]').first().click({ force: true });
        cy.get('[data-cy="squad-menu-delete"]').click();
        cy.get('[role="dialog"]').contains('Cancel').click();
        cy.get('[role="dialog"]').should('not.exist');
      });
    });
  });

  describe('Add member popover', () => {
    it('opens from the row menu with focused search input', () => {
      cy.wait('@squadsTree').then((interception) => {
        const items = interception.response?.body?.items ?? [];
        if (items.length === 0) return;
        cy.get('[data-cy="squad-row"]').first().trigger('mouseover');
        cy.get('[data-cy="squad-row-menu"]').first().click({ force: true });
        cy.get('[data-cy="squad-menu-add-member"]').click();
        cy.get('[data-cy="add-member-popover"]').should('be.visible');
        cy.get('[data-cy="add-member-search"]').should('be.focused');
      });
    });

    it('closes on Escape', () => {
      cy.wait('@squadsTree').then((interception) => {
        const items = interception.response?.body?.items ?? [];
        if (items.length === 0) return;
        cy.get('[data-cy="squad-row"]').first().trigger('mouseover');
        cy.get('[data-cy="squad-row-menu"]').first().click({ force: true });
        cy.get('[data-cy="squad-menu-add-member"]').click();
        cy.get('[data-cy="add-member-popover"]').should('be.visible');
        cy.get('body').type('{esc}');
        cy.get('[data-cy="add-member-popover"]').should('not.exist');
      });
    });

    it('closes on backdrop click', () => {
      cy.wait('@squadsTree').then((interception) => {
        const items = interception.response?.body?.items ?? [];
        if (items.length === 0) return;
        cy.get('[data-cy="squad-row"]').first().trigger('mouseover');
        cy.get('[data-cy="squad-row-menu"]').first().click({ force: true });
        cy.get('[data-cy="squad-menu-add-member"]').click();
        cy.get('[data-cy="add-member-popover-backdrop"]').click('topLeft');
        cy.get('[data-cy="add-member-popover"]').should('not.exist');
      });
    });
  });

  describe('Search', () => {
    it('search input filters displayed squads', () => {
      cy.wait('@squadsTree').then((interception) => {
        const items = interception.response?.body?.items ?? [];
        if (items.length === 0) return;
        cy.get('[data-cy="squad-search"]').type('nonexistent-xyz');
        cy.contains('No squads match').should('be.visible');
      });
    });

    it('Clear search button resets results', () => {
      cy.wait('@squadsTree').then((interception) => {
        const items = interception.response?.body?.items ?? [];
        if (items.length === 0) return;
        cy.get('[data-cy="squad-search"]').type('nonexistent-xyz');
        cy.contains('button', 'Clear search').click();
        cy.get('[data-cy="squad-search"]').should('have.value', '');
      });
    });
  });
});
