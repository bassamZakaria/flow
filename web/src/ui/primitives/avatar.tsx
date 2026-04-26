import clsx from 'clsx';

interface AvatarProps {
  name?: string;
  src?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const sizes = {
  sm: 'h-6 w-6 text-[10px]',
  md: 'h-8 w-8 text-xs',
  lg: 'h-10 w-10 text-sm',
};

export function Avatar({ name, src, size = 'md', className }: AvatarProps) {
  const initials = name
    ? name
        .split(' ')
        .map((s) => s[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : '?';

  if (src) {
    return (
      <img
        src={src}
        alt={name ?? ''}
        className={clsx(sizes[size], 'rounded-full object-cover', className)}
      />
    );
  }

  return (
    <div
      className={clsx(
        sizes[size],
        'flex items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-700',
        className,
      )}
    >
      {initials}
    </div>
  );
}
