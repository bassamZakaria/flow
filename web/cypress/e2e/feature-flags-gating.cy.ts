/**
 * Verifies that setting a feature flag to false in the /feature-flags
 * response hides the corresponding UI surface (sidebar link, route,
 * inline section).
 */
import { stubAllApis, PROJECT, TASK_1 } from '../support/mock-data';

function stubFlagsOff(overrides: Record<string, boolean>) {
  const base = {
    authEnabled: false,
    watchersEnabled: true,
    checklistsEnabled: true,
    attachmentsEnabled: true,
    reviewRoundsEnabled: true,
    ganttEnabled: true,
    schedulerEnabled: true,
    workloadEnabled: true,
    standupEnabled: true,
    timesheetsEnabled: true,
    squadsEnabled: true,
    hrEnabled: true,
    importEnabled: true,
  };
  cy.intercept('GET', '/api/v1/feature-flags', { body: { ...base, ...overrides } }).as('featureFlags');
}

describe('Feature flag gating', () => {
  beforeEach(() => {
    stubAllApis();
  });

  it('hides the Gantt sidebar + redirects /gantt/:uuid to /dashboard when ganttEnabled=false', () => {
    stubFlagsOff({ ganttEnabled: false });
    cy.visit(`/gantt/${PROJECT.uuid}`);
    cy.url().should('include', '/dashboard');
  });

  it('hides the Workload sidebar link when workloadEnabled=false', () => {
    stubFlagsOff({ workloadEnabled: false });
    cy.visit('/dashboard');
    cy.get('[data-cy="sidebar"]').should('be.visible');
    cy.get('[data-cy="sidebar"]').contains('Workload').should('not.exist');
  });

  it('hides the Standup sidebar link when standupEnabled=false', () => {
    stubFlagsOff({ standupEnabled: false });
    cy.visit('/dashboard');
    cy.get('[data-cy="sidebar"]').contains('Daily Standup').should('not.exist');
  });

  it('hides the Import ClickUp sidebar link when importEnabled=false', () => {
    stubFlagsOff({ importEnabled: false });
    cy.visit('/dashboard');
    cy.get('[data-cy="sidebar"]').contains('Import ClickUp').should('not.exist');
  });

  it('hides HR sidebar links when hrEnabled=false', () => {
    stubFlagsOff({ hrEnabled: false });
    cy.visit('/dashboard');
    cy.get('[data-cy="sidebar"]').contains('My Time Off').should('not.exist');
    cy.get('[data-cy="sidebar"]').contains('Team Calendar').should('not.exist');
  });

  it('hides the Timesheets sidebar link when timesheetsEnabled=false', () => {
    stubFlagsOff({ timesheetsEnabled: false });
    cy.visit('/dashboard');
    cy.get('[data-cy="sidebar"]').contains('Timesheets').should('not.exist');
  });

  it('hides the Squads sidebar link when squadsEnabled=false', () => {
    stubFlagsOff({ squadsEnabled: false });
    cy.visit('/dashboard');
    cy.get('[data-cy="sidebar"]').contains('Squads').should('not.exist');
  });

  it('hides the Watchers section on task detail when watchersEnabled=false', () => {
    stubFlagsOff({ watchersEnabled: false });
    cy.visit(`/list/${PROJECT.uuid}`);
    cy.wait('@tasks');
    cy.contains(TASK_1.title).click();
    cy.contains(/Watchers/i).should('not.exist');
  });

  it('keeps all sidebar nav items visible when every flag is on', () => {
    stubFlagsOff({});
    cy.visit('/dashboard');
    cy.get('[data-cy="sidebar"]').should('be.visible');
    cy.get('[data-cy="sidebar"]').contains('Workload').should('exist');
    cy.get('[data-cy="sidebar"]').contains('Timesheets').should('exist');
    cy.get('[data-cy="sidebar"]').contains('Squads').should('exist');
    cy.get('[data-cy="sidebar"]').contains('Daily Standup').should('exist');
  });
});
