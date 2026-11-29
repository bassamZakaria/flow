# Lifecycle editor — design note

## Problem

The workflow editor was a 480px side panel with drag-and-drop phase/step lists next to a
React Flow canvas. The canvas was read-only (layout came from dagre), so it added a second
picture of the same data without adding any editing power. Drag-and-drop was the only way
to reorder, it was fiddly with a mouse and awkward on touch, and the fixed-width panel broke
below ~900px.

## What the engine already does

Nothing here changes in the API or the workflow engine:

- A workflow version has **phases** (name + color, ordered) and **steps** (name, phase,
  behavior: Step / Gate / Final, ordered inside their phase).
- A task can always move to the **next step in order**. **Connections** (`from → to`) add
  extra allowed moves: jump forward, loop back, branch.
- Connections are only enforced when the workflow's **Enforce connections** switch is on.
  When it is off, a task can move to any step and connections are informational.

## New editor

One scrollable column (max ~48rem), no canvas, no drag-and-drop:

1. **Settings** — the existing *Enforce connections* and *Auto-migrate on publish* switches.
2. **Phases** — ordered list. Each row: color dot, name, step count, and buttons for
   move up, move down, edit (name + color swatches), delete. "Add phase" at the bottom.
3. **Stages** — steps grouped under their phase header, in the order tasks flow through
   them. Each row: name, behavior badge, move up / move down, expand. At the top of a
   phase, *move up* puts the stage at the end of the previous phase; at the bottom,
   *move down* puts it at the start of the next phase. Expanding a stage shows:
   - Name, Phase select, Behavior (Step / Gate / Final).
   - **Can move to** — a checkbox list of every other stage, grouped by phase. The next
     stage in order is shown checked and disabled ("next in order") because the engine
     always allows it. Every other checkbox adds or removes a connection. A note under the
     list says whether these limits are enforced, based on the *Enforce connections* switch.
   - Delete stage.

Default stays linear: a new workflow has no connections, so tasks walk the stages in order
and most users never open "Can move to".

## Decisions

- **Up/down buttons instead of drag** — keyboard and touch work for free, and a move is
  one obvious action. Focus stays on the button the user pressed after a move (or on its
  sibling if the row hit the end of the list), and a polite live region announces where the
  item landed. Closing a phase editor returns focus to its Edit button; deleting returns
  focus to the nearest "Add" button.
- **Positions stay global** — the engine orders lifecycle rows by step position across all
  phases, so any phase add/move/delete renumbers every step to match the new phase order.
- **Connection labels kept, not edited** — the API still stores an optional label per
  connection. Toggling a checkbox only adds or removes rows; existing connections keep
  their UUID and label, so nothing is lost on save.
- **No canvas** — `WorkflowFlowChart` is deleted. `@xyflow/react` and `@dagrejs/dagre`
  stay as dependencies because the task Mind Map view still uses them. `@dnd-kit` also
  stays (Kanban, Focus and PR dashboard use it), it is only removed from this editor.
- **Mobile** — the column is full-width with a 16px gutter; rows wrap and long names
  truncate. Every button has an `aria-label`.

## Out of scope

Editing connection labels, a visual graph view, and any change to the workflow API.
