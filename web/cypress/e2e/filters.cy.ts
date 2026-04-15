describe('Filter Bar', () => {
  let projectUuid: string;

  before(() => {
    cy.getFirstProjectUuid().then((uuid) => {
      projectUuid = uuid;
    });
  });

  beforeEach(() => {
    cy.interceptApi();
    cy.visit(`/board/${projectUuid}`);
    cy.waitForApp();
    cy.wait('@board');
  });

  it('renders the filter bar', () => {
    cy.get('input[placeholder*="Search tasks"]').should('exist');
  });

  it('has status filter with all options', () => {
    cy.get('select').contains('All statuses').parent().within(() => {
      cy.get('option').should('have.length', 5); // All + TODO + ACTIVE + DONE + CANCELLED
    });
  });

  it('has priority filter with all options', () => {
    cy.get('select').contains('All priorities').parent().within(() => {
      cy.get('option').should('have.length', 6); // All + 5 priorities
    });
  });

  it('has type filter with all options', () => {
    cy.get('select').contains('All types').parent().within(() => {
      cy.get('option').should('have.length', 4); // All + TASK + BUG + EPIC
    });
  });

  it('shows clear button when filters are active', () => {
    cy.get('select').contains('All statuses').parent().select('TODO');
    cy.contains('Clear').should('be.visible');
  });

  it('clears all filters', () => {
    cy.get('select').contains('All statuses').parent().select('TODO');
    cy.contains('Clear').click();
    cy.get('select').contains('All statuses').parent().should('have.value', '');
  });

  it('can search tasks by text', () => {
    cy.get('input[placeholder*="Search tasks"]').type('bug fix');
    cy.wait(500); // debounce
    cy.wait('@tasks');
  });

  it('has sort order toggle', () => {
    cy.get('button[title*="Sort"]').should('exist');
    cy.get('button[title*="Sort"]').click();
    cy.wait('@tasks');
  });

  it('has group-by options', () => {
    cy.get('select').contains('Group: None').parent().within(() => {
      cy.get('option').should('have.length.greaterThan', 1);
      cy.contains('Status').should('exist');
      cy.contains('Priority').should('exist');
      cy.contains('Type').should('exist');
    });
  });

  it('shows saved views button when on project page', () => {
    cy.get('button[title="Saved views"]').should('exist');
  });

  it('opens saved views dropdown', () => {
    cy.get('button[title="Saved views"]').click();
    cy.contains('Save current view').should('be.visible');
  });

  it('can save a view', () => {
    // Set a filter
    cy.get('select').contains('All statuses').parent().select('ACTIVE');

    // Open saved views
    cy.get('button[title="Saved views"]').click();
    cy.contains('Save current view').click();

    // Type view name
    cy.get('input[placeholder*="View name"]').type('Active Tasks View');
    // Save
    cy.get('input[placeholder*="View name"]').type('{enter}');
  });
});
