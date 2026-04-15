import { useMemo } from 'react';
import { BarChart3 } from 'lucide-react';
import { Card } from '@/ui/primitives/card';
import { Task, TaskPriority } from '@/core/types/domain';

interface PriorityBarProps {
  tasks: Task[];
}

const PRIORITY_CONFIG: { key: TaskPriority; label: string; bg: string; text: string }[] = [
  { key: TaskPriority.Urgent, label: 'Urgent', bg: 'bg-red-500', text: 'text-red-700 dark:text-red-400' },
  { key: TaskPriority.High, label: 'High', bg: 'bg-orange-500', text: 'text-orange-700 dark:text-orange-400' },
  { key: TaskPriority.Medium, label: 'Medium', bg: 'bg-yellow-500', text: 'text-yellow-700 dark:text-yellow-400' },
  { key: TaskPriority.Low, label: 'Low', bg: 'bg-blue-500', text: 'text-blue-700 dark:text-blue-400' },
  { key: TaskPriority.None, label: 'None', bg: 'bg-slate-400', text: 'text-slate-600 dark:text-slate-400' },
];

export function PriorityBar({ tasks }: PriorityBarProps) {
  const data = useMemo(() => {
    const total = tasks.length;
    return PRIORITY_CONFIG.map((cfg) => {
      const count = tasks.filter((t) => t.priority === cfg.key).length;
      return { ...cfg, count, pct: total > 0 ? (count / total) * 100 : 0 };
    });
  }, [tasks]);

  const maxCount = Math.max(...data.map((d) => d.count), 1);

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
        <BarChart3 size={16} className="text-brand-500" />
        Priority Breakdown
      </div>

      {tasks.length === 0 ? (
        <div className="flex h-48 items-center justify-center text-sm text-slate-400 dark:text-slate-500">
          No tasks yet
        </div>
      ) : (
        <div className="space-y-3">
          {data.map((item) => (
            <div key={item.key}>
              <div className="mb-1 flex items-center justify-between">
                <span className={`text-xs font-medium ${item.text}`}>{item.label}</span>
                <span className="text-xs font-semibold text-slate-900 dark:text-white">{item.count}</span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                <div
                  className={`h-full rounded-full ${item.bg} transition-all duration-500`}
                  style={{ width: `${(item.count / maxCount) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
