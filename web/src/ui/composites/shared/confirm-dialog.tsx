import { ReactNode, useCallback, useRef, useState } from 'react';
import { Dialog, DialogFieldLabel, Button, Input } from '@/ui/primitives';
import {
  ConfirmDialogContext,
  ConfirmDialogContextValue,
  ConfirmOptions,
  PromptOptions,
  useConfirm,
  usePrompt,
} from '@/core/dialogs/confirm-context';

export { useConfirm, usePrompt };

interface ConfirmState extends ConfirmOptions {
  resolve: (value: boolean) => void;
}

interface PromptState extends PromptOptions {
  resolve: (value: string | null) => void;
}

export function ConfirmDialogProvider({ children }: { children: ReactNode }) {
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [promptState, setPromptState] = useState<PromptState | null>(null);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setConfirmState({ ...options, resolve });
    });
  }, []);

  const prompt = useCallback((options: PromptOptions) => {
    return new Promise<string | null>((resolve) => {
      setPromptState({ ...options, resolve });
    });
  }, []);

  const value: ConfirmDialogContextValue = { confirm, prompt };

  const handleConfirmClose = (result: boolean) => {
    if (!confirmState) return;
    confirmState.resolve(result);
    setConfirmState(null);
  };

  const handlePromptClose = (result: string | null) => {
    if (!promptState) return;
    promptState.resolve(result);
    setPromptState(null);
  };

  return (
    <ConfirmDialogContext.Provider value={value}>
      {children}
      {confirmState && (
        <ConfirmDialogView state={confirmState} onClose={handleConfirmClose} />
      )}
      {promptState && (
        <PromptDialogView state={promptState} onClose={handlePromptClose} />
      )}
    </ConfirmDialogContext.Provider>
  );
}

function ConfirmDialogView({
  state,
  onClose,
}: {
  state: ConfirmState;
  onClose: (result: boolean) => void;
}) {
  const {
    title,
    message,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    danger = false,
  } = state;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose(false);
      }}
      title={title}
      size="md"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={() => onClose(false)}>
            {cancelLabel}
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            size="sm"
            onClick={() => onClose(true)}
            autoFocus
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {message && (
        <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line">
          {message}
        </p>
      )}
    </Dialog>
  );
}

function PromptDialogView({
  state,
  onClose,
}: {
  state: PromptState;
  onClose: (result: string | null) => void;
}) {
  const {
    title,
    message,
    label,
    placeholder,
    defaultValue = '',
    confirmLabel = 'OK',
    cancelLabel = 'Cancel',
    required = false,
  } = state;

  const [value, setValue] = useState(defaultValue);
  const inputRef = useRef<HTMLInputElement>(null);

  const submit = () => {
    if (required && value.trim() === '') {
      inputRef.current?.focus();
      return;
    }
    onClose(value);
  };

  const disabled = required && value.trim() === '';

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose(null);
      }}
      title={title}
      size="md"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={() => onClose(null)}>
            {cancelLabel}
          </Button>
          <Button variant="primary" size="sm" onClick={submit} disabled={disabled}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {message && (
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line">
          {message}
        </p>
      )}
      {label && <DialogFieldLabel>{label}</DialogFieldLabel>}
      <Input
        ref={inputRef}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            submit();
          }
        }}
        autoFocus
      />
    </Dialog>
  );
}
