import clsx from 'clsx';
import {
  InputHTMLAttributes,
  ReactNode,
  TextareaHTMLAttributes,
  forwardRef,
  useId,
} from 'react';

// Shared form-control chrome. Soft slate-50 resting bg so inputs read as
// affordances without relying on a visible 1px border; ring-inset focus
// picks up the brand palette and matches the button language.
// `text-base md:text-sm` prevents iOS Safari zoom-on-focus while keeping
// dense desktop sizing. Min height 44px on mobile = iOS HIG touch target.
const CONTROL_BASE =
  'w-full rounded-md border border-transparent bg-slate-50 px-3 text-base text-slate-900 shadow-[inset_0_0_0_1px_rgb(226_232_240)] placeholder:text-slate-400 transition-[box-shadow,background] focus:outline-none focus-visible:bg-white focus-visible:shadow-[inset_0_0_0_2px_theme(colors.brand.400)] disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-slate-800/60 dark:text-slate-100 dark:shadow-[inset_0_0_0_1px_rgb(51_65_85)] dark:placeholder:text-slate-500 dark:focus-visible:bg-slate-800 dark:focus-visible:shadow-[inset_0_0_0_2px_theme(colors.brand.400)]';

const CONTROL_HEIGHT = 'min-h-[44px] md:min-h-0 md:h-9';

const ERROR_RING =
  'shadow-[inset_0_0_0_1px_theme(colors.rose.400)] focus-visible:shadow-[inset_0_0_0_2px_theme(colors.rose.400)] dark:shadow-[inset_0_0_0_1px_theme(colors.rose.500)] dark:focus-visible:shadow-[inset_0_0_0_2px_theme(colors.rose.400)]';

interface FieldExtras {
  error?: string;
  helperText?: string;
  invalid?: boolean;
}

export const Input = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & FieldExtras
>(({ className, error, helperText, invalid, id, ...props }, ref) => {
  const hasError = invalid || !!error;
  return (
    <FieldChrome id={id} error={error} helperText={helperText}>
      {(messageId, fieldId) => (
        <input
          ref={ref}
          id={fieldId}
          aria-invalid={hasError || undefined}
          aria-describedby={messageId}
          className={clsx(CONTROL_BASE, CONTROL_HEIGHT, hasError && ERROR_RING, className)}
          {...props}
        />
      )}
    </FieldChrome>
  );
});
Input.displayName = 'Input';

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & FieldExtras
>(({ className, error, helperText, invalid, id, ...props }, ref) => {
  const hasError = invalid || !!error;
  return (
    <FieldChrome id={id} error={error} helperText={helperText}>
      {(messageId, fieldId) => (
        <textarea
          ref={ref}
          id={fieldId}
          aria-invalid={hasError || undefined}
          aria-describedby={messageId}
          className={clsx(CONTROL_BASE, 'min-h-[96px] py-2', hasError && ERROR_RING, className)}
          {...props}
        />
      )}
    </FieldChrome>
  );
});
Textarea.displayName = 'Textarea';

export const Select = forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement> & FieldExtras
>(({ className, children, error, helperText, invalid, id, ...props }, ref) => {
  const hasError = invalid || !!error;
  return (
    <FieldChrome id={id} error={error} helperText={helperText}>
      {(messageId, fieldId) => (
        <select
          ref={ref}
          id={fieldId}
          aria-invalid={hasError || undefined}
          aria-describedby={messageId}
          className={clsx(CONTROL_BASE, CONTROL_HEIGHT, 'pr-8', hasError && ERROR_RING, className)}
          {...props}
        >
          {children}
        </select>
      )}
    </FieldChrome>
  );
});
Select.displayName = 'Select';

interface FieldChromeProps {
  id?: string;
  error?: string;
  helperText?: string;
  children: (messageId: string | undefined, fieldId: string | undefined) => ReactNode;
}

function FieldChrome({ id, error, helperText, children }: FieldChromeProps) {
  const reactId = useId();
  const message = error ?? helperText;
  if (!message) return <>{children(undefined, id)}</>;
  const fieldId = id ?? `field-${reactId}`;
  const messageId = `${fieldId}-message`;
  return (
    <div className="flex flex-col gap-1">
      {children(messageId, fieldId)}
      <p
        id={messageId}
        role={error ? 'alert' : undefined}
        className={clsx(
          'text-xs',
          error ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400',
        )}
      >
        {message}
      </p>
    </div>
  );
}
