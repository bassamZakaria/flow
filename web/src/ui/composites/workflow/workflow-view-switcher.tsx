import clsx from 'clsx';

export type WorkflowEditorView = 'phases' | 'timeline' | 'list' | 'graph';

const VIEWS: Array<{ id: WorkflowEditorView; label: string }> = [
  { id: 'phases', label: 'Phases' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'list', label: 'List' },
  { id: 'graph', label: 'Graph' },
];

interface Props {
  value: WorkflowEditorView;
  onChange: (v: WorkflowEditorView) => void;
}

export function WorkflowViewSwitcher({ value, onChange }: Props) {
  return (
    <div
      role="tablist"
      aria-label="Workflow view"
      className="inline-flex shrink-0 rounded-md border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-800"
    >
      {VIEWS.map(v => (
        <button
          key={v.id}
          role="tab"
          aria-selected={value === v.id}
          onClick={() => onChange(v.id)}
          data-cy={`workflow-view-${v.id}`}
          className={clsx(
            'whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors',
            value === v.id
              ? 'bg-brand-100 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300'
              : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-700/50',
          )}
        >
          {v.label}
        </button>
      ))}
    </div>
  );
}
