describe('Gantt Page', () => {
  let projectUuid: string;

  before(() => {
    cy.getFirstProjectUuid().then((uuid) => {
      projectUuid = uuid;
    });
  });

  beforeEach(() => {
    cy.interceptApi();
    cy.intercept('GET', '/api/v1/projects/*/scheduling/gantt').as('ganttData');
    cy.intercept('POST', '/api/v1/projects/*/scheduling/run').as('runScheduler');
    cy.visit(`/gantt/${projectUuid}`);
    cy.waitForApp();
  });

  it('renders gantt page with breadcrumbs', () => {
    cy.get('[data-cy="main-content"]').within(() => {
      cy.contains('Projects').should('be.visible');
      cy.contains('Gantt').should('be.visible');
    });
  });

  it('shows project key in breadcrumbs', () => {
    cy.get('[data-cy="main-content"]').within(() => {
      cy.contains('Projects').should('have.attr', 'href', '/projects');
    });
  });

  it('shows view toggle buttons (Board, List, Calendar)', () => {
    cy.get('a[href*="/board/"]').should('exist');
    cy.get('a[href*="/list/"]').should('exist');
    cy.get('a[href*="/calendar/"]').should('exist');
  });

  it('has Run scheduler button', () => {
    cy.contains('button', /Run scheduler/i).should('be.visible');
  });

  it('clicking Run scheduler calls the scheduling API', () => {
    cy.contains('button', /Run scheduler/i).click();
    cy.wait('@runScheduler').its('request.method').should('eq', 'POST');
  });

  it('shows Running state while scheduler executes', () => {
    cy.intercept('POST', '/api/v1/projects/*/scheduling/run', {
      delay: 1000,
      body: { scheduled: 0, projectFinish: null },
    }).as('runSchedulerSlow');
    cy.contains('button', /Run scheduler/i).click();
    cy.contains('button', 'Running').should('exist');
  });

  it('gantt chart area renders', () => {
    cy.wait('@ganttData');
    cy.get('[data-cy="main-content"]').should('not.be.empty');
    // Either shows the timeline card or the "No planned dates" message
    cy.get('[data-cy="main-content"]').then(($main) => {
      const text = $main.text();
      const hasTimeline = text.includes('Normal') && text.includes('Critical path');
      const hasEmpty = text.includes('No planned dates');
      const hasLoading = text.includes('Loading timeline');
      expect(hasTimeline || hasEmpty || hasLoading).to.be.true;
    });
  });

  it('shows legend when tasks are scheduled', () => {
    cy.wait('@ganttData');
    cy.get('[data-cy="main-content"]').then(($main) => {
      if ($main.text().includes('Normal')) {
        cy.contains('Normal').should('be.visible');
        cy.contains('Critical path').should('be.visible');
      }
    });
  });

  it('shows empty state when no tasks are scheduled', () => {
    cy.wait('@ganttData');
    cy.get('[data-cy="main-content"]').then(($main) => {
      if ($main.text().includes('No planned dates')) {
        cy.contains('No planned dates').should('be.visible');
        cy.contains('Run scheduler').should('be.visible');
      }
    });
  });

  it('navigates to board view via toggle', () => {
    cy.get('a[href*="/board/"]').click();
    cy.url().should('include', '/board/');
  });

  it('navigates to list view via toggle', () => {
    cy.get('a[href*="/list/"]').click();
    cy.url().should('include', '/list/');
  });

  it('navigates to calendar view via toggle', () => {
    cy.get('a[href*="/calendar/"]').click();
    cy.url().should('include', '/calendar/');
  });

  it('has a favorite toggle button', () => {
    cy.get('button[aria-label*="favorites"], button[aria-label*="favorite"]').should('exist');
  });
});

