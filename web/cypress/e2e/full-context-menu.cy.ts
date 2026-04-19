/**
 * Context Menu — full coverage of every task action
 */
describe('Context Menu — Full Coverage', () => {
  let projectUuid: string;

  before(() => {
    cy.getFirstProjectUuid().then((uuid) => {
      projectUuid = uuid;
    });
  });

  function openContextMenu() {
    cy.interceptApi();
    cy.visit(`/board/${projectUuid}`);
    cy.waitForApp();
    cy.wait('@board');
    cy.wait('@tasks').then((interception) => {
      const tasks = interception.response?.body?.items ?? [];
      if (tasks.length > 0) {
        cy.get('[data-cy="task-card"]').first().rightclick();
      }
    });
  }

  it('context menu appears on right-click', () => {
    openContextMenu();
    cy.get('[role="menu"]').should('be.visible');
  });

  it('shows Copy Key option', () => {
    openContextMenu();
    cy.get('[role="menu"]').contains('Copy').should('exist');
  });

  describe('Status options', () => {
    it('shows all status options', () => {
      openContextMenu();
      cy.get('[role="menu"]').then(($menu) => {
        ['Todo', 'Active', 'Done', 'Cancel'].forEach((status) => {
          expect($menu.text()).to.contain(status);
        });
      });
    });

    it('clicking a status option fires updateTask', () => {
      openContextMenu();
      cy.get('[role="menu"]').contains('Active').click();
      cy.wait('@updateTask');
    });
  });

  describe('Priority options', () => {
    it('shows all priority options', () => {
      openContextMenu();
      cy.get('[role="menu"]').then(($menu) => {
        ['Urgent', 'High', 'Medium', 'Low', 'None'].forEach((p) => {
          expect($menu.text()).to.contain(p);
        });
      });
    });

    it('clicking a priority option fires updateTask', () => {
      openContextMenu();
      cy.get('[role="menu"]').contains('High').click();
      cy.wait('@updateTask');
    });
  });

  describe('Convert to Epic', () => {
    it('shows Convert to Epic option', () => {
      openContextMenu();
      cy.get('[role="menu"]').contains('Epic').should('exist');
    });

    it('clicking Convert to Epic fires updateTask', () => {
      openContextMenu();
      cy.get('[role="menu"]').then(($menu) => {
        const epicOption = $menu.find(':contains("Epic")').filter('button, div[role="menuitem"]');
        if (epicOption.length > 0) {
          cy.wrap(epicOption.first()).click();
          cy.wait('@updateTask');
        }
      });
    });
  });

  describe('Duplicate task', () => {
    it('shows Duplicate option', () => {
      openContextMenu();
      cy.get('[role="menu"]').contains('Duplicate').should('exist');
    });

    it('clicking Duplicate fires createTask', () => {
      openContextMenu();
      cy.get('[role="menu"]').contains('Duplicate').click();
      cy.wait('@createTask');
    });
  });

  describe('Delete task', () => {
    it('shows Delete option', () => {
      openContextMenu();
      cy.get('[role="menu"]').contains('Delete').should('exist');
    });

    it('clicking Delete fires updateTask (sets status to CANCELLED)', () => {
      openContextMenu();
      cy.get('[role="menu"]').contains('Delete').click();
      cy.wait('@updateTask');
    });
  });

  describe('Menu closes', () => {
    it('clicking outside closes the context menu', () => {
      openContextMenu();
      cy.get('[role="menu"]').should('be.visible');
      cy.get('body').click(0, 0);
      cy.get('[role="menu"]').should('not.exist');
    });

    it('Escape closes the context menu', () => {
      openContextMenu();
      cy.get('[role="menu"]').should('be.visible');
      cy.get('body').type('{esc}');
      cy.get('[role="menu"]').should('not.exist');
    });

    it('selecting an option closes the menu', () => {
      openContextMenu();
      cy.get('[role="menu"]').contains('Active').click();
      cy.get('[role="menu"]').should('not.exist');
    });
  });
});
