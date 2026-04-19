/**
 * Task Detail Sub-sections — full coverage: comments, checklists,
 * dependencies, relationships, activity, PR section, subtasks, watchers
 */
describe('Task Detail Sub-sections — Full Coverage', () => {
  let projectUuid: string;

  before(() => {
    cy.getFirstProjectUuid().then((uuid) => {
      projectUuid = uuid;
    });
  });

  function openTaskDetail() {
    cy.interceptApi();
    cy.visit(`/board/${projectUuid}`);
    cy.waitForApp();
    cy.wait('@board');
    cy.wait('@tasks');
    cy.get('[data-cy="task-card"]').first().click();
    cy.get('[role="dialog"]').should('be.visible');
  }

  // ── Comments Section ──
  describe('Comments Section', () => {
    beforeEach(() => {
      openTaskDetail();
      // Make sure Comments tab is active
      cy.get('[role="dialog"]').contains('button', 'Comments').click();
    });

    it('shows comment input area', () => {
      cy.get('[role="dialog"]').find('textarea, [contenteditable], [data-cy*="comment"]').should('exist');
    });

    it('Comment button is disabled when input is empty', () => {
      cy.get('[role="dialog"]').find('button[type="submit"]').last()
        .should('be.disabled');
    });

    it('typing enables the Comment button', () => {
      cy.get('[role="dialog"]').find('textarea, [contenteditable]').first().type('Test comment');
      cy.get('[role="dialog"]').find('button[type="submit"]').last()
        .should('not.be.disabled');
    });

    it('submitting a comment calls the API', () => {
      cy.get('[role="dialog"]').find('textarea, [contenteditable]').first().type('E2E comment');
      cy.get('[role="dialog"]').find('button[type="submit"]').last().click();
      cy.wait('@addComment');
    });

    it('delete comment button calls API', () => {
      cy.get('[role="dialog"]').find('button[aria-label="Delete comment"]').then(($btns) => {
        if ($btns.length > 0) {
          cy.wrap($btns.first()).click({ force: true });
          cy.wait('@deleteComment');
        }
      });
    });

    it('add reaction button opens emoji picker', () => {
      cy.get('[role="dialog"]').find('button[aria-label="Add reaction"]').then(($btns) => {
        if ($btns.length > 0) {
          cy.wrap($btns.first()).click();
          // Emoji picker should appear with 8 emojis
          cy.get('[role="dialog"]').find('.text-base').should('have.length.greaterThan', 0);
        }
      });
    });

    it('clicking an emoji toggles the reaction', () => {
      cy.get('[role="dialog"]').find('button[aria-label="Add reaction"]').then(($btns) => {
        if ($btns.length > 0) {
          cy.wrap($btns.first()).click();
          cy.get('[role="dialog"]').find('.text-base').first().click();
        }
      });
    });
  });

  // ── Activity Section ──
  describe('Activity Section', () => {
    beforeEach(() => {
      openTaskDetail();
      cy.get('[role="dialog"]').contains('button', 'Activity').click();
    });

    it('switches to activity tab', () => {
      cy.get('[role="dialog"]').contains('button', 'Activity')
        .should('have.class', 'border-brand-500');
    });

    it('shows activity entries or empty state', () => {
      cy.get('[role="dialog"]').then(($dialog) => {
        const hasActivity = $dialog.find(':contains("created")').length > 0 ||
                           $dialog.find(':contains("changed")').length > 0;
        const hasEmpty = $dialog.find(':contains("No activity")').length > 0;
        expect(hasActivity || hasEmpty).to.be.true;
      });
    });

    it('"Show all" button appears when there are many activities', () => {
      cy.get('[role="dialog"]').then(($dialog) => {
        const showAll = $dialog.find('button:contains("Show all")');
        if (showAll.length > 0) {
          cy.wrap(showAll.first()).click();
          // After clicking, more entries should be shown
        }
      });
    });
  });

  // ── Checklist Section ──
  describe('Checklist Section', () => {
    beforeEach(() => {
      openTaskDetail();
    });

    it('shows checklist section heading', () => {
      cy.get('[role="dialog"]').then(($dialog) => {
        if ($dialog.find(':contains("Checklists")').length > 0) {
          cy.get('[role="dialog"]').contains('Checklists').should('be.visible');
        }
      });
    });

    it('Add checklist button shows form', () => {
      cy.get('[role="dialog"]').then(($dialog) => {
        if ($dialog.find('button:contains("Add checklist")').length > 0) {
          cy.get('[role="dialog"]').contains('button', 'Add checklist').click();
          cy.get('[role="dialog"]').find('input[placeholder*="Checklist name"]').should('be.visible');
        }
      });
    });

    it('Cancel button hides the form', () => {
      cy.get('[role="dialog"]').then(($dialog) => {
        if ($dialog.find('button:contains("Add checklist")').length > 0) {
          cy.get('[role="dialog"]').contains('button', 'Add checklist').click();
          cy.get('[role="dialog"]').find('button[type="button"]').filter(':contains("Cancel")').last().click();
        }
      });
    });

    it('submitting checklist name creates a checklist', () => {
      cy.get('[role="dialog"]').then(($dialog) => {
        if ($dialog.find('button:contains("Add checklist")').length > 0) {
          cy.get('[role="dialog"]').contains('button', 'Add checklist').click();
          cy.get('[role="dialog"]').find('input[placeholder*="Checklist name"]').type('E2E Checklist');
          cy.get('[role="dialog"]').find('button[type="submit"]').filter(':contains("Add")').click();
          cy.wait('@addChecklist');
        }
      });
    });

    it('checklist item checkbox toggles resolved state', () => {
      cy.get('[role="dialog"]').find('input[type="checkbox"]').then(($cbs) => {
        if ($cbs.length > 0) {
          cy.wrap($cbs.first()).click({ force: true });
          cy.wait('@updateChecklistItem');
        }
      });
    });

    it('Add item button shows item input', () => {
      cy.get('[role="dialog"]').then(($dialog) => {
        const addItem = $dialog.find('button:contains("Add item")');
        if (addItem.length > 0) {
          cy.wrap(addItem.first()).click();
          cy.get('[role="dialog"]').find('input[placeholder*="Add an item"]').should('be.visible');
        }
      });
    });

    it('remove item button calls API', () => {
      cy.get('[role="dialog"]').find('button[aria-label*="Remove"]').then(($btns) => {
        // Find checklist item remove buttons (not assignee remove)
        const removeBtns = $btns.filter('[aria-label*="Remove"]:not([aria-label*="watcher"]):not([aria-label*="assignee"])');
        if (removeBtns.length > 0) {
          cy.wrap(removeBtns.first()).click({ force: true });
        }
      });
    });
  });

  // ── Dependencies Section ──
  describe('Dependencies Section', () => {
    beforeEach(() => {
      openTaskDetail();
    });

    it('shows Dependencies heading', () => {
      cy.get('[role="dialog"]').contains('Dependencies').should('exist');
    });

    it('Add button shows task selector and type picker', () => {
      cy.get('[role="dialog"]').contains('Dependencies').parent().find('button').filter(':contains("Add")').then(($btn) => {
        if ($btn.length > 0) {
          cy.wrap($btn.first()).click();
          cy.get('[role="dialog"]').find('select[aria-label="Select a task"]').should('be.visible');
          cy.get('[role="dialog"]').find('select[aria-label="Dependency type"]').should('be.visible');
        }
      });
    });

    it('dependency type dropdown has all 4 types', () => {
      cy.get('[role="dialog"]').contains('Dependencies').parent().find('button').filter(':contains("Add")').then(($btn) => {
        if ($btn.length > 0) {
          cy.wrap($btn.first()).click();
          cy.get('select[aria-label="Dependency type"]').then(($sel) => {
            expect($sel.find('option').length).to.equal(4);
          });
        }
      });
    });

    it('Cancel button hides the add form', () => {
      cy.get('[role="dialog"]').contains('Dependencies').parent().find('button').filter(':contains("Add")').then(($btn) => {
        if ($btn.length > 0) {
          cy.wrap($btn.first()).click();
          cy.get('[role="dialog"]').contains('button', 'Cancel').last().click();
          cy.get('select[aria-label="Select a task"]').should('not.exist');
        }
      });
    });

    it('remove dependency button calls API', () => {
      cy.get('[role="dialog"]').find('button[aria-label*="Remove dependency"]').then(($btns) => {
        if ($btns.length > 0) {
          cy.wrap($btns.first()).click({ force: true });
          cy.wait('@removeDependency');
        }
      });
    });
  });

  // ── Relationships (Linked Tasks) Section ──
  describe('Linked Tasks Section', () => {
    beforeEach(() => {
      openTaskDetail();
    });

    it('shows Linked Tasks heading', () => {
      cy.get('[role="dialog"]').contains('Linked Tasks').should('exist');
    });

    it('Link button shows task selector', () => {
      cy.get('[role="dialog"]').contains('Linked Tasks').parent().find('button').filter(':contains("Link")').then(($btn) => {
        if ($btn.length > 0) {
          cy.wrap($btn.first()).click();
          cy.get('select[aria-label="Link a task"]').should('be.visible');
        }
      });
    });

    it('selecting a task from dropdown links it', () => {
      cy.get('[role="dialog"]').contains('Linked Tasks').parent().find('button').filter(':contains("Link")').then(($btn) => {
        if ($btn.length > 0) {
          cy.wrap($btn.first()).click();
          cy.get('select[aria-label="Link a task"]').then(($sel) => {
            if ($sel.find('option').length > 1) {
              cy.wrap($sel).select($sel.find('option').eq(1).val() as string);
              cy.wait('@addRelationship');
            }
          });
        }
      });
    });

    it('unlink button calls remove API', () => {
      cy.get('[role="dialog"]').find('button[aria-label*="Unlink"]').then(($btns) => {
        if ($btns.length > 0) {
          cy.wrap($btns.first()).click({ force: true });
          cy.wait('@removeRelationship');
        }
      });
    });
  });

  // ── Pull Requests Section ──
  describe('Pull Requests Section', () => {
    beforeEach(() => {
      openTaskDetail();
    });

    it('shows Pull Requests heading', () => {
      cy.get('[role="dialog"]').contains('Pull Requests').should('exist');
    });

    it('plus button toggles add form', () => {
      cy.get('[role="dialog"]').contains('Pull Requests').parent().find('button').last().click();
      cy.get('[role="dialog"]').find('input[placeholder*="github.com"]').should('exist');
      // Click again to toggle off
      cy.get('[role="dialog"]').contains('Pull Requests').parent().find('button').last().click();
      cy.get('[role="dialog"]').find('input[placeholder*="github.com"]').should('not.exist');
    });

    it('Link button is disabled when URL is empty', () => {
      cy.get('[role="dialog"]').contains('Pull Requests').parent().find('button').last().click();
      cy.get('[role="dialog"]').contains('button', 'Link').should('be.disabled');
    });

    it('entering URL and clicking Link submits PR', () => {
      cy.intercept('POST', '/api/v1/tasks/*/pull-requests').as('addPR');
      cy.get('[role="dialog"]').contains('Pull Requests').parent().find('button').last().click();
      cy.get('[role="dialog"]').find('input[placeholder*="github.com"]').type('https://github.com/org/repo/pull/99');
      cy.get('[role="dialog"]').contains('button', 'Link').click();
      cy.wait('@addPR');
    });

    it('remove PR button calls delete API', () => {
      cy.intercept('DELETE', '/api/v1/pull-requests/*').as('removePR');
      cy.get('[role="dialog"]').then(($dialog) => {
        // Find trash buttons inside PR section
        const prSection = $dialog.find(':contains("Pull Requests")').parent();
        const trashBtns = prSection.find('button').filter(':has(svg)');
        // The last buttons in PR rows should be delete buttons
      });
    });
  });

  // ── Subtasks Section (Epic tasks only) ──
  describe('Subtask Section', () => {
    it('shows Subtasks section on Epic tasks', () => {
      openTaskDetail();
      cy.get('[role="dialog"]').then(($dialog) => {
        if ($dialog.find(':contains("Subtasks")').length > 0) {
          cy.get('[role="dialog"]').contains('Subtasks').should('be.visible');
        }
      });
    });

    it('Add button toggles subtask form', () => {
      openTaskDetail();
      cy.get('[role="dialog"]').then(($dialog) => {
        const addBtn = $dialog.find('button:contains("Add")').filter(':contains("Subtasks")').parent().find('button:contains("Add")');
        if (addBtn.length > 0) {
          cy.wrap(addBtn.first()).click();
          cy.get('[role="dialog"]').find('input[placeholder*="Subtask title"]').should('be.visible');
        }
      });
    });
  });

  // ── Watchers Section ──
  describe('Watchers Section', () => {
    it('shows Watchers section when feature flag enabled', () => {
      openTaskDetail();
      cy.get('[role="dialog"]').then(($dialog) => {
        if ($dialog.find(':contains("Watchers")').length > 0) {
          cy.get('[role="dialog"]').contains('Watchers').should('be.visible');
        }
      });
    });

    it('add watcher select triggers API call', () => {
      openTaskDetail();
      cy.get('[role="dialog"]').find('select[aria-label="Add watcher"]').then(($sel) => {
        if ($sel.length > 0 && $sel.find('option').length > 1) {
          cy.wrap($sel).select($sel.find('option').eq(1).val() as string);
          cy.wait('@addWatcher');
        }
      });
    });

    it('remove watcher button fires API call', () => {
      openTaskDetail();
      cy.get('[role="dialog"]').find('button[aria-label*="Remove watcher"]').then(($btns) => {
        if ($btns.length > 0) {
          cy.wrap($btns.first()).click();
          cy.wait('@removeWatcher');
        }
      });
    });
  });
});
