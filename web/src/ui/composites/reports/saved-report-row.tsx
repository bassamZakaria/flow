import { Button, Card } from '@/ui/primitives';
import { Inline, Stack, Icon } from '@/ui/atoms';
import type { SavedReport } from '@/core/types/reports';

interface SavedReportRowProps {
  saved: SavedReport;
  definitionName?: string;
  onOpen: (saved: SavedReport) => void;
  onDelete: (saved: SavedReport) => void;
}

export function SavedReportRow({ saved, definitionName, onOpen, onDelete }: SavedReportRowProps) {
  return (
    <Card className="p-4">
      <Inline justify="between" align="center" gap="md">
        <Stack gap="xs" className="min-w-0 flex-1">
          <h4 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
            {saved.name}
          </h4>
          <Inline gap="xs" className="text-xs text-slate-500 dark:text-slate-400">
            <Icon name="bar-chart-3" size="xs" />
            <span className="truncate">{definitionName ?? saved.key}</span>
            <span aria-hidden>·</span>
            <span className="whitespace-nowrap">
              Updated {new Date(saved.updatedAt).toLocaleDateString()}
            </span>
          </Inline>
        </Stack>
        <Inline gap="sm" className="shrink-0">
          <Button variant="secondary" onClick={() => onOpen(saved)}>
            Open
          </Button>
          <Button
            variant="ghost"
            onClick={() => onDelete(saved)}
            aria-label={`Delete saved report ${saved.name}`}
          >
            <Icon name="trash-2" size="sm" />
          </Button>
        </Inline>
      </Inline>
    </Card>
  );
}
