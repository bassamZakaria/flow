import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/core/api/client';
import clsx from 'clsx';

interface HealthPayload {
  status: string;
  db: string;
  uptimeSec: number;
  version: string;
}

export function HealthBadge() {
  const { data, isError, isLoading } = useQuery({
    queryKey: ['health'],
    queryFn: () => apiClient.get<HealthPayload>('/health'),
    refetchInterval: 15_000,
  });

  const ok = !isError && !isLoading && data?.db === 'ok';
  return (
    <div
      className={clsx(
        'flex items-center gap-2 rounded-md border px-3 py-1 text-xs font-medium',
        ok
          ? 'border-green-200 bg-green-50 text-green-700 dark:border-green-700 dark:bg-green-900/30 dark:text-green-400'
          : 'border-red-200 bg-red-50 text-red-700 dark:border-red-700 dark:bg-red-900/30 dark:text-red-400',
      )}
    >
      <span
        className={clsx(
          'h-1.5 w-1.5 rounded-full',
          ok ? 'bg-green-500' : 'bg-red-500',
        )}
      />
      {ok ? `API v${data?.version}` : 'API unreachable'}
    </div>
  );
}
