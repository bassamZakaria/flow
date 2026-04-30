import { useMemo, useState } from 'react';
import { CopyCheck, Link2 } from 'lucide-react';
import { Icon } from '@/ui/atoms';
import { useRelationships, useAddRelationship, useRemoveRelationship, useTasksForProject } from '@/core/hooks/use-tasks';
import { Badge } from '../../primitives/badge';
import { Button, Select } from '@/ui/primitives';
import { formatTaskNumber, humanizeStatus, statusColor } from '@/core/utils/formatters';
import { DetailSection } from './detail-section';
import type { TaskRelationship, TaskRelationshipKind } from '@/core/types/domain';

interface Props {
  taskUuid: string;
  projectUuid?: string;
  projectKey: string;
}

export function RelationshipsSection({ taskUuid, projectUuid, projectKey }: Props) {
  const { data: relationships } = useRelationships(taskUuid);
  const addRel = useAddRelationship();
  const removeRel = useRemoveRelationship();
  const [addingKind, setAddingKind] = useState<TaskRelationshipKind | null>(null);

  const { data: tasksData } = useTasksForProject(addingKind ? projectUuid : undefined, { pageSize: 100 });
  const linkedUuids = useMemo(
    () => new Set((relationships ?? []).map((r) => r.task.uuid)),
    [relationships],
  );
  const availableTasks = (tasksData?.items ?? []).filter(
    (t) => t.uuid !== taskUuid && !linkedUuids.has(t.uuid),
  );

  const groups = useMemo(() => {
    const rel: TaskRelationship[] = [];
    const dup: TaskRelationship[] = [];
    for (const r of relationships ?? []) {
      if (r.kind === 'DUPLICATES') dup.push(r);
      else rel.push(r);
    }
    return { rel, dup };
  }, [relationships]);

  if (!relationships) return null;

  const hasItems = relationships.length > 0;

  return (
    <DetailSection
      icon={Link2}
      title="Linked Tasks"
      count={relationships.length}
      action={
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="ghost" onClick={() => setAddingKind('RELATES_TO')}>
            <Icon name="Plus" size={13} /> Relate
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setAddingKind('DUPLICATES')}>
            <Icon name="Plus" size={13} /> Duplicate
          </Button>
        </div>
      }
      isEmpty={!hasItems && !addingKind}
      emptyLabel={<>No linked tasks — click <strong className="font-medium text-slate-500 dark:text-slate-400">Relate</strong> or <strong className="font-medium text-slate-500 dark:text-slate-400">Duplicate</strong> to connect tasks</>}
    >
      {addingKind && (
        <div className="mb-3">
          <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
            {addingKind === 'DUPLICATES' ? 'Mark as duplicate of…' : 'Link as related to…'}
          </label>
          <Select
            value=""
            onChange={(e) => {
              if (!e.target.value) return;
              addRel.mutate({ taskUuid, targetTaskUuid: e.target.value, kind: addingKind });
              setAddingKind(null);
            }}
            className="h-8 text-xs"
            aria-label={addingKind === 'DUPLICATES' ? 'Select a task as duplicate' : 'Select a task to link'}
            autoFocus
          >
            <option value="">Select a task…</option>
            {availableTasks.map((t) => (
              <option key={t.uuid} value={t.uuid}>
                {formatTaskNumber(projectKey, t.taskNumber)} — {t.title}
              </option>
            ))}
          </Select>
          <div className="mt-1 flex justify-end">
            <Button size="sm" variant="ghost" onClick={() => setAddingKind(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {groups.rel.length > 0 && (
        <RelationshipGroup
          title="Related"
          icon={Link2}
          items={groups.rel}
          projectKey={projectKey}
          onRemove={(uuid) => removeRel.mutate(uuid)}
        />
      )}
      {groups.dup.length > 0 && (
        <RelationshipGroup
          title="Duplicates"
          icon={CopyCheck}
          items={groups.dup}
          projectKey={projectKey}
          onRemove={(uuid) => removeRel.mutate(uuid)}
        />
      )}
    </DetailSection>
  );
}

function RelationshipGroup({
  title,
  icon: Icon,
  items,
  projectKey,
  onRemove,
}: {
  title: string;
  icon: typeof Link2;
  items: TaskRelationship[];
  projectKey: string;
  onRemove: (uuid: string) => void;
}) {
  return (
    <div className="mt-1">
      <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        <Icon size={11} /> {title}
        <span className="font-normal text-slate-400 dark:text-slate-500">({items.length})</span>
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {items.map((rel) => (
          <div key={rel.uuid} className="group flex items-center gap-3 py-2">
            <Icon size={14} className="shrink-0 text-slate-400 dark:text-slate-500" />
            <div className="flex-1 min-w-0">
              <span className="mr-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                {formatTaskNumber(projectKey, rel.task.taskNumber)}
              </span>
              <span className="text-sm text-slate-900 dark:text-slate-100 truncate">{rel.task.title}</span>
            </div>
            <Badge tone={statusColor(rel.task.overallStatus)} className="text-xs shrink-0">
              {humanizeStatus(rel.task.overallStatus)}
            </Badge>
            <button
              onClick={() => onRemove(rel.uuid)}
              className="rounded p-0.5 text-slate-300 opacity-0 transition-opacity hover:text-red-500 group-hover:opacity-100 dark:text-slate-600 dark:hover:text-red-400"
              aria-label={`Unlink ${rel.task.title}`}
            >
              <Icon name="X" size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
