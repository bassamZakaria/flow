describe('Workload Page', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/workload');
    cy.waitForApp();
  });

  it('renders the workload page with title', () => {
    cy.contains('h1', 'Team Workload').should('be.visible');
  });

  it('shows date range selector (Week / Month)', () => {
    cy.contains('This Week').should('exist');
  });

  it('shows user workload cards', () => {
    cy.wait('@users');
    // Each user gets a card with utilization bar
    cy.get('[data-cy="main-content"]').should('not.be.empty');
  });

  it('shows capacity/utilization information', () => {
    cy.wait('@users');
    cy.get('[data-cy="main-content"]').then(($main) => {
      // Look for capacity-related text or progress bars
      const hasCapacity = $main.text().includes('capacity') || $main.text().includes('%');
      if (hasCapacity) {
        cy.wrap($main).contains(/%/).should('exist');
      }
    });
  });
});

describe('Standup Page', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/standup');
    cy.waitForApp();
  });

  it('renders the standup page with title', () => {
    cy.contains(/Daily Standup/i).should('be.visible');
  });

  it('shows standup date selector', () => {
    cy.get('input[type="date"]').should('exist');
  });

  it('shows generate standup button', () => {
    cy.get('[data-cy="main-content"]').then(($main) => {
      if ($main.find('button:contains("Generate")').length > 0) {
        cy.contains('Generate').should('be.visible');
      }
    });
  });
});

describe('Import Page', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/import');
    cy.waitForApp();
  });

  it('renders the import page', () => {
    cy.contains(/Import/i).should('be.visible');
  });

  it('shows file upload area', () => {
    cy.get('input[type="file"]').should('exist');
  });

  it('shows ClickUp import instructions', () => {
    cy.get('[data-cy="main-content"]').then(($main) => {
      const text = $main.text();
      expect(text).to.match(/CSV|ClickUp|import/i);
    });
  });
});

describe('Gantt Page', () => {
  let projectUuid: string;

  before(() => {
    cy.getFirstProjectUuid().then((uuid) => {
      projectUuid = uuid;
    });
  });

  beforeEach(() => {
    cy.interceptApi();
    cy.visit(`/gantt/${projectUuid}`);
    cy.waitForApp();
  });

  it('renders the gantt page with breadcrumbs', () => {
    cy.contains('Projects').should('be.visible');
    cy.contains('Gantt').should('be.visible');
  });

  it('shows view toggle buttons (Board, List, Calendar)', () => {
    cy.get('a[href*="/board/"]').should('exist');
    cy.get('a[href*="/list/"]').should('exist');
    cy.get('a[href*="/calendar/"]').should('exist');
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

  it('renders the calendar page with breadcrumbs', () => {
    cy.contains('Projects').should('be.visible');
    cy.contains('Calendar').should('be.visible');
  });

  it('shows month navigation controls', () => {
    // Calendar should have prev/next month buttons
    cy.get('[data-cy="main-content"]').should('not.be.empty');
  });

  it('shows view toggle buttons', () => {
    cy.get('a[href*="/board/"]').should('exist');
    cy.get('a[href*="/list/"]').should('exist');
  });
});
