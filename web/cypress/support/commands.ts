/// <reference types="cypress" />

declare global {
  namespace Cypress {
    interface Chainable {
      /** Wait for the app shell to fully load (sidebar + main content visible) */
      waitForApp(): Chainable<void>;
      /** Navigate to a page via the sidebar */
      navigateTo(label: string): Chainable<void>;
      /** Open the command palette */
      openCommandPalette(): Chainable<void>;
      /** Get a project UUID from the API for test navigation */
      getFirstProjectUuid(): Chainable<string>;
      /** Intercept and alias common API calls */
      interceptApi(): Chainable<void>;
    }
  }
}

Cypress.Commands.add('waitForApp', () => {
  cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
  cy.get('[data-cy="main-content"]', { timeout: 15000 }).should('exist');
});

Cypress.Commands.add('navigateTo', (label: string) => {
  const slug = label.toLowerCase().replace(/\s+/g, '-');
  cy.get(`[data-cy="nav-${slug}"]`).click();
});

Cypress.Commands.add('openCommandPalette', () => {
  cy.get('[data-cy="search-button"]').click();
});

Cypress.Commands.add('getFirstProjectUuid', () => {
  return cy
    .request('GET', '/api/v1/workspaces')
    .then((wsRes) => {
      const ws = wsRes.body.items?.[0] ?? wsRes.body[0];
      if (!ws) throw new Error('No workspace found');
      return cy.request('GET', `/api/v1/workspaces/${ws.uuid}/projects`);
    })
    .then((projRes) => {
      const project = projRes.body.items?.[0] ?? projRes.body[0];
      if (!project) throw new Error('No project found');
      return project.uuid;
    });
});

Cypress.Commands.add('interceptApi', () => {
  cy.intercept('GET', '/api/v1/feature-flags').as('featureFlags');
  cy.intercept('GET', '/api/v1/workspaces').as('workspaces');
  cy.intercept('GET', '/api/v1/workspaces/*/projects').as('projects');
  cy.intercept('GET', '/api/v1/workspaces/*/spaces-hierarchy').as('hierarchy');
  cy.intercept('GET', '/api/v1/projects/*/boards').as('boards');
  cy.intercept('GET', '/api/v1/boards/*').as('board');
  cy.intercept('GET', '/api/v1/projects/*/tasks*').as('tasks');
  cy.intercept('POST', '/api/v1/tasks').as('createTask');
  cy.intercept('PATCH', '/api/v1/tasks/*').as('updateTask');
  cy.intercept('DELETE', '/api/v1/tasks/*').as('deleteTask');
  cy.intercept('GET', '/api/v1/users').as('users');
  cy.intercept('GET', '/api/v1/workspaces/*/squads').as('squads');
  cy.intercept('POST', '/api/v1/squads').as('createSquad');
  cy.intercept('GET', '/api/v1/time-entries*').as('timeEntries');
  // Labels
  cy.intercept('GET', '/api/v1/workspaces/*/labels').as('labels');
  cy.intercept('POST', '/api/v1/workspaces/*/labels').as('createLabel');
  cy.intercept('PATCH', '/api/v1/labels/*').as('updateLabel');
  cy.intercept('DELETE', '/api/v1/labels/*').as('deleteLabel');
  // Task detail
  cy.intercept('GET', '/api/v1/tasks/*').as('taskDetail');
  cy.intercept('POST', '/api/v1/tasks/*/comments').as('addComment');
  cy.intercept('DELETE', '/api/v1/comments/*').as('deleteComment');
  cy.intercept('POST', '/api/v1/tasks/*/checklists').as('addChecklist');
  cy.intercept('POST', '/api/v1/checklists/*/items').as('addChecklistItem');
  cy.intercept('PATCH', '/api/v1/checklist-items/*').as('updateChecklistItem');
  cy.intercept('POST', '/api/v1/tasks/*/watchers').as('addWatcher');
  cy.intercept('DELETE', '/api/v1/tasks/*/watchers/*').as('removeWatcher');
  // Phases
  cy.intercept('GET', '/api/v1/tasks/*/phases').as('phases');
  cy.intercept('POST', '/api/v1/phases/*/transition').as('transitionPhase');
  cy.intercept('PATCH', '/api/v1/steps/*').as('updateStep');
  // Dependencies & relationships
  cy.intercept('POST', '/api/v1/tasks/*/relationships').as('addRelationship');
  cy.intercept('DELETE', '/api/v1/relationships/*').as('removeRelationship');
  cy.intercept('POST', '/api/v1/tasks/*/dependencies').as('addDependency');
  cy.intercept('DELETE', '/api/v1/dependencies/*').as('removeDependency');
  // Members
  cy.intercept('GET', '/api/v1/workspaces/*/members').as('members');
  cy.intercept('POST', '/api/v1/workspaces/*/members').as('addMember');
  cy.intercept('PATCH', '/api/v1/workspaces/*/members/*').as('updateMember');
  cy.intercept('DELETE', '/api/v1/workspaces/*/members/*').as('removeMember');
  // Saved views
  cy.intercept('GET', '/api/v1/projects/*/views').as('views');
  cy.intercept('POST', '/api/v1/projects/*/views').as('createView');
  cy.intercept('DELETE', '/api/v1/views/*').as('deleteView');
  // Bulk
  cy.intercept('POST', '/api/v1/tasks/bulk').as('bulkUpdateTasks');
  // Board columns
  cy.intercept('POST', '/api/v1/tasks/*/move').as('moveTask');
  // Scheduling & standup
  cy.intercept('POST', '/api/v1/projects/*/scheduling/run').as('runScheduler');
  cy.intercept('GET', '/api/v1/projects/*/scheduling/gantt').as('ganttData');
  cy.intercept('POST', '/api/v1/workspaces/*/standup/generate').as('generateStandup');
  cy.intercept('GET', '/api/v1/workspaces/*/standup/history').as('standupHistory');
  // Import
  cy.intercept('POST', '/api/v1/import/clickup').as('importClickup');
  // Timer
  cy.intercept('POST', '/api/v1/time-entries/start').as('startTimer');
  cy.intercept('POST', '/api/v1/time-entries/*/stop').as('stopTimer');
});

export {};
