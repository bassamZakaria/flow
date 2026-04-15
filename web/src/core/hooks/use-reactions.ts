import { useCallback, useSyncExternalStore } from 'react';

const STORAGE_KEY = 'fp-reactions';

type ReactionsMap = Record<string, string[]>; // { [emoji]: userName[] }
type AllReactions = Record<string, ReactionsMap>; // { [commentUuid]: ReactionsMap }

function getAll(): AllReactions {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveAll(data: AllReactions) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  // Notify all subscribers
  listeners.forEach((fn) => fn());
}

// Tiny pub-sub so useSyncExternalStore re-renders every consumer
const listeners = new Set<() => void>();
function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

let snapshotCache: string = localStorage.getItem(STORAGE_KEY) || '{}';
listeners.add(() => {
  snapshotCache = localStorage.getItem(STORAGE_KEY) || '{}';
});

function getSnapshot() {
  return snapshotCache;
}

export function useReactions(commentUuid: string) {
  // Subscribe to changes so we re-render when any reaction toggles
  const raw = useSyncExternalStore(subscribe, getSnapshot);
  const all: AllReactions = JSON.parse(raw);
  const reactions: ReactionsMap = all[commentUuid] ?? {};

  const toggle = useCallback(
    (emoji: string, userName: string) => {
      const data = getAll();
      const commentReactions = data[commentUuid] ?? {};
      const users = commentReactions[emoji] ?? [];

      if (users.includes(userName)) {
        commentReactions[emoji] = users.filter((u) => u !== userName);
        if (commentReactions[emoji].length === 0) {
          delete commentReactions[emoji];
        }
      } else {
        commentReactions[emoji] = [...users, userName];
      }

      data[commentUuid] = commentReactions;
      // Clean up empty comment entries
      if (Object.keys(data[commentUuid]).length === 0) {
        delete data[commentUuid];
      }
      saveAll(data);
    },
    [commentUuid],
  );

  const hasReacted = useCallback(
    (emoji: string, userName: string) => {
      return (reactions[emoji] ?? []).includes(userName);
    },
    [reactions],
  );

  return { reactions, toggle, hasReacted };
}
