import { useCallback, useSyncExternalStore } from 'react';
import { useWorkspaces } from './use-workspaces';
import type { Workspace } from '@/core/types/domain';

const STORAGE_KEY = 'flowpilot.currentWorkspaceUuid';
const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) fn();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener('storage', onStorage);
  };
}

function getSnapshot(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function setStored(uuid: string) {
  try {
    localStorage.setItem(STORAGE_KEY, uuid);
  } catch {
    /* ignore */
  }
  emit();
}

export function useCurrentWorkspace(): {
  workspace: Workspace | undefined;
  workspaces: Workspace[];
  setWorkspace: (uuid: string) => void;
  isLoading: boolean;
} {
  const stored = useSyncExternalStore(subscribe, getSnapshot, () => null);
  const { data, isLoading } = useWorkspaces();
  const workspaces = data?.items ?? [];
  const workspace = workspaces.find((w) => w.uuid === stored) ?? workspaces[0];
  const setWorkspace = useCallback((uuid: string) => setStored(uuid), []);
  return { workspace, workspaces, setWorkspace, isLoading };
}
