/**
 * Squads page — every button works correctly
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
      cy.get('[role="dialog"]').find('button.rounded-full').should('have.length', 10);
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

    it('shows preview when name is entered', () => {
      cy.get('[data-cy="new-squad-button"]').click();
      cy.get('[role="dialog"]').find('input').first().type('Preview Squad');
      cy.get('[role="dialog"]').contains('Preview').should('be.visible');
      cy.get('[role="dialog"]').contains('Preview Squad').should('be.visible');
    });
  });

  describe('Squad card buttons', () => {
    it('expand/collapse button toggles member list', () => {
      cy.wait('@squads').then((interception) => {
        const squads = interception.response?.body?.items ?? [];
        if (squads.length > 0) {
          // Click to expand
          cy.get('[aria-expanded]').first().click();
          // Member list or empty state should appear
          cy.get('[aria-expanded="true"]').first().should('exist');
          // Click to collapse
          cy.get('[aria-expanded="true"]').first().click();
          cy.get('[aria-expanded="false"]').first().should('exist');
        }
      });
    });

    it('Edit button opens edit dialog', () => {
      cy.wait('@squads').then((interception) => {
        const squads = interception.response?.body?.items ?? [];
        if (squads.length > 0) {
          cy.get('button[aria-label="Edit squad"]').first().click();
          cy.get('[role="dialog"]').should('be.visible');
          cy.get('[role="dialog"]').contains('Edit Squad').should('exist');
        }
      });
    });

    it('Edit dialog Save button saves changes', () => {
      cy.wait('@squads').then((interception) => {
        const squads = interception.response?.body?.items ?? [];
        if (squads.length > 0) {
          cy.get('button[aria-label="Edit squad"]').first().click();
          cy.get('[role="dialog"]').find('input').first().clear().type('Updated Squad Name');
          cy.intercept('PATCH', '/api/v1/squads/*').as('updateSquad');
          cy.get('[role="dialog"]').contains('button', 'Save').click();
          cy.wait('@updateSquad');
        }
      });
    });

    it('Delete button opens confirmation dialog', () => {
      cy.wait('@squads').then((interception) => {
        const squads = interception.response?.body?.items ?? [];
        if (squads.length > 0) {
          cy.get('button[aria-label="Delete squad"]').first().click();
          cy.get('[role="dialog"]').should('be.visible');
          cy.get('[role="dialog"]').contains('Delete Squad').should('exist');
          cy.get('[role="dialog"]').contains('cannot be undone').should('exist');
        }
      });
    });

    it('Delete confirmation Cancel button closes dialog', () => {
      cy.wait('@squads').then((interception) => {
        const squads = interception.response?.body?.items ?? [];
        if (squads.length > 0) {
          cy.get('button[aria-label="Delete squad"]').first().click();
          cy.get('[role="dialog"]').contains('Cancel').click();
          cy.get('[role="dialog"]').should('not.exist');
        }
      });
    });

    it('Delete confirmation Delete button deletes the squad', () => {
      cy.wait('@squads').then((interception) => {
        const squads = interception.response?.body?.items ?? [];
        if (squads.length > 0) {
          cy.get('button[aria-label="Delete squad"]').first().click();
          cy.intercept('DELETE', '/api/v1/squads/*').as('deleteSquadReq');
          cy.get('[role="dialog"]').contains('button', 'Delete Squad').click();
          cy.wait('@deleteSquadReq');
        }
      });
    });
  });

  describe('Add member flow', () => {
    it('Add member button reveals the inline form', () => {
      cy.wait('@squads').then((interception) => {
        const squads = interception.response?.body?.items ?? [];
        if (squads.length > 0) {
          // Expand the squad first
          cy.get('[aria-expanded]').first().click();
          cy.contains('button', 'Add member').click();
          cy.contains('Add a new member').should('be.visible');
        }
      });
    });

    it('Cancel button hides the add member form', () => {
      cy.wait('@squads').then((interception) => {
        const squads = interception.response?.body?.items ?? [];
        if (squads.length > 0) {
          cy.get('[aria-expanded]').first().click();
          cy.contains('button', 'Add member').click();
          cy.contains('button', 'Cancel').click();
          cy.contains('Add a new member').should('not.exist');
        }
      });
    });

    it('Add button is disabled when no user is selected', () => {
      cy.wait('@squads').then((interception) => {
        const squads = interception.response?.body?.items ?? [];
        if (squads.length > 0) {
          cy.get('[aria-expanded]').first().click();
          cy.contains('button', 'Add member').click();
          cy.contains('button', 'Add').should('be.disabled');
        }
      });
    });

    it('role toggle button changes member role', () => {
      cy.wait('@squads').then((interception) => {
        const squads = interception.response?.body?.items ?? [];
        if (squads.length > 0) {
          cy.get('[aria-expanded]').first().click();
          // If there are members, the promote/demote button should work
          cy.get('button[title*="to lead"], button[title*="to member"]').then(($btns) => {
            if ($btns.length > 0) {
              cy.intercept('PATCH', '/api/v1/squads/*/members/*').as('updateMemberRole');
              cy.wrap($btns.first()).click({ force: true });
              cy.wait('@updateMemberRole');
            }
          });
        }
      });
    });

    it('remove member button removes the member', () => {
      cy.wait('@squads').then((interception) => {
        const squads = interception.response?.body?.items ?? [];
        if (squads.length > 0) {
          cy.get('[aria-expanded]').first().click();
          cy.get('button[title="Remove from squad"]').then(($btns) => {
            if ($btns.length > 0) {
              cy.intercept('DELETE', '/api/v1/squads/*/members/*').as('removeSquadMember');
              cy.wrap($btns.first()).click({ force: true });
              cy.wait('@removeSquadMember');
            }
          });
        }
      });
    });
  });

  describe('Search', () => {
    it('search input filters displayed squads', () => {
      cy.wait('@squads').then((interception) => {
        const squads = interception.response?.body?.items ?? [];
        if (squads.length > 0) {
          cy.get('input[placeholder*="Search squads"]').type('nonexistent-xyz');
          cy.contains('No squads match').should('be.visible');
        }
      });
    });

    it('Clear search button resets results', () => {
      cy.wait('@squads').then((interception) => {
        const squads = interception.response?.body?.items ?? [];
        if (squads.length > 0) {
          cy.get('input[placeholder*="Search squads"]').type('nonexistent-xyz');
          cy.contains('Clear search').click();
          cy.get('input[placeholder*="Search squads"]').should('have.value', '');
        }
      });
    });
  });
});
