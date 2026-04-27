import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/ui/primitives/button';
import { Badge } from '@/ui/primitives/badge';
import type { Workflow, WorkflowVersion } from '@/core/types/workflow';

interface Props {
  workflow: Workflow;
  version: WorkflowVersion;
  isSaving: boolean;
  onPublish: () => void;
}

export function WorkflowEditorHeader({ workflow, version, isSaving, onPublish }: Props) {
  return (
    <header className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-6 py-3 dark:border-slate-700 dark:bg-slate-900">
      <Link to="/workflows" aria-label="Back to workflows" className="shrink-0">
        <Button variant="ghost" size="sm"><ArrowLeft size={14} /></Button>
      </Link>
      <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: workflow.color }} aria-hidden />
      <h1 className="truncate text-sm font-semibold text-slate-900 dark:text-white">{workflow.name}</h1>
      <Badge
        tone={
          version.status === 'PUBLISHED'
            ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300'
            : version.status === 'DRAFT'
            ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
            : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
        }
        className="shrink-0 whitespace-nowrap text-xs"
      >
        v{version.versionNumber} · {version.status === 'DRAFT' ? 'Draft' : version.status === 'PUBLISHED' ? 'Published' : 'Archived'}
      </Badge>
      <span className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
        {isSaving ? 'Saving…' : 'Saved'}
      </span>
      <div className="ml-auto shrink-0">
        {version.status === 'DRAFT' && <Button onClick={onPublish}>Publish</Button>}
      </div>
    </header>
  );
}
