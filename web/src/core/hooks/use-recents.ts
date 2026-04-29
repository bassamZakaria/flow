import { useCallback, useState } from 'react';

export interface RecentItem {
  label: string;
  path: string;
  timestamp: number;
}

const STORAGE_KEY = 'fp-recents';
const MAX_ITEMS = 5;
const PROJECT_PATH_PATTERN = /^\/(board|list|gantt|calendar|mindmap)\/([0-9a-f-]{36})/i;

/** Extract the project UUID embedded in a recents entry path, if any. */
function projectUuidOf(path: string): string | null {
  return path.match(PROJECT_PATH_PATTERN)?.[2] ?? null;
}

export function useRecents() {
  const [items, setItems] = useState<RecentItem[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    } catch {
      return [];
    }
  });

  function addRecent(label: string, path: string) {
    setItems((prev) => {
      const filtered = prev.filter((i) => i.path !== path);
      const next = [{ label, path, timestamp: Date.now() }, ...filtered].slice(0, MAX_ITEMS);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }

  /** Drop entries whose project UUID is not in the supplied set. Used by the
   *  sidebar to prune ghost entries pointing to deleted/inaccessible projects. */
  const pruneToKnownProjects = useCallback((knownProjectUuids: Set<string>) => {
    setItems((prev) => {
      const next = prev.filter((i) => {
        const uuid = projectUuidOf(i.path);
        return uuid === null || knownProjectUuids.has(uuid);
      });
      if (next.length === prev.length) return prev;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  return { items, addRecent, pruneToKnownProjects };
}
