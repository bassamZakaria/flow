import { useState, useEffect, useRef } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Crown, AlertTriangle } from 'lucide-react';
import { Avatar } from '@/ui/components/shared/avatar';
import { SquadRole } from '@/core/types/domain';
import { useUpdateMemberCapacity } from '@/core/hooks/use-squads';
import { useToast } from '@/ui/components/shared/toast';
import type { UserNodeData } from './tree-layout';

interface UserLeafProps extends NodeProps {
  data: UserNodeData;
}

export function UserLeafNodeView({ data, selected }: UserLeafProps) {
  const { member, squadUuid, totalCapacityPercent } = data;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(member.capacityPercent));
  const inputRef = useRef<HTMLInputElement>(null);
  const updateCapacity = useUpdateMemberCapacity();
  const toast = useToast();

  const over = (totalCapacityPercent ?? member.capacityPercent) > 100;

  useEffect(() => {
    if (editing) {
      setValue(String(member.capacityPercent));
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing, member.capacityPercent]);

  function save() {
    const n = Math.max(0, Math.min(100, parseInt(value, 10) || 0));
    if (n === member.capacityPercent) {
      setEditing(false);
      return;
    }
    updateCapacity.mutate(
      { squadUuid, userUuid: member.user.uuid, capacityPercent: n },
      {
        onSuccess: () => {
          toast.success(`Capacity updated to ${n}%`);
          setEditing(false);
        },
        onError: () => {
          toast.error('Failed to update capacity');
          setEditing(false);
        },
      },
    );
  }

  return (
    <div
      className={`group rounded-lg border bg-white dark:bg-slate-800 shadow-sm transition-all ${
        selected
          ? 'border-brand ring-2 ring-brand/40 dark:border-brand-400'
          : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
      }`}
      style={{ width: 240 }}
      data-node-kind="user"
      data-user-uuid={member.user.uuid}
      data-squad-uuid={squadUuid}
    >
      <Handle type="target" position={Position.Top} className="!bg-slate-300 dark:!bg-slate-600" />
      <div className="flex items-center gap-2 p-2.5">
        <Avatar
          name={`${member.user.firstName} ${member.user.lastName}`}
          src={member.user.avatarUrl}
          size="sm"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-medium text-slate-900 dark:text-white">
              {member.user.firstName} {member.user.lastName}
            </span>
            {member.role === SquadRole.Lead && (
              <Crown size={11} className="shrink-0 text-amber-500" />
            )}
          </div>
          <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
            {member.user.email}
          </div>
        </div>
        {editing ? (
          <input
            ref={inputRef}
            type="number"
            min={0}
            max={100}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => {
              if (e.key === 'Enter') save();
              if (e.key === 'Escape') setEditing(false);
            }}
            className="h-6 w-14 rounded border border-slate-300 bg-white px-1.5 text-xs text-right dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-brand"
            aria-label="Capacity percent"
            data-no-drag="true"
          />
        ) : (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setEditing(true);
            }}
            className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors ${
              over
                ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600'
            }`}
            title={
              over
                ? `Over-allocated (total ${totalCapacityPercent}%). Click to edit.`
                : 'Click to edit capacity'
            }
            data-no-drag="true"
          >
            {over && <AlertTriangle size={9} className="inline mr-0.5 -mt-0.5" />}
            {member.capacityPercent}%
          </button>
        )}
      </div>
    </div>
  );
}
