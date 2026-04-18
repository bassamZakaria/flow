# FlowPilot — Project Instructions

## UI / Frontend

### Layout
- Every element must fit without overflow or text wrapping on 1280px+ screens. Test mentally: "would this break on a 13-inch MacBook?"
- Buttons: always `whitespace-nowrap shrink-0`. Button text never breaks to a second line.
- Long text (titles, emails, PR titles, descriptions): always `truncate` or `line-clamp-2`.
- Flex rows: use `flex-wrap gap-1.5` or `gap-2`. Never rely on everything fitting on one line.
- When a row has more than 4 elements, split into separate rows.
- Selects in tight spaces: `min-w-0 flex-1` so they shrink. No fixed widths unless the content is predictable (e.g., priority dropdown).
- Badges/tags: `shrink-0` so they're never squished.

### Architecture (core / ui / pages separation)
- `web/src/core/` — business logic, API clients, hooks, types, utils. **Never imports from `ui/`.**
- `web/src/ui/` — presentational components. Receives data + callbacks via props. No direct API calls or query hooks inside `ui/` components (except small self-contained sections like `WatchersSection` that own their own data).
- `web/src/pages/` — glue layer. Imports from both `core/` and `ui/`, wires them together.
- To change the visual theme: replace `ui/` directory. `core/` and `pages/` stay the same.
- Complex sections (lifecycle steps, PR list, watchers, checklists, comments, activity) should be separate component files, not inline functions crammed into a parent.

### Style Guidelines
- Follow ClickUp's aesthetic: clean, minimal, whitespace, functional. No visual clutter.
- Spacing: `space-y-4` or `space-y-6` between sections, `gap-2` within rows.
- Font sizes: `text-xs` for metadata/labels, `text-sm` for body, `text-lg`/`text-xl` for headings.
- Every styled element must include `dark:` variant classes.
- Use existing primitives (`Button`, `Badge`, `Select`, `Input`, `Card`, `Avatar`, `Dialog`, `Skeleton`, `Spinner`) — never build custom HTML for something a primitive already handles.

### States
- **Loading**: use `Skeleton` for initial page/section loads. Never show empty content while loading.
- **Empty**: always render a helpful empty state message. Never show a blank area.
- **Error**: show error inline (`text-red-600`). Never swallow errors silently.
- **Mutation pending**: `disabled={mutation.isPending}` on the trigger button.

### Lists & Performance
- Any list that could grow past 50 items must have pagination (use `Pagination` component) or a render limit with "Show more".
- Lists with 5+ items: add a search/filter input.
- Kanban columns: max 50 visible cards, load more on demand.
- When `groupBy` is active in tables, each group respects the same render limit.

### Forms & Accessibility
- Every interactive element has an `aria-label` or a visible `<label>`.
- Inline edit: click to edit, blur/Enter saves, Escape cancels.
- After a successful mutation, invalidate queries with `refetchType: 'all'` so the UI updates immediately.

## Backend

- NestJS module pattern: `controller → service → entity`. One module per domain.
- New entities: register in the module's `TypeOrmModule.forFeature()`.
- DTOs: validate with `@StringField`, `@UUIDField`, `@EnumField`, `@DateField`, etc.
- Errors: use `ExceptionUtility` helpers (`notFound`, `badRequest`, `conflict`). Not raw NestJS exceptions.
- Activity logging: log meaningful changes (status transitions, date changes, estimate changes) with `oldValue` / `newValue`.

## Frontend Code

- One hook file per domain: `use-tasks.ts`, `use-lifecycle.ts`, `use-pull-requests.ts`, etc.
- One API client file per domain in `core/api/endpoints/`.
- Types in `core/types/domain.ts` mirror backend entities. Keep them in sync.
- No inline styles except for truly dynamic values (computed positions, data-driven colors).
- Query invalidation after every mutation. Use `refetchType: 'all'` for data visible on screen.
