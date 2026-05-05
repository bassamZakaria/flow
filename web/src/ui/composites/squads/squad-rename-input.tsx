import { useEffect, useRef, useState } from 'react';
import { Input } from '@/ui/primitives';

interface Props {
  initialValue: string;
  onCommit: (next: string) => void;
  onCancel: () => void;
  isPending?: boolean;
}

export function SquadRenameInput({ initialValue, onCommit, onCancel, isPending }: Props) {
  const [value, setValue] = useState(initialValue);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.select();
    });
    return () => cancelAnimationFrame(id);
  }, []);

  function commit() {
    if (isPending) return;
    const next = value.trim();
    if (!next || next === initialValue) {
      onCancel();
      return;
    }
    onCommit(next);
  }

  return (
    <Input
      ref={ref}
      value={value}
      disabled={isPending}
      onChange={(e) => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
        } else if (e.key === 'Escape' && !isPending) {
          e.preventDefault();
          onCancel();
        }
      }}
      aria-label="Rename squad"
      data-cy="squad-rename-input"
      className="h-7 text-sm"
    />
  );
}
