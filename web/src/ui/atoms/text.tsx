import clsx from 'clsx';
import { ElementType, HTMLAttributes } from 'react';

type TextVariant = 'label' | 'body' | 'title' | 'headline' | 'caption';
type TextTone = 'default' | 'muted' | 'subtle' | 'inverse';

const variantClass: Record<TextVariant, string> = {
  caption: 'text-[11px] leading-tight',
  label: 'text-xs',
  body: 'text-sm',
  title: 'text-lg font-semibold',
  headline: 'text-xl font-semibold tracking-tight',
};

const toneClass: Record<TextTone, string> = {
  default: 'text-slate-900 dark:text-slate-100',
  muted: 'text-slate-600 dark:text-slate-400',
  subtle: 'text-slate-500 dark:text-slate-500',
  inverse: 'text-white dark:text-slate-900',
};

export interface TextProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  variant?: TextVariant;
  tone?: TextTone;
  truncate?: boolean;
  clamp?: 1 | 2 | 3;
}

export function Text({
  as: Tag = 'span',
  variant = 'body',
  tone = 'default',
  truncate,
  clamp,
  className,
  children,
  ...rest
}: TextProps) {
  return (
    <Tag
      className={clsx(
        variantClass[variant],
        toneClass[tone],
        truncate && 'truncate',
        clamp === 1 && 'line-clamp-1',
        clamp === 2 && 'line-clamp-2',
        clamp === 3 && 'line-clamp-3',
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}
