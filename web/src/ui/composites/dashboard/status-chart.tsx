import { useMemo } from 'react';
import { Icon } from '@/ui/atoms';
import { Card } from '@/ui/primitives';
import { graphColors } from '@/ui/tokens';
import { Task, TaskOverallStatus } from '@/core/types/domain';

interface StatusChartProps {
  tasks: Task[];
}

const STATUS_CONFIG: { key: TaskOverallStatus; label: string; color: string; svgColor: string }[] = [
  { key: TaskOverallStatus.Todo, label: 'To Do', color: 'bg-slate-400', svgColor: graphColors.statusSeries.neutral },
  { key: TaskOverallStatus.Active, label: 'Active', color: 'bg-blue-500', svgColor: graphColors.statusSeries.info },
  { key: TaskOverallStatus.Done, label: 'Done', color: 'bg-emerald-500', svgColor: graphColors.statusSeries.success },
  { key: TaskOverallStatus.Cancelled, label: 'Cancelled', color: 'bg-red-400', svgColor: graphColors.statusSeries.danger },
];

export function StatusChart({ tasks }: StatusChartProps) {
  const segments = useMemo(() => {
    const total = tasks.length;
    if (total === 0) return [];
    return STATUS_CONFIG.map((cfg) => {
      const count = tasks.filter((t) => t.overallStatus === cfg.key).length;
      return { ...cfg, count, pct: count / total };
    }).filter((s) => s.count > 0);
  }, [tasks]);

  const total = tasks.length;
  const radius = 70;
  const strokeWidth = 28;
  const circumference = 2 * Math.PI * radius;

  // Build offsets for each segment
  const segmentsWithOffset = useMemo(() => {
    let offset = 0;
    return segments.map((seg) => {
      const length = seg.pct * circumference;
      const item = { ...seg, length, offset };
      offset += length;
      return item;
    });
  }, [segments, circumference]);

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
        <Icon name="PieChart" size="md" className="text-brand-500" />
        Task Status Distribution
      </div>

      {total === 0 ? (
        <div className="flex h-48 items-center justify-center text-sm text-slate-400 dark:text-slate-500">
          No tasks yet
        </div>
      ) : (
        <div className="flex flex-col items-center gap-4">
          {/* Donut chart */}
          <div className="relative">
            <svg width="184" height="184" viewBox="0 0 184 184" className="rotate-[-90deg]">
              {segmentsWithOffset.map((seg) => (
                <circle
                  key={seg.key}
                  cx="92"
                  cy="92"
                  r={radius}
                  fill="none"
                  stroke={seg.svgColor}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${seg.length} ${circumference}`}
                  strokeDashoffset={-seg.offset}
                  strokeLinecap="butt"
                  className="transition-all duration-500"
                />
              ))}
            </svg>
            {/* Center label */}
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-bold text-slate-900 dark:text-white">{total}</span>
              <span className="text-xs text-slate-500 dark:text-slate-400">tasks</span>
            </div>
          </div>

          {/* Legend */}
          <div className="grid w-full grid-cols-2 gap-x-6 gap-y-2">
            {STATUS_CONFIG.map((cfg) => {
              const count = tasks.filter((t) => t.overallStatus === cfg.key).length;
              return (
                <div key={cfg.key} className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`inline-block h-2.5 w-2.5 rounded-full ${cfg.color}`} />
                    <span className="text-xs text-slate-600 dark:text-slate-400">{cfg.label}</span>
                  </div>
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">{count}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
}
