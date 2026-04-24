import { forwardRef, useEffect, useImperativeHandle, useState } from 'react';

export interface SuggestionItem {
  id: string;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  onSelect: (editor: any, range: any) => void;
}

interface SuggestionListProps {
  items: SuggestionItem[];
  command: (item: SuggestionItem) => void;
}

export const SuggestionList = forwardRef<any, SuggestionListProps>((props, ref) => {
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => setSelectedIndex(0), [props.items]);

  const select = (idx: number) => {
    const item = props.items[idx];
    if (item) props.command(item);
  };

  useImperativeHandle(ref, () => ({
    onKeyDown: ({ event }: { event: KeyboardEvent }) => {
      if (event.key === 'ArrowDown') {
        setSelectedIndex((selectedIndex + 1) % Math.max(props.items.length, 1));
        return true;
      }
      if (event.key === 'ArrowUp') {
        setSelectedIndex((selectedIndex - 1 + props.items.length) % Math.max(props.items.length, 1));
        return true;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        select(selectedIndex);
        return true;
      }
      return false;
    },
  }));

  if (props.items.length === 0) {
    return (
      <div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-500 shadow-lg dark:border-slate-600 dark:bg-slate-800 dark:text-slate-400">
        No results
      </div>
    );
  }

  return (
    <div className="max-h-72 w-64 overflow-y-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-600 dark:bg-slate-800">
      {props.items.map((item, idx) => (
        <button
          key={item.id}
          type="button"
          onClick={() => select(idx)}
          onMouseEnter={() => setSelectedIndex(idx)}
          className={`flex w-full items-center gap-2 px-2 py-1.5 text-left text-sm transition-colors ${
            idx === selectedIndex
              ? 'bg-brand/10 text-brand dark:bg-brand/20'
              : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          {item.icon && (
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-slate-100 dark:bg-slate-700">
              {item.icon}
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{item.title}</span>
            {item.subtitle && (
              <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{item.subtitle}</span>
            )}
          </span>
        </button>
      ))}
    </div>
  );
});
SuggestionList.displayName = 'SuggestionList';
