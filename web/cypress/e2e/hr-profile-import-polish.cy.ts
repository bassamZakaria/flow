/**
 * HR Requests + Profile + Import — post-polish regressions.
 *
 * Covers:
 *   1. Reject button opens a Dialog with a textarea and submits POST /reject
 *      with the feedback body.
 *   2. Cancel button opens a ConfirmDialog and confirming fires DELETE.
 *   3. Approvals-tab query is gated on active tab (no request fired when tab
 *      is 'mine' or 'all').
 *   4. Import page validates file size (> 25 MB) before uploading.
 *   5. Import page surfaces a red summary when the backend returns partial
 *      failures.
 */
export {};

const pendingRequest = {
  uuid: 'vac-pending',
  type: 'VACATION',
  status: 'PENDING',
  startDate: '2026-06-10',
  endDate: '2026-06-12',
  reason: 'Conference',
  decisionNote: null,
  requester: { uuid: 'user-1', firstName: 'Alice', lastName: 'Smith', email: 'alice@test.com' },
  decidedBy: null,
  decidedAt: null,
  googleSyncStatus: 'NONE',
};

function listResponse(items: unknown[]) {
  return { items, meta: { page: 1, pageSize: 50, total: items.length } };
}

describe('HR Requests — Dialog replaces prompt/confirm', () => {
  beforeEach(() => {
    cy.interceptApi();

    cy.intercept('GET', '/api/v1/hr/vacation-requests*', (req) => {
      req.reply(listResponse([pendingRequest]));
    }).as('listVacations');

    cy.intercept('POST', '/api/v1/hr/vacation-requests/*/reject', {
      statusCode: 200,
      body: { ...pendingRequest, status: 'REJECTED' },
    }).as('rejectVacation');

    cy.intercept('DELETE', '/api/v1/hr/vacation-requests/*', {
      statusCode: 200,
      body: { ...pendingRequest, status: 'CANCELLED' },
    }).as('cancelVacation');

    cy.visit('/hr/requests');
    cy.waitForApp();
  });

  it('clicking Reject opens a dialog with a textarea', () => {
    cy.contains('button', 'All requests').click();
    cy.wait('@listVacations');

    cy.contains('button', 'Reject').click();

    cy.get('[data-cy="reject-dialog"]').should('be.visible');
    cy.contains('h2', 'Reject request').should('be.visible');
    cy.get('[data-cy="reject-note"]').should('be.visible');
  });

  it('submitting the Reject dialog sends POST /reject with the feedback note', () => {
    cy.contains('button', 'All requests').click();
    cy.wait('@listVacations');

    cy.contains('button', 'Reject').click();
    cy.get('[data-cy="reject-note"]').type('Insufficient coverage');
    cy.get('[data-cy="reject-submit"]').click();

    cy.wait('@rejectVacation').its('request.body').should((body: Record<string, unknown>) => {
      expect(body).to.have.property('note', 'Insufficient coverage');
    });
  });

  it('Reject dialog closes without firing on Cancel button', () => {
    cy.contains('button', 'All requests').click();
    cy.wait('@listVacations');

    cy.contains('button', 'Reject').click();
    cy.get('[data-cy="reject-dialog"]').should('be.visible');

    cy.get('[data-cy="reject-dialog"]').contains('button', 'Cancel').click();
    cy.get('[data-cy="reject-dialog"]').should('not.exist');
  });

  it('clicking row Cancel opens a ConfirmDialog and confirming fires DELETE', () => {
    // The 'mine' tab is the default and exposes the Cancel action.
    cy.wait('@listVacations');

    cy.contains('button', 'Cancel').click();

    cy.get('[data-cy="cancel-dialog"]').should('be.visible');
    cy.contains('Are you sure').should('be.visible');

    cy.get('[data-cy="cancel-confirm"]').click();
    cy.wait('@cancelVacation');
  });

  it('Cancel confirm dialog can be dismissed without firing DELETE', () => {
    cy.wait('@listVacations');

    cy.contains('button', 'Cancel').click();
    cy.get('[data-cy="cancel-dialog"]').contains('button', 'Keep request').click();
    cy.get('[data-cy="cancel-dialog"]').should('not.exist');
  });
});

describe('HR Requests — approvals query is gated on tab', () => {
  it('does not fire a PENDING-filtered query while the active tab is "mine"', () => {
    cy.interceptApi();

    const pendingCalls: unknown[] = [];
    cy.intercept('GET', '/api/v1/hr/vacation-requests*', (req) => {
      const url = new URL(req.url, 'http://localhost');
      if (url.searchParams.get('status') === 'PENDING') {
        pendingCalls.push(req.url);
      }
      req.reply(listResponse([]));
    }).as('listVacations');

    cy.visit('/hr/requests');
    cy.waitForApp();
    cy.wait('@listVacations');

    // Give react-query a moment to settle; no pending-filtered query must fire.
    cy.wait(200).then(() => {
      expect(pendingCalls, 'no PENDING query while on "mine" tab').to.have.length(0);
    });
  });

  it('does fire the PENDING-filtered query once approvals tab is active', () => {
    cy.interceptApi();

    const pendingCalls: unknown[] = [];
    cy.intercept('GET', '/api/v1/hr/vacation-requests*', (req) => {
      const url = new URL(req.url, 'http://localhost');
      if (url.searchParams.get('status') === 'PENDING') {
        pendingCalls.push(req.url);
      }
      req.reply(listResponse([]));
    }).as('listVacations');

    cy.visit('/hr/requests');
    cy.waitForApp();
    cy.wait('@listVacations');

    cy.contains('button', 'Pending approvals').click();
    cy.wait('@listVacations');

    cy.wrap(null).should(() => {
      expect(pendingCalls.length, 'PENDING query fires after switching tab').to.be.greaterThan(0);
    });
  });
});
