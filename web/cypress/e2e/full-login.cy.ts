/**
 * Login page — shown only when auth is enabled and user is unauthenticated.
 */
describe('Login Page — Full Coverage', () => {
  beforeEach(() => {
    // Force auth mode on with no session
    cy.intercept('GET', '/api/v1/feature-flags', {
      body: {
        authEnabled: true,
        googleClientId: 'test-google-id',
        watchersEnabled: true,
        checklistsEnabled: true,
      },
    }).as('flags');

    cy.intercept('GET', '/api/v1/auth/me', { statusCode: 401, body: { message: 'Unauthorized' } }).as('me');

    cy.visit('/');
    cy.wait('@flags');
  });

  it('renders the app title', () => {
    cy.contains('FlowPilot').should('be.visible');
  });

  it('renders the sign-in subtitle', () => {
    cy.contains('Sign in to your workspace').should('be.visible');
  });

  it('mentions the authorized-domain restriction', () => {
    cy.contains(/authorized email domains/i).should('be.visible');
  });

  it('Google sign-in container is in the DOM', () => {
    cy.get('div').filter(':has(.flex.justify-center)').should('exist');
  });

  it('sidebar is NOT rendered on the login screen', () => {
    cy.get('[data-cy="sidebar"]').should('not.exist');
  });
});
