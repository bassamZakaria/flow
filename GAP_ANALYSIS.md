# FlowPilot vs ClickUp/Jira — Gap Analysis

## Done (32 features built)

| # | Feature | Stack |
|---|---|---|
| 1 | Error boundaries | Frontend |
| 2 | Comments + Activity log UI | Frontend |
| 3 | Dependencies UI | Frontend |
| 4 | Command Palette (Cmd+K) | Frontend |
| 5 | Inline table editing | Frontend |
| 6 | Markdown rendering | Frontend |
| 7 | Pagination (25/page) | Frontend |
| 8 | Sort + Group By | Frontend |
| 9 | Saved filters/views | Full stack |
| 10 | Calendar view | Frontend |
| 11 | Watchers | Full stack |
| 12 | Bulk actions (multi-select) | Frontend |
| 13 | Context menu (right-click) | Frontend |
| 14 | Breadcrumbs | Frontend |
| 15 | CSV export | Frontend |
| 16 | Dashboard widgets (6 SVG/CSS) | Frontend |
| 17 | Workload view | Frontend |
| 18 | Notification inbox | Frontend |
| 19 | Favorites + Recents sidebar | Frontend |
| 20 | Space > Folder > Project hierarchy | Full stack |
| 21 | Code splitting (React.lazy) | Frontend |
| 22 | Skeleton loading screens | Frontend |
| 23 | Request debouncing (300ms) | Frontend |
| 24 | @mentions in comments | Frontend |
| 25 | Emoji reactions on comments | Frontend |
| 26 | High contrast mode | Frontend |
| 27 | prefers-reduced-motion | Frontend |
| 28 | Arrow key table navigation | Frontend |
| 29 | Column visibility toggle | Frontend |
| 30 | Compact/comfortable density | Frontend |
| 31 | List virtualization (load more) | Frontend |
| 32 | Undo/redo with toast | Frontend |

## Remaining Gaps (40 items)

### Hierarchy & Structure
| # | Feature | Priority | Notes |
|---|---|---|---|
| 1 | Per-list custom statuses | Medium | Different status workflows per list |
| 2 | Task in multiple lists | Low | ClickUp "Tasks in Multiple Lists" |
| 3 | Workspace switcher UI | Medium | Frontend hardcodes first workspace |

### Task Model
| # | Feature | Priority | Notes |
|---|---|---|---|
| 4 | Computed display status ("PR Review" not "Active") | **High** | Biggest UX gap |
| 5 | Surface doneStatus in UI | **High** | Backend has it, frontend hides it |
| 6 | Warning badges (overdue/unestimated/unassigned) | **High** | ClickUp auto-tags |
| 7 | Phase step badge on cards/rows | **High** | Show current lifecycle step |
| 8 | Custom fields system | Medium | Major ClickUp feature |
| 9 | Slippage tracking | Medium | Original vs actual dates |
| 10 | Story points | Low | |
| 11 | Recurring tasks | Medium | Auto-recreate on completion |
| 12 | Task templates | Medium | Save + apply structures |
| 13 | Custom task categories | Low | Beyond EPIC/TASK/BUG |
| 14 | Estimate rollup (subtask→parent) | Medium | |
| 15 | Date closed tracking | Low | |

### Collaboration
| # | Feature | Priority | Notes |
|---|---|---|---|
| 16 | Real-time updates (WebSocket) | Medium | Live task changes |
| 17 | Presence indicators | Low | Who's online |
| 18 | Watcher count on cards/rows | Low | Eye icon + count |

### Views & UI
| # | Feature | Priority | Notes |
|---|---|---|---|
| 19 | Table view (spreadsheet-style) | Medium | Different from list view |
| 20 | Timeline/Activity page | Low | Dedicated audit trail page |
| 21 | Burndown/burnup charts | Medium | Sprint tracking |
| 22 | Velocity chart | Low | |

### Planning & Process
| # | Feature | Priority | Notes |
|---|---|---|---|
| 23 | Sprint/iteration entity | Medium | |
| 24 | Sprint planning (backlog→sprint) | Medium | |
| 25 | Goals / OKRs | Low | |
| 26 | Milestones | Low | |
| 27 | Automations | Low | Trigger/action rules |
| 28 | Checklist templates | Low | |

### Frontend Production
| # | Feature | Priority | Notes |
|---|---|---|---|
| 29 | Authentication flow | **High** | |
| 30 | Column resize (drag) | Low | |
| 31 | Test suite | Medium | |
| 32 | Error tracking (Sentry) | Medium | |
| 33 | PWA / Service Worker | Low | |

### Backend → Frontend Wiring
| # | Feature | Priority | Notes |
|---|---|---|---|
| 34 | Labels CRUD UI | **High** | Backend ready |
| 35 | Board column reorder UI | Medium | Backend ready |
| 36 | Workspace members management UI | Medium | Backend ready |

### Integrations
| # | Feature | Priority | Notes |
|---|---|---|---|
| 37 | Chat / messaging | Low | |
| 38 | Docs / Wiki | Low | |
| 39 | Forms (intake) | Low | |
| 40 | Email notifications | Low | |
