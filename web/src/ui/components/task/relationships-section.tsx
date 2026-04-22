import { useState } from 'react';
import { Link2, Plus, X } from 'lucide-react';
import { useRelationships, useAddRelationship, useRemoveRelationship, useTasksForProject } from '@/core/hooks/use-tasks';
import { Badge } from '../shared/badge';
import { Button } from '@/ui/primitives/button';
import { Select } from '@/ui/primitives/input';
import { formatTaskNumber, humanizeStatus, statusColor } from '@/core/utils/formatters';
import { DetailSection } from './detail-section';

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

  const { data: tasksData } = useTasksForProject(showAdd ? projectUuid : undefined, { pageSize: 100 });
  const availableTasks = (tasksData?.items ?? []).filter(
    (t) => t.uuid !== taskUuid && !(relationships ?? []).some((r) => r.task.uuid === t.uuid),
  );

  if (!relationships) return null;

  const hasItems = relationships.length > 0;

  return (
    <DetailSection
      icon={Link2}
      title="Linked Tasks"
      count={relationships.length}
      action={
        <Button size="sm" variant="ghost" onClick={() => setShowAdd((v) => !v)}>
          <Plus size={14} /> Link
        </Button>
      }
      isEmpty={!hasItems && !showAdd}
      emptyLabel={<>No linked tasks — click <strong className="font-medium text-slate-500 dark:text-slate-400">Link</strong> to connect related tasks</>}
    >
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

      {hasItems && (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {relationships.map((rel) => (
            <div
              key={rel.uuid}
              className="group flex items-center gap-3 py-2"
            >
              <Link2 size={14} className="shrink-0 text-slate-400 dark:text-slate-500" />
              <div className="flex-1 min-w-0">
                <span className="mr-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                  {formatTaskNumber(projectKey, rel.task.taskNumber)}
                </span>
                <span className="text-sm text-slate-900 dark:text-slate-100">{rel.task.title}</span>
              </div>
              <Badge tone={statusColor(rel.task.overallStatus)} className="text-xs">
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
    </DetailSection>
  );
}
