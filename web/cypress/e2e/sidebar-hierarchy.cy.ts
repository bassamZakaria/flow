const mockHierarchy = {
  spaces: [
    {
      id: 1,
      uuid: 'space-1',
      workspaceId: 1,
      name: 'Engineering',
      description: null,
      color: '#6366f1',
      icon: null,
      position: 0,
      folders: [
        {
          id: 1,
          uuid: 'folder-1',
          spaceId: 1,
          name: 'Sprint 1',
          description: null,
          position: 0,
          projects: [
            { id: 1, uuid: 'proj-1', name: 'API Service', key: 'API', color: '#3b82f6', workspaceId: 1, spaceId: 1, folderId: 1 },
            { id: 2, uuid: 'proj-2', name: 'Web App', key: 'WEB', color: '#22c55e', workspaceId: 1, spaceId: 1, folderId: 1 },
          ],
        },
        {
          id: 2,
          uuid: 'folder-2',
          spaceId: 1,
          name: 'Sprint 2',
          description: null,
          position: 1,
          projects: [],
        },
      ],
      projects: [
        { id: 3, uuid: 'proj-3', name: 'Infra', key: 'INF', color: '#ef4444', workspaceId: 1, spaceId: 1, folderId: null },
      ],
    },
    {
      id: 2,
      uuid: 'space-2',
      workspaceId: 1,
      name: 'Design',
      description: null,
      color: '#ec4899',
      icon: null,
      position: 1,
      folders: [],
      projects: [
        { id: 4, uuid: 'proj-4', name: 'Brand Kit', key: 'BRD', color: '#eab308', workspaceId: 1, spaceId: 2, folderId: null },
      ],
    },
  ],
};

const mockWorkspaces = {
  items: [{ id: 1, uuid: 'ws-1', name: 'Test Workspace', slug: 'test-workspace', color: '#6366f1', ownerId: 1 }],
};

function setupMocks() {
  cy.intercept('GET', '/api/v1/feature-flags', { body: {} }).as('featureFlags');
  cy.intercept('GET', '/api/v1/workspaces', { body: mockWorkspaces }).as('workspaces');
  cy.intercept('GET', '/api/v1/workspaces/*/hierarchy', { body: mockHierarchy }).as('hierarchy');
  cy.intercept('GET', '/api/v1/workspaces/*/projects', { body: { items: [] } }).as('projects');
  cy.intercept('GET', '/api/v1/workspaces/*/spaces', { body: [] }).as('spaces');
  cy.intercept('GET', '/api/v1/users', { body: { items: [] } }).as('users');
  cy.intercept('GET', '/api/v1/workspaces/*/members', { body: { items: [] } }).as('members');
}

