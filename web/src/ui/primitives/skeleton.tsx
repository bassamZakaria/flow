interface SkeletonProps {
  className?: string;
}

/** Pulse-animated placeholder block */
export function Skeleton({ className = '' }: SkeletonProps) {
  return <div className={`animate-pulse rounded bg-slate-200 dark:bg-slate-700 ${className}`} />;
}

/** Table skeleton: header row + N body rows with cell-shaped blocks */
export function SkeletonTable({ rows = 5 }: { rows?: number }) {
  return (
    <div className="w-full overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
      {/* Header */}
      <div className="flex gap-4 border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
        <Skeleton className="h-4 w-10" />
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-4 w-28" />
      </div>
      {/* Rows */}
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex gap-4 border-b border-slate-100 px-4 py-3 last:border-b-0 dark:border-slate-800"
        >
          <Skeleton className="h-4 w-10" />
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-28" />
        </div>
      ))}
    </div>
  );
}

/** Card-shaped skeleton with title bar and content lines */
export function SkeletonCard() {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
      <Skeleton className="mb-3 h-5 w-3/5" />
      <Skeleton className="mb-2 h-3 w-full" />
      <Skeleton className="mb-2 h-3 w-4/5" />
      <Skeleton className="h-3 w-2/3" />
    </div>
  );
}

/** Dashboard skeleton: 6 widget-shaped cards in a 3-col grid */
export function SkeletonDashboard() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  );
}

/** Kanban board skeleton: 4 columns each with 3 card-shaped blocks */
export function SkeletonBoard({ columns = 4, cardsPerColumn = 3 }: { columns?: number; cardsPerColumn?: number } = {}) {
  return (
    <div className="flex h-full gap-3 overflow-x-auto pb-4">
      {Array.from({ length: columns }).map((_, c) => (
        <div
          key={c}
          className="flex w-72 shrink-0 flex-col gap-2 rounded-md border border-slate-200 bg-slate-50/40 p-3 dark:border-slate-700 dark:bg-slate-800/30"
        >
          <div className="mb-1 flex items-center justify-between">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-4 w-6" />
          </div>
          {Array.from({ length: cardsPerColumn }).map((_, i) => (
            <div
              key={i}
              className="rounded-md border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800"
            >
              <Skeleton className="mb-2 h-4 w-3/4" />
              <Skeleton className="mb-1 h-3 w-1/2" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Month-grid calendar skeleton: 7-column grid, 6 rows of skeleton day cells */
export function SkeletonCalendar({ weeks = 6 }: { weeks?: number } = {}) {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
      <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="px-2 py-2">
            <Skeleton className="mx-auto h-3 w-8" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {Array.from({ length: weeks * 7 }).map((_, i) => (
          <div
            key={i}
            className="min-h-[100px] border-b border-r border-slate-100 bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900"
          >
            <Skeleton className="ml-auto h-3 w-5" />
            <Skeleton className="mt-2 h-2.5 w-4/5" />
            <Skeleton className="mt-1 h-2.5 w-3/5" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Search results skeleton: 5 list-row entries with icon + title + subtitle */
export function SkeletonSearchResults({ rows = 5 }: { rows?: number } = {}) {
  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
      {Array.from({ length: rows }).map((_, i) => (
        <li key={i} className="flex items-center gap-2 py-2">
          <Skeleton className="h-3 w-3 rounded-full" />
          <Skeleton className="h-4 w-12" />
          <Skeleton className="h-4 w-2/5" />
        </li>
      ))}
    </ul>
  );
}

/** Tree-table skeleton: alternating depths to suggest hierarchy. */
export function SkeletonTreeTable({ rows = 6 }: { rows?: number } = {}) {
  return (
    <div className="w-full overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className={`flex items-center gap-3 border-b border-slate-100 pr-3 py-2.5 last:border-b-0 dark:border-slate-800 ${
            i % 2 === 1 ? 'pl-9' : 'pl-3'
          }`}
        >
          <Skeleton className="h-3 w-3 rounded-full" />
          <Skeleton className="h-4 w-3 rounded" />
          <Skeleton className="h-4 w-44" />
          <div className="ml-auto flex items-center gap-1">
            <Skeleton className="h-5 w-5 rounded-full" />
            <Skeleton className="h-5 w-5 rounded-full" />
            <Skeleton className="h-5 w-5 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
