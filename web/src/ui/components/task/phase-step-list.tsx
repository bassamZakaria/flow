import { useCallback, useState } from 'react';
import { Check, Circle, Dot, UserPlus } from 'lucide-react';
import { PhaseStep, User } from '@/core/types/domain';
import { Avatar } from '../shared/avatar';
import { formatDuration, humanizeStatus } from '@/core/utils/formatters';
import { useUpdateStep } from '@/core/hooks/use-phases';
import { useUsers } from '@/core/hooks/use-users';
import { useClickOutside } from '@/core/hooks/use-click-outside';

interface Props {
  steps: PhaseStep[];
}

export function PhaseStepList({ steps }: Props) {
  return (
    <ul className="divide-y divide-slate-100">
      {steps.map((step) => (
        <StepRow key={step.uuid} step={step} />
      ))}
    </ul>
  );
}

function StepRow({ step }: { step: PhaseStep }) {
  const updateStep = useUpdateStep();
  const { data: usersData } = useUsers();
  const users = usersData?.items ?? [];
  const [showAssignee, setShowAssignee] = useState(false);
  const [editingEst, setEditingEst] = useState(false);
  const [estValue, setEstValue] = useState(String(step.estimatedMinutes ?? ''));

  function handleAssign(user: User | null) {
    updateStep.mutate({
      stepUuid: step.uuid,
      patch: { assigneeUuid: user?.uuid ?? null },
    });
    setShowAssignee(false);
  }

  function handleEstSave() {
    const mins = parseInt(estValue, 10);
    if (!isNaN(mins) && mins >= 0) {
      updateStep.mutate({ stepUuid: step.uuid, patch: { estimatedMinutes: mins } });
    }
    setEditingEst(false);
  }

  return (
    <li className="flex items-center gap-3 py-2">
      <StepIcon state={step.state} />
      <div className="flex-1 text-sm">
        <span className={step.state === 'done' ? 'text-slate-400 line-through' : 'text-slate-900'}>
          {humanizeStatus(step.stepKey)}
        </span>
      </div>
      <div className="flex items-center gap-2 text-xs text-slate-500">
        {editingEst ? (
          <input
            type="number"
            min={0}
            className="w-16 rounded border border-slate-300 px-1.5 py-0.5 text-xs focus:outline-none focus:ring-1 focus:ring-brand"
            value={estValue}
            onChange={(e) => setEstValue(e.target.value)}
            onBlur={handleEstSave}
            onKeyDown={(e) => e.key === 'Enter' && handleEstSave()}
            autoFocus
          />
        ) : (
          <button
            className="rounded px-1.5 py-0.5 hover:bg-slate-100"
            onClick={() => { setEstValue(String(step.estimatedMinutes ?? '')); setEditingEst(true); }}
            title="Click to edit estimate (minutes)"
          >
            {formatDuration(step.estimatedMinutes)}
          </button>
        )}

        <AssigneeDropdown
          current={step.assignee}
          users={users}
          onAssign={handleAssign}
          show={showAssignee}
          onToggle={() => setShowAssignee(!showAssignee)}
          onClose={() => setShowAssignee(false)}
        />
      </div>
    </li>
  );
}

function AssigneeDropdown({
  current,
  users,
  onAssign,
  show,
  onToggle,
  onClose,
}: {
  current?: User | null;
  users: User[];
  onAssign: (u: User | null) => void;
  show: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  const dropdownRef = useClickOutside<HTMLDivElement>(
    useCallback(() => onClose(), [onClose]),
    show,
  );

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={onToggle}
        className="rounded p-0.5 hover:bg-slate-100 dark:hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-brand"
        aria-haspopup="listbox"
        aria-expanded={show}
        aria-label={current ? `Assigned to ${current.firstName} ${current.lastName}. Click to change.` : 'Unassigned. Click to assign.'}
      >
        {current ? (
          <Avatar name={`${current.firstName} ${current.lastName}`} size="sm" />
        ) : (
          <span className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-slate-300 text-slate-400 hover:border-brand hover:text-brand dark:border-slate-600">
            <UserPlus size={12} />
          </span>
        )}
      </button>
      {show && (
        <div
          role="listbox"
          aria-label="Select assignee"
          className="absolute right-0 top-8 z-20 w-44 rounded-md border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-600 dark:bg-slate-700"
        >
          <button
            role="option"
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-600"
            onClick={() => onAssign(null)}
          >
            Unassign
          </button>
          {users.map((u) => (
            <button
              key={u.uuid}
              role="option"
              aria-selected={current?.uuid === u.uuid}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-600"
              onClick={() => onAssign(u)}
            >
              <Avatar name={`${u.firstName} ${u.lastName}`} size="sm" />
              {u.firstName} {u.lastName}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function StepIcon({ state }: { state: PhaseStep['state'] }) {
  const label = state === 'done' ? 'Completed' : state === 'active' ? 'In progress' : 'Upcoming';
  if (state === 'done')
    return (
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400" aria-label={label} role="img">
        <Check size={14} />
      </span>
    );
  if (state === 'active')
    return (
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-100 text-brand-600 dark:bg-brand-900/30 dark:text-brand-400" aria-label={label} role="img">
        <Dot size={20} />
      </span>
    );
  return (
    <span className="flex h-5 w-5 items-center justify-center rounded-full border border-slate-200 text-slate-300 dark:border-slate-600" aria-label={label} role="img">
      <Circle size={10} />
    </span>
  );
}
