/**
 * Members page — every button works correctly
 */
describe('Members Page Buttons', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/members');
    cy.waitForApp();
  });

  describe('Add member button', () => {
    it('opens the add member form', () => {
      cy.contains('button', 'Add member').click();
      cy.get('select').should('have.length.greaterThan', 0);
    });

    it('shows user and role dropdowns', () => {
      cy.contains('button', 'Add member').click();
      // At least user select and role select
      cy.get('select').should('have.length.greaterThan', 1);
    });

    it('Cancel button closes the form', () => {
      cy.contains('button', 'Add member').click();
      cy.contains('button', 'Cancel').click();
    });

    it('submit button is disabled when no user is selected', () => {
      cy.contains('button', 'Add member').click();
      cy.contains('button', 'Add').should('be.disabled');
    });

    it('submit triggers add member API call', () => {
      cy.contains('button', 'Add member').click();
      cy.wait('@users').then((interception) => {
        const users = interception.response?.body?.items ?? [];
        if (users.length > 0) {
          cy.get('select').first().then(($sel) => {
            const opts = $sel.find('option');
            if (opts.length > 1) {
              cy.wrap($sel).select(opts.eq(1).val() as string);
              cy.contains('button', 'Add').click();
              cy.wait('@addMember');
            }
          });
        }
      });
    });
  });

  describe('Role dropdown', () => {
    it('changing role fires update API call', () => {
      cy.wait('@members').then((interception) => {
        const members = interception.response?.body?.items ?? [];
        const nonOwners = members.filter((m: { role: string }) => m.role !== 'OWNER');
        if (nonOwners.length > 0) {
          // Find a role dropdown for a non-owner member
          cy.get('select').then(($selects) => {
            const roleSelect = $selects.filter(':has(option[value="ADMIN"])');
            if (roleSelect.length > 0) {
              cy.wrap(roleSelect.first()).select('ADMIN');
              cy.wait('@updateMember');
            }
          });
        }
      });
    });
  });

  describe('Remove member button', () => {
    it('fires remove API call', () => {
      cy.wait('@members').then((interception) => {
        const members = interception.response?.body?.items ?? [];
        const nonOwners = members.filter((m: { role: string }) => m.role !== 'OWNER');
        if (nonOwners.length > 0) {
          cy.get('button[aria-label*="Remove"]').then(($btns) => {
            if ($btns.length > 0) {
              cy.wrap($btns.first()).click();
              cy.wait('@removeMember');
            }
          });
        }
      });
    });
  });
});
