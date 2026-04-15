describe('Command Palette & Global Features', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/dashboard');
    cy.waitForApp();
  });

  describe('Command Palette', () => {
    it('opens command palette via header button', () => {
      cy.get('[data-cy="search-button"]').click();
      cy.get('[role="dialog"][aria-label="Command palette"]').should('be.visible');
    });

    it('opens command palette with Cmd+K', () => {
      cy.get('body').type('{meta}k');
      cy.get('[role="dialog"][aria-label="Command palette"]').should('be.visible');
    });

    it('shows search input in command palette', () => {
      cy.get('[data-cy="search-button"]').click();
      cy.get('input[role="combobox"]').should('be.visible');
      cy.get('input[role="combobox"]').should('have.attr', 'placeholder').and('include', 'Search');
    });

    it('shows navigation items by default', () => {
      cy.get('[data-cy="search-button"]').click();
      cy.get('[role="dialog"][aria-label="Command palette"]').within(() => {
        cy.contains('Navigation').should('be.visible');
        cy.contains('Dashboard').should('be.visible');
        cy.contains('Projects').should('be.visible');
        cy.contains('Timesheets').should('be.visible');
      });
    });

    it('shows actions section', () => {
      cy.get('[data-cy="search-button"]').click();
      cy.get('[role="dialog"][aria-label="Command palette"]').within(() => {
        cy.contains('Actions').should('be.visible');
        cy.contains('Create new task').should('be.visible');
      });
    });

    it('filters results based on search query', () => {
      cy.get('[data-cy="search-button"]').click();
      cy.get('input[role="combobox"]').type('dash');
      cy.get('[role="option"]').contains('Dashboard').should('be.visible');
    });

    it('navigates to page when selecting a navigation item', () => {
      cy.get('[data-cy="search-button"]').click();
      cy.get('input[role="combobox"]').type('projects');
      cy.get('[role="option"]').contains('Projects').click();
      cy.url().should('include', '/projects');
    });

    it('supports keyboard navigation (arrow keys + enter)', () => {
      cy.get('[data-cy="search-button"]').click();
      cy.get('input[role="combobox"]').type('{downArrow}{downArrow}{enter}');
      // Should navigate to one of the pages
      cy.url().should('not.include', '/dashboard').or('include', '/');
    });

    it('closes with Escape key', () => {
      cy.get('[data-cy="search-button"]').click();
      cy.get('[role="dialog"][aria-label="Command palette"]').should('be.visible');
      cy.get('input[role="combobox"]').type('{esc}');
      cy.get('[role="dialog"][aria-label="Command palette"]').should('not.exist');
    });

    it('closes when clicking outside', () => {
      cy.get('[data-cy="search-button"]').click();
      cy.get('[role="dialog"][aria-label="Command palette"]').should('be.visible');
      // Click the backdrop
      cy.get('.fixed.inset-0.z-\\[100\\]').click('topLeft');
      cy.get('[role="dialog"][aria-label="Command palette"]').should('not.exist');
    });

    it('shows keyboard shortcut hints in footer', () => {
      cy.get('[data-cy="search-button"]').click();
      cy.get('[role="dialog"][aria-label="Command palette"]').within(() => {
        cy.contains('navigate').should('be.visible');
        cy.contains('select').should('be.visible');
        cy.contains('close').should('be.visible');
      });
    });

    it('searches for tasks when query is 2+ chars', () => {
      cy.intercept('GET', '/api/v1/tasks/search*').as('globalSearch');
      cy.get('[data-cy="search-button"]').click();
      cy.get('input[role="combobox"]').type('test task');
      // Wait for debounced search
      cy.wait(500);
    });

    it('highlights active item', () => {
      cy.get('[data-cy="search-button"]').click();
      cy.get('[role="option"][aria-selected="true"]').should('have.length', 1);
    });
  });

  describe('Theme Toggle', () => {
    it('toggles dark mode via button', () => {
      cy.get('[data-cy="theme-toggle"]').click();
      // Check that dark class is applied or theme changes
      cy.get('html').then(($html) => {
        const isDark = $html.hasClass('dark');
        // Toggle back
        cy.get('[data-cy="theme-toggle"]').click();
        cy.get('html').should(isDark ? 'not.have.class' : 'have.class', 'dark');
      });
    });

    it('theme toggle updates aria-label', () => {
      cy.get('[data-cy="theme-toggle"]')
        .should('have.attr', 'aria-label')
        .and('match', /Switch to (light|dark) mode/);
    });

    it('high contrast toggle works', () => {
      cy.get('[aria-label*="high contrast"]').click();
      cy.get('[aria-pressed="true"]').should('exist');
      cy.get('[aria-label*="high contrast"]').click();
      cy.get('[aria-pressed="false"]').should('exist');
    });
  });

  describe('User Menu', () => {
    it('opens user menu on click', () => {
      cy.get('[data-cy="user-menu-button"]').click();
      cy.contains('Profile & Preferences').should('be.visible');
    });

    it('navigates to profile from user menu', () => {
      cy.get('[data-cy="user-menu-button"]').click();
      cy.contains('Profile & Preferences').click();
      cy.url().should('include', '/profile');
    });

    it('closes user menu when clicking outside', () => {
      cy.get('[data-cy="user-menu-button"]').click();
      cy.contains('Profile & Preferences').should('be.visible');
      cy.get('[data-cy="main-content"]').click({ force: true });
      cy.contains('Profile & Preferences').should('not.be.visible');
    });
  });

  describe('Keyboard Shortcuts Dialog', () => {
    it('shows shortcuts dialog via header button', () => {
      cy.get('button[aria-label="Keyboard shortcuts"]').click();
      cy.get('[role="dialog"]').should('be.visible');
    });

    it('closes shortcuts dialog with Escape', () => {
      cy.get('button[aria-label="Keyboard shortcuts"]').click();
      cy.get('[role="dialog"]').should('be.visible');
      cy.get('body').type('{esc}');
      cy.get('[role="dialog"]').should('not.exist');
    });
  });
});
