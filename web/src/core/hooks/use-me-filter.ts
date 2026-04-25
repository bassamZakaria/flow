import { useMemo } from 'react';
import type { Task } from '@/core/types/domain';
import { useAuth } from '@/core/hooks/use-auth';
import { useMeMode } from '@/core/hooks/use-me-mode';

/**
 * Filter tasks down to those assigned to the current user when "Me mode" is on.
 * A task is considered the user's if the user appears in `assignees` or is the
 * single `assignee`. Returns the input list unchanged when Me mode is off.
 */
export function useMeFilter(tasks: Task[]): Task[] {
  const { user } = useAuth();
  const [meMode] = useMeMode();
  return useMemo(() => {
    if (!meMode || !user) return tasks;
    const myUuid = user.uuid;
    return tasks.filter((t) => {
      if (t.assignee?.uuid === myUuid) return true;
      if (t.assignees && t.assignees.some((a) => a.uuid === myUuid)) return true;
      return false;
    });
  }, [tasks, meMode, user]);
}
