import { useState } from 'react';

export interface FavoriteItem {
  label: string;
  path: string;
}

const STORAGE_KEY = 'fp-favorites';

export function useFavorites() {
  const [items, setItems] = useState<FavoriteItem[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    } catch {
      return [];
    }
  });

  function persist(next: FavoriteItem[]) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setItems(next);
  }

  function addFavorite(label: string, path: string) {
    setItems((prev) => {
      if (prev.some((i) => i.path === path)) return prev;
      const next = [...prev, { label, path }];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }

  function removeFavorite(path: string) {
    setItems((prev) => {
      const next = prev.filter((i) => i.path !== path);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }

  function isFavorite(path: string): boolean {
    return items.some((i) => i.path === path);
  }

  return { items, addFavorite, removeFavorite, isFavorite };
}
