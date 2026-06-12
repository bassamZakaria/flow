/**
 * Smoke — every top-level route renders without an error boundary.
 *
 * Purpose: catch the "blank page / crashed route / infinite skeleton" class of
 * regression early, so we don't need another manual click-through audit to
 * discover a page is broken. See docs/ux-punch-list.md.
 *
 * Each test:
 *   1. Stubs the full API surface with stubAllApis() — every route gets
 *      deterministic success responses.
 *   2. Visits the route.
 *   3. Asserts the AppShell rendered (sidebar + main-content present).
 *   4. Asserts the ErrorBoundary fallback is NOT visible.
 *   5. Asserts the NotFoundPage is NOT visible.
 *
 * If a page silently crashes, this spec fails loudly.
 */
import { stubAllApis, PROJECT } from '../support/mock-data';

const GLOBAL_ROUTES = [
  { name: 'Dashboard', path: '/dashboard' },
  { name: 'Focus', path: '/focus' },
  { name: 'Pull Requests', path: '/pull-requests' },
  { name: 'Reports', path: '/reports' },
  { name: 'Spaces', path: '/spaces' },
  { name: 'Timesheets', path: '/timesheets' },
  { name: 'Squads', path: '/squads' },
  { name: 'Workload', path: '/workload' },
  { name: 'Standup', path: '/standup' },
  { name: 'Members', path: '/members' },
  { name: 'Import', path: '/import' },
  { name: 'Profile', path: '/profile' },
  { name: 'HR Requests', path: '/hr/requests' },
  { name: 'HR Calendar', path: '/hr/calendar' },
];

const PROJECT_SCOPED_ROUTES = [
  { name: 'Board', path: `/board/${PROJECT.uuid}` },
  { name: 'List', path: `/list/${PROJECT.uuid}` },
  { name: 'Calendar', path: `/calendar/${PROJECT.uuid}` },
  { name: 'Gantt', path: `/gantt/${PROJECT.uuid}` },
];

describe('Smoke — every top-level route renders without error', () => {
  beforeEach(() => {
    stubAllApis();

    const todayDate = new Date().toISOString().slice(0, 10);
    const dailyPlanResponse = {
      uuid: null,
      planDate: todayDate,
      userTz: 'UTC',
      committedAt: null,
      totalPlannedMinutes: 0,
      committedTotalPlannedMinutes: null,
      plannedDeltaMinutes: null,
      workdayMinutes: 480,
      items: [],
    };

    // HR + integrations endpoints aren't part of stubAllApis — give them safe
    // empty responses so the HR pages render a normal empty state.
    cy.intercept('GET', '/api/v1/hr/vacation-requests', {
      body: { items: [], meta: { page: 1, pageSize: 25, total: 0 } },
    }).as('vacationRequests');
    cy.intercept('GET', '/api/v1/hr/vacation-requests?*', {
      body: { items: [], meta: { page: 1, pageSize: 25, total: 0 } },
    }).as('vacationRequestsFiltered');
    cy.intercept('GET', '/api/v1/hr/vacation-requests/calendar*', { body: [] }).as('vacationCalendar');
    cy.intercept('GET', '/api/v1/hr/vacation-requests/out-today', { body: [] }).as('vacationOutToday');
    cy.intercept('GET', '/api/v1/hr/vacation-requests/upcoming*', { body: [] }).as('vacationUpcoming');

    // Focus + Reports endpoints aren't part of stubAllApis — give them safe
    // empty responses so both pages render their normal empty states. The PR
    // dashboard needs no API stubs: with no GitHub settings in localStorage
    // it renders its "Connect GitHub" setup state.
    cy.intercept('GET', '/api/v1/daily-plans/today', { body: dailyPlanResponse }).as('dailyPlanTodayBare');
    cy.intercept('GET', '/api/v1/daily-plans/today?*', { body: dailyPlanResponse }).as('dailyPlanToday');
    cy.intercept('GET', '/api/v1/daily-plans/today/pr-links', {
      body: { linksByTaskUuid: {} },
    }).as('dailyPlanPrLinksBare');
    cy.intercept('GET', '/api/v1/daily-plans/today/pr-links?*', {
      body: { linksByTaskUuid: {} },
    }).as('dailyPlanPrLinks');
    cy.intercept('GET', '/api/v1/workspaces/*/tasks*', {
      body: { items: [], meta: { total: 0 } },
    }).as('workspaceTasks');
    cy.intercept('GET', '/api/v1/reports/definitions', { body: [] }).as('reportDefinitions');
    cy.intercept('GET', '/api/v1/workspaces/*/reports/saved', { body: [] }).as('savedReports');
  });

  function assertHealthy(routeName: string): void {
    // AppShell rendered — sidebar + main-content are always visible when auth
    // passes and the route component mounts.
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
    cy.get('[data-cy="main-content"]', { timeout: 15000 }).should('exist');

    // ErrorBoundary's fallback UI must NOT be visible — its headline string is
    // "Something went wrong" (see ui/components/shared/error-boundary.tsx).
    cy.contains('Something went wrong').should('not.exist');

    // The 404 page must NOT be visible — its headline string is "Page not
    // found" (see ui/components/not-found-page.tsx).
    cy.contains('Page not found').should('not.exist');

    cy.log(`smoke ok: ${routeName}`);
  }

  [...GLOBAL_ROUTES, ...PROJECT_SCOPED_ROUTES].forEach(({ name, path }) => {
    it(`${name} (${path}) renders the shell without an error boundary`, () => {
      cy.visit(path);
      cy.url().should('include', path);
      assertHealthy(name);
    });
  });
});
