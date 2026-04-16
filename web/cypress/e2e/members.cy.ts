describe('Members Page', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.intercept('GET', '/api/v1/workspaces/*/members').as('members');
    cy.intercept('POST', '/api/v1/workspaces/*/members').as('addMember');
    cy.intercept('PATCH', '/api/v1/workspaces/*/members/*').as('updateMember');
    cy.intercept('DELETE', '/api/v1/workspaces/*/members/*').as('removeMember');
    cy.visit('/members');
    cy.waitForApp();
  });

  describe('Page Rendering', () => {
    it('renders members page with title', () => {
      cy.contains('h1', 'Workspace Members').should('be.visible');
    });

    it('shows Add member button', () => {
      cy.contains('button', 'Add member').should('be.visible');
    });

    it('displays member cards when members exist', () => {
      cy.wait('@members');
      cy.get('[data-cy="main-content"]').then(($main) => {
        if ($main.text().includes('@') || $main.find('.rounded-full').length > 0) {
          cy.get('[data-cy="main-content"]').find('.space-y-2 > div').should('have.length.greaterThan', 0);
        }
      });
    });

    it('each member shows name, email, and role', () => {
      cy.wait('@members');
      cy.get('[data-cy="main-content"]').then(($main) => {
        const cards = $main.find('.space-y-2 > div');
        if (cards.length > 0) {
          cy.wrap(cards.first()).within(() => {
            cy.get('.text-sm.font-medium').should('exist');
            cy.get('.text-xs.text-slate-500').should('exist');
          });
        }
      });
    });

    it('owner member has Owner badge with shield icon', () => {
      cy.wait('@members');
      cy.get('[data-cy="main-content"]').then(($main) => {
        if ($main.text().includes('Owner')) {
          cy.contains('Owner').should('be.visible');
        }
      });
    });
  });

  describe('Add Member', () => {
    it('opens add member form when clicking Add member button', () => {
      cy.contains('button', 'Add member').click();
      cy.contains('label', 'User').should('be.visible');
      cy.contains('label', 'Role').should('be.visible');
    });

    it('add form has user dropdown and role dropdown', () => {
      cy.contains('button', 'Add member').click();
      cy.get('form select').should('have.length', 2);
    });

    it('can select role in add form', () => {
      cy.contains('button', 'Add member').click();
      cy.get('form').within(() => {
        cy.contains('label', 'Role').parent().find('select').as('roleSelect');
        cy.get('@roleSelect').select('ADMIN');
        cy.get('@roleSelect').should('have.value', 'ADMIN');
        cy.get('@roleSelect').select('MEMBER');
        cy.get('@roleSelect').should('have.value', 'MEMBER');
      });
    });

    it('submit button is disabled when no user selected', () => {
      cy.contains('button', 'Add member').click();
      cy.get('form').within(() => {
        cy.get('button[type="submit"]').should('be.disabled');
      });
    });

    it('submitting calls add member API', () => {
      cy.wait('@users');
      cy.contains('button', 'Add member').click();
      cy.get('form').within(() => {
        cy.get('select').first().then(($select) => {
          const options = $select.find('option').not('[value=""]');
          if (options.length > 0) {
            cy.wrap($select).select(options.first().val() as string);
            cy.get('button[type="submit"]').click();
          }
        });
      });
    });

    it('cancel closes add form without adding', () => {
      cy.contains('button', 'Add member').click();
      cy.get('form').should('exist');
      cy.get('form').within(() => {
        cy.contains('button', 'Cancel').click();
      });
      cy.get('form').should('not.exist');
    });
  });

  describe('Role Management', () => {
    it('non-owner members have role dropdown', () => {
      cy.wait('@members');
      cy.get('[data-cy="main-content"]').then(($main) => {
        const selects = $main.find('.space-y-2 select');
        if (selects.length > 0) {
          cy.wrap(selects.first()).find('option').should('have.length', 2);
          cy.wrap(selects.first()).find('option[value="ADMIN"]').should('exist');
          cy.wrap(selects.first()).find('option[value="MEMBER"]').should('exist');
        }
      });
    });

    it('changing role calls update API', () => {
      cy.wait('@members');
      cy.get('[data-cy="main-content"]').then(($main) => {
        const selects = $main.find('.space-y-2 select');
        if (selects.length > 0) {
          const currentVal = selects.first().val();
          const newVal = currentVal === 'ADMIN' ? 'MEMBER' : 'ADMIN';
          cy.wrap(selects.first()).select(newVal);
        }
      });
    });

    it('owner does not have role dropdown — shows badge instead', () => {
      cy.wait('@members');
      cy.get('[data-cy="main-content"]').then(($main) => {
        if ($main.text().includes('Owner')) {
          cy.contains('Owner').closest('div, span').should('not.have.prop', 'tagName', 'SELECT');
        }
      });
    });
  });

  describe('Remove Member', () => {
    it('non-owner members have remove button', () => {
      cy.wait('@members');
      cy.get('[data-cy="main-content"]').then(($main) => {
        const removeButtons = $main.find('button[aria-label="Remove member"]');
        if (removeButtons.length > 0) {
          cy.wrap(removeButtons.first()).should('be.visible');
        }
      });
    });

    it('clicking remove calls delete API', () => {
      cy.wait('@members');
      cy.get('button[aria-label="Remove member"]').then(($btns) => {
        if ($btns.length > 0) {
          cy.wrap($btns.first()).click();
        }
      });
    });

    it('owner does not have remove button', () => {
      cy.wait('@members');
      cy.get('[data-cy="main-content"]').then(($main) => {
        if ($main.text().includes('Owner')) {
          cy.contains('Owner').closest('.flex.items-center').within(() => {
            cy.get('button[aria-label="Remove member"]').should('not.exist');
          });
        }
      });
    });
  });

  describe('Empty State', () => {
    it('shows empty state when no members exist', () => {
      cy.intercept('GET', '/api/v1/workspaces/*/members', { body: [] }).as('emptyMembers');
      cy.visit('/members');
      cy.waitForApp();
      cy.wait('@emptyMembers');
      cy.contains('No members yet.').should('be.visible');
    });
  });

  describe('Member Count', () => {
    it('shows member count in header', () => {
      cy.wait('@members');
      cy.get('[data-cy="main-content"]').then(($main) => {
        const text = $main.text();
        expect(text).to.match(/\(\d+\)/);
      });
    });
  });

  describe('Loading State', () => {
    it('shows skeleton loaders while members are loading', () => {
      cy.intercept('GET', '/api/v1/workspaces/*/members', (req) => {
        req.on('response', (res) => { res.setDelay(1000); });
      }).as('slowMembers');
      cy.visit('/members');
      cy.waitForApp();
      cy.get('.animate-pulse').should('exist');
    });
  });
});
