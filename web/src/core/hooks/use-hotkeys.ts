import { useEffect, useCallback } from 'react';

type Handler = (e: KeyboardEvent) => void;

interface Shortcut {
  key: string;
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
  handler: Handler;
  description: string;
}

const registry: Shortcut[] = [];

export function registerShortcut(shortcut: Shortcut): () => void {
  registry.push(shortcut);
  return () => {
    const idx = registry.indexOf(shortcut);
    if (idx >= 0) registry.splice(idx, 1);
  };
}

export function getShortcuts(): Shortcut[] {
  return [...registry];
}

export function useHotkey(
  key: string,
  handler: Handler,
  opts: { ctrl?: boolean; shift?: boolean; alt?: boolean; description?: string } = {},
) {
  const cb = useCallback(handler, [handler]);

  useEffect(() => {
    const shortcut: Shortcut = {
      key: key.toLowerCase(),
      ctrl: opts.ctrl,
      shift: opts.shift,
      alt: opts.alt,
      handler: cb,
      description: opts.description ?? '',
    };

    const unregister = registerShortcut(shortcut);

    function onKeyDown(e: KeyboardEvent) {
      // Don't fire in input/textarea/select
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.target as HTMLElement)?.isContentEditable) return;

      if (
        e.key.toLowerCase() === shortcut.key &&
        !!e.ctrlKey === !!shortcut.ctrl &&
        !!e.metaKey === !!shortcut.ctrl && // Cmd on Mac = Ctrl
        !!e.shiftKey === !!shortcut.shift &&
        !!e.altKey === !!shortcut.alt
      ) {
        // Actually check for ctrl OR meta for cross-platform
      }

      const ctrlMatch = shortcut.ctrl ? (e.ctrlKey || e.metaKey) : (!e.ctrlKey && !e.metaKey);
      const shiftMatch = !!shortcut.shift === e.shiftKey;
      const altMatch = !!shortcut.alt === e.altKey;

      if (e.key.toLowerCase() === shortcut.key && ctrlMatch && shiftMatch && altMatch) {
        e.preventDefault();
        shortcut.handler(e);
      }
    }

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      unregister();
    };
  }, [key, opts.ctrl, opts.shift, opts.alt, opts.description, cb]);
}

export function formatShortcut(s: { key: string; ctrl?: boolean; shift?: boolean; alt?: boolean }): string {
  const isMac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);
  const parts: string[] = [];
  if (s.ctrl) parts.push(isMac ? '⌘' : 'Ctrl');
  if (s.shift) parts.push(isMac ? '⇧' : 'Shift');
  if (s.alt) parts.push(isMac ? '⌥' : 'Alt');
  parts.push(s.key.length === 1 ? s.key.toUpperCase() : s.key);
  return parts.join(isMac ? '' : '+');
}