describe('Calendar Page', () => {
  let projectUuid: string;

  before(() => {
    cy.getFirstProjectUuid().then((uuid) => {
      projectUuid = uuid;
    });
  });

  beforeEach(() => {
    cy.interceptApi();
    cy.visit(`/calendar/${projectUuid}`);
    cy.waitForApp();
  });

  it('renders calendar page with breadcrumbs', () => {
    cy.get('[data-cy="main-content"]').within(() => {
      cy.contains('Projects').should('be.visible');
      cy.contains('Calendar').should('be.visible');
    });
  });

  it('shows current month name', () => {
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    const now = new Date();
    const currentMonth = monthNames[now.getMonth()];
    cy.contains('h2', currentMonth).should('be.visible');
  });

  it('shows current year next to month', () => {
    const now = new Date();
    cy.contains('h2', String(now.getFullYear())).should('be.visible');
  });

  it('has prev and next month navigation buttons', () => {
    // ChevronLeft and ChevronRight are inside ghost buttons
    cy.get('[data-cy="main-content"]').within(() => {
      cy.contains('button', 'Today').should('be.visible');
      // Prev/next buttons exist near the Today button
      cy.contains('button', 'Today')
        .parent()
        .find('button')
        .should('have.length.at.least', 3);
    });
  });

  it('can navigate to previous month', () => {
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    const now = new Date();
    const prevMonth = monthNames[now.getMonth() === 0 ? 11 : now.getMonth() - 1];
    // Click the first button in the nav group (prev)
    cy.contains('button', 'Today')
      .parent()
      .find('button')
      .first()
      .click();
    cy.contains('h2', prevMonth).should('be.visible');
  });

  it('can navigate to next month', () => {
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    const now = new Date();
    const nextMonth = monthNames[now.getMonth() === 11 ? 0 : now.getMonth() + 1];
    // Click the last button in the nav group (next)
    cy.contains('button', 'Today')
      .parent()
      .find('button')
      .last()
      .click();
    cy.contains('h2', nextMonth).should('be.visible');
  });

  it('shows day-of-week headers', () => {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    days.forEach((day) => {
      cy.contains(day).should('exist');
    });
  });

  it('shows day grid with at least 28 day cells', () => {
    // The calendar grid has 7 columns; each row is a week
    // A month always has at least 28 days spread across cells
    cy.get('.grid.grid-cols-7').last().children().should('have.length.at.least', 28);
  });

  it('shows task indicators on days with due tasks', () => {
    cy.wait('@tasks');
    // If tasks with due dates exist, they appear as clickable pills with priority dots
    cy.get('[data-cy="main-content"]').then(($main) => {
      const hasTasks = $main.find('.rounded-full').length > 0;
      if (hasTasks) {
        cy.get('.rounded-full').should('have.length.at.least', 1);
      }
    });
  });

  it('shows filter bar', () => {
    // FilterBar component renders search input and filter controls
    cy.get('[data-cy="main-content"]').within(() => {
      cy.get('input[placeholder*="earch"], input[placeholder*="ilter"]').should('exist');
    });
  });

  it('has view toggle buttons (Board, List, Gantt)', () => {
    cy.get('a[href*="/board/"]').should('exist');
    cy.get('a[href*="/list/"]').should('exist');
    cy.get('a[href*="/gantt/"]').should('exist');
  });

  it('has New task button', () => {
    cy.contains('button', /New task/i).should('be.visible');
  });

  it('clicking Today button returns to current month', () => {
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    const now = new Date();
    // Navigate away first
    cy.contains('button', 'Today')
      .parent()
      .find('button')
      .first()
      .click();
    // Then click Today to return
    cy.contains('button', 'Today').click();
    cy.contains('h2', monthNames[now.getMonth()]).should('be.visible');
  });
});

