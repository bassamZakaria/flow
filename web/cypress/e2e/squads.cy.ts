describe('Squads Page', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/squads');
    cy.waitForApp();
  });

  it('renders the squads page', () => {
    cy.contains('h1', 'Squads').should('be.visible');
    cy.contains('rename, reparent, and manage members').should('be.visible');
  });

  it('shows New Squad button', () => {
    cy.get('[data-cy="new-squad-button"]').should('be.visible');
  });

  it('opens create squad dialog', () => {
    cy.get('[data-cy="new-squad-button"]').click();
    cy.get('[role="dialog"]').contains('Create Squad').should('be.visible');
  });

  it('create dialog has name, description, and color picker', () => {
    cy.get('[data-cy="new-squad-button"]').click();
    cy.get('[role="dialog"]').within(() => {
      cy.contains('Name').should('be.visible');
      cy.contains('Description').should('be.visible');
      cy.contains('Color').should('be.visible');
    });
  });

  it('creates a new squad', () => {
    cy.get('[data-cy="new-squad-button"]').click();
    cy.get('[role="dialog"]').find('input').first().type('E2E Squad');
    cy.get('[role="dialog"]').contains('button', 'Create').click();
    cy.wait('@createSquad').its('response.statusCode').should('be.oneOf', [200, 201]);
  });

  it('renders the squad tree-table when squads exist', () => {
    cy.wait('@squadsTree').then((interception) => {
      const items = interception.response?.body?.items ?? [];
      if (items.length === 0) return;
      cy.get('[data-cy="squad-tree-table"]').should('be.visible');
      cy.get('[data-cy="squad-row"]').should('have.length.greaterThan', 0);
    });
  });

  it('toggles a squad row to reveal members', () => {
    cy.wait('@squadsTree').then((interception) => {
      const items = interception.response?.body?.items ?? [];
      if (items.length === 0) return;
      cy.get('[data-cy="squad-row-toggle"]').first().click();
      cy.get('[aria-expanded="true"]').should('exist');
    });
  });

  it('opens the row action menu', () => {
    cy.wait('@squadsTree').then((interception) => {
      const items = interception.response?.body?.items ?? [];
      if (items.length === 0) return;
      cy.get('[data-cy="squad-row"]').first().trigger('mouseover');
      cy.get('[data-cy="squad-row-menu"]').first().click({ force: true });
      cy.contains('Add member').should('be.visible');
      cy.contains('Top level').should('be.visible');
      cy.contains('Delete squad').should('be.visible');
    });
  });

  it('starts inline rename on double-click', () => {
    cy.wait('@squadsTree').then((interception) => {
      const items = interception.response?.body?.items ?? [];
      if (items.length === 0) return;
      cy.get('[data-cy="squad-row-name"]').first().dblclick();
      cy.get('[data-cy="squad-rename-input"]').should('be.focused');
      cy.focused().type('{esc}');
      cy.get('[data-cy="squad-rename-input"]').should('not.exist');
    });
  });

  it('commits inline rename on Enter', () => {
    cy.wait('@squadsTree').then((interception) => {
      const items = interception.response?.body?.items ?? [];
      if (items.length === 0) return;
      cy.get('[data-cy="squad-row-name"]').first().dblclick();
      cy.get('[data-cy="squad-rename-input"]').type(' Renamed{enter}');
      cy.wait('@updateSquad').its('request.body.name').should('contain', 'Renamed');
    });
  });

  it('moves a squad to top level via the menu', () => {
    cy.wait('@squadsTree').then((interception) => {
      const items = interception.response?.body?.items ?? [];
      const child = items.find((s: { parentId: number | null }) => s.parentId != null);
      if (!child) return;
      cy.get(`[data-squad-uuid="${child.uuid}"]`).trigger('mouseover');
      cy.get(`[data-squad-uuid="${child.uuid}"] [data-cy="squad-row-menu"]`).click({
        force: true,
      });
      cy.get('[data-cy="squad-move-top-level"]').click();
      cy.wait('@updateSquad').its('request.body.parentUuid').should('equal', null);
    });
  });

  it('opens add-member popover from the row menu', () => {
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

  it('shows toast undo after removing a member and restores them', () => {
    cy.wait('@squadsTree').then((interception) => {
      const items = interception.response?.body?.items ?? [];
      if (items.length === 0) return;
      cy.get('[data-cy="squad-row-toggle"]').first().click();
      cy.get('[data-cy="squad-member-row"]').then(($rows) => {
        if ($rows.length === 0) return;
        cy.wrap($rows.first()).trigger('mouseover');
        cy.get('[data-cy="squad-member-remove"]').first().click({ force: true });
        cy.wait('@removeSquadMember');
        cy.contains('Undo').should('be.visible').click();
        cy.wait('@addSquadMember');
      });
    });
  });

  it('shows "Show N more" link when an expanded squad has more than 50 members', () => {
    cy.wait('@squadsTree').then((interception) => {
      const items = interception.response?.body?.items ?? [];
      if (items.length === 0) return;
      cy.get('[data-cy="squad-row-toggle"]').first().click();
      cy.get('body').then(($body) => {
        if ($body.find('[data-cy="squad-show-more"]').length === 0) return;
        cy.get('[data-cy="squad-show-more"]').first().should('contain.text', 'Show').click();
        cy.get('[data-cy="squad-show-more"]').should('not.exist');
      });
    });
  });
});
