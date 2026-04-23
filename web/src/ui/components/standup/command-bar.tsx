import { ChevronLeft, ChevronRight, Copy, Download, History, RefreshCw } from 'lucide-react';
import { Button } from '@/ui/primitives/button';
import { DateField } from '@/ui/components/shared/form-fields';
import { StandupViewMode } from '@/core/types/standup';
import { StandupViewSwitcher } from './view-switcher';

interface Props {
  date: string;
  onDateChange: (next: string) => void;
  onStepDay: (direction: -1 | 1) => void;
  view: StandupViewMode;
  onViewChange: (v: StandupViewMode) => void;
  onRegenerate: () => void;
  onCopy: () => void;
  onExport: () => void;
  onToggleHistory: () => void;
  historyOpen: boolean;
  regenerating: boolean;
  canExport: boolean;
}

export function StandupCommandBar({
  date,
  onDateChange,
  onStepDay,
  view,
  onViewChange,
  onRegenerate,
  onCopy,
  onExport,
  onToggleHistory,
  historyOpen,
  regenerating,
  canExport,
}: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm dark:border-slate-700 dark:bg-slate-800">
      <div className="flex shrink-0 items-center gap-1">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onStepDay(-1)}
          aria-label="Previous working day"
          className="h-7 px-1.5"
        >
          <ChevronLeft size={14} />
        </Button>
        <div className="w-[160px] shrink-0">
          <DateField
            value={date}
            onChange={(next) => onDateChange(next ?? '')}
            placeholder="Report date"
            ariaLabel="Report date"
          />
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onStepDay(1)}
          aria-label="Next working day"
          className="h-7 px-1.5"
        >
          <ChevronRight size={14} />
        </Button>
      </div>

      <div className="h-6 w-px shrink-0 bg-slate-200 dark:bg-slate-700" />

      <StandupViewSwitcher value={view} onChange={onViewChange} />

      <div className="ml-auto flex shrink-0 flex-wrap items-center gap-1.5">
        <Button
          variant="secondary"
          size="sm"
          onClick={onCopy}
          disabled={!canExport}
          aria-label="Copy for Slack"
        >
          <Copy size={13} /> Copy
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={onExport}
          disabled={!canExport}
          aria-label="Export as markdown file"
        >
          <Download size={13} /> Export
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onToggleHistory}
          aria-label={historyOpen ? 'Hide history' : 'Show history'}
          aria-pressed={historyOpen}
        >
          <History size={13} /> History
        </Button>
        <Button
          variant="primary"
          size="sm"
          onClick={onRegenerate}
          disabled={regenerating}
          aria-label="Regenerate standup"
        >
          <RefreshCw size={13} className={regenerating ? 'animate-spin' : ''} />
          {regenerating ? 'Regenerating…' : 'Regenerate'}
        </Button>
      </div>
    </div>
  );
}
