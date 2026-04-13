import clsx from 'clsx';

interface Props {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  label?: string;
}

const sizes = {
  sm: 'h-4 w-4 border-2',
  md: 'h-6 w-6 border-2',
  lg: 'h-10 w-10 border-3',
};

export function Spinner({ size = 'md', className, label }: Props) {
  return (
    <div className={clsx('flex items-center justify-center gap-2', className)} role="status" aria-label={label ?? 'Loading'}>
      <div
        className={clsx(
          'animate-spin rounded-full border-brand-500 border-t-transparent',
          sizes[size],
        )}
      />
      {label && <span className="text-sm text-slate-500 dark:text-slate-400">{label}</span>}
    </div>
  );
}

export function PageSpinner({ label }: { label?: string }) {
  return (
    <div className="flex h-64 items-center justify-center">
      <Spinner size="lg" label={label ?? 'Loading…'} />
    </div>
  );
}