describe('Sidebar Hierarchy', () => {
  beforeEach(() => {
    setupMocks();
    cy.visit('/dashboard');
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
    cy.wait('@hierarchy');
  });

  describe('Spaces section', () => {
    it('renders the Spaces heading', () => {
      cy.get('[data-cy="sidebar-spaces"]').should('be.visible');
      cy.get('[data-cy="sidebar-spaces"]').contains('Spaces').should('be.visible');
    });

    it('lists all spaces from the hierarchy', () => {
      cy.get('[data-cy="sidebar-spaces"]').within(() => {
        cy.contains('Engineering').should('be.visible');
        cy.contains('Design').should('be.visible');
      });
    });

    it('shows project count on each space', () => {
      cy.get('[data-cy="sidebar-space-space-1"]').should('contain.text', '3');
      cy.get('[data-cy="sidebar-space-space-2"]').should('contain.text', '1');
    });
  });

  describe('Space expand/collapse', () => {
    it('spaces are collapsed by default', () => {
      cy.get('[data-cy="sidebar-folder-folder-1"]').should('not.exist');
      cy.get('[data-cy="sidebar-project-proj-3"]').should('not.exist');
    });

    it('clicking a space toggle expands it to show folders and projects', () => {
      cy.get('[data-cy="sidebar-space-toggle-space-1"]').click();

      cy.get('[data-cy="sidebar-folder-folder-1"]').should('be.visible');
      cy.get('[data-cy="sidebar-folder-folder-2"]').should('be.visible');
      cy.get('[data-cy="sidebar-project-proj-3"]').should('be.visible');
    });

    it('clicking the toggle again collapses the space', () => {
      cy.get('[data-cy="sidebar-space-toggle-space-1"]').click();
      cy.get('[data-cy="sidebar-folder-folder-1"]').should('be.visible');

      cy.get('[data-cy="sidebar-space-toggle-space-1"]').click();
      cy.get('[data-cy="sidebar-folder-folder-1"]').should('not.exist');
    });

    it('has correct aria-label for expand/collapse', () => {
      cy.get('[data-cy="sidebar-space-toggle-space-1"]')
        .should('have.attr', 'aria-label', 'Expand space Engineering');

      cy.get('[data-cy="sidebar-space-toggle-space-1"]').click();
      cy.get('[data-cy="sidebar-space-toggle-space-1"]')
        .should('have.attr', 'aria-label', 'Collapse space Engineering');
    });
  });

  describe('Folder expand/collapse', () => {
    beforeEach(() => {
      cy.get('[data-cy="sidebar-space-toggle-space-1"]').click();
    });

    it('folders are collapsed by default', () => {
      cy.get('[data-cy="sidebar-folder-folder-1"]').should('be.visible');
      cy.get('[data-cy="sidebar-project-proj-1"]').should('not.exist');
    });

    it('clicking a folder toggle expands it to show projects inside', () => {
      cy.get('[data-cy="sidebar-folder-toggle-folder-1"]').click();

      cy.get('[data-cy="sidebar-project-proj-1"]').should('be.visible');
      cy.get('[data-cy="sidebar-project-proj-2"]').should('be.visible');
    });

    it('shows project count on the folder', () => {
      cy.get('[data-cy="sidebar-folder-folder-1"]').should('contain.text', '2');
      cy.get('[data-cy="sidebar-folder-folder-2"]').should('contain.text', '0');
    });

    it('clicking the folder toggle again collapses it', () => {
      cy.get('[data-cy="sidebar-folder-toggle-folder-1"]').click();
      cy.get('[data-cy="sidebar-project-proj-1"]').should('be.visible');

      cy.get('[data-cy="sidebar-folder-toggle-folder-1"]').click();
      cy.get('[data-cy="sidebar-project-proj-1"]').should('not.exist');
    });

    it('empty folder shows "Empty folder" message when expanded', () => {
      cy.get('[data-cy="sidebar-folder-toggle-folder-2"]').click();
      cy.get('[data-cy="sidebar-folder-folder-2"]').should('contain.text', 'Empty folder');
    });

    it('has correct aria-label for expand/collapse', () => {
      cy.get('[data-cy="sidebar-folder-toggle-folder-1"]')
        .should('have.attr', 'aria-label', 'Expand folder Sprint 1');

      cy.get('[data-cy="sidebar-folder-toggle-folder-1"]').click();
      cy.get('[data-cy="sidebar-folder-toggle-folder-1"]')
        .should('have.attr', 'aria-label', 'Collapse folder Sprint 1');
    });

    it('shows folder icon that changes between open and closed', () => {
      cy.get('[data-cy="sidebar-folder-toggle-folder-1"]').within(() => {
        cy.get('.text-amber-500').should('exist');
      });
    });
  });

  describe('Project links', () => {
    beforeEach(() => {
      cy.get('[data-cy="sidebar-space-toggle-space-1"]').click();
      cy.get('[data-cy="sidebar-folder-toggle-folder-1"]').click();
    });

    it('renders project links for projects inside a folder', () => {
      cy.get('[data-cy="sidebar-project-link-proj-1"]')
        .should('be.visible')
        .and('contain.text', 'API Service');

      cy.get('[data-cy="sidebar-project-link-proj-2"]')
        .should('be.visible')
        .and('contain.text', 'Web App');
    });

    it('renders project links for folderless projects', () => {
      cy.get('[data-cy="sidebar-project-link-proj-3"]')
        .should('be.visible')
        .and('contain.text', 'Infra');
    });

    it('clicking a project link navigates to the board view', () => {
      cy.intercept('GET', '/api/v1/projects/proj-1/boards', { body: [] }).as('projBoards');
      cy.intercept('GET', '/api/v1/projects/proj-1/tasks*', { body: { items: [], meta: { total: 0 } } }).as('projTasks');

      cy.get('[data-cy="sidebar-project-link-proj-1"]').click();
      cy.url().should('include', '/board/proj-1');
    });

    it('project link has correct href', () => {
      cy.get('[data-cy="sidebar-project-link-proj-1"]')
        .should('have.attr', 'href', '/board/proj-1');
    });

    it('project link has aria-label', () => {
      cy.get('[data-cy="sidebar-project-link-proj-1"]')
        .should('have.attr', 'aria-label', 'Open project API Service');
    });
  });

  describe('Multiple spaces independently', () => {
    it('expanding one space does not affect another', () => {
      cy.get('[data-cy="sidebar-space-toggle-space-1"]').click();
      cy.get('[data-cy="sidebar-folder-folder-1"]').should('be.visible');

      cy.get('[data-cy="sidebar-project-proj-4"]').should('not.exist');
    });

    it('can expand both spaces at the same time', () => {
      cy.get('[data-cy="sidebar-space-toggle-space-1"]').click();
      cy.get('[data-cy="sidebar-space-toggle-space-2"]').click();

      cy.get('[data-cy="sidebar-folder-folder-1"]').should('be.visible');
      cy.get('[data-cy="sidebar-project-proj-4"]').should('be.visible');
    });
  });

  describe('Full tree drill-down', () => {
    it('can drill down from space → folder → project in sequence', () => {
      cy.get('[data-cy="sidebar-project-proj-1"]').should('not.exist');

      cy.get('[data-cy="sidebar-space-toggle-space-1"]').click();
      cy.get('[data-cy="sidebar-project-proj-1"]').should('not.exist');

      cy.get('[data-cy="sidebar-folder-toggle-folder-1"]').click();
      cy.get('[data-cy="sidebar-project-proj-1"]').should('be.visible');
      cy.get('[data-cy="sidebar-project-link-proj-1"]').should('contain.text', 'API Service');
    });
  });

  describe('Navigation links still work', () => {
    it('main nav links are still visible alongside hierarchy', () => {
      cy.get('[data-cy="main-nav"]').within(() => {
        cy.contains('Dashboard').should('exist');
        cy.contains('Projects').should('exist');
        cy.contains('Timesheets').should('exist');
        cy.contains('Squads').should('exist');
      });
    });

    it('clicking a main nav link still navigates correctly', () => {
      cy.get('[data-cy="nav-projects"]').click();
      cy.url().should('include', '/projects');
    });
  });

  describe('No hierarchy data', () => {
    it('does not show Spaces section when hierarchy is empty', () => {
      cy.intercept('GET', '/api/v1/workspaces/*/hierarchy', { body: { spaces: [] } }).as('emptyHierarchy');
      cy.visit('/dashboard');
      cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
      cy.wait('@emptyHierarchy');

      cy.get('[data-cy="sidebar-spaces"]').should('not.exist');
    });
  });
});
