import { ChevronRight } from 'lucide-react';
import type { WorkflowVersionTree } from '@/core/types/workflow';

interface Props { tree: WorkflowVersionTree; onChange: (next: WorkflowVersionTree) => void; onSelectStep: (uuid: string) => void; }

export function WorkflowViewTimeline({ tree, onSelectStep }: Props) {
  return (
    <div className="overflow-auto p-6">
      <div className="flex flex-wrap items-center gap-2">
        {tree.phases.map((phase, phaseIdx) => {
          const phaseSteps = tree.steps.filter(s => s.phaseUuid === phase.uuid);
          return (
            <div key={phase.uuid} className="flex items-center gap-2">
              <span className="rounded-full px-2 py-1 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap"
                style={{ background: `${phase.color}1a`, color: phase.color }}>
                {phase.name}
              </span>
              {phaseSteps.map((step, idx) => (
                <div key={step.uuid} className="flex items-center gap-1">
                  <button
                    type="button" onClick={() => onSelectStep(step.uuid)}
                    className="whitespace-nowrap rounded border border-slate-200 bg-white px-2 py-1 text-xs hover:border-brand-300 dark:border-slate-700 dark:bg-slate-800"
                  >
                    {step.name}
                  </button>
                  {idx < phaseSteps.length - 1 && <ChevronRight size={12} className="text-slate-400" aria-hidden />}
                </div>
              ))}
              {phaseIdx < tree.phases.length - 1 && <ChevronRight size={14} className="text-slate-400" aria-hidden />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
