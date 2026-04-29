import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/core/api/client';
import clsx from 'clsx';

interface HealthPayload {
  status: string;
  db: string;
  uptimeSec: number;
  version: string;
}

const FAILURE_GRACE_MS = 30_000;

export function HealthBadge() {
  const { data, isError, isLoading, dataUpdatedAt } = useQuery({
    queryKey: ['health'],
    queryFn: () => apiClient.get<HealthPayload>('/health'),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    retry: false,
  });

  const firstFailureAt = useRef<number | null>(null);
  const [showFailure, setShowFailure] = useState(false);

  useEffect(() => {
    if (!isError) {
      firstFailureAt.current = null;
      setShowFailure(false);
      return;
    }
    if (firstFailureAt.current === null) firstFailureAt.current = Date.now();
    const elapsed = Date.now() - firstFailureAt.current;
    if (elapsed >= FAILURE_GRACE_MS) {
      setShowFailure(true);
      return;
    }
    const t = setTimeout(() => setShowFailure(true), FAILURE_GRACE_MS - elapsed);
    return () => clearTimeout(t);
  }, [isError, dataUpdatedAt]);

  const ok = !isError && !isLoading && data?.db === 'ok';
  const visualState: 'ok' | 'pending' | 'down' = ok ? 'ok' : showFailure ? 'down' : 'pending';

  return (
    <div
      className={clsx(
        'flex items-center gap-2 rounded-md border px-3 py-1 text-xs font-medium',
        visualState === 'ok' && 'border-green-200 bg-green-50 text-green-700 dark:border-green-700 dark:bg-green-900/30 dark:text-green-400',
        visualState === 'pending' && 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
        visualState === 'down' && 'border-red-200 bg-red-50 text-red-700 dark:border-red-700 dark:bg-red-900/30 dark:text-red-400',
      )}
      title={
        visualState === 'down'
          ? 'API has been unreachable for at least 30 seconds — check the backend.'
          : visualState === 'pending'
            ? 'Reconnecting…'
            : `Healthy. Uptime ${data ? `${Math.floor(data.uptimeSec / 3600)}h` : ''}.`
      }
    >
      <span
        className={clsx(
          'h-1.5 w-1.5 rounded-full',
          visualState === 'ok' && 'bg-green-500',
          visualState === 'pending' && 'bg-slate-400 animate-pulse',
          visualState === 'down' && 'bg-red-500',
        )}
      />
      {visualState === 'ok' && `API v${data?.version}`}
      {visualState === 'pending' && 'Reconnecting…'}
      {visualState === 'down' && 'API unreachable'}
    </div>
  );
}
