import clsx from 'clsx';

export type DropZone = 'before' | 'after' | 'nest';

interface Props {
  zone: DropZone | null;
  indentPx?: number;
  colCount: number;
}

/**
 * Renders the drag-drop visual cue for a row.
 *  - before / after → a thin horizontal brand-colored line (rendered above
 *    or below the row by its parent)
 *  - nest → a translucent overlay on the row itself + a left accent bar,
 *    signalling "drop to nest under this task"
 * Uses a <tr> wrapper so it slots naturally into the table flow.
 */
export function DropIndicator({ zone, indentPx = 0, colCount }: Props) {
  if (zone !== 'before' && zone !== 'after') return null;
  return (
    <tr aria-hidden className="pointer-events-none">
      <td colSpan={colCount} className="p-0">
        <div
          className="mx-0 h-0.5 bg-brand-500 dark:bg-brand-400"
          style={indentPx ? { marginLeft: indentPx } : undefined}
        />
      </td>
    </tr>
  );
}

export function nestClasses(active: boolean): string {
  return clsx(
    active && 'bg-brand-500/10 outline outline-1 outline-brand-500/40 dark:bg-brand-400/10',
  );
}
