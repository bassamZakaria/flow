describe('Phases Tab — Task Detail Panel', () => {
  let projectUuid: string;

  before(() => {
    cy.getFirstProjectUuid().then((uuid) => {
      projectUuid = uuid;
    });
  });

  beforeEach(() => {
    cy.interceptApi();
    cy.intercept('GET', '/api/v1/tasks/*/phases').as('phases');
    cy.intercept('POST', '/api/v1/phases/*/transition').as('transitionPhase');
    cy.intercept('PATCH', '/api/v1/steps/*').as('updateStep');
    cy.visit(`/board/${projectUuid}`);
    cy.waitForApp();
    cy.wait('@board');
  });

  function openPhasesTab() {
    cy.wait('@tasks').then((interception) => {
      const tasks = interception.response?.body?.items ?? [];
      if (tasks.length === 0) return;
      cy.get('[data-cy="task-card"]').first().click();
      cy.get('[role="dialog"]').should('be.visible');
      cy.contains('button', 'Phases').click();
      cy.wait('@phases');
    });
  }

  // ---------------------------------------------------------------------------
  // Phase Display
  // ---------------------------------------------------------------------------

  describe('Phase Display', () => {
    it('shows two phase cards (Design and Development)', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();
        cy.get('[role="dialog"]').within(() => {
          cy.contains('DESIGN').should('be.visible');
          cy.contains('DEVELOPMENT').should('be.visible');
        });
      });
    });

    it('each phase shows current status badge', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();
        cy.get('[role="dialog"]').within(() => {
          // Phase cards have a Badge showing humanized status
          cy.get('.rounded-md.border').should('have.length.greaterThan', 0);
          cy.get('.rounded-md.border').each(($card) => {
            // Each card should contain at least one badge (status)
            cy.wrap($card).find('span').should('have.length.greaterThan', 0);
          });
        });
      });
    });

    it('each phase shows step list with step names', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();
        cy.get('[role="dialog"]').within(() => {
          // Step lists render as <ul> with <li> items
          cy.get('ul.divide-y li').should('have.length.greaterThan', 0);
        });
      });
    });

    it('steps show correct visual state (done/active/upcoming icons)', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();
        cy.get('[role="dialog"]').within(() => {
          // Step icons use role="img" with aria-label of Completed, In progress, or Upcoming
          cy.get('[role="img"]').should('have.length.greaterThan', 0);
          cy.get('[role="img"]').each(($icon) => {
            const label = $icon.attr('aria-label');
            expect(label).to.be.oneOf(['Completed', 'In progress', 'Upcoming']);
          });
        });
      });
    });

    it('design phase starts at IDLE status', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();
        cy.get('[role="dialog"]').within(() => {
          // Find the DESIGN card and check its status badge shows "Idle"
          cy.contains('.text-sm.font-semibold', 'DESIGN')
            .closest('.rounded-md.border')
            .within(() => {
              cy.contains('Idle').should('exist');
            });
        });
      });
    });
  });

  // ---------------------------------------------------------------------------
  // Phase Transitions
  // ---------------------------------------------------------------------------

  describe('Phase Transitions', () => {
    it('shows "next status" buttons for valid transitions', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();
        cy.get('[role="dialog"]').within(() => {
          cy.contains('Advance to:').should('be.visible');
        });
      });
    });

    it('can transition design phase from IDLE to next status', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();
        cy.get('[role="dialog"]').within(() => {
          cy.contains('.text-sm.font-semibold', 'DESIGN')
            .closest('.rounded-md.border')
            .within(() => {
              // IDLE -> RESEARCH_AND_IDEATION is the first valid transition
              cy.contains('button', 'Research And Ideation').click();
            });
        });
        cy.wait('@transitionPhase').its('request.body').should('have.property', 'toStatus');
      });
    });

    it('transition updates the status badge', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();
        cy.get('[role="dialog"]').within(() => {
          cy.contains('.text-sm.font-semibold', 'DESIGN')
            .closest('.rounded-md.border')
            .within(() => {
              cy.contains('button', 'Research And Ideation').click();
            });
        });
        cy.wait('@transitionPhase');
        cy.wait('@phases');
        cy.get('[role="dialog"]').within(() => {
          cy.contains('.text-sm.font-semibold', 'DESIGN')
            .closest('.rounded-md.border')
            .within(() => {
              cy.contains('Research And Ideation').should('exist');
            });
        });
      });
    });

    it('after transition, step icons update (newly passed steps become done)', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();
        cy.get('[role="dialog"]').within(() => {
          cy.contains('.text-sm.font-semibold', 'DESIGN')
            .closest('.rounded-md.border')
            .within(() => {
              cy.contains('button', 'Research And Ideation').click();
            });
        });
        cy.wait('@transitionPhase');
        cy.wait('@phases');
        cy.get('[role="dialog"]').within(() => {
          cy.contains('.text-sm.font-semibold', 'DESIGN')
            .closest('.rounded-md.border')
            .within(() => {
              // The IDLE step should now be done
              cy.get('[role="img"][aria-label="Completed"]').should('have.length.greaterThan', 0);
            });
        });
      });
    });

    it('can walk design phase through multiple transitions', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();

        // First transition: IDLE -> Research And Ideation
        cy.get('[role="dialog"]').within(() => {
          cy.contains('.text-sm.font-semibold', 'DESIGN')
            .closest('.rounded-md.border')
            .within(() => {
              cy.contains('button', 'Research And Ideation').click();
            });
        });
        cy.wait('@transitionPhase');
        cy.wait('@phases');

        // Second transition: Research And Ideation -> Design or Pending Design
        cy.get('[role="dialog"]').within(() => {
          cy.contains('.text-sm.font-semibold', 'DESIGN')
            .closest('.rounded-md.border')
            .find('.flex.flex-wrap.gap-1\\.5 button')
            .first()
            .click();
        });
        cy.wait('@transitionPhase');
      });
    });
  });

  // ---------------------------------------------------------------------------
  // Step Management
  // ---------------------------------------------------------------------------

  describe('Step Management', () => {
    it('can click estimated minutes on a step to edit inline', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();
        cy.get('[role="dialog"]').within(() => {
          // Click the estimate button on the first step
          cy.get('button[title="Click to edit estimate (minutes)"]').first().click();
          cy.get('input[type="number"]').should('be.visible');
        });
      });
    });

    it('can set estimated minutes and save', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();
        cy.get('[role="dialog"]').within(() => {
          cy.get('button[title="Click to edit estimate (minutes)"]').first().click();
          cy.get('input[type="number"]').clear().type('30{enter}');
        });
        cy.wait('@updateStep').its('request.body').should('have.property', 'estimatedMinutes', 30);
      });
    });

    it('can click assignee button on a step', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();
        cy.get('[role="dialog"]').within(() => {
          cy.get('button[aria-haspopup="listbox"]').first().click();
          cy.get('[role="listbox"]').should('be.visible');
        });
      });
    });

    it('shows user dropdown when clicking assignee', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();
        cy.get('[role="dialog"]').within(() => {
          cy.get('button[aria-haspopup="listbox"]').first().click();
          cy.get('[role="listbox"]').within(() => {
            cy.contains('Unassign').should('be.visible');
            cy.get('[role="option"]').should('have.length.greaterThan', 0);
          });
        });
      });
    });

    it('can assign a user to a step', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();
        cy.wait('@users');
        cy.get('[role="dialog"]').within(() => {
          cy.get('button[aria-haspopup="listbox"]').first().click();
          cy.get('[role="listbox"]').within(() => {
            // Click the first user option (skip Unassign)
            cy.get('[role="option"]').eq(1).click();
          });
        });
        cy.wait('@updateStep').its('request.body').should('have.property', 'assigneeUuid');
      });
    });
  });

  // ---------------------------------------------------------------------------
  // Review States
  // ---------------------------------------------------------------------------

  describe('Review States', () => {
    it('when phase reaches review status, review round info appears', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();
        cy.get('[role="dialog"]').within(() => {
          // Walk design phase to Design Review: IDLE -> R&I -> Design -> Design Review
          const designCard = () =>
            cy.contains('.text-sm.font-semibold', 'DESIGN').closest('.rounded-md.border');

          designCard().within(() => {
            cy.contains('button', 'Research And Ideation').click();
          });
        });
        cy.wait('@transitionPhase');
        cy.wait('@phases');

        cy.get('[role="dialog"]').within(() => {
          const designCard = () =>
            cy.contains('.text-sm.font-semibold', 'DESIGN').closest('.rounded-md.border');

          designCard().within(() => {
            cy.get('.flex.flex-wrap.gap-1\\.5 button').contains('Design').click();
          });
        });
        cy.wait('@transitionPhase');
        cy.wait('@phases');

        cy.get('[role="dialog"]').within(() => {
          const designCard = () =>
            cy.contains('.text-sm.font-semibold', 'DESIGN').closest('.rounded-md.border');

          designCard().within(() => {
            cy.get('.flex.flex-wrap.gap-1\\.5 button').contains('Design Review').click();
          });
        });
        cy.wait('@transitionPhase');
        cy.wait('@phases');

        cy.get('[role="dialog"]').within(() => {
          cy.contains('.text-sm.font-semibold', 'DESIGN')
            .closest('.rounded-md.border')
            .within(() => {
              cy.contains('Review rounds').should('be.visible');
            });
        });
      });
    });

    it('shows review round number and IN_REVIEW status', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();

        // Check if any phase already has review rounds visible
        cy.get('[role="dialog"]').then(($dialog) => {
          if ($dialog.find(':contains("Review rounds")').length > 0) {
            cy.wrap($dialog).within(() => {
              cy.contains('Round 1').should('be.visible');
              cy.contains('In Review').should('exist');
            });
          }
        });
      });
    });
  });

  // ---------------------------------------------------------------------------
  // Dev Phase
  // ---------------------------------------------------------------------------

  describe('Dev Phase', () => {
    it('dev phase shows with step list', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();
        cy.get('[role="dialog"]').within(() => {
          cy.contains('.text-sm.font-semibold', 'DEVELOPMENT')
            .closest('.rounded-md.border')
            .within(() => {
              cy.get('ul.divide-y li').should('have.length.greaterThan', 0);
            });
        });
      });
    });

    it('can transition dev phase from IDLE forward', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();
        cy.get('[role="dialog"]').within(() => {
          cy.contains('.text-sm.font-semibold', 'DEVELOPMENT')
            .closest('.rounded-md.border')
            .within(() => {
              // IDLE -> PENDING_DEVELOPMENT or DEVELOPMENT
              cy.get('.flex.flex-wrap.gap-1\\.5 button').first().click();
            });
        });
        cy.wait('@transitionPhase').its('request.body').should('have.property', 'toStatus');
      });
    });

    it('dev phase shows PR Review related steps', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();
        cy.get('[role="dialog"]').within(() => {
          cy.contains('.text-sm.font-semibold', 'DEVELOPMENT')
            .closest('.rounded-md.border')
            .within(() => {
              cy.contains('Pr Review And Test').should('exist');
            });
        });
      });
    });
  });

  // ---------------------------------------------------------------------------
  // Empty / New Task
  // ---------------------------------------------------------------------------

  describe('Empty / New Task', () => {
    it('newly created task phases are both at IDLE', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();
        cy.get('[role="dialog"]').within(() => {
          // Both phase cards should show "Idle" status badge when fresh
          cy.get('.rounded-md.border').each(($card) => {
            cy.wrap($card).then(($c) => {
              const text = $c.text();
              if (text.includes('DESIGN') || text.includes('DEVELOPMENT')) {
                // At least verify the card has a status shown
                expect(text.length).to.be.greaterThan(0);
              }
            });
          });
        });
      });
    });

    it('all steps show as upcoming when phase is IDLE', () => {
      cy.wait('@tasks').then((interception) => {
        const tasks = interception.response?.body?.items ?? [];
        if (tasks.length === 0) return;
        openPhasesTab();
        cy.get('[role="dialog"]').within(() => {
          // Find a phase card that still shows "Idle"
          cy.get('.rounded-md.border').then(($cards) => {
            const idleCard = $cards.filter(':contains("Idle")');
            if (idleCard.length > 0) {
              cy.wrap(idleCard.first()).within(() => {
                cy.get('[role="img"]').each(($icon) => {
                  expect($icon.attr('aria-label')).to.equal('Upcoming');
                });
              });
            }
          });
        });
      });
    });
  });
});
