describe('Workload Page', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/workload');
    cy.waitForApp();
  });

  it('renders the workload page', () => {
    cy.get('[data-cy="main-content"]').within(() => {
      cy.contains(/Workload|Team/i).should('be.visible');
    });
  });

  it('shows team member workload data', () => {
    cy.wait('@users');
    // The page should show some visualization or user list
    cy.get('[data-cy="main-content"]').should('not.be.empty');
  });
});

describe('Standup Page', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/standup');
    cy.waitForApp();
  });

  it('renders the standup page', () => {
    cy.get('[data-cy="main-content"]').within(() => {
      cy.contains(/Standup|Daily/i).should('be.visible');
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
    cy.get('[data-cy="main-content"]').within(() => {
      cy.contains(/Import|ClickUp/i).should('be.visible');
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

  it('renders the gantt page', () => {
    cy.get('[data-cy="main-content"]').should('not.be.empty');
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

  it('renders the calendar page', () => {
    cy.get('[data-cy="main-content"]').should('not.be.empty');
  });
});
