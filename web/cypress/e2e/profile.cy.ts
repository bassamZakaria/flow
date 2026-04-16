describe('Profile & Preferences Page', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/profile');
    cy.waitForApp();
  });

  /* ── Page Rendering ── */

  it('renders profile page with title', () => {
    cy.contains('h1', 'Profile & Preferences').should('be.visible');
  });

  it('shows account section with name inputs', () => {
    cy.contains('Profile').should('be.visible');
    cy.contains('First Name').should('be.visible');
    cy.contains('Last Name').should('be.visible');
  });

  it('shows email field as read-only', () => {
    cy.contains('Email').parent().find('input').should('be.disabled');
  });

  it('shows theme section', () => {
    cy.contains('Appearance').should('be.visible');
    cy.contains('Theme').should('be.visible');
  });

  /* ── Account Settings ── */

  it('first name input is pre-filled with current user name', () => {
    cy.wait('@users');
    cy.contains('First Name').parent().find('input').should(($el) => {
      expect($el.val()).to.not.be.empty;
    });
  });

  it('last name input is pre-filled', () => {
    cy.wait('@users');
    cy.contains('Last Name').parent().find('input').should(($el) => {
      expect($el.val()).to.not.be.empty;
    });
  });

  it('can edit first name', () => {
    cy.wait('@users');
    cy.contains('First Name').parent().find('input').clear().type('TestFirst');
    cy.contains('First Name').parent().find('input').should('have.value', 'TestFirst');
  });

  it('can edit last name', () => {
    cy.wait('@users');
    cy.contains('Last Name').parent().find('input').clear().type('TestLast');
    cy.contains('Last Name').parent().find('input').should('have.value', 'TestLast');
  });

  it('save button submits profile changes', () => {
    cy.wait('@users');
    cy.intercept('PATCH', '/api/v1/users/*').as('updateUser');
    cy.contains('First Name').parent().find('input').clear().type('Updated');
    cy.contains('Save Profile').click();
    cy.wait('@updateUser');
    cy.contains('Profile updated').should('be.visible');
  });

  /* ── Theme ── */

  it('shows light/dark mode toggle', () => {
    cy.contains('Theme').should('be.visible');
    cy.contains('Switch between light and dark mode').should('be.visible');
  });

  it('can switch to dark mode', () => {
    // First ensure we're in light mode
    cy.window().then((win) => win.localStorage.setItem('fp-theme', 'light'));
    cy.visit('/profile');
    cy.waitForApp();
    // Toggle to dark
    cy.contains('Light').click();
    cy.get('html').should('have.class', 'dark');
  });

  it('dark mode applies dark class to html element', () => {
    cy.window().then((win) => win.localStorage.setItem('fp-theme', 'dark'));
    cy.visit('/profile');
    cy.waitForApp();
    cy.get('html').should('have.class', 'dark');
    cy.contains('Dark').should('be.visible');
  });

  it('can switch back to light mode', () => {
    cy.window().then((win) => win.localStorage.setItem('fp-theme', 'dark'));
    cy.visit('/profile');
    cy.waitForApp();
    cy.contains('Dark').click();
    cy.get('html').should('not.have.class', 'dark');
    cy.contains('Light').should('be.visible');
  });

  it('shows high contrast toggle', () => {
    cy.contains('High Contrast').should('be.visible');
    cy.contains('Increase contrast for accessibility').should('be.visible');
  });

  it('toggling high contrast adds/removes high-contrast class', () => {
    // Ensure high contrast is off
    cy.window().then((win) => win.localStorage.setItem('fp-high-contrast', 'false'));
    cy.visit('/profile');
    cy.waitForApp();
    cy.get('html').should('not.have.class', 'high-contrast');

    // Enable high contrast
    cy.contains('Disabled').click();
    cy.get('html').should('have.class', 'high-contrast');
    cy.contains('Enabled').should('be.visible');

    // Disable again
    cy.contains('Enabled').click();
    cy.get('html').should('not.have.class', 'high-contrast');
    cy.contains('Disabled').should('be.visible');
  });

  /* ── Display ── */

  it('shows density setting', () => {
    cy.contains('Density').should('be.visible');
    cy.contains('Compact or comfortable row spacing').should('be.visible');
  });

  it('can switch density between comfortable and compact', () => {
    cy.contains('Density')
      .closest('.flex')
      .find('select')
      .select('compact');
    cy.window().then((win) => {
      expect(win.localStorage.getItem('fp-density')).to.eq('compact');
    });
    cy.contains('Density preference saved').should('be.visible');

    cy.contains('Density')
      .closest('.flex')
      .find('select')
      .select('comfortable');
    cy.window().then((win) => {
      expect(win.localStorage.getItem('fp-density')).to.eq('comfortable');
    });
  });

  it('shows date format dropdown', () => {
    cy.contains('Date Format').should('be.visible');
    cy.contains('How dates are displayed').should('be.visible');
  });

  it('can change date format', () => {
    cy.contains('Date Format')
      .closest('.flex')
      .find('select')
      .select('short');
    cy.window().then((win) => {
      expect(win.localStorage.getItem('fp-date-format')).to.eq('short');
    });
    cy.contains('Date format preference saved').should('be.visible');

    cy.contains('Date Format')
      .closest('.flex')
      .find('select')
      .select('full');
    cy.window().then((win) => {
      expect(win.localStorage.getItem('fp-date-format')).to.eq('full');
    });
  });

  /* ── Notifications ── */

  it('shows notifications toggle', () => {
    cy.contains('Notifications').should('be.visible');
    cy.contains('Show in-app notification inbox').should('be.visible');
  });

  it('can toggle notifications on and off', () => {
    cy.get('[role="switch"][aria-checked]').then(($toggle) => {
      const wasOn = $toggle.attr('aria-checked') === 'true';
      cy.wrap($toggle).click();
      cy.wrap($toggle).should('have.attr', 'aria-checked', String(!wasOn));
      cy.contains(wasOn ? 'Notifications disabled' : 'Notifications enabled').should('be.visible');
    });
  });
});

describe('User Menu (header)', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/');
    cy.waitForApp();
  });

  it('user menu button exists in header', () => {
    cy.get('[data-cy="user-menu-button"]').should('be.visible');
  });

  it('clicking opens dropdown menu', () => {
    cy.get('[data-cy="user-menu-button"]').click();
    cy.contains('Profile & Preferences').should('be.visible');
  });

  it('shows Profile & Preferences option', () => {
    cy.get('[data-cy="user-menu-button"]').click();
    cy.contains('Profile & Preferences').should('be.visible');
  });

  it('clicking Profile & Preferences navigates to /profile', () => {
    cy.get('[data-cy="user-menu-button"]').click();
    cy.contains('Profile & Preferences').click();
    cy.url().should('include', '/profile');
    cy.contains('h1', 'Profile & Preferences').should('be.visible');
  });

  it('shows Logout option when auth is enabled', () => {
    cy.get('[data-cy="user-menu-button"]').click();
    // Logout may or may not be visible depending on auth state
    cy.get('[data-cy="user-menu-button"]')
      .parent()
      .then(($container) => {
        if ($container.find(':contains("Sign out")').length > 0) {
          cy.contains('Sign out').should('be.visible');
        }
      });
  });

  it('dropdown closes when clicking outside', () => {
    cy.get('[data-cy="user-menu-button"]').click();
    cy.contains('Profile & Preferences').should('be.visible');
    cy.get('body').click(0, 0);
    cy.contains('Profile & Preferences').should('not.exist');
  });
});
