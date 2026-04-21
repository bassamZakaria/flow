/**
 * Shared surfaces + Gantt UX polish
 *
 * Covers:
 *  - Notification inbox: clickable row navigation, always-visible "Mark all read".
 *  - Sidebar favorites: remove button visible without hover, arrow-key nav.
 *  - Filter bar: active-filter count badge, sort direction indicator.
 *  - Gantt: dependency-arrow SVG renders, scheduler banner is dismissible.
 */

describe('Shared Surfaces Polish — Sidebar + App Shell + Filter Bar + Notifications', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/dashboard');
    cy.waitForApp();
  });

  describe('Sidebar favorites', () => {
    beforeEach(() => {
      // Seed a favorite via localStorage so the favorites section renders.
      cy.window().then((win) => {
        win.localStorage.setItem(
          'fp-favorites',
          JSON.stringify([{ label: 'My Board', path: '/projects' }]),
        );
      });
      cy.visit('/dashboard');
      cy.waitForApp();
    });

    it('remove button is visible without hover', () => {
      cy.get('[data-cy="sidebar-favorites"]').should('exist');
      cy.get('[data-cy="sidebar-favorite-remove"]')
        .first()
        .should('be.visible')
        .and('have.attr', 'aria-label');
    });

    it('arrow keys navigate between favorite items', () => {
      cy.get('[data-cy="sidebar-favorite-link"]').first().focus();
      cy.focused().should('have.attr', 'data-keynav-item');
      // Pressing arrow-down on a single-item list keeps focus on the last item.
      cy.focused().trigger('keydown', { key: 'ArrowDown' });
      cy.focused().should('have.attr', 'data-keynav-item');
    });
  });

  describe('App shell — high contrast toggle', () => {
    it('shows a visible pressed state when toggled on', () => {
      cy.get('[data-cy="high-contrast-toggle"]').should('have.attr', 'aria-pressed', 'false');
      cy.get('[data-cy="high-contrast-toggle"]').click();
      cy.get('[data-cy="high-contrast-toggle"]')
        .should('have.attr', 'aria-pressed', 'true')
        .and('have.attr', 'data-pressed', 'true');
      // Clean up so we don't affect other specs
      cy.get('[data-cy="high-contrast-toggle"]').click();
    });
  });

  describe('Notification inbox', () => {
    it('"Mark all read" button is always visible (disabled when no unread)', () => {
      cy.intercept('GET', '/api/v1/activity*', { body: { items: [], meta: { total: 0 } } }).as(
        'emptyNotifs',
      );
      cy.visit('/dashboard');
      cy.waitForApp();
      cy.get('button[aria-label*="Notification"]').click();
      cy.get('[data-cy="notifications-mark-all-read"]').should('be.visible').and('be.disabled');
    });

    it('notification row with TASK entity navigates to the project list', () => {
      // Arrange: seed one task-typed activity row and a project whose id matches.
      const projectUuid = '11111111-1111-4111-8111-111111111111';
      const projectId = 42;
      const entry = {
        id: 1,
        uuid: '22222222-2222-4222-8222-222222222222',
        entityType: 'TASK',
        entityId: 77,
        entityUuid: '33333333-3333-4333-8333-333333333333',
        action: 'CREATED',
        actorId: null,
        actor: { uuid: 'a', firstName: 'Alice', lastName: 'Doe' },
        workspaceId: 1,
        projectId,
        projectUuid,
        createdAt: new Date().toISOString(),
      };
      cy.intercept('GET', '/api/v1/activity*', {
        body: { items: [entry], meta: { total: 1, page: 1, pageSize: 20 } },
      }).as('seededNotifs');
      cy.visit('/dashboard');
      cy.waitForApp();

      cy.get('button[aria-label*="Notification"]').click();
      cy.get('[data-cy="notification-row"]').first().should('have.attr', 'href').and('include', `/list/${projectUuid}`);
      cy.get('[data-cy="notification-row"]').first().click();
      cy.url().should('include', `/list/${projectUuid}`);
    });
  });
});

