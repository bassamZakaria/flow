import { useState } from 'react';

export interface RecentItem {
  label: string;
  path: string;
  timestamp: number;
}

const STORAGE_KEY = 'fp-recents';
const MAX_ITEMS = 5;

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

  return { items, addRecent };
}
