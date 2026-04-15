describe('Navigation & Sidebar', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/');
    cy.waitForApp();
  });

  it('redirects root to /dashboard', () => {
    cy.url().should('include', '/dashboard');
  });

  it('renders the sidebar with all navigation links', () => {
    cy.get('[data-cy="sidebar"]').should('be.visible');
    cy.get('[data-cy="main-nav"]').within(() => {
      cy.contains('Dashboard').should('exist');
      cy.contains('Projects').should('exist');
      cy.contains('Timesheets').should('exist');
      cy.contains('Squads').should('exist');
      cy.contains('Workload').should('exist');
      cy.contains('Daily Standup').should('exist');
      cy.contains('Import ClickUp').should('exist');
    });
  });

  it('navigates to each page via sidebar links', () => {
    const pages = [
      { nav: 'Projects', path: '/projects' },
      { nav: 'Timesheets', path: '/timesheets' },
      { nav: 'Squads', path: '/squads' },
      { nav: 'Workload', path: '/workload' },
      { nav: 'Daily Standup', path: '/standup' },
      { nav: 'Dashboard', path: '/dashboard' },
    ];

    pages.forEach(({ nav, path }) => {
      cy.get('[data-cy="main-nav"]').contains(nav).click();
      cy.url().should('include', path);
    });
  });

  it('highlights the active navigation link', () => {
    cy.get('[data-cy="nav-dashboard"]').should('have.attr', 'aria-current', 'page');
    cy.get('[data-cy="nav-projects"]').should('not.have.attr', 'aria-current');

    cy.navigateTo('Projects');
    cy.get('[data-cy="nav-projects"]').should('have.attr', 'aria-current', 'page');
  });

  it('shows the header with logo and controls', () => {
    cy.get('header[role="banner"]').should('be.visible');
    cy.get('header').contains('FlowPilot').should('be.visible');
    cy.get('[data-cy="search-button"]').should('exist');
    cy.get('[data-cy="theme-toggle"]').should('exist');
    cy.get('[data-cy="user-menu-button"]').should('exist');
  });

  it('shows the version in sidebar footer', () => {
    cy.get('[data-cy="sidebar"]').contains('v0.1.0').should('be.visible');
  });

  it('renders 404 page for unknown routes', () => {
    cy.visit('/nonexistent-page');
    cy.waitForApp();
    cy.contains('404').should('be.visible');
    cy.contains('Page not found').should('be.visible');
    cy.contains('Back to Dashboard').should('be.visible');
  });

  it('navigates back from 404 to dashboard', () => {
    cy.visit('/nonexistent-page');
    cy.waitForApp();
    cy.contains('Back to Dashboard').click();
    cy.url().should('include', '/dashboard');
  });

  it('shows spaces section in sidebar when hierarchy exists', () => {
    cy.wait('@hierarchy').then((interception) => {
      if (interception.response?.body?.spaces?.length > 0) {
        cy.get('[data-cy="sidebar"]').contains('Spaces').should('be.visible');
      }
    });
  });
});
