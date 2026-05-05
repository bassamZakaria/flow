import clsx from 'clsx';
import { InputHTMLAttributes, forwardRef, useId } from 'react';

interface NumberInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
  /** When true, the visible label is rendered as a hidden span for screen readers only. */
  hideLabel?: boolean;
  invalid?: boolean;
}

const BASE_INPUT =
  'h-9 w-20 rounded-md border border-transparent bg-slate-50 px-2 text-right text-sm tabular-nums text-slate-900 shadow-[inset_0_0_0_1px_rgb(226_232_240)] transition-[box-shadow,background] focus:outline-none focus-visible:bg-white focus-visible:shadow-[inset_0_0_0_2px_theme(colors.brand.400)] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-800/60 dark:text-slate-100 dark:shadow-[inset_0_0_0_1px_rgb(51_65_85)] dark:focus-visible:bg-slate-800 dark:focus-visible:shadow-[inset_0_0_0_2px_theme(colors.brand.400)]';

const ERROR_RING =
  'shadow-[inset_0_0_0_1px_theme(colors.rose.400)] focus-visible:shadow-[inset_0_0_0_2px_theme(colors.rose.400)] dark:shadow-[inset_0_0_0_1px_theme(colors.rose.500)]';

/**
 * Minute-entry primitive for the daily planner. A real `<input type="number">`
 * with associated `<label>` — the planner row uses this with `hideLabel` so
 * screen readers still hear "Planned minutes for {task}" while the visible
 * label stays out of the row.
 */
export const NumberInput = forwardRef<HTMLInputElement, NumberInputProps>(
  function NumberInput(
    {
      value,
      onChange,
      min = 0,
      max = 1440,
      step = 5,
      label,
      hideLabel = false,
      invalid = false,
      className,
      id,
      ...rest
    },
    ref,
  ) {
    const reactId = useId();
    const fieldId = id ?? `numinp-${reactId}`;
    return (
      <span className="inline-flex items-center gap-1.5">
        {label && (
          <label
            htmlFor={fieldId}
            className={
              hideLabel
                ? 'sr-only'
                : 'text-xs text-slate-500 dark:text-slate-400'
            }
          >
            {label}
          </label>
        )}
        <input
          {...rest}
          ref={ref}
          id={fieldId}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={step}
          value={Number.isFinite(value) ? value : 0}
          aria-invalid={invalid || undefined}
          onChange={(e) => {
            const next = Number(e.target.value);
            if (Number.isNaN(next)) return;
            onChange(Math.max(min, Math.min(max, next)));
          }}
          className={clsx(BASE_INPUT, invalid && ERROR_RING, className)}
        />
      </span>
    );
  },
);
