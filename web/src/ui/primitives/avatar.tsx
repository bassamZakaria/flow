import clsx from 'clsx';

interface AvatarProps {
  name?: string;
  src?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  /** When true, render a dashed border to mark "not yet active" (invited stub). */
  invited?: boolean;
  /** Two-letter override for initials (used when name is empty, e.g. invited stubs). */
  initials?: string;
}

const sizes = {
  sm: 'h-6 w-6 text-2xs',
  md: 'h-8 w-8 text-xs',
  lg: 'h-10 w-10 text-sm',
};

export function Avatar({ name, src, size = 'md', className, invited, initials }: AvatarProps) {
  const computed = initials
    ? initials
    : name
        ? name
            .split(' ')
            .map((s) => s[0])
            .filter(Boolean)
            .slice(0, 2)
            .join('')
            .toUpperCase()
        : '?';

  const invitedRing = invited
    ? 'border-2 border-dashed border-slate-300 dark:border-slate-600'
    : '';

  if (src) {
    return (
      <img
        src={src}
        alt={name ?? ''}
        className={clsx(sizes[size], 'rounded-full object-cover', invitedRing, className)}
      />
    );
  }

  return (
    <div
      className={clsx(
        sizes[size],
        'flex items-center justify-center rounded-full font-semibold',
        invited
          ? 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400'
          : 'bg-brand-100 text-brand-700',
        invitedRing,
        className,
      )}
    >
      {computed}
    </div>
  );
}
