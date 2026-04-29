import { useState } from 'react';
import { Button } from '@/ui/primitives';
import { Icon } from '@/ui/atoms';
import { DemoSessionHistoryList } from '@/ui/composites/demo/demo-session-history-list';
import { ConcludeDemoDialog } from '@/ui/composites/demo/conclude-demo-dialog';
import { useDemoSessions } from '@/core/hooks/use-demos';

export function DemosPage() {
  const [concludeOpen, setConcludeOpen] = useState(false);
  const [, setSelectedUuid] = useState<string | null>(null);
  const demos = useDemoSessions();

  return (
    <div className="space-y-4 p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Demos</h1>
        <Button
          type="button"
          variant="primary"
          onClick={() => setConcludeOpen(true)}
          className="whitespace-nowrap shrink-0"
        >
          <Icon name="Plus" size="sm" />
          New demo
        </Button>
      </header>

      <DemoSessionHistoryList
        isLoading={demos.isLoading}
        items={demos.data?.items ?? []}
        onSelect={(uuid) => setSelectedUuid(uuid)}
      />

      <ConcludeDemoDialog open={concludeOpen} onOpenChange={setConcludeOpen} />
    </div>
  );
}
