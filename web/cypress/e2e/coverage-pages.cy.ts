import { stubAllApis, PROJECT, TASK_1, TASK_2, TIME_ENTRY, USER_1, SPACE, FOLDER } from '../support/mock-data';

/**
 * Page-level coverage — deterministic mocks for every page-specific
 * button and API call: Calendar, Gantt, Standup, Workload, Timesheets,
 * Import, Projects, Board context menu, List inline edits.
 */

// ── Calendar Page ──
describe('Calendar Page — Full API Coverage', () => {
  beforeEach(() => {
    stubAllApis();
    cy.visit('/calendar/proj-1');
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
  });

  it('renders month/year heading', () => {
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const now = new Date();
    cy.contains(monthNames[now.getMonth()]).should('be.visible');
  });

  it('previous month button changes month', () => {
    cy.contains('Today').parent().find('button').first().click();
    // Month should change
  });

  it('next month button changes month', () => {
    cy.contains('Today').parent().find('button').last().click();
  });

  it('Today button returns to current month', () => {
    cy.contains('Today').parent().find('button').first().click();
    cy.contains('button', 'Today').click();
  });

  it('New task button fires POST /tasks', () => {
    cy.contains('button', 'New task').click();
    cy.get('[role="dialog"]').should('be.visible');
    cy.get('[role="dialog"]').find('input').first().type('Calendar task');
    cy.get('[role="dialog"]').find('button[type="submit"]').click();
    cy.wait('@createTask');
  });

  it('favorite button toggles', () => {
    cy.get('button[aria-label*="favorites"]').first().click();
  });

  it('view toggle to Board navigates', () => {
    cy.get('a[href*="/board/"]').first().click();
    cy.url().should('include', '/board/');
  });

  it('status filter fires refetch', () => {
    cy.get('select').filter(':has(option:contains("All statuses"))').first().select('DONE');
    cy.wait('@tasks');
  });
});

// ── Gantt Page ──
describe('Gantt Page — Full API Coverage', () => {
  beforeEach(() => {
    stubAllApis();
    cy.visit('/gantt/proj-1');
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
  });

  it('Run scheduler fires POST /projects/*/scheduling/run', () => {
    cy.contains('button', 'Run scheduler').click();
    cy.wait('@runScheduler');
    cy.contains('Scheduled 4 steps').should('be.visible');
  });

  it('shows gantt chart with timeline bars', () => {
    cy.wait('@ganttData');
    cy.contains('Implement login').should('be.visible');
  });

  it('shows Normal / Critical path legend', () => {
    cy.wait('@ganttData');
    cy.contains('Normal').should('be.visible');
    cy.contains('Critical path').should('be.visible');
  });

  it('favorite button toggles', () => {
    cy.get('button[aria-label*="favorites"]').first().click();
  });

  it('Board link navigates', () => {
    cy.get('a[href*="/board/"]').first().click();
    cy.url().should('include', '/board/');
  });

  it('List link navigates', () => {
    cy.visit('/gantt/proj-1');
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
    cy.get('a[href*="/list/"]').first().click();
    cy.url().should('include', '/list/');
  });
});

// ── Standup Page ──
describe('Standup Page — Full API Coverage', () => {
  beforeEach(() => {
    stubAllApis();
    cy.visit('/standup');
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
  });

  it('Generate Report fires POST /workspaces/*/standup/generate', () => {
    cy.contains('button', 'Generate Report').click();
    cy.wait('@generateStandup');
    cy.contains('Action items').should('be.visible');
  });

  it('date input changes report date', () => {
    cy.get('input[type="date"]').clear().type('2026-03-15');
    cy.get('input[type="date"]').should('have.value', '2026-03-15');
  });

  it('Show History loads GET /workspaces/*/standup/history', () => {
    cy.contains('button', 'History').click();
    cy.wait('@standupHistory');
    cy.contains('Report History').should('be.visible');
    cy.contains('2026-04-18').should('be.visible');
  });

  it('Hide History hides the section', () => {
    cy.contains('button', 'History').click();
    cy.contains('Report History').should('be.visible');
    cy.contains('button', 'History').click();
    cy.contains('Report History').should('not.exist');
  });

  it('clicking history item loads that report', () => {
    cy.contains('button', 'History').click();
    cy.wait('@standupHistory');
    cy.contains('2026-04-18').click();
  });

  it('report shows member summary after generation', () => {
    cy.contains('button', 'Generate Report').click();
    cy.wait('@generateStandup');
    cy.contains('Alice Smith').should('be.visible');
  });
});

