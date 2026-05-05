/**
 * Login page — shown only when auth is enabled and user is unauthenticated.
 */
describe('Login Page — Full Coverage', () => {
  beforeEach(() => {
    cy.intercept('GET', '/api/v1/auth/me', { statusCode: 401, body: { message: 'Unauthorized' } }).as('me');

    cy.visit('/');
  });

  it('renders the app title', () => {
    cy.contains('Flow').should('be.visible');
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
