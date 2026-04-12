import { Check, Circle, Dot } from 'lucide-react';
import { PhaseStep } from '@/core/types/domain';
import { Avatar } from '../shared/avatar';
import { formatDuration, humanizeStatus } from '@/core/utils/formatters';

interface Props {
  steps: PhaseStep[];
}

export function PhaseStepList({ steps }: Props) {
  return (
    <ul className="divide-y divide-slate-100">
      {steps.map((step) => (
        <li key={step.uuid} className="flex items-center gap-3 py-2">
          <StepIcon state={step.state} />
          <div className="flex-1 text-sm">
            <span className={step.state === 'done' ? 'text-slate-400 line-through' : 'text-slate-900'}>
              {humanizeStatus(step.stepKey)}
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span>{formatDuration(step.estimatedMinutes)}</span>
            {step.assignee ? (
              <Avatar
                name={`${step.assignee.firstName} ${step.assignee.lastName}`}
                size="sm"
              />
            ) : (
              <span className="text-slate-300">unassigned</span>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function StepIcon({ state }: { state: PhaseStep['state'] }) {
  if (state === 'done')
    return (
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-green-100 text-green-600">
        <Check size={14} />
      </span>
    );
  if (state === 'active')
    return (
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-100 text-brand-600">
        <Dot size={20} />
      </span>
    );
  return (
    <span className="flex h-5 w-5 items-center justify-center rounded-full border border-slate-200 text-slate-300">
      <Circle size={10} />
    </span>
  );
}
