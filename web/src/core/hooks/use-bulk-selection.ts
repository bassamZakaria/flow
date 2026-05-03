import { useCallback, useRef, useState } from 'react';

/**
 * Owner-managed multi-select state for the TaskFeed. The selection lives
 * as a Set<uuid> and the last anchor uuid powers shift-range selection.
 *
 * - `toggle(uuid)` — flips a single row.
 * - `selectRange(uuid)` — selects every uuid between the last anchor and
 *   the given uuid (inclusive), looking the order up via `orderForRange`.
 * - `replace(uuids)` — sets the selection wholesale (e.g. select-all).
 * - `clear()` — empties the selection.
 *
 * Selection survives lane collapse (the consumer is expected to render
 * collapsed rows or stash them — the Set itself is opaque).
 */
export interface BulkSelection {
  selected: Set<string>;
  has: (uuid: string) => boolean;
  toggle: (uuid: string) => void;
  selectRange: (toUuid: string, orderForRange: string[]) => void;
  add: (uuid: string) => void;
  remove: (uuid: string) => void;
  replace: (uuids: Iterable<string>) => void;
  clear: () => void;
  size: number;
}

export function useBulkSelection(): BulkSelection {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const lastAnchor = useRef<string | null>(null);

  const has = useCallback((uuid: string) => selected.has(uuid), [selected]);

  const toggle = useCallback((uuid: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(uuid)) next.delete(uuid);
      else next.add(uuid);
      return next;
    });
    lastAnchor.current = uuid;
  }, []);

  const add = useCallback((uuid: string) => {
    setSelected((prev) => {
      if (prev.has(uuid)) return prev;
      const next = new Set(prev);
      next.add(uuid);
      return next;
    });
    lastAnchor.current = uuid;
  }, []);

  const remove = useCallback((uuid: string) => {
    setSelected((prev) => {
      if (!prev.has(uuid)) return prev;
      const next = new Set(prev);
      next.delete(uuid);
      return next;
    });
  }, []);

  const replace = useCallback((uuids: Iterable<string>) => {
    setSelected(new Set(uuids));
  }, []);

  const clear = useCallback(() => {
    setSelected(new Set());
    lastAnchor.current = null;
  }, []);

  const selectRange = useCallback((toUuid: string, orderForRange: string[]) => {
    const fromUuid = lastAnchor.current ?? toUuid;
    const fromIdx = orderForRange.indexOf(fromUuid);
    const toIdx = orderForRange.indexOf(toUuid);
    if (fromIdx < 0 || toIdx < 0) {
      // If we can't resolve indices, fall back to a single-row toggle.
      add(toUuid);
      return;
    }
    const [start, end] = fromIdx <= toIdx ? [fromIdx, toIdx] : [toIdx, fromIdx];
    setSelected((prev) => {
      const next = new Set(prev);
      for (let i = start; i <= end; i++) next.add(orderForRange[i]);
      return next;
    });
    lastAnchor.current = toUuid;
  }, [add]);

  return {
    selected,
    has,
    toggle,
    selectRange,
    add,
    remove,
    replace,
    clear,
    size: selected.size,
  };
}
