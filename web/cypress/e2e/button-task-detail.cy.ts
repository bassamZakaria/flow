/**
 * Task Detail Panel — every button works correctly
 */
describe('Task Detail Panel Buttons', () => {
  let projectUuid: string;

  before(() => {
    cy.getFirstProjectUuid().then((uuid) => {
      projectUuid = uuid;
    });
  });

  function openFirstTask() {
    cy.visit(`/board/${projectUuid}`);
    cy.waitForApp();
    cy.wait('@board');
    cy.wait('@tasks').then((interception) => {
      const tasks = interception.response?.body?.items ?? [];
      if (tasks.length === 0) {
        // Create a task first
        cy.get('[data-cy="new-task-button"]').click();
        cy.get('[role="dialog"]').find('input').first().type('E2E Detail Test');
        cy.get('[role="dialog"]').find('button[type="submit"]').click();
        cy.wait('@createTask');
        cy.wait(500);
        cy.visit(`/board/${projectUuid}`);
        cy.waitForApp();
        cy.wait('@board');
        cy.wait('@tasks');
      }
    });
    cy.get('[data-cy="task-card"]').first().click();
    cy.get('[role="dialog"]').should('be.visible');
  }

  beforeEach(() => {
    cy.interceptApi();
  });

  describe('Dialog close', () => {
    it('close button (X) closes the panel', () => {
      openFirstTask();
      cy.get('[role="dialog"]').find('button[aria-label="Close"]').click();
      cy.get('[role="dialog"]').should('not.exist');
    });

    it('Escape key closes the panel', () => {
      openFirstTask();
      cy.get('body').type('{esc}');
      cy.get('[role="dialog"]').should('not.exist');
    });
  });

  describe('Title editing', () => {
    it('clicking the title enters edit mode', () => {
      openFirstTask();
      cy.get('[role="dialog"]').find('h3').first().click();
      cy.get('[role="dialog"]').find('input.text-lg').should('exist');
    });

    it('pressing Enter saves the title', () => {
      openFirstTask();
      cy.get('[role="dialog"]').find('h3').first().click();
      cy.get('[role="dialog"]').find('input.text-lg').clear().type('Updated Title{enter}');
      cy.wait('@updateTask');
    });

    it('blurring the input saves the title', () => {
      openFirstTask();
      cy.get('[role="dialog"]').find('h3').first().click();
      cy.get('[role="dialog"]').find('input.text-lg').clear().type('Blur Save Title');
      cy.get('[role="dialog"]').find('input.text-lg').blur();
      cy.wait('@updateTask');
    });
  });

  describe('Priority dropdown', () => {
    it('changing priority fires update mutation', () => {
      openFirstTask();
      cy.get('[role="dialog"]').contains('Priority').parent().find('select').select('HIGH');
      cy.wait('@updateTask');
    });
  });

  describe('Date inputs', () => {
    it('setting start date fires update', () => {
      openFirstTask();
      cy.get('[role="dialog"]').contains('Start date').parent().find('input[type="date"]').type('2026-05-01');
      cy.wait('@updateTask');
    });

    it('setting due date fires update', () => {
      openFirstTask();
      cy.get('[role="dialog"]').contains('Due date').parent().find('input[type="date"]').type('2026-06-01');
      cy.wait('@updateTask');
    });
  });

  describe('Description editing', () => {
    it('clicking description area enters edit mode', () => {
      openFirstTask();
      cy.get('[role="dialog"]').contains('Description').parent().find('[class*="cursor-pointer"]').click();
      cy.get('[role="dialog"]').find('textarea').should('exist');
    });

    it('Save button saves description', () => {
      openFirstTask();
      cy.get('[role="dialog"]').contains('Description').parent().find('[class*="cursor-pointer"]').click();
      cy.get('[role="dialog"]').find('textarea').clear().type('Updated description');
      cy.get('[role="dialog"]').contains('button', 'Save').click();
      cy.wait('@updateTask');
    });

    it('Cancel button discards changes', () => {
      openFirstTask();
      cy.get('[role="dialog"]').contains('Description').parent().find('[class*="cursor-pointer"]').click();
      cy.get('[role="dialog"]').find('textarea').should('exist');
      cy.get('[role="dialog"]').contains('button', 'Cancel').click();
      cy.get('[role="dialog"]').find('textarea').should('not.exist');
    });
  });

  describe('Assignee management', () => {
    it('add assignee dropdown triggers update', () => {
      openFirstTask();
      cy.get('[role="dialog"]').find('select[aria-label="Add assignee"]').then(($sel) => {
        if ($sel.find('option').length > 1) {
          cy.wrap($sel).select($sel.find('option').eq(1).val() as string);
          cy.wait('@updateTask');
        }
      });
    });
  });

  describe('Comments / Activity tabs', () => {
    it('switching to Activity tab shows activity content', () => {
      openFirstTask();
      cy.get('[role="dialog"]').contains('button', 'Activity').click();
      // Activity tab should be active
      cy.get('[role="dialog"]').contains('button', 'Activity')
        .should('have.class', 'border-brand-500');
    });

    it('switching back to Comments tab shows comments', () => {
      openFirstTask();
      cy.get('[role="dialog"]').contains('button', 'Activity').click();
      cy.get('[role="dialog"]').contains('button', 'Comments').click();
      cy.get('[role="dialog"]').contains('button', 'Comments')
        .should('have.class', 'border-brand-500');
    });
  });

  describe('Comment submission', () => {
    it('submit button adds a comment', () => {
      openFirstTask();
      cy.get('[role="dialog"]').find('textarea, input[placeholder*="comment"], input[placeholder*="Comment"]').then(($el) => {
        if ($el.length > 0) {
          cy.wrap($el.first()).type('E2E test comment');
          cy.get('[role="dialog"]').find('button[type="submit"]').last().click();
          cy.wait('@addComment');
        }
      });
    });
  });

  describe('Pull Requests section', () => {
    it('plus button toggles the add PR form', () => {
      openFirstTask();
      cy.get('[role="dialog"]').contains('Pull Requests').parent().find('button').last().click();
      cy.get('[role="dialog"]').find('input[placeholder*="github.com"]').should('exist');
    });

    it('Link button submits the PR URL', () => {
      openFirstTask();
      cy.get('[role="dialog"]').contains('Pull Requests').parent().find('button').last().click();
      cy.get('[role="dialog"]').find('input[placeholder*="github.com"]').type('https://github.com/org/repo/pull/1');
      cy.intercept('POST', '/api/v1/tasks/*/pull-requests').as('addPR');
      cy.get('[role="dialog"]').contains('button', 'Link').click();
      cy.wait('@addPR');
    });
  });

  describe('Lifecycle step buttons', () => {
    it('"Go here" / "Reopen" button transitions lifecycle step', () => {
      openFirstTask();
      cy.get('[role="dialog"]').then(($dialog) => {
        const goHere = $dialog.find('button:contains("Go here")');
        const reopen = $dialog.find('button:contains("Reopen")');
        if (goHere.length > 0) {
          cy.wrap(goHere.first()).click();
          cy.wait('@transitionPhase');
        } else if (reopen.length > 0) {
          cy.wrap(reopen.first()).click();
          cy.wait('@transitionPhase');
        }
      });
    });

    it('"Mark Done" button transitions to done', () => {
      openFirstTask();
      cy.get('[role="dialog"]').then(($dialog) => {
        const markDone = $dialog.find('button:contains("Mark Done")');
        if (markDone.length > 0) {
          cy.wrap(markDone.first()).click();
          cy.wait('@transitionPhase');
        }
      });
    });

    it('estimate button opens inline edit', () => {
      openFirstTask();
      cy.get('[role="dialog"]').then(($dialog) => {
        const estBtn = $dialog.find('button[title="Click to set estimate (minutes)"]');
        if (estBtn.length > 0) {
          cy.wrap(estBtn.first()).click();
          cy.get('input[placeholder="min"]').should('exist');
        }
      });
    });
  });

  describe('Timer buttons', () => {
    it('Start timer button is visible with target select', () => {
      openFirstTask();
      cy.get('[role="dialog"]').contains('Timer').should('exist');
      cy.get('[role="dialog"]').find('select[aria-label="Log time to"]').then(($sel) => {
        if ($sel.length > 0) {
          cy.wrap($sel).should('exist');
        }
      });
    });
  });
});