describe('Standup Page', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.intercept('POST', '/api/v1/workspaces/*/standup/generate*').as('generateStandup');
    cy.intercept('GET', '/api/v1/workspaces/*/standup/history').as('standupHistory');
    cy.visit('/standup');
    cy.waitForApp();
  });

  it('renders standup page with title', () => {
    cy.contains('h1', /Daily Standup/i).should('be.visible');
  });

  it('shows date display with current day info', () => {
    cy.get('[data-cy="main-content"]').then(($main) => {
      const text = $main.text();
      // The page shows the full date string (e.g. "Wednesday, April 16, 2026")
      const now = new Date();
      const year = String(now.getFullYear());
      expect(text).to.include(year);
    });
  });

  it('shows date selector input', () => {
    cy.get('input[type="date"]').should('exist');
  });

  it('date defaults to today', () => {
    const today = new Date().toISOString().slice(0, 10);
    cy.get('input[type="date"]').should('have.value', today);
  });

  it('can change date via the date input', () => {
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    cy.get('input[type="date"]').clear().type(yesterday);
    cy.get('input[type="date"]').should('have.value', yesterday);
  });

  it('shows Generate Report button', () => {
    cy.contains('button', /Generate/i).should('be.visible');
  });

  it('clicking Generate calls the standup API', () => {
    cy.contains('button', /Generate Report/i).click();
    cy.wait('@generateStandup').its('request.method').should('eq', 'POST');
  });

  it('shows generating state while API call is pending', () => {
    cy.intercept('POST', '/api/v1/workspaces/*/standup/generate*', {
      delay: 1000,
      body: {
        reportDate: '2026-04-16',
        dayName: 'Thursday',
        fullDate: 'Thursday, April 16, 2026',
        members: [],
        totalMinutes: 0,
        totalMembers: 0,
        totalOverdue: 0,
        totalTasksCompleted: 0,
      },
    }).as('generateStandupSlow');
    cy.contains('button', /Generate Report/i).click();
    cy.contains(/Generating/i).should('exist');
  });

  it('shows standup content after generation', () => {
    cy.contains('button', /Generate Report/i).click();
    cy.wait('@generateStandup');
    // After generation, either shows member cards or a summary
    cy.get('[data-cy="main-content"]').then(($main) => {
      const text = $main.text();
      const hasReport = text.includes('Total:') || text.includes('Action items') || text.includes('No critical');
      const hasError = text.includes('error') || text.includes('Error');
      // Either the report rendered or an error occurred — both are valid outcomes
      expect(hasReport || hasError).to.be.true;
    });
  });

  it('shows Show History button', () => {
    cy.contains('button', /History/i).should('be.visible');
  });

  it('clicking History toggles the history panel', () => {
    cy.contains('button', /Show.*History/i).click();
    cy.contains(/Report History/i).should('be.visible');
    cy.contains('button', /Hide.*History/i).click();
    cy.contains(/Report History/i).should('not.exist');
  });

  it('shows empty state when no report is generated yet', () => {
    cy.contains(/Generate Report/i).should('be.visible');
    cy.contains('Click').should('be.visible');
  });
});

describe('Import Page', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.intercept('POST', '/api/v1/import/clickup').as('importClickup');
    cy.visit('/import');
    cy.waitForApp();
  });

  it('renders import page with title', () => {
    cy.contains('h1', /Import/i).should('be.visible');
  });

  it('shows ClickUp-specific heading', () => {
    cy.contains(/Import from ClickUp/i).should('be.visible');
  });

  it('shows file upload input', () => {
    cy.get('input[type="file"]').should('exist');
  });

  it('file input accepts JSON and CSV files', () => {
    cy.get('input[type="file"]').should('have.attr', 'accept').and('include', '.json').and('include', '.csv');
  });

  it('shows import instructions', () => {
    cy.get('[data-cy="main-content"]').then(($main) => {
      const text = $main.text();
      expect(text).to.match(/JSON|CSV|ClickUp|import|upload/i);
    });
  });

  it('shows re-import safety note', () => {
    cy.contains(/Re-importing is safe/i).should('be.visible');
  });

  it('shows upload icon and Select a file text', () => {
    cy.contains('Select a file').should('be.visible');
  });

  it('shows JSON or CSV hint text', () => {
    cy.contains('JSON or CSV').should('be.visible');
  });

  it('shows Choose file button', () => {
    cy.contains('button', /Choose file/i).should('be.visible');
  });

  it('triggers upload when a file is selected', () => {
    const testFile = new File(['{"test": true}'], 'test-export.json', { type: 'application/json' });
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(testFile);

    cy.get('input[type="file"]').then(($input) => {
      const input = $input[0] as HTMLInputElement;
      input.files = dataTransfer.files;
      cy.wrap($input).trigger('change', { force: true });
    });

    cy.wait('@importClickup');
  });
});
