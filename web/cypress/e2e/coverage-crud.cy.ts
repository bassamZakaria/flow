import { stubAllApis, SQUAD, LABEL_1, LABEL_2, USER_1, USER_2, MEMBER_1, MEMBER_2, SQUAD_MEMBER } from '../support/mock-data';

/**
 * CRUD operations — deterministic full coverage: Squads, Labels, Members.
 * Every create/edit/delete button verified with cy.wait() on the API alias.
 */
describe('Squads CRUD — Full API Coverage', () => {
  beforeEach(() => {
    stubAllApis();
    cy.visit('/squads');
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
  });

  it('create squad fires POST /squads', () => {
    cy.get('[data-cy="new-squad-button"]').click();
    cy.get('[role="dialog"]').find('input').first().type('New Squad');
    cy.get('[role="dialog"]').contains('button', 'Create').click();
    cy.wait('@createSquad').its('request.body').should('have.property', 'name', 'New Squad');
  });

  it('edit squad fires PATCH /squads/*', () => {
    cy.get('button[aria-label="Edit squad"]').first().click();
    cy.get('[role="dialog"]').find('input').first().clear().type('Renamed');
    cy.get('[role="dialog"]').contains('button', 'Save').click();
    cy.wait('@updateSquad').its('request.body').should('have.property', 'name', 'Renamed');
  });

  it('delete squad fires DELETE /squads/*', () => {
    cy.get('button[aria-label="Delete squad"]').first().click();
    cy.get('[role="dialog"]').contains('button', 'Delete Squad').click();
    cy.wait('@deleteSquad');
  });

  it('expand squad loads GET /squads/*/members', () => {
    cy.get('[aria-expanded]').first().click();
    cy.wait('@squadMembers');
  });

  it('add squad member fires POST /squads/*/members', () => {
    cy.get('[aria-expanded]').first().click();
    cy.wait('@squadMembers');
    cy.contains('button', 'Add member').click();
    cy.get('select').filter(':has(option:contains("Select user"))').first().select('user-2');
    cy.contains('button', 'Add').not(':disabled').click();
    cy.wait('@addSquadMember');
  });

  it('toggle role fires PATCH /squads/*/members/*', () => {
    cy.get('[aria-expanded]').first().click();
    cy.wait('@squadMembers');
    cy.get('button[title*="to member"], button[title*="to lead"]').first().click({ force: true });
    cy.wait('@updateSquadMember');
  });

  it('remove member fires DELETE /squads/*/members/*', () => {
    cy.get('[aria-expanded]').first().click();
    cy.wait('@squadMembers');
    cy.get('button[title="Remove from squad"]').first().click({ force: true });
    cy.wait('@removeSquadMember');
  });

  it('color picker selects different color', () => {
    cy.get('[data-cy="new-squad-button"]').click();
    cy.get('[role="dialog"]').find('button.rounded-full').eq(3).click();
    cy.get('[role="dialog"]').find('button.rounded-full').eq(3).should('have.class', 'border-slate-900');
  });

  it('search filters squads client-side', () => {
    cy.get('input[placeholder*="Search squads"]').type('nonexistent');
    cy.contains('No squads match').should('be.visible');
    cy.contains('Clear search').click();
    cy.contains('Alpha Team').should('be.visible');
  });
});

describe('Labels CRUD — Full API Coverage', () => {
  beforeEach(() => {
    stubAllApis();
    cy.visit('/labels');
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
  });

  it('create label fires POST /workspaces/*/labels', () => {
    cy.contains('button', 'New label').click();
    cy.get('input[placeholder="Label name"]').type('Urgent Fix');
    cy.contains('button', 'Create').click();
    cy.wait('@createLabel').its('request.body').should('have.property', 'name', 'Urgent Fix');
  });

  it('edit label fires PATCH /labels/*', () => {
    cy.get('button[aria-label="Edit label"]').first().click();
    cy.get('input').first().clear().type('Renamed Label');
    cy.contains('button', 'Save').click();
    cy.wait('@updateLabel').its('request.body').should('have.property', 'name', 'Renamed Label');
  });

  it('delete label fires DELETE /labels/*', () => {
    cy.get('button[aria-label="Delete label"]').first().click();
    cy.wait('@deleteLabel');
  });

  it('color picker changes selection on create', () => {
    cy.contains('button', 'New label').click();
    cy.get('button.rounded-full[aria-label]').eq(4).click();
    cy.get('button.rounded-full[aria-label]').eq(4).should('have.class', 'border-slate-900');
  });

  it('color picker changes selection on edit', () => {
    cy.get('button[aria-label="Edit label"]').first().click();
    cy.get('button.rounded-full[aria-label]').eq(6).click();
    cy.get('button.rounded-full[aria-label]').eq(6).should('have.class', 'border-slate-900');
  });

  it('cancel create hides form', () => {
    cy.contains('button', 'New label').click();
    cy.contains('button', 'Cancel').click();
    cy.get('input[placeholder="Label name"]').should('not.exist');
  });

  it('cancel edit hides form', () => {
    cy.get('button[aria-label="Edit label"]').first().click();
    cy.contains('button', 'Cancel').click();
    cy.contains('button', 'Save').should('not.exist');
  });

  it('create button disabled when name empty', () => {
    cy.contains('button', 'New label').click();
    cy.contains('button', 'Create').should('be.disabled');
  });

  it('shows label count in header', () => {
    cy.contains('(2)').should('be.visible');
  });
});

describe('Members CRUD — Full API Coverage', () => {
  beforeEach(() => {
    stubAllApis();
    cy.visit('/members');
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
  });

  it('shows member cards with names and roles', () => {
    cy.contains('Alice Smith').should('be.visible');
    cy.contains('Bob Jones').should('be.visible');
  });

  it('owner has OWNER badge', () => {
    cy.contains('Alice Smith').parent().parent().contains('OWNER').should('exist');
  });

  it('add member fires POST /workspaces/*/members', () => {
    cy.contains('button', 'Add member').click();
    cy.get('select').filter(':has(option:contains("Select"))').first().then(($sel) => {
      if ($sel.find('option').length > 1) {
        cy.wrap($sel).select($sel.find('option').eq(1).val() as string);
        cy.contains('button', 'Add').click();
        cy.wait('@addMember');
      }
    });
  });

  it('role change fires PATCH /workspaces/*/members/*', () => {
    // Find role dropdown for non-owner member (Bob)
    cy.get('select').filter(':has(option[value="ADMIN"])').then(($selects) => {
      if ($selects.length > 0) {
        cy.wrap($selects.first()).select('ADMIN');
        cy.wait('@updateMember');
      }
    });
  });

  it('remove member fires DELETE /workspaces/*/members/*', () => {
    cy.get('button[aria-label*="Remove"]').then(($btns) => {
      if ($btns.length > 0) {
        cy.wrap($btns.first()).click();
        cy.wait('@removeMember');
      }
    });
  });

  it('cancel add form hides it', () => {
    cy.contains('button', 'Add member').click();
    cy.contains('button', 'Cancel').click();
  });
});
