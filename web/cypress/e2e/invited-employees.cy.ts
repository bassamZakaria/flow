describe('Invited employees show with badge', () => {
  beforeEach(() => {
    cy.interceptApi();
  });

  it('Members page renders the Invited badge for stub users', () => {
    cy.intercept('GET', '/api/v1/workspaces/*/members', {
      body: {
        data: [
          {
            uuid: '00000000-0000-0000-0000-000000000001',
            workspaceId: 1,
            userId: 1,
            role: 'OWNER',
            user: {
              id: 1,
              uuid: '11111111-1111-1111-1111-111111111111',
              email: 'owner@flow.test',
              firstName: 'Olivia',
              lastName: 'Owner',
              avatarUrl: null,
              isActive: true,
              invitedAt: null,
            },
          },
          {
            uuid: '00000000-0000-0000-0000-000000000002',
            workspaceId: 1,
            userId: 2,
            role: 'MEMBER',
            user: {
              id: 2,
              uuid: '22222222-2222-2222-2222-222222222222',
              email: 'fresh-invitee@flow.test',
              firstName: '',
              lastName: '',
              avatarUrl: null,
              isActive: true,
              invitedAt: '2026-05-06T10:00:00.000Z',
            },
          },
        ],
      },
    }).as('membersList');

    cy.visit('/members');
    cy.waitForApp();
    cy.wait('@membersList');

    cy.contains('fresh-invitee@flow.test').should('be.visible');
    cy.contains('Invited').should('be.visible');

    cy.contains('owner@flow.test')
      .parents('[class*="gap-3"]')
      .first()
      .within(() => {
        cy.contains('Invited').should('not.exist');
      });
  });
});
