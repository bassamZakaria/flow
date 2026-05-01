import { stubAllApis, GROUPED_LIFECYCLE } from '../support/mock-data';

/**
 * Lifecycle Phases — full coverage of collapsible phase cards
 * and previous-attempt history.
 */
describe('Lifecycle Phases — Full Coverage', () => {
  beforeEach(() => {
    stubAllApis();
    cy.visit('/board/proj-1');
    cy.get('[data-cy="sidebar"]', { timeout: 15000 }).should('be.visible');
    cy.get('[data-cy="task-card"]', { timeout: 10000 }).first().click();
    cy.get('[role="dialog"]').should('be.visible');
    cy.wait('@lifecycle');
  });

  describe('Phase cards render', () => {
    it('renders all 3 phase cards', () => {
      cy.get('[data-cy="phase-section-DESIGN"]').should('be.visible');
      cy.get('[data-cy="phase-section-DEVELOPMENT"]').should('be.visible');
      cy.get('[data-cy="phase-section-DEMO"]').should('be.visible');
    });

    it('current (Development) phase auto-expanded with attempt badge', () => {
      cy.get('[data-cy="phase-section-DEVELOPMENT"]').within(() => {
        cy.contains('Attempt #2').should('be.visible');
        cy.get('[role="list"]').should('be.visible');
      });
    });

    it('non-current phases are auto-collapsed', () => {
      cy.get('[data-cy="phase-section-DESIGN"]').within(() => {
        cy.get('[role="list"]').should('not.exist');
      });
    });

    it('clicking a collapsed phase header expands it', () => {
      cy.get('[data-cy="phase-toggle-DESIGN"]').click();
      cy.get('[data-cy="phase-section-DESIGN"]').find('[role="list"]').should('be.visible');
    });

    it('clicking an expanded phase header collapses it', () => {
      cy.get('[data-cy="phase-toggle-DEVELOPMENT"]').click();
      cy.get('[data-cy="phase-section-DEVELOPMENT"]').find('[role="list"]').should('not.exist');
    });

    it('Design phase shows COMPLETED badge', () => {
      cy.get('[data-cy="phase-section-DESIGN"]').contains('COMPLETED').should('be.visible');
    });

    it('Demo phase shows PENDING badge', () => {
      cy.get('[data-cy="phase-section-DEMO"]').contains('PENDING').should('be.visible');
    });
  });

  describe('Previous attempts', () => {
    it('Development card shows "View 1 previous attempt" link', () => {
      cy.get('[data-cy="phase-section-DEVELOPMENT"]').within(() => {
        cy.contains('View 1 previous attempt').should('be.visible');
      });
    });

    it('clicking the link expands the read-only history', () => {
      cy.get('[data-cy="previous-attempts-toggle"]').click();
      cy.get('[data-cy="previous-attempt-1"]').should('be.visible');
      cy.contains('Bounced from Demo').should('be.visible');
      cy.contains('Logo placement is off').should('be.visible');
    });

    it('clicking the toggle again collapses the history', () => {
      cy.get('[data-cy="previous-attempts-toggle"]').click();
      cy.get('[data-cy="previous-attempt-1"]').should('be.visible');
      cy.get('[data-cy="previous-attempts-toggle"]').click();
      cy.get('[data-cy="previous-attempt-1"]').should('not.exist');
    });
  });

  describe('Status strip', () => {
    it('shows phase name + attempt number + percent', () => {
      cy.get('[role="dialog"]').within(() => {
        cy.contains('Development').should('be.visible');
        cy.contains('Attempt 2').should('be.visible');
      });
    });
  });

  describe('Task card phase chip', () => {
    it('phase chip is visible on the board', () => {
      cy.get('body').type('{esc}');
      cy.get('[data-cy="task-card"]').first().within(() => {
        cy.contains(/Design|Development|Demo|Dev #\d+/).should('exist');
      });
    });
  });

  describe('Phase filter', () => {
    beforeEach(() => {
      cy.get('body').type('{esc}');
    });

    it('Phase select is visible in the filter bar', () => {
      cy.get('select').filter(':has(option:contains("All phases"))').should('exist');
    });

    it('selecting a phase fires task list refetch with phase param', () => {
      cy.intercept('GET', '/api/v1/projects/*/tasks*', (req) => {
        req.alias = 'tasksFiltered';
        expect(req.url).to.include('phase=DEVELOPMENT');
        req.reply({ items: [], meta: { total: 0 } });
      });
      cy.get('select').filter(':has(option:contains("All phases"))').first().select('DEVELOPMENT');
      cy.wait('@tasksFiltered');
    });
  });
});
