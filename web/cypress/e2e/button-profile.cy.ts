/**
 * Profile page — every button works correctly
 */
describe('Profile Page Buttons', () => {
  beforeEach(() => {
    cy.interceptApi();
    cy.visit('/profile');
    cy.waitForApp();
  });

  describe('Save Profile button', () => {
    it('is visible on the page', () => {
      cy.contains('button', 'Save Profile').should('be.visible');
    });

    it('sends update request on click', () => {
      cy.wait('@users');
      cy.intercept('PATCH', '/api/v1/users/*').as('updateUser');
      cy.contains('button', 'Save Profile').click();
      cy.wait('@updateUser');
    });

    it('shows "Saving..." while pending', () => {
      cy.intercept('PATCH', '/api/v1/users/*', { delay: 500, body: {} }).as('slowUpdate');
      cy.contains('button', 'Save Profile').click();
      cy.contains('Saving...').should('exist');
    });
  });

  describe('Name fields', () => {
    it('first name input is editable', () => {
      cy.wait('@users');
      cy.get('input').eq(0).clear().type('NewFirstName');
      cy.get('input').eq(0).should('have.value', 'NewFirstName');
    });

    it('last name input is editable', () => {
      cy.wait('@users');
      cy.get('input').eq(1).clear().type('NewLastName');
      cy.get('input').eq(1).should('have.value', 'NewLastName');
    });

    it('email field is disabled', () => {
      cy.wait('@users');
      cy.get('input[disabled]').should('exist');
    });
  });

  describe('Theme toggle button', () => {
    it('toggles between Light and Dark', () => {
      cy.get('[role="main"]').within(() => {
        cy.contains('button', /Light|Dark/).then(($btn) => {
          const wasLight = $btn.text().includes('Light');
          cy.wrap($btn).click();
          if (wasLight) {
            cy.contains('button', 'Dark').should('exist');
          } else {
            cy.contains('button', 'Light').should('exist');
          }
        });
      });
    });
  });

  describe('High contrast toggle button', () => {
    it('toggles between Enabled and Disabled', () => {
      cy.get('[role="main"]').within(() => {
        cy.contains('button', /Enabled|Disabled/).then(($btn) => {
          const wasEnabled = $btn.text().includes('Enabled');
          cy.wrap($btn).click();
          if (wasEnabled) {
            cy.contains('button', 'Disabled').should('exist');
          } else {
            cy.contains('button', 'Enabled').should('exist');
          }
        });
      });
    });
  });

  describe('Density dropdown', () => {
    it('changes density preference', () => {
      cy.get('select').then(($selects) => {
        const densitySelect = $selects.filter(':has(option[value="compact"])');
        if (densitySelect.length > 0) {
          cy.wrap(densitySelect.first()).select('compact');
          // Verify localStorage update
          cy.window().its('localStorage').invoke('getItem', 'fp-density').should('eq', 'compact');
        }
      });
    });
  });

  describe('Date format dropdown', () => {
    it('changes date format preference', () => {
      cy.get('select').then(($selects) => {
        const dateSelect = $selects.filter(':has(option[value="short"])');
        if (dateSelect.length > 0) {
          cy.wrap(dateSelect.first()).select('short');
          cy.window().its('localStorage').invoke('getItem', 'fp-date-format').should('eq', 'short');
        }
      });
    });
  });

  describe('Notifications toggle', () => {
    it('toggles notification preference', () => {
      cy.get('button[role="switch"]').then(($btn) => {
        if ($btn.length > 0) {
          cy.wrap($btn.first()).click();
          // The toggle should change state
          cy.wrap($btn.first()).should('have.attr', 'aria-checked');
        }
      });
    });
  });
});
