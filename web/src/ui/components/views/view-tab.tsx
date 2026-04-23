import { Link } from 'react-router-dom';
import { BarChart3, Calendar, Dot, List, Lock, Star, Trello } from 'lucide-react';
import clsx from 'clsx';
import type { SavedView, ViewType } from '@/core/types/view';

const ICONS: Record<ViewType, typeof List> = {
  board: Trello,
  list: List,
  gantt: BarChart3,
  calendar: Calendar,
};

interface Props {
  view: SavedView;
  isActive: boolean;
  isDirty: boolean;
  href: string;
  actionsMenu: React.ReactNode;
}

export function ViewTab({ view, isActive, isDirty, href, actionsMenu }: Props) {
  const Icon = ICONS[view.viewType];
  const classes = clsx(
    'group inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors shrink-0',
    isActive
      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
  );

  return (
    <div className={classes} role="tab" aria-selected={isActive}>
      <Link to={href} className="inline-flex items-center gap-1.5" tabIndex={isActive ? -1 : 0}>
        <Icon size={13} />
        <span className="max-w-[140px] truncate">{view.name}</span>
        {view.visibility === 'private' && <Lock size={10} className="text-slate-400" />}
        {view.isDefault && <Star size={10} className="text-amber-500" />}
        {isDirty && isActive && <Dot size={20} className="-mx-1 text-brand-600 dark:text-brand-400" />}
      </Link>
      {actionsMenu}
    </div>
  );
}
