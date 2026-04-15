import { useCallback, useRef, useState } from 'react';

export interface UndoAction {
  id: string;
  label: string;
  undo: () => void;
  timestamp: number;
}

const MAX_STACK = 20;

export function useUndo() {
  const stackRef = useRef<UndoAction[]>([]);
  const [revision, setRevision] = useState(0);

  const push = useCallback((action: Omit<UndoAction, 'id' | 'timestamp'>) => {
    const entry: UndoAction = {
      ...action,
      id: crypto.randomUUID(),
      timestamp: Date.now(),
    };
    stackRef.current = [...stackRef.current.slice(-(MAX_STACK - 1)), entry];
    setRevision((r) => r + 1);
  }, []);

  const undo = useCallback(() => {
    const stack = stackRef.current;
    if (stack.length === 0) return;
    const last = stack[stack.length - 1];
    stackRef.current = stack.slice(0, -1);
    setRevision((r) => r + 1);
    last.undo();
  }, []);

  const canUndo = stackRef.current.length > 0;
  const lastAction = stackRef.current.length > 0
    ? stackRef.current[stackRef.current.length - 1].label
    : null;

  return { push, undo, canUndo, lastAction, _revision: revision };
}
