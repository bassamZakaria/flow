/**
 * App Shell — every header/layout button works correctly
 */
describe('App Shell Buttons', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/dashboard');
    cy.waitForApp();
  });

  describe('Search button', () => {
    it('opens the command palette on click', () => {
      cy.get('[data-cy="search-button"]').click();
      cy.get('[data-cy="command-palette"]').should('be.visible');
    });

    it('command palette closes with Escape', () => {
      cy.get('[data-cy="search-button"]').click();
      cy.get('[data-cy="command-palette"]').should('be.visible');
      cy.get('body').type('{esc}');
      cy.get('[data-cy="command-palette"]').should('not.exist');
    });

    it('Cmd+K opens command palette', () => {
      cy.get('body').type('{meta}k');
      cy.get('[data-cy="command-palette"]').should('be.visible');
    });
  });

  describe('Theme toggle button', () => {
    it('toggles between light and dark mode', () => {
      cy.get('[data-cy="theme-toggle"]').click();
      cy.get('html').then(($html) => {
        const isDark = $html.hasClass('dark');
        // Click again to toggle back
        cy.get('[data-cy="theme-toggle"]').click();
        if (isDark) {
          cy.get('html').should('not.have.class', 'dark');
        } else {
          cy.get('html').should('have.class', 'dark');
        }
      });
    });

    it('has correct aria-label', () => {
      cy.get('[data-cy="theme-toggle"]').should('have.attr', 'aria-label').and('match', /Switch to (light|dark) mode/);
    });
  });

  describe('High contrast toggle button', () => {
    it('toggles high contrast mode', () => {
      cy.get('button[aria-label*="high contrast"], button[aria-label*="High contrast"]').then(($btn) => {
        if ($btn.length > 0) {
          cy.wrap($btn.first()).click();
          cy.wrap($btn.first()).should('have.attr', 'aria-pressed');
        }
      });
    });
  });

  describe('User menu button', () => {
    it('opens user menu dropdown', () => {
      cy.get('[data-cy="user-menu-button"]').click();
      cy.contains('Profile & Preferences').should('be.visible');
    });

    it('Profile & Preferences navigates to profile page', () => {
      cy.get('[data-cy="user-menu-button"]').click();
      cy.contains('Profile & Preferences').click();
      cy.url().should('include', '/profile');
    });

    it('menu closes when clicking outside', () => {
      cy.get('[data-cy="user-menu-button"]').click();
      cy.contains('Profile & Preferences').should('be.visible');
      cy.get('[data-cy="main-content"]').click({ force: true });
      cy.contains('Profile & Preferences').should('not.exist');
    });
  });

  describe('Keyboard shortcuts button', () => {
    it('opens the shortcuts dialog', () => {
      cy.get('button[aria-label="Keyboard shortcuts"]').then(($btn) => {
        if ($btn.length > 0) {
          cy.wrap($btn.first()).click();
          cy.get('[role="dialog"]').should('be.visible');
          cy.get('[role="dialog"]').contains('Keyboard Shortcuts').should('exist');
        }
      });
    });

    it('shortcuts dialog closes with Escape', () => {
      cy.get('button[aria-label="Keyboard shortcuts"]').then(($btn) => {
        if ($btn.length > 0) {
          cy.wrap($btn.first()).click();
          cy.get('[role="dialog"]').should('be.visible');
          cy.get('body').type('{esc}');
          cy.get('[role="dialog"]').should('not.exist');
        }
      });
    });
  });

  describe('Keyboard shortcut navigation', () => {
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
        if (wasDark) {
          cy.get('html').should('not.have.class', 'dark');
        } else {
          cy.get('html').should('have.class', 'dark');
        }
      });
    });

    it('? opens shortcuts dialog', () => {
      cy.get('body').type('?');
      cy.get('[role="dialog"]').should('be.visible');
    });
  });

  describe('Sidebar navigation buttons', () => {
    it('each nav link navigates to the correct page', () => {
      const pages = [
        { cy: 'nav-dashboard', path: '/dashboard' },
        { cy: 'nav-projects', path: '/projects' },
        { cy: 'nav-timesheets', path: '/timesheets' },
        { cy: 'nav-squads', path: '/squads' },
        { cy: 'nav-workload', path: '/workload' },
        { cy: 'nav-daily-standup', path: '/standup' },
        { cy: 'nav-labels', path: '/labels' },
        { cy: 'nav-members', path: '/members' },
        { cy: 'nav-import-clickup', path: '/import' },
      ];

      pages.forEach(({ cy: dataCy, path }) => {
        cy.get(`[data-cy="${dataCy}"]`).click();
        cy.url().should('include', path);
      });
    });

    it('active nav link has aria-current="page"', () => {
      cy.get('[data-cy="nav-dashboard"]').should('have.attr', 'aria-current', 'page');
      cy.get('[data-cy="nav-projects"]').click();
      cy.get('[data-cy="nav-projects"]').should('have.attr', 'aria-current', 'page');
      cy.get('[data-cy="nav-dashboard"]').should('not.have.attr', 'aria-current');
    });
  });
});
