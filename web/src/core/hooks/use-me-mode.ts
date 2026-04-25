import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'fp-me-mode';
const EVENT = 'flow-me-mode-changed';

function read(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(STORAGE_KEY) === '1';
}

export function useMeMode(): [boolean, (next: boolean) => void] {
  const [enabled, setEnabled] = useState<boolean>(read);

  useEffect(() => {
    function handler() { setEnabled(read()); }
    window.addEventListener(EVENT, handler);
    window.addEventListener('storage', handler);
    return () => {
      window.removeEventListener(EVENT, handler);
      window.removeEventListener('storage', handler);
    };
  }, []);

  const set = useCallback((next: boolean) => {
    if (next) localStorage.setItem(STORAGE_KEY, '1');
    else localStorage.removeItem(STORAGE_KEY);
    setEnabled(next);
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return [enabled, set];
}
