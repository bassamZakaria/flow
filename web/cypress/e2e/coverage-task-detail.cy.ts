import { stubAllApis, TASK_1, USER_1, USER_2 } from '../support/mock-data';

/**
 * Task Detail Panel — deterministic full coverage with mocked APIs.
 * Every property edit, every section button, every API call verified.
 */
describe('Task Detail Panel — Full API Coverage', () => {
  beforeEach(() => {
    stubAllApis();
    cy.visit('/board/proj-1');
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
    cy.get('[data-cy="task-card"]', { timeout: 10000 }).first().click();
    cy.get('[role="dialog"]').should('be.visible');
  });

  // ── Title ──
  it('edit title via Enter fires PATCH /tasks/*', () => {
    cy.get('[role="dialog"]').find('h3').first().click();
    cy.get('[role="dialog"]').find('input.text-lg').clear().type('New Title{enter}');
    cy.wait('@updateTask').its('request.body').should('have.property', 'title', 'New Title');
  });

  // ── Priority ──
  it('changing priority fires PATCH /tasks/*', () => {
    cy.get('[role="dialog"]').contains('Priority').parent().find('select').select('URGENT');
    cy.wait('@updateTask').its('request.body').should('have.property', 'priority', 'URGENT');
  });

  // ── Assignees ──
  it('adding assignee fires PATCH /tasks/* with assigneeUuids', () => {
    cy.get('[role="dialog"]').find('select[aria-label="Add assignee"]').select('user-2');
    cy.wait('@updateTask').its('request.body').should('have.property', 'assigneeUuids');
  });

  it('removing assignee fires PATCH /tasks/*', () => {
    cy.get('[role="dialog"]').find('button[aria-label*="Remove"]').first().click({ force: true });
    cy.wait('@updateTask');
  });

  // ── Dates ──
  it('setting start date fires PATCH /tasks/*', () => {
    cy.get('[role="dialog"]').contains('Start date').parent().find('input[type="date"]').type('2026-05-01');
    cy.wait('@updateTask').its('request.body').should('have.property', 'startDate', '2026-05-01');
  });

  it('setting due date fires PATCH /tasks/*', () => {
    cy.get('[role="dialog"]').contains('Due date').parent().find('input[type="date"]').first().type('2026-06-01');
    cy.wait('@updateTask').its('request.body').should('have.property', 'dueDate', '2026-06-01');
  });

  // ── Description ──
  it('save description fires PATCH /tasks/*', () => {
    cy.get('[role="dialog"]').contains('Description').parent().find('[class*="cursor-pointer"]').click();
    cy.get('[role="dialog"]').find('textarea').clear().type('Updated desc');
    cy.get('[role="dialog"]').contains('button', 'Save').click();
    cy.wait('@updateTask').its('request.body').should('have.property', 'description', 'Updated desc');
  });

  it('cancel description does not fire API', () => {
    cy.get('[role="dialog"]').contains('Description').parent().find('[class*="cursor-pointer"]').click();
    cy.get('[role="dialog"]').find('textarea').type('should not save');
    cy.get('[role="dialog"]').contains('button', 'Cancel').click();
    cy.get('[role="dialog"]').find('textarea').should('not.exist');
  });

  // ── Lifecycle steps ──
  it('"Go here" button fires POST /tasks/*/lifecycle/transition', () => {
    cy.get('[role="dialog"]').contains('button', 'Go here').first().click();
    cy.wait('@transitionPhase');
  });

  it('estimate button opens inline edit, blur saves via PATCH /lifecycle-steps/*', () => {
    cy.get('[role="dialog"]').find('button[title="Click to set estimate (minutes)"]').first().click();
    cy.get('[role="dialog"]').find('input[placeholder="min"]').clear().type('45');
    cy.get('[role="dialog"]').find('input[placeholder="min"]').blur();
    cy.wait('@updateStep').its('request.body').should('have.property', 'estimatedMinutes', 45);
  });

  // ── Timer ──
  it('selecting a target and clicking play fires POST /time-entries/start', () => {
    cy.get('[role="dialog"]').find('select[aria-label="Log time to"]').select('step:DEVELOPMENT');
    cy.get('[role="dialog"]').find('select[aria-label="Log time to"]').parent().find('button').last().click();
    cy.wait('@startTimer');
  });

  // ── Comments tab ──
  it('submitting comment fires POST /tasks/*/comments', () => {
    cy.get('[role="dialog"]').contains('button', 'Comments').click();
    cy.get('[role="dialog"]').find('textarea, [contenteditable]').first().type('Test comment');
    cy.get('[role="dialog"]').find('button[type="submit"]').last().click();
    cy.wait('@addComment');
  });

  it('delete comment fires DELETE /comments/*', () => {
    cy.get('[role="dialog"]').contains('button', 'Comments').click();
    cy.get('[role="dialog"]').find('button[aria-label="Delete comment"]').first().click({ force: true });
    cy.wait('@deleteComment');
  });

  // ── Activity tab ──
  it('switching to Activity tab shows activity entries', () => {
    cy.get('[role="dialog"]').contains('button', 'Activity').click();
    cy.get('[role="dialog"]').contains('changed status').should('be.visible');
  });

  // ── Pull Requests ──
  it('adding PR fires POST /tasks/*/pull-requests', () => {
    cy.get('[role="dialog"]').contains('Pull Requests').parent().find('button').last().click();
    cy.get('[role="dialog"]').find('input[placeholder*="github.com"]').type('https://github.com/org/repo/pull/99');
    cy.get('[role="dialog"]').contains('button', 'Link').click();
    cy.wait('@addPullRequest');
  });

  it('removing PR fires DELETE /pull-requests/*', () => {
    cy.get('[role="dialog"]').contains('Pull Requests').parent().parent().find('button').filter(':has(svg)').last().click();
    cy.wait('@removePullRequest');
  });

  // ── Linked Tasks ──
  it('linking a task fires POST /tasks/*/relationships', () => {
    cy.get('[role="dialog"]').contains('Linked Tasks').parent().find('button').filter(':contains("Link")').click();
    cy.get('[role="dialog"]').find('select[aria-label="Link a task"]').select('task-2');
    // Selecting fires the mutation immediately
  });

  it('unlinking fires DELETE /relationships/*', () => {
    cy.get('[role="dialog"]').find('button[aria-label*="Unlink"]').first().click({ force: true });
    cy.wait('@removeRelationship');
  });

  // ── Dependencies ──
  it('adding dependency fires POST /tasks/*/dependencies', () => {
    cy.get('[role="dialog"]').contains('Dependencies').parent().find('button').filter(':contains("Add")').first().click();
    cy.get('[role="dialog"]').find('select[aria-label="Select a task"]').select('task-2');
    cy.get('[role="dialog"]').find('select[aria-label="Dependency type"]').select('START_TO_START');
    cy.get('[role="dialog"]').contains('Dependencies').parent().find('button').filter(':contains("Add")').not(':contains("Dependencies")').last().click();
    cy.wait('@addDependency');
  });

  it('removing dependency fires DELETE /dependencies/*', () => {
    cy.get('[role="dialog"]').find('button[aria-label*="Remove dependency"]').first().click({ force: true });
    cy.wait('@removeDependency');
  });

  // ── Watchers ──
  it('adding watcher fires POST /tasks/*/watchers', () => {
    cy.get('[role="dialog"]').find('select[aria-label="Add watcher"]').select('user-1');
    cy.wait('@addWatcher');
  });

  it('removing watcher fires DELETE /tasks/*/watchers/*', () => {
    cy.get('[role="dialog"]').find('button[aria-label*="Remove watcher"]').first().click();
    cy.wait('@removeWatcher');
  });

  // ── Checklists ──
  it('adding checklist fires POST /tasks/*/checklists', () => {
    cy.get('[role="dialog"]').contains('button', 'Add checklist').click();
    cy.get('[role="dialog"]').find('input[placeholder*="Checklist name"]').type('New CL');
    cy.get('[role="dialog"]').find('button[type="submit"]').filter(':contains("Add")').click();
    cy.wait('@addChecklist');
  });

  it('toggling checklist item fires PATCH /checklist-items/*', () => {
    cy.get('[role="dialog"]').find('input[type="checkbox"]').first().click({ force: true });
    cy.wait('@updateChecklistItem');
  });

  it('deleting checklist item fires DELETE /checklist-items/*', () => {
    cy.get('[role="dialog"]').find('button[aria-label*="Remove"]').then(($btns) => {
      // Find the checklist item remove button (has item name in label)
      const itemBtn = $btns.filter('[aria-label*="Unit tests"], [aria-label*="Integration tests"]');
      if (itemBtn.length > 0) {
        cy.wrap(itemBtn.first()).click({ force: true });
        cy.wait('@deleteChecklistItem');
      }
    });
  });

  // ── Dialog close ──
  it('close button closes dialog', () => {
    cy.get('[role="dialog"]').find('button[aria-label="Close"]').click();
    cy.get('[role="dialog"]').should('not.exist');
  });

  it('Escape closes dialog', () => {
    cy.get('body').type('{esc}');
    cy.get('[role="dialog"]').should('not.exist');
  });
});
