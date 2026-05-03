import { Card } from '@/ui/primitives';
import { Stack, Inline, Icon } from '@/ui/atoms';
import type { ReportDefinition } from '@/core/types/reports';

const CATEGORY_LABELS: Record<string, string> = {
  flow: 'Flow',
  cycle: 'Cycle',
  people: 'People',
  delivery: 'Delivery',
};

const CATEGORY_ICONS: Record<string, string> = {
  flow: 'gauge',
  cycle: 'activity',
  people: 'users',
  delivery: 'send',
};

interface ReportCatalogCardProps {
  definition: ReportDefinition;
  onSelect: (definition: ReportDefinition) => void;
}

export function ReportCatalogCard({ definition, onSelect }: ReportCatalogCardProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(definition)}
      className="group block w-full text-left"
    >
      <Card className="h-full p-4 transition group-hover:border-brand-300 group-hover:shadow-md dark:group-hover:border-brand-500/50">
        <Stack gap="sm">
          <Inline gap="sm" align="center" justify="between">
            <Inline gap="xs" align="center" className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <Icon name={CATEGORY_ICONS[definition.category] ?? 'bar-chart-3'} size="xs" />
              <span>{CATEGORY_LABELS[definition.category] ?? definition.category}</span>
            </Inline>
            <Icon name="chevron-right" size="sm" className="text-slate-400 group-hover:text-brand-500" />
          </Inline>
          <h3 className="truncate text-base font-semibold text-slate-900 dark:text-white">
            {definition.name}
          </h3>
          <p className="line-clamp-2 text-sm text-slate-500 dark:text-slate-400">
            {definition.description}
          </p>
        </Stack>
      </Card>
    </button>
  );
}
