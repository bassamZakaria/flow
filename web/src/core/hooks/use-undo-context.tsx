import { createContext, useContext, ReactNode } from 'react';
import { useUndo } from './use-undo';

type UndoContextValue = ReturnType<typeof useUndo>;

const UndoContext = createContext<UndoContextValue | null>(null);

export function UndoProvider({ children }: { children: ReactNode }) {
  const undo = useUndo();
  return <UndoContext.Provider value={undo}>{children}</UndoContext.Provider>;
}

export function useUndoContext() {
  return useContext(UndoContext);
}
