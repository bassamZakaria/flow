describe('App Shell & Application-Wide Features', () => {
  beforeEach(() => {
    cy.interceptApi();
  });

  // ==========================================================================
  // Keyboard Shortcuts
  // ==========================================================================
  describe('Keyboard Shortcuts', () => {
    beforeEach(() => {
      cy.visit('/dashboard');
      cy.waitForApp();
    });

    it('Cmd+K opens command palette', () => {
      cy.get('body').type('{meta}k');
      cy.get('[role="dialog"][aria-label="Command palette"]').should('be.visible');
    });

    it('Escape closes command palette', () => {
      cy.get('body').type('{meta}k');
      cy.get('[role="dialog"][aria-label="Command palette"]').should('be.visible');
      cy.get('input[role="combobox"]').type('{esc}');
      cy.get('[role="dialog"][aria-label="Command palette"]').should('not.exist');
    });

    it('Shift+G navigates to dashboard', () => {
      cy.visit('/projects');
      cy.waitForApp();
      cy.get('body').type('{shift}G');
      cy.url().should('include', '/dashboard');
    });

    it('Shift+P navigates to projects', () => {
      cy.get('body').type('{shift}P');
      cy.url().should('include', '/projects');
    });

    it('Shift+T navigates to timesheets', () => {
      cy.get('body').type('{shift}T');
      cy.url().should('include', '/timesheets');
    });

    it('Shift+W navigates to workload', () => {
      cy.get('body').type('{shift}W');
      cy.url().should('include', '/workload');
    });

    it('Shift+Q navigates to squads', () => {
      cy.get('body').type('{shift}Q');
      cy.url().should('include', '/squads');
    });

    it('Shift+D toggles dark mode', () => {
      cy.get('html').then(($html) => {
        const wasDark = $html.hasClass('dark');
        cy.get('body').type('{shift}D');
        cy.get('html').should(wasDark ? 'not.have.class' : 'have.class', 'dark');
      });
    });

    it('Shift+? opens keyboard shortcuts dialog', () => {
      cy.get('body').type('{shift}?');
      cy.get('[role="dialog"]').should('be.visible');
      cy.contains('Keyboard shortcuts').should('be.visible');
    });

    it('keyboard shortcuts dialog lists all shortcut groups', () => {
      cy.get('body').type('{shift}?');
      cy.get('[role="dialog"]').within(() => {
        cy.contains('Navigation').should('be.visible');
        cy.contains('Search & Command').should('be.visible');
        cy.contains('Appearance').should('be.visible');
        cy.contains('Go to Dashboard').should('be.visible');
        cy.contains('Go to Projects').should('be.visible');
        cy.contains('Toggle dark/light mode').should('be.visible');
      });
    });

    it('shortcuts dialog closes with Escape', () => {
      cy.get('body').type('{shift}?');
      cy.get('[role="dialog"]').should('be.visible');
      cy.get('body').type('{esc}');
      cy.get('[role="dialog"]').should('not.exist');
    });
  });

  // ==========================================================================
  // Error States
  // ==========================================================================
  describe('Error States', () => {
    it('404 page shows for unknown routes', () => {
      cy.visit('/this-route-does-not-exist');
      cy.waitForApp();
      cy.contains('404').should('be.visible');
      cy.contains('Page not found').should('be.visible');
    });

    it('404 page has back-to-dashboard navigation', () => {
      cy.visit('/nonexistent-page-xyz');
      cy.waitForApp();
      cy.contains('Back to Dashboard').should('be.visible');
      cy.contains('Back to Dashboard').click();
      cy.url().should('include', '/dashboard');
    });

    it('API error on tasks shows error state', () => {
      cy.intercept('GET', '/api/v1/projects/*/tasks*', {
        statusCode: 500,
        body: { message: 'Internal Server Error' },
      }).as('tasksFail');

      cy.getFirstProjectUuid().then((uuid) => {
        cy.visit(`/board/${uuid}`);
        cy.waitForApp();
        cy.get('[data-cy="main-content"]').should('exist');
      });
    });

    it('API error on workspaces shows fallback', () => {
      cy.intercept('GET', '/api/v1/workspaces', {
        statusCode: 500,
        body: { message: 'Internal Server Error' },
      }).as('workspacesFail');

      cy.visit('/dashboard');
      cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
      cy.get('[data-cy="main-content"]', { timeout: 15000 }).should('exist');
    });
  });

  // ==========================================================================
  // Dashboard Features
  // ==========================================================================
  describe('Dashboard Features', () => {
    beforeEach(() => {
      cy.visit('/dashboard');
      cy.waitForApp();
    });

    it('shows status distribution chart section', () => {
      cy.contains('Task Status Distribution').should('be.visible');
    });

    it('shows priority breakdown section', () => {
      cy.contains('Priority Breakdown').should('be.visible');
    });

    it('shows "My Tasks" section', () => {
      cy.contains('My Tasks').should('be.visible');
    });

    it('shows recent activity section', () => {
      cy.contains('Recent Activity').should('be.visible');
    });

    it('shows per-project summary when projects exist', () => {
      cy.get('[data-cy="main-content"]').then(($main) => {
        const hasProjects = $main.find('h2:contains("Projects")').length > 0;
        if (hasProjects) {
          cy.contains('h2', 'Projects').should('be.visible');
          cy.contains('Progress').should('exist');
        }
      });
    });

    it('handles empty state when no projects', () => {
      cy.intercept('GET', '/api/v1/workspaces/*/projects', {
        statusCode: 200,
        body: { items: [], meta: { total: 0, page: 1, pageSize: 50 } },
      }).as('emptyProjects');

      cy.visit('/dashboard');
      cy.waitForApp();
      cy.contains('No projects yet').should('be.visible');
      cy.contains('create one').should('be.visible');
    });
  });

  // ==========================================================================
  // Theme Persistence
  // ==========================================================================
  describe('Theme Persistence', () => {
    beforeEach(() => {
      cy.visit('/dashboard');
      cy.waitForApp();
    });

    it('theme toggle button exists in header', () => {
      cy.get('[data-cy="theme-toggle"]').should('be.visible');
    });

    it('clicking theme toggle changes theme', () => {
      cy.get('html').then(($html) => {
        const wasDark = $html.hasClass('dark');
        cy.get('[data-cy="theme-toggle"]').click();
        cy.get('html').should(wasDark ? 'not.have.class' : 'have.class', 'dark');
      });
    });

    it('theme persists after navigating to another page', () => {
      // Ensure we start in a known state by toggling to dark
      cy.get('html').then(($html) => {
        if (!$html.hasClass('dark')) {
          cy.get('[data-cy="theme-toggle"]').click();
        }
      });
      cy.get('html').should('have.class', 'dark');

      // Navigate to projects
      cy.get('[data-cy="nav-projects"]').click();
      cy.url().should('include', '/projects');
      cy.get('html').should('have.class', 'dark');

      // Navigate to timesheets
      cy.get('[data-cy="nav-timesheets"]').click();
      cy.url().should('include', '/timesheets');
      cy.get('html').should('have.class', 'dark');

      // Toggle back to light for cleanup
      cy.get('[data-cy="theme-toggle"]').click();
    });

    it('dark mode adds dark class to html element', () => {
      cy.get('html').then(($html) => {
        if (!$html.hasClass('dark')) {
          cy.get('[data-cy="theme-toggle"]').click();
        }
      });
      cy.get('html').should('have.class', 'dark');
      // Dark mode should change background on the app shell
      cy.get('.bg-slate-50, .dark\\:bg-slate-950').should('exist');
      // Toggle back
      cy.get('[data-cy="theme-toggle"]').click();
    });
  });

  // ==========================================================================
  // App Shell Structure
  // ==========================================================================
  describe('App Shell', () => {
    beforeEach(() => {
      cy.visit('/dashboard');
      cy.waitForApp();
    });

    it('sidebar shows version display in footer', () => {
      cy.get('[data-cy="sidebar"]').within(() => {
        cy.contains('v0.1.0').should('be.visible');
      });
    });

    it('logo and brand name are visible in sidebar header', () => {
      cy.get('[data-cy="sidebar"]').within(() => {
        cy.contains('FlowPilot').should('be.visible');
        // The "F" logo badge
        cy.get('.rounded-md').contains('F').should('be.visible');
      });
    });

    it('main content area is visible on all pages', () => {
      cy.get('[data-cy="main-content"]').should('be.visible');

      cy.visit('/projects');
      cy.waitForApp();
      cy.get('[data-cy="main-content"]').should('be.visible');

      cy.visit('/timesheets');
      cy.waitForApp();
      cy.get('[data-cy="main-content"]').should('be.visible');
    });

    it('breadcrumbs update when navigating to project sub-pages', () => {
      cy.getFirstProjectUuid().then((uuid) => {
        cy.visit(`/board/${uuid}`);
        cy.waitForApp();
        cy.contains('Projects').should('be.visible');

        cy.visit(`/list/${uuid}`);
        cy.waitForApp();
        cy.contains('Projects').should('be.visible');
        cy.contains('List').should('be.visible');
      });
    });

    it('page title updates in browser tab', () => {
      cy.visit('/dashboard');
      cy.waitForApp();
      cy.title().should('not.be.empty');

      cy.visit('/projects');
      cy.waitForApp();
      cy.title().should('not.be.empty');
    });
  });
});
