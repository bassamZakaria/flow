import clsx from 'clsx';
import { HTMLAttributes } from 'react';

type Gap = 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl';
type Align = 'start' | 'center' | 'end' | 'stretch';
type Justify = 'start' | 'center' | 'end' | 'between';

const gapClass: Record<Gap, string> = {
  none: '',
  xs: 'gap-1',
  sm: 'gap-2',
  md: 'gap-3',
  lg: 'gap-4',
  xl: 'gap-6',
};

const alignClass: Record<Align, string> = {
  start: 'items-start',
  center: 'items-center',
  end: 'items-end',
  stretch: 'items-stretch',
};

const justifyClass: Record<Justify, string> = {
  start: 'justify-start',
  center: 'justify-center',
  end: 'justify-end',
  between: 'justify-between',
};

interface StackProps extends HTMLAttributes<HTMLDivElement> {
  gap?: Gap;
  align?: Align;
  justify?: Justify;
}

/** Vertical stack with token-driven gap. */
export function Stack({ gap = 'md', align, justify, className, ...rest }: StackProps) {
  return (
    <div
      className={clsx(
        'flex flex-col',
        gapClass[gap],
        align && alignClass[align],
        justify && justifyClass[justify],
        className,
      )}
      {...rest}
    />
  );
}

interface InlineProps extends StackProps {
  wrap?: boolean;
}

/** Horizontal row with token-driven gap. */
export function Inline({ gap = 'sm', align = 'center', justify, wrap, className, ...rest }: InlineProps) {
  return (
    <div
      className={clsx(
        'flex',
        wrap ? 'flex-wrap' : 'flex-nowrap',
        gapClass[gap],
        alignClass[align],
        justify && justifyClass[justify],
        className,
      )}
      {...rest}
    />
  );
}