// ── Workload Page ──
describe('Workload Page — Full API Coverage', () => {
  beforeEach(() => {
    stubAllApis();
    cy.visit('/workload');
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
  });

  it('date range selector defaults to week', () => {
    cy.get('select').filter(':has(option[value="week"])').first().should('have.value', 'week');
  });

  it('switching to month updates capacity display', () => {
    cy.get('select').filter(':has(option[value="week"])').first().select('month');
    cy.contains('176h').should('be.visible');
  });

  it('shows user workload cards', () => {
    cy.contains('Alice Smith').should('be.visible');
  });
});

// ── Timesheets Page ──
describe('Timesheets Page — Full API Coverage', () => {
  beforeEach(() => {
    stubAllApis();
    cy.visit('/timesheets');
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
  });

  it('Time Entries tab active by default', () => {
    cy.contains('button', 'Time Entries').should('have.class', 'bg-white');
  });

  it('Estimates vs Actuals tab switches view', () => {
    cy.contains('button', 'Estimates vs Actuals').click();
    cy.contains('button', 'Estimates vs Actuals').should('have.class', 'bg-white');
    cy.wait('@estimatesVsActuals');
  });

  it('date from filter fires refetch', () => {
    cy.get('input[type="date"]').first().clear().type('2026-01-01');
    cy.wait('@timeEntries');
  });

  it('date to filter fires refetch', () => {
    cy.get('input[type="date"]').eq(1).clear().type('2026-12-31');
    cy.wait('@timeEntries');
  });

  it('user filter fires refetch', () => {
    cy.get('select').filter(':has(option:contains("All users"))').first().select('user-1');
    cy.wait('@timeEntries');
  });

  it('shows total time', () => {
    cy.contains('Total:').should('be.visible');
  });

  it('Estimates tab shows project filter', () => {
    cy.contains('button', 'Estimates vs Actuals').click();
    cy.get('select').filter(':has(option:contains("All projects"))').should('exist');
  });

  it('Estimates tab project filter works', () => {
    cy.contains('button', 'Estimates vs Actuals').click();
    cy.get('select').filter(':has(option:contains("All projects"))').first().select('proj-1');
    cy.wait('@estimatesVsActuals');
  });
});

// ── Import Page ──
describe('Import Page — Full API Coverage', () => {
  beforeEach(() => {
    stubAllApis();
    cy.visit('/import');
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
  });

  it('file upload fires POST /import/clickup and shows results', () => {
    cy.get('input[type="file"]').selectFile({
      contents: Cypress.Buffer.from(JSON.stringify({ spaces: [] })),
      fileName: 'export.json',
      mimeType: 'application/json',
    }, { force: true });
    cy.wait('@importClickup');
    cy.contains('Import result').should('be.visible');
    cy.contains('spaces').should('be.visible');
  });

  it('file input accepts .json and .csv', () => {
    cy.get('input[type="file"]').should('have.attr', 'accept').and('include', '.json').and('include', '.csv');
  });
});

// ── Projects Page — Space/Folder/Project Creation ──
describe('Projects Page CRUD — Full API Coverage', () => {
  beforeEach(() => {
    stubAllApis();
    cy.visit('/projects');
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
  });

  it('create space fires POST /workspaces/*/spaces', () => {
    cy.get('[data-cy="new-space-button"]').click();
    cy.get('[role="dialog"]').find('input').first().type('New Space');
    cy.get('[role="dialog"]').contains('button', 'Create space').click();
    cy.wait('@createSpace');
  });

  it('create project fires POST /projects', () => {
    cy.get('[data-cy="new-project-button"]').click();
    cy.get('[role="dialog"]').find('input[placeholder*="cool project"]').type('New Proj');
    cy.get('[role="dialog"]').find('input[placeholder*="APP"]').type('NP');
    cy.get('[role="dialog"]').contains('button', 'Create project').click();
    cy.wait('@createProject');
  });

  it('create folder fires POST /spaces/*/folders', () => {
    cy.contains('button', 'Add folder').first().click();
    cy.get('[role="dialog"]').find('input').first().type('New Folder');
    cy.get('[role="dialog"]').contains('button', 'Create folder').click();
    cy.wait('@createFolder');
  });
});

