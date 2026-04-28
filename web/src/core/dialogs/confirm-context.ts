import { createContext, useContext } from 'react';

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Use the danger button variant (red) for destructive confirms. */
  danger?: boolean;
}

export interface PromptOptions {
  title: string;
  message?: string;
  /** Visible label above the input. */
  label?: string;
  placeholder?: string;
  defaultValue?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Block submission until the value is non-empty (after trim). */
  required?: boolean;
}

export interface ConfirmDialogContextValue {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  prompt: (options: PromptOptions) => Promise<string | null>;
}

export const ConfirmDialogContext = createContext<ConfirmDialogContextValue>({
  confirm: () => Promise.resolve(false),
  prompt: () => Promise.resolve(null),
});

export function useConfirm() {
  return useContext(ConfirmDialogContext).confirm;
}

export function usePrompt() {
  return useContext(ConfirmDialogContext).prompt;
}
