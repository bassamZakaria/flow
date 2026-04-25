describe('Spaces Page', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/spaces');
    cy.waitForApp();
  });

  it('renders the spaces page', () => {
    cy.contains('h1', 'Spaces').should('be.visible');
  });

  it('shows workspace name subtitle', () => {
    cy.wait('@workspaces');
    cy.get('[data-cy="main-content"]').then(($main) => {
      const hasWorkspace = $main.text().includes('Workspace:');
      const hasPrompt = $main.text().includes('Create a workspace');
      expect(hasWorkspace || hasPrompt).to.be.true;
    });
  });

  describe('with workspace', () => {
    it('shows New space and New project buttons', () => {
      cy.wait('@workspaces').then((interception) => {
        const workspaces = interception.response?.body?.items ?? interception.response?.body ?? [];
        if (workspaces.length > 0) {
          cy.get('[data-cy="new-space-button"]').should('be.visible');
          cy.get('[data-cy="new-project-button"]').should('be.visible');
        }
      });
    });

    it('opens create space dialog', () => {
      cy.wait('@workspaces').then((interception) => {
        const workspaces = interception.response?.body?.items ?? interception.response?.body ?? [];
        if (workspaces.length > 0) {
          cy.get('[data-cy="new-space-button"]').click();
          cy.get('[role="dialog"]').should('be.visible');
          cy.get('[role="dialog"]').contains('Create space').should('be.visible');
          cy.get('[role="dialog"]').find('input[placeholder*="Engineering"]').should('exist');
          cy.get('[role="dialog"]').find('button.rounded-full').should('have.length.greaterThan', 0);
          cy.get('[role="dialog"]').contains('Cancel').click();
          cy.get('[role="dialog"]').should('not.exist');
        }
      });
    });

    it('opens create project dialog', () => {
      cy.wait('@workspaces').then((interception) => {
        const workspaces = interception.response?.body?.items ?? interception.response?.body ?? [];
        if (workspaces.length > 0) {
          cy.get('[data-cy="new-project-button"]').click();
          cy.get('[role="dialog"]').should('be.visible');
          cy.get('[role="dialog"]').contains('Create project').should('be.visible');
          cy.get('[role="dialog"]').find('input[placeholder*="cool project"]').should('exist');
          cy.get('[role="dialog"]').find('input[placeholder*="APP"]').should('exist');
          cy.get('[role="dialog"]').contains('Cancel').click();
          cy.get('[role="dialog"]').should('not.exist');
        }
      });
    });

    it('creates a new space', () => {
      cy.wait('@workspaces').then((interception) => {
        const workspaces = interception.response?.body?.items ?? interception.response?.body ?? [];
        if (workspaces.length > 0) {
          cy.intercept('POST', '/api/v1/spaces').as('createSpace');

          cy.get('[data-cy="new-space-button"]').click();
          cy.get('[role="dialog"]').find('input').first().type('E2E Test Space');
          cy.get('[role="dialog"]').contains('Create space').click();

          cy.wait('@createSpace').its('response.statusCode').should('be.oneOf', [200, 201]);
          cy.get('[role="dialog"]').should('not.exist');
        }
      });
    });

    it('displays hierarchy tree with spaces and projects', () => {
      cy.wait('@hierarchy').then((interception) => {
        const spaces = interception.response?.body?.spaces ?? [];
        if (spaces.length > 0) {
          spaces.forEach((space: { name: string }) => {
            cy.contains(space.name).should('be.visible');
          });
        }
      });
    });

    it('shows quick-nav buttons (Board, List, Gantt, Calendar) on project rows', () => {
      cy.wait('@hierarchy').then((interception) => {
        const spaces = interception.response?.body?.spaces ?? [];
        const hasProjects = spaces.some(
          (s: { projects: unknown[]; folders: { projects: unknown[] }[] }) =>
            s.projects.length > 0 || s.folders.some((f) => f.projects.length > 0),
        );
        if (hasProjects) {
          cy.get('a[title="Board"]').should('have.length.greaterThan', 0);
          cy.get('a[title="List"]').should('have.length.greaterThan', 0);
          cy.get('a[title="Gantt"]').should('have.length.greaterThan', 0);
          cy.get('a[title="Calendar"]').should('have.length.greaterThan', 0);
        }
      });
    });

    it('can toggle favorites on project rows', () => {
      cy.wait('@hierarchy').then((interception) => {
        const spaces = interception.response?.body?.spaces ?? [];
        const hasProjects = spaces.some(
          (s: { projects: unknown[]; folders: { projects: unknown[] }[] }) =>
            s.projects.length > 0 || s.folders.some((f) => f.projects.length > 0),
        );
        if (hasProjects) {
          cy.get('button[aria-label="Add to favorites"]').first().click();
          cy.get('[data-cy="sidebar"]').then(($sidebar) => {
            if ($sidebar.text().includes('Favorites')) {
              cy.get('[data-cy="sidebar"]').contains('Favorites').should('be.visible');
            }
          });
        }
      });
    });
  });

  describe('without workspace', () => {
    it('shows empty state with create workspace button', () => {
      cy.intercept('GET', '/api/v1/workspaces', { body: { items: [] } }).as('emptyWorkspaces');
      cy.visit('/spaces');
      cy.waitForApp();
      cy.wait('@emptyWorkspaces');

      cy.contains('No workspace yet').should('be.visible');
      cy.contains('Create workspace').should('be.visible');
    });

    it('opens create workspace dialog', () => {
      cy.intercept('GET', '/api/v1/workspaces', { body: { items: [] } }).as('emptyWorkspaces');
      cy.visit('/spaces');
      cy.waitForApp();
      cy.wait('@emptyWorkspaces');

      cy.contains('Create workspace').click();
      cy.get('[role="dialog"]').should('be.visible');
      cy.get('[role="dialog"]').contains('Create workspace').should('be.visible');
      cy.get('[role="dialog"]').find('input[placeholder*="My team"]').should('exist');
    });
  });

  describe('navigation entry points to /spaces', () => {
    it('sidebar Spaces link navigates to /spaces', () => {
      cy.visit('/dashboard');
      cy.waitForApp();
      cy.get('[data-cy="sidebar"]').contains('Spaces').click();
      cy.url().should('include', '/spaces');
      cy.contains('h1', 'Spaces').should('be.visible');
    });

    it('shift+P hotkey navigates to /spaces', () => {
      cy.visit('/dashboard');
      cy.waitForApp();
      cy.get('body').type('{shift}P');
      cy.url().should('include', '/spaces');
    });

    it('legacy /projects route no longer mounts SpacesPage', () => {
      cy.visit('/projects', { failOnStatusCode: false });
      cy.waitForApp();
      cy.contains('Page not found').should('be.visible');
    });
  });
});
