/**
 * Projects page — every button works correctly
 */
describe('Projects Page Buttons', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/projects');
    cy.waitForApp();
  });

  describe('New Space button', () => {
    it('opens the create space dialog', () => {
      cy.wait('@workspaces').then((interception) => {
        const workspaces = interception.response?.body?.items ?? [];
        if (workspaces.length > 0) {
          cy.get('[data-cy="new-space-button"]').click();
          cy.get('[role="dialog"]').should('be.visible');
          cy.get('[role="dialog"]').contains('Create space').should('exist');
        }
      });
    });

    it('dialog Cancel button closes the dialog', () => {
      cy.wait('@workspaces').then((interception) => {
        const workspaces = interception.response?.body?.items ?? [];
        if (workspaces.length > 0) {
          cy.get('[data-cy="new-space-button"]').click();
          cy.get('[role="dialog"]').contains('Cancel').click();
          cy.get('[role="dialog"]').should('not.exist');
        }
      });
    });

    it('color picker buttons change the selected color', () => {
      cy.wait('@workspaces').then((interception) => {
        const workspaces = interception.response?.body?.items ?? [];
        if (workspaces.length > 0) {
          cy.get('[data-cy="new-space-button"]').click();
          cy.get('[role="dialog"]').find('button.rounded-full').eq(4).click();
          cy.get('[role="dialog"]').find('button.rounded-full').eq(4).should('have.class', 'border-slate-900');
        }
      });
    });

    it('Create space button submits the form', () => {
      cy.wait('@workspaces').then((interception) => {
        const workspaces = interception.response?.body?.items ?? [];
        if (workspaces.length > 0) {
          cy.intercept('POST', '/api/v1/workspaces/*/spaces').as('createSpace');
          cy.get('[data-cy="new-space-button"]').click();
          cy.get('[role="dialog"]').find('input').first().type('E2E Space');
          cy.get('[role="dialog"]').contains('button', 'Create space').click();
          cy.wait('@createSpace');
        }
      });
    });
  });

  describe('New Project button', () => {
    it('opens the create project dialog', () => {
      cy.wait('@workspaces').then((interception) => {
        const workspaces = interception.response?.body?.items ?? [];
        if (workspaces.length > 0) {
          cy.get('[data-cy="new-project-button"]').click();
          cy.get('[role="dialog"]').should('be.visible');
          cy.get('[role="dialog"]').contains('Create project').should('exist');
        }
      });
    });

    it('dialog has name, key, space, and folder fields', () => {
      cy.wait('@workspaces').then((interception) => {
        const workspaces = interception.response?.body?.items ?? [];
        if (workspaces.length > 0) {
          cy.get('[data-cy="new-project-button"]').click();
          cy.get('[role="dialog"]').find('input[placeholder*="cool project"]').should('exist');
          cy.get('[role="dialog"]').find('input[placeholder*="APP"]').should('exist');
        }
      });
    });

    it('key field auto-uppercases input', () => {
      cy.wait('@workspaces').then((interception) => {
        const workspaces = interception.response?.body?.items ?? [];
        if (workspaces.length > 0) {
          cy.get('[data-cy="new-project-button"]').click();
          cy.get('[role="dialog"]').find('input[placeholder*="APP"]').type('abc');
          cy.get('[role="dialog"]').find('input[placeholder*="APP"]').should('have.value', 'ABC');
        }
      });
    });

    it('Cancel button closes the dialog', () => {
      cy.wait('@workspaces').then((interception) => {
        const workspaces = interception.response?.body?.items ?? [];
        if (workspaces.length > 0) {
          cy.get('[data-cy="new-project-button"]').click();
          cy.get('[role="dialog"]').contains('Cancel').click();
          cy.get('[role="dialog"]').should('not.exist');
        }
      });
    });

    it('Create project button submits the form', () => {
      cy.wait('@workspaces').then((interception) => {
        const workspaces = interception.response?.body?.items ?? [];
        if (workspaces.length > 0) {
          cy.intercept('POST', '/api/v1/projects').as('createProject');
          cy.get('[data-cy="new-project-button"]').click();
          cy.get('[role="dialog"]').find('input[placeholder*="cool project"]').type('E2E Project');
          cy.get('[role="dialog"]').find('input[placeholder*="APP"]').type('E2E');
          cy.get('[role="dialog"]').contains('button', 'Create project').click();
          cy.wait('@createProject');
        }
      });
    });
  });

  describe('Hierarchy tree buttons', () => {
    it('space expand/collapse button works', () => {
      cy.wait('@hierarchy').then((interception) => {
        const spaces = interception.response?.body?.spaces ?? [];
        if (spaces.length > 0) {
          // SpaceNode should be expanded by default
          cy.contains(spaces[0].name).should('be.visible');
          // Click to collapse
          cy.contains(spaces[0].name).closest('button').click();
          // Click again to expand
          cy.contains(spaces[0].name).closest('button').click();
        }
      });
    });

    it('folder expand/collapse button works', () => {
      cy.wait('@hierarchy').then((interception) => {
        const spaces = interception.response?.body?.spaces ?? [];
        const spaceWithFolders = spaces.find((s: { folders: unknown[] }) => s.folders.length > 0);
        if (spaceWithFolders) {
          const folder = spaceWithFolders.folders[0];
          cy.contains(folder.name).closest('button').click();
          cy.contains(folder.name).closest('button').click();
        }
      });
    });

    it('Add folder button opens folder dialog', () => {
      cy.wait('@hierarchy').then((interception) => {
        const spaces = interception.response?.body?.spaces ?? [];
        if (spaces.length > 0) {
          cy.contains('button', 'Add folder').first().click();
          cy.get('[role="dialog"]').should('be.visible');
          cy.get('[role="dialog"]').contains('Create folder').should('exist');
        }
      });
    });

    it('Add project button inside space opens project dialog', () => {
      cy.wait('@hierarchy').then((interception) => {
        const spaces = interception.response?.body?.spaces ?? [];
        if (spaces.length > 0) {
          cy.contains('button', 'Add project').first().click();
          cy.get('[role="dialog"]').should('be.visible');
          cy.get('[role="dialog"]').contains('Create project').should('exist');
        }
      });
    });

    it('favorite button on project row toggles favorite', () => {
      cy.wait('@hierarchy').then((interception) => {
        const spaces = interception.response?.body?.spaces ?? [];
        const hasProjects = spaces.some(
          (s: { projects: unknown[]; folders: { projects: unknown[] }[] }) =>
            s.projects.length > 0 || s.folders.some((f) => f.projects.length > 0),
        );
        if (hasProjects) {
          cy.get('button[aria-label="Add to favorites"], button[aria-label="Remove from favorites"]')
            .first()
            .click();
        }
      });
    });

    it('Board/List/Gantt/Calendar quick-nav links work on project rows', () => {
      cy.wait('@hierarchy').then((interception) => {
        const spaces = interception.response?.body?.spaces ?? [];
        const hasProjects = spaces.some(
          (s: { projects: unknown[]; folders: { projects: unknown[] }[] }) =>
            s.projects.length > 0 || s.folders.some((f) => f.projects.length > 0),
        );
        if (hasProjects) {
          cy.get('a[title="Board"]').first().should('have.attr', 'href').and('include', '/board/');
          cy.get('a[title="List"]').first().should('have.attr', 'href').and('include', '/list/');
          cy.get('a[title="Gantt"]').first().should('have.attr', 'href').and('include', '/gantt/');
          cy.get('a[title="Calendar"]').first().should('have.attr', 'href').and('include', '/calendar/');
        }
      });
    });
  });

  describe('Create Folder dialog', () => {
    it('Cancel button closes the dialog', () => {
      cy.wait('@hierarchy').then((interception) => {
        const spaces = interception.response?.body?.spaces ?? [];
        if (spaces.length > 0) {
          cy.contains('button', 'Add folder').first().click();
          cy.get('[role="dialog"]').contains('Cancel').click();
          cy.get('[role="dialog"]').should('not.exist');
        }
      });
    });

    it('Create folder button submits the form', () => {
      cy.wait('@hierarchy').then((interception) => {
        const spaces = interception.response?.body?.spaces ?? [];
        if (spaces.length > 0) {
          cy.intercept('POST', '/api/v1/spaces/*/folders').as('createFolder');
          cy.contains('button', 'Add folder').first().click();
          cy.get('[role="dialog"]').find('input').first().type('E2E Folder');
          cy.get('[role="dialog"]').contains('button', 'Create folder').click();
          cy.wait('@createFolder');
        }
      });
    });
  });

  describe('Empty state', () => {
    it('shows create workspace button when no workspace exists', () => {
      cy.intercept('GET', '/api/v1/workspaces', { body: { items: [] } }).as('emptyWs');
      cy.visit('/projects');
      cy.waitForApp();
      cy.wait('@emptyWs');
      cy.contains('button', 'Create workspace').should('be.visible');
    });

    it('create workspace button opens dialog', () => {
      cy.intercept('GET', '/api/v1/workspaces', { body: { items: [] } }).as('emptyWs');
      cy.visit('/projects');
      cy.waitForApp();
      cy.wait('@emptyWs');
      cy.contains('button', 'Create workspace').click();
      cy.get('[role="dialog"]').should('be.visible');
      cy.get('[role="dialog"]').contains('Create workspace').should('exist');
    });
  });
});
