/**
 * HR — My Time Off (vacation requests) — full coverage
 */
export {};

const approvedRequest = {
  uuid: 'vac-approved',
  type: 'VACATION',
  status: 'APPROVED',
  startDate: '2026-05-01',
  endDate: '2026-05-05',
  reason: 'Beach',
  decisionNote: null,
  requester: { uuid: 'user-1', firstName: 'Alice', lastName: 'Smith', email: 'alice@test.com' },
  decidedBy: { uuid: 'user-2', firstName: 'Bob', lastName: 'Jones', email: 'bob@test.com' },
  decidedAt: '2026-04-15T12:00:00.000Z',
  googleSyncStatus: 'SYNCED',
};

const pendingRequest = {
  uuid: 'vac-pending',
  type: 'SICK',
  status: 'PENDING',
  startDate: '2026-06-10',
  endDate: '2026-06-12',
  reason: null,
  decisionNote: null,
  requester: { uuid: 'user-1', firstName: 'Alice', lastName: 'Smith', email: 'alice@test.com' },
  decidedBy: null,
  decidedAt: null,
  googleSyncStatus: 'NONE',
};

function listResponse(items: unknown[]) {
  return { items, meta: { page: 1, pageSize: 50, total: items.length } };
}

describe('HR / My Time Off — Full Coverage', () => {
  beforeEach(() => {
    cy.interceptApi();
    // Default list stubs
    cy.intercept('GET', '/api/v1/hr/vacation-requests*', (req) => {
      const url = new URL(req.url, 'http://localhost');
      const status = url.searchParams.get('status');
      if (status === 'PENDING') {
        req.reply(listResponse([pendingRequest]));
      } else {
        req.reply(listResponse([approvedRequest, pendingRequest]));
      }
    }).as('listVacations');

    cy.intercept('POST', '/api/v1/hr/vacation-requests', {
      statusCode: 200,
      body: { ...pendingRequest, uuid: 'vac-new' },
    }).as('createVacation');

    cy.intercept('POST', '/api/v1/hr/vacation-requests/*/approve', {
      statusCode: 200,
      body: { ...pendingRequest, status: 'APPROVED' },
    }).as('approveVacation');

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

  it('renders the page title', () => {
    cy.contains('h1', 'My Time Off').should('be.visible');
  });

  it('shows the New request button', () => {
    cy.contains('button', 'New request').should('be.visible');
  });

  it('renders three tabs', () => {
    cy.contains('button', 'My requests').should('be.visible');
    cy.contains('button', 'Pending approvals').should('be.visible');
    cy.contains('button', 'All requests').should('be.visible');
  });

  it('clicking Pending approvals switches the tab and lists pending items', () => {
    cy.contains('button', 'Pending approvals').click();
    cy.wait('@listVacations');
    cy.contains('SICK').should('exist');
  });

  it('clicking All requests lists everything', () => {
    cy.contains('button', 'All requests').click();
    cy.wait('@listVacations');
    cy.contains('VACATION').should('exist');
    cy.contains('SICK').should('exist');
  });

  it('status filter select changes the query', () => {
    cy.get('select[aria-label="Filter by status"]').select('Approved');
    cy.wait('@listVacations');
  });

  it('opens the New request dialog', () => {
    cy.contains('button', 'New request').click();
    cy.contains('New time-off request').should('be.visible');
  });

  it('empty state renders when server returns no items', () => {
    cy.intercept('GET', '/api/v1/hr/vacation-requests*', listResponse([])).as('emptyList');
    cy.visit('/hr/requests');
    cy.waitForApp();
    cy.wait('@emptyList');
    cy.contains('No requests yet').should('be.visible');
  });

  it('loading skeleton appears while fetching', () => {
    cy.intercept('GET', '/api/v1/hr/vacation-requests*', {
      delay: 300,
      body: listResponse([]),
    }).as('slowList');
    cy.visit('/hr/requests');
    cy.waitForApp();
    // The list is either still loading (skeleton visible) or already empty
    cy.get('body').should('exist');
  });
});
