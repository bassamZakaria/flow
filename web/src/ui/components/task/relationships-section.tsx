import { useState } from 'react';
import { Link2, Plus, X } from 'lucide-react';
import { useRelationships, useAddRelationship, useRemoveRelationship, useTasksForProject } from '@/core/hooks/use-tasks';
import { Badge } from '../shared/badge';
import { Button } from '@/ui/primitives/button';
import { Select } from '@/ui/primitives/input';
import { formatTaskNumber, humanizeStatus, statusColor } from '@/core/utils/formatters';

interface Props {
  taskUuid: string;
  projectUuid?: string;
  projectKey: string;
}

export function RelationshipsSection({ taskUuid, projectUuid, projectKey }: Props) {
  const { data: relationships } = useRelationships(taskUuid);
  const addRel = useAddRelationship();
  const removeRel = useRemoveRelationship();
  const [showAdd, setShowAdd] = useState(false);

  // Load tasks from same project for the picker
  const { data: tasksData } = useTasksForProject(showAdd ? projectUuid : undefined, { pageSize: 100 });
  const availableTasks = (tasksData?.items ?? []).filter(
    (t) => t.uuid !== taskUuid && !(relationships ?? []).some((r) => r.task.uuid === t.uuid),
  );

  if (!relationships) return null;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
          <Link2 size={16} />
          Linked Tasks
          {relationships.length > 0 && (
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">{relationships.length}</span>
          )}
        </div>
        <Button size="sm" variant="ghost" onClick={() => setShowAdd(!showAdd)}>
          <Plus size={14} /> Link
        </Button>
      </div>

      {showAdd && (
        <div className="mb-3">
          <Select
            value=""
            onChange={(e) => {
              if (!e.target.value) return;
              addRel.mutate({ taskUuid, targetTaskUuid: e.target.value });
              setShowAdd(false);
            }}
            className="h-8 text-xs"
            aria-label="Link a task"
          >
            <option value="">Select a task to link…</option>
            {availableTasks.map((t) => (
              <option key={t.uuid} value={t.uuid}>
                {formatTaskNumber(projectKey, t.taskNumber)} — {t.title}
              </option>
            ))}
          </Select>
        </div>
      )}

      {relationships.length > 0 && (
        <div className="space-y-1">
          {relationships.map((rel) => (
            <div
              key={rel.uuid}
              className="group flex items-center gap-3 rounded-md border border-slate-100 px-3 py-2 dark:border-slate-700"
            >
              <Link2 size={14} className="shrink-0 text-slate-400 dark:text-slate-500" />
              <div className="flex-1 min-w-0">
                <span className="mr-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                  {formatTaskNumber(projectKey, rel.task.taskNumber)}
                </span>
                <span className="text-sm text-slate-900 dark:text-slate-100">{rel.task.title}</span>
              </div>
              <Badge tone={statusColor(rel.task.overallStatus)} className="text-[10px]">
                {humanizeStatus(rel.task.overallStatus)}
              </Badge>
              <button
                onClick={() => removeRel.mutate(rel.uuid)}
                className="rounded p-0.5 text-slate-300 opacity-0 transition-opacity hover:text-red-500 group-hover:opacity-100 dark:text-slate-600 dark:hover:text-red-400"
                aria-label={`Unlink ${rel.task.title}`}
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {relationships.length === 0 && !showAdd && (
        <div className="rounded-md border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400 dark:border-slate-600 dark:text-slate-500">
          No linked tasks — click <strong>Link</strong> to connect related tasks
        </div>
      )}
    </div>
  );
}
