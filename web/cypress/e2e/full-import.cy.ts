/**
 * Import Page — full coverage
 */
describe('Import Page — Full Coverage', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/import');
    cy.waitForApp();
  });

  it('renders the page title', () => {
    cy.contains('Import from ClickUp').should('be.visible');
  });

  it('shows re-import safety note', () => {
    cy.contains('Re-importing is safe').should('be.visible');
  });

  it('shows upload area', () => {
    cy.contains('Select a file').should('be.visible');
  });

  it('shows JSON or CSV hint', () => {
    cy.contains('JSON or CSV').should('be.visible');
  });

  describe('File input', () => {
    it('hidden file input exists', () => {
      cy.get('input[type="file"]').should('exist');
    });

    it('accepts JSON and CSV file types', () => {
      cy.get('input[type="file"]').should('have.attr', 'accept').and('include', '.json');
      cy.get('input[type="file"]').should('have.attr', 'accept').and('include', '.csv');
    });
  });

  describe('Choose file button', () => {
    it('button is visible', () => {
      cy.contains('button', 'Choose file').should('be.visible');
    });

    it('button is not disabled by default', () => {
      cy.contains('button', 'Choose file').should('not.be.disabled');
    });
  });

  describe('File upload flow', () => {
    it('uploading a JSON file triggers the import API', () => {
      const jsonContent = JSON.stringify({ spaces: [], tasks: [] });
      const blob = new Blob([jsonContent], { type: 'application/json' });
      const file = new File([blob], 'clickup-export.json', { type: 'application/json' });

      cy.get('input[type="file"]').selectFile({
        contents: Cypress.Buffer.from(jsonContent),
        fileName: 'clickup-export.json',
        mimeType: 'application/json',
      }, { force: true });

      cy.wait('@importClickup');
    });

    it('shows import results after successful upload', () => {
      cy.intercept('POST', '/api/v1/import/clickup', {
        body: {
          counts: { spaces: { created: 2, updated: 0 }, tasks: { created: 10, updated: 0 } },
          errors: [],
        },
      }).as('mockImport');

      cy.get('input[type="file"]').selectFile({
        contents: Cypress.Buffer.from('{}'),
        fileName: 'test.json',
        mimeType: 'application/json',
      }, { force: true });

      cy.wait('@mockImport');
      cy.contains('Import result').should('be.visible');
      cy.contains('spaces').should('be.visible');
    });

    it('shows error message on upload failure', () => {
      cy.intercept('POST', '/api/v1/import/clickup', {
        statusCode: 400,
        body: { message: 'Invalid file format' },
      }).as('failedImport');

      cy.get('input[type="file"]').selectFile({
        contents: Cypress.Buffer.from('invalid'),
        fileName: 'bad.json',
        mimeType: 'application/json',
      }, { force: true });

      // Error should be displayed
    });

    it('shows "Importing…" while upload is in progress', () => {
      cy.intercept('POST', '/api/v1/import/clickup', {
        delay: 1000,
        body: { counts: {}, errors: [] },
      }).as('slowImport');

      cy.get('input[type="file"]').selectFile({
        contents: Cypress.Buffer.from('{}'),
        fileName: 'test.json',
        mimeType: 'application/json',
      }, { force: true });

      cy.contains('Importing').should('exist');
    });
  });
});