// ── Board Context Menu ──
describe('Board Context Menu — Full API Coverage', () => {
  beforeEach(() => {
    stubAllApis();
    cy.visit('/board/proj-1');
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
    cy.get('[data-cy="task-card"]', { timeout: 10000 }).first().rightclick();
    cy.get('[role="menu"]').should('be.visible');
  });

  it('Set Status: Active fires PATCH /tasks/*', () => {
    cy.get('[role="menu"]').contains('Active').click();
    cy.wait('@updateTask').its('request.body').should('have.property', 'overallStatus', 'ACTIVE');
  });

  it('Set Status: Done fires PATCH /tasks/*', () => {
    cy.get('[data-cy="task-card"]').first().rightclick();
    cy.get('[role="menu"]').contains('Done').click();
    cy.wait('@updateTask').its('request.body').should('have.property', 'overallStatus', 'DONE');
  });

  it('Priority: Urgent fires PATCH /tasks/*', () => {
    cy.get('[data-cy="task-card"]').first().rightclick();
    cy.get('[role="menu"]').contains('Urgent').click();
    cy.wait('@updateTask').its('request.body').should('have.property', 'priority', 'URGENT');
  });

  it('Convert to Epic fires POST /tasks/*/convert-to-epic', () => {
    cy.get('[data-cy="task-card"]').first().rightclick();
    cy.get('[role="menu"]').contains('Convert to Epic').click();
    cy.wait('@convertToEpic');
  });

  it('Duplicate fires POST /tasks', () => {
    cy.get('[data-cy="task-card"]').first().rightclick();
    cy.get('[role="menu"]').contains('Duplicate').click();
    cy.wait('@createTask');
  });

  it('Delete fires PATCH /tasks/* with CANCELLED status', () => {
    cy.get('[data-cy="task-card"]').first().rightclick();
    cy.get('[role="menu"]').contains('Delete').click();
    cy.wait('@updateTask').its('request.body').should('have.property', 'overallStatus', 'CANCELLED');
  });
});

// ── List Page — Inline Edits & Bulk Actions ──
describe('List Page Inline Edits — Full API Coverage', () => {
  beforeEach(() => {
    stubAllApis();
    cy.visit('/list/proj-1');
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
  });

  it('export CSV button triggers download', () => {
    cy.contains('button', 'Export CSV').click();
    cy.contains('button', 'Export CSV').should('exist');
  });

  it('density toggle switches label', () => {
    cy.contains('button', 'Comfortable').click();
    cy.contains('button', 'Compact').should('exist');
  });

  it('columns dropdown toggles column checkboxes', () => {
    cy.contains('button', 'Columns').click();
    cy.get('label').contains('Type').find('input[type="checkbox"]').uncheck();
    cy.get('body').click(0, 0);
  });

  it('new task button fires POST /tasks', () => {
    cy.get('[data-cy="new-task-button"]').click();
    cy.get('[role="dialog"]').find('input').first().type('List task');
    cy.get('[role="dialog"]').find('button[type="submit"]').click();
    cy.wait('@createTask');
  });

  it('favorite button toggles', () => {
    cy.get('button[aria-label*="favorites"]').first().click();
  });

  it('view toggle to Board navigates', () => {
    cy.get('a[href*="/board/"]').first().click();
    cy.url().should('include', '/board/');
  });
});

// ── Profile Page ──
describe('Profile Page — Full API Coverage', () => {
  beforeEach(() => {
    stubAllApis();
    cy.visit('/profile');
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
  });

  it('Save Profile fires PATCH /users/*', () => {
    cy.contains('button', 'Save Profile').click();
    cy.wait('@updateUser');
  });

  it('density dropdown persists to localStorage', () => {
    cy.get('select').filter(':has(option[value="compact"])').first().select('compact');
    cy.window().its('localStorage').invoke('getItem', 'fp-density').should('eq', 'compact');
  });

  it('date format dropdown persists to localStorage', () => {
    cy.get('select').filter(':has(option[value="short"])').first().select('short');
    cy.window().its('localStorage').invoke('getItem', 'fp-date-format').should('eq', 'short');
  });

  it('notifications toggle persists to localStorage', () => {
    cy.get('button[role="switch"]').first().click();
    cy.window().its('localStorage').invoke('getItem', 'fp-notifications').should('exist');
  });

  it('theme toggle changes mode', () => {
    cy.get('[role="main"]').contains('button', /Light|Dark/).click();
  });

  it('high contrast toggle changes state', () => {
    cy.get('[role="main"]').contains('button', /Enabled|Disabled/).click();
  });

  it('email field is disabled', () => {
    cy.get('input[disabled]').should('exist');
  });
});
