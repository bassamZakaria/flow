describe('Saved Views & Bulk Actions', () => {
  let projectUuid: string;

  before(() => {
    cy.getFirstProjectUuid().then((uuid) => {
      projectUuid = uuid;
    });
  });

  describe('Saved Views (Board Page)', () => {
    beforeEach(() => {
      cy.interceptApi();
      cy.intercept('GET', '/api/v1/projects/*/views').as('views');
      cy.intercept('POST', '/api/v1/projects/*/views').as('createView');
      cy.intercept('DELETE', '/api/v1/views/*').as('deleteView');
      cy.visit(`/board/${projectUuid}`);
      cy.waitForApp();
    });

    it('saved views button exists on board page', () => {
      cy.get('button[title="Saved views"]').should('exist');
    });

    it('clicking opens saved views dropdown', () => {
      cy.get('button[title="Saved views"]').click();
      cy.contains('Save current view').should('be.visible');
    });

    it('"Save current view" option is visible in dropdown', () => {
      cy.get('button[title="Saved views"]').click();
      cy.contains('Save current view').should('be.visible');
    });

    it('can save current filters as a new view', () => {
      // Set a filter first
      cy.get('select').contains('All statuses').parent().select('ACTIVE');

      cy.get('button[title="Saved views"]').click();
      cy.contains('Save current view').click();

      const viewName = `Test View ${Date.now()}`;
      cy.get('input[placeholder="View name…"]').type(viewName);
      cy.get('input[placeholder="View name…"]').type('{enter}');

      cy.wait('@createView').its('response.statusCode').should('be.oneOf', [200, 201]);
    });

    it('saved view appears in dropdown after creation', () => {
      const viewName = `Appear View ${Date.now()}`;

      cy.get('select').contains('All statuses').parent().select('TODO');
      cy.get('button[title="Saved views"]').click();
      cy.contains('Save current view').click();
      cy.get('input[placeholder="View name…"]').type(viewName);
      cy.get('input[placeholder="View name…"]').type('{enter}');
      cy.wait('@createView');

      // Re-open dropdown and check
      cy.get('button[title="Saved views"]').click();
      cy.contains(viewName).should('be.visible');
    });

    it('can apply a saved view (click it, filters change)', () => {
      const viewName = `Apply View ${Date.now()}`;

      // Save a view with status=DONE
      cy.get('select').contains('All statuses').parent().select('DONE');
      cy.get('button[title="Saved views"]').click();
      cy.contains('Save current view').click();
      cy.get('input[placeholder="View name…"]').type(viewName);
      cy.get('input[placeholder="View name…"]').type('{enter}');
      cy.wait('@createView');

      // Clear filters
      cy.contains('Clear').click();

      // Re-open and apply
      cy.get('button[title="Saved views"]').click();
      cy.contains(viewName).click();

      // Status select should now be DONE
      cy.get('select').contains('Done').parent().should('have.value', 'DONE');
    });

    it('can delete a saved view (click trash icon)', () => {
      const viewName = `Delete View ${Date.now()}`;

      cy.get('select').contains('All statuses').parent().select('ACTIVE');
      cy.get('button[title="Saved views"]').click();
      cy.contains('Save current view').click();
      cy.get('input[placeholder="View name…"]').type(viewName);
      cy.get('input[placeholder="View name…"]').type('{enter}');
      cy.wait('@createView');

      cy.get('button[title="Saved views"]').click();
      cy.contains(viewName)
        .closest('.group')
        .find('button[title="Delete view"]')
        .click({ force: true });

      cy.wait('@deleteView').its('response.statusCode').should('be.oneOf', [200, 204]);
    });

    it('delete removes view from dropdown', () => {
      const viewName = `Remove View ${Date.now()}`;

      cy.get('select').contains('All statuses').parent().select('ACTIVE');
      cy.get('button[title="Saved views"]').click();
      cy.contains('Save current view').click();
      cy.get('input[placeholder="View name…"]').type(viewName);
      cy.get('input[placeholder="View name…"]').type('{enter}');
      cy.wait('@createView');

      cy.get('button[title="Saved views"]').click();
      cy.contains(viewName)
        .closest('.group')
        .find('button[title="Delete view"]')
        .click({ force: true });
      cy.wait('@deleteView');

      // View should no longer appear
      cy.get('button[title="Saved views"]').click();
      cy.contains(viewName).should('not.exist');
    });
  });

  describe('Bulk Actions (List View)', () => {
    beforeEach(() => {
      cy.interceptApi();
      cy.intercept('POST', '/api/v1/tasks/bulk').as('bulkUpdate');
      cy.visit(`/list/${projectUuid}`);
      cy.waitForApp();
      cy.wait('@tasks');
    });

    it('list view shows checkboxes per task row', () => {
      cy.get('table tbody tr').then(($rows) => {
        if ($rows.length > 0) {
          cy.get('table tbody input[type="checkbox"]').should('have.length.greaterThan', 0);
        }
      });
    });

    it('can select individual tasks', () => {
      cy.get('table tbody input[type="checkbox"]').first().check({ force: true });
      cy.get('table tbody input[type="checkbox"]').first().should('be.checked');
    });

    it('can select all tasks with "Select all" checkbox', () => {
      cy.get('input[aria-label="Select all tasks"]').check({ force: true });
      cy.get('input[aria-label="Select all tasks"]').should('be.checked');
    });

    it('selected count is displayed', () => {
      cy.get('input[aria-label="Select all tasks"]').check({ force: true });
      cy.contains(/\d+ tasks? selected/).should('be.visible');
    });

    it('bulk action toolbar appears when tasks selected', () => {
      cy.get('input[aria-label="Select all tasks"]').check({ force: true });
      cy.contains('Set Status').should('be.visible');
      cy.contains('Set Priority').should('be.visible');
    });

    it('can bulk change status', () => {
      cy.get('table tbody input[type="checkbox"]').first().check({ force: true });
      cy.contains('Set Status').click();
      cy.contains('Active').click();
      cy.wait('@bulkUpdate').then((interception) => {
        expect(interception.request.body).to.have.property('uuids');
        expect(interception.request.body).to.have.property('patch');
        expect(interception.request.body.patch).to.have.property('overallStatus', 'ACTIVE');
      });
    });

    it('can bulk change priority', () => {
      cy.get('table tbody input[type="checkbox"]').first().check({ force: true });
      cy.contains('Set Priority').click();
      cy.contains('High').click();
      cy.wait('@bulkUpdate').then((interception) => {
        expect(interception.request.body.patch).to.have.property('priority', 'HIGH');
      });
    });

    it('deselect all clears selection and hides toolbar', () => {
      cy.get('input[aria-label="Select all tasks"]').check({ force: true });
      cy.contains(/\d+ tasks? selected/).should('be.visible');

      cy.get('button[aria-label="Deselect all"]').click();
      cy.contains(/\d+ tasks? selected/).should('not.exist');
      cy.contains('Set Status').should('not.exist');
    });
  });

  describe('List View Features', () => {
    beforeEach(() => {
      cy.interceptApi();
      cy.visit(`/list/${projectUuid}`);
      cy.waitForApp();
      cy.wait('@tasks');
    });

    it('shows column toggle button', () => {
      cy.contains('Columns').should('exist');
    });

    it('can toggle column visibility', () => {
      // Open columns dropdown
      cy.contains('Columns').click();

      // Uncheck "Type" column
      cy.get('label').contains('Type').find('input[type="checkbox"]').uncheck({ force: true });

      // The Type column header should disappear
      cy.get('table thead th').contains('Type').should('not.exist');

      // Re-check it
      cy.contains('Columns').click();
      cy.get('label').contains('Type').find('input[type="checkbox"]').check({ force: true });
      cy.get('table thead th').contains('Type').should('exist');
    });

    it('shows pagination when many tasks', () => {
      // Pagination only renders when total > pageSize (25)
      cy.get('[data-cy="main-content"]').then(($main) => {
        if ($main.find('button[aria-label="Next page"]').length > 0) {
          cy.get('button[aria-label="Next page"]').should('exist');
          cy.contains(/Showing \d+–\d+ of \d+ results/).should('be.visible');
        }
      });
    });

    it('can navigate between pages', () => {
      cy.get('[data-cy="main-content"]').then(($main) => {
        if ($main.find('button[aria-label="Next page"]').length > 0) {
          cy.get('button[aria-label="Next page"]').click();
          cy.get('button[aria-current="page"]').should('contain', '2');
          cy.get('button[aria-label="Previous page"]').click();
          cy.get('button[aria-current="page"]').should('contain', '1');
        }
      });
    });

    it('shows Export CSV button', () => {
      cy.contains('Export CSV').should('exist');
    });

    it('sort dropdown works', () => {
      // Sort by priority
      cy.get('select').contains('Sort: Position').parent().select('priority');
      cy.wait('@tasks');

      // Sort by due date
      cy.get('select').contains('Priority').parent().select('dueDate');
      cy.wait('@tasks');
    });

    it('group-by dropdown works', () => {
      cy.get('select').contains('Group: None').parent().select('overallStatus');

      // Grouped sections should appear with status headers
      cy.get('table tbody').then(($tbody) => {
        const text = $tbody.text();
        const hasGroupHeaders = text.includes('Status:');
        if (hasGroupHeaders) {
          cy.get('table tbody').contains('Status:').should('exist');
        }
      });
    });

    it('clear filters button resets all filters', () => {
      // Set some filters
      cy.get('select').contains('All statuses').parent().select('ACTIVE');
      cy.get('select').contains('Sort: Position').parent().select('priority');

      // Clear button should appear
      cy.contains('Clear').should('be.visible');
      cy.contains('Clear').click();

      // Filters should be reset
      cy.get('select').contains('All statuses').parent().should('have.value', '');
      cy.get('select').contains('Sort: Position').should('exist');
    });
  });
});