describe('Filter Bar — active-count badge + sort indicator', () => {
  let projectUuid: string;

  before(() => {
    cy.getFirstProjectUuid().then((uuid) => {
      projectUuid = uuid;
    });
  });

  beforeEach(() => {
    cy.interceptApi();
    cy.visit(`/list/${projectUuid}`);
    cy.waitForApp();
  });

  it('renders the active-filter count badge when a filter is active', () => {
    cy.get('[data-cy="filter-active-count"]').should('not.exist');
    cy.get('select').first().select('TODO');
    cy.get('[data-cy="filter-active-count"]').should('be.visible').and('contain.text', '1');
  });

  it('sort-order button shows active indicator when direction is flipped', () => {
    cy.get('[data-cy="filter-sort-order"]').should('have.attr', 'aria-pressed', 'false');
    cy.get('[data-cy="filter-sort-order"]').click();
    cy.get('[data-cy="filter-sort-order"]')
      .should('have.attr', 'aria-pressed', 'true')
      .and('have.attr', 'data-active', 'true');
  });
});

describe('Gantt — dependency arrows + dismissible banner', () => {
  let projectUuid: string;

  before(() => {
    cy.getFirstProjectUuid().then((uuid) => {
      projectUuid = uuid;
    });
  });

  beforeEach(() => {
    cy.interceptApi();
  });

  it('renders an SVG dependency arrow when ganttData has an edge', () => {
    const now = Date.now();
    const payload = {
      project: { id: 1, uuid: projectUuid, name: 'Seed', key: 'SEED' },
      steps: [
        {
          stepUuid: 's1',
          taskUuid: 't1',
          taskNumber: 1,
          taskTitle: 'Predecessor task with a fairly long name',
          phaseType: 'DEVELOPMENT',
          stepKey: 'IMPLEMENT',
          plannedStart: new Date(now).toISOString(),
          plannedFinish: new Date(now + 86400000).toISOString(),
          isCritical: false,
          estimatedMinutes: 60,
        },
        {
          stepUuid: 's2',
          taskUuid: 't2',
          taskNumber: 2,
          taskTitle: 'Successor task',
          phaseType: 'DEVELOPMENT',
          stepKey: 'IMPLEMENT',
          plannedStart: new Date(now + 86400000 * 2).toISOString(),
          plannedFinish: new Date(now + 86400000 * 3).toISOString(),
          isCritical: false,
          estimatedMinutes: 60,
        },
      ],
      dependencies: [{ fromTaskUuid: 't1', toTaskUuid: 't2' }],
    };
    cy.intercept('GET', '/api/v1/projects/*/scheduling/gantt', { body: payload }).as(
      'ganttWithDeps',
    );
    cy.visit(`/gantt/${projectUuid}`);
    cy.waitForApp();
    cy.wait('@ganttWithDeps');

    cy.get('[data-cy="gantt-dependency-arrows"]').should('exist');
    cy.get('[data-cy="gantt-dependency-arrow"]').should('have.length.greaterThan', 0);
    // Bar title attribute carries full step/task info.
    cy.get('[data-cy="gantt-bar"]').first().should('have.attr', 'title');
  });

  it('scheduler success banner has a dismiss button that hides the banner', () => {
    cy.intercept('POST', '/api/v1/projects/*/scheduling/run', {
      body: { scheduled: 3, projectFinish: '2026-06-01T00:00:00.000Z' },
    }).as('quickScheduler');
    cy.visit(`/gantt/${projectUuid}`);
    cy.waitForApp();

    cy.contains('button', 'Run scheduler').click();
    cy.wait('@quickScheduler');
    cy.get('[data-cy="gantt-scheduler-banner"]').should('be.visible');
    cy.get('[data-cy="gantt-scheduler-banner-dismiss"]').click();
    cy.get('[data-cy="gantt-scheduler-banner"]').should('not.exist');
  });
});
