import { Link, useLocation } from 'react-router-dom';
import clsx from 'clsx';
import { Icon, type IconName } from '@/ui/atoms';

type Item = { to: string; label: string; icon: IconName };

const ITEMS: Item[] = [
  { to: '/dashboard', label: 'Dashboard', icon: 'LayoutDashboard' },
  { to: '/inbox', label: 'Inbox', icon: 'Inbox' },
  { to: '/spaces', label: 'Spaces', icon: 'FolderKanban' },
  { to: '/standup', label: 'Standup', icon: 'CalendarClock' },
  { to: '/profile', label: 'Profile', icon: 'User' },
];

interface Props {
  onSearch?: () => void;
}

export function MobileBottomNav({ onSearch }: Props) {
  const location = useLocation();
  return (
    <nav
      aria-label="Bottom navigation"
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80 md:hidden dark:border-slate-800 dark:bg-slate-900/95 dark:supports-[backdrop-filter]:bg-slate-900/80"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {ITEMS.slice(0, 2).map((item) => (
        <NavLink key={item.to} item={item} active={location.pathname.startsWith(item.to)} />
      ))}
      {onSearch && (
        <button
          type="button"
          onClick={onSearch}
          aria-label="Search (Cmd+K)"
          className="flex flex-1 flex-col items-center justify-center gap-0.5 px-1 py-2 text-[10px] font-medium min-h-[56px] text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
        >
          <Icon name="Search" size="lg" />
          <span className="truncate">Search</span>
        </button>
      )}
      {ITEMS.slice(2).map((item) => (
        <NavLink key={item.to} item={item} active={location.pathname.startsWith(item.to)} />
      ))}
    </nav>
  );
}

function NavLink({ item, active }: { item: Item; active: boolean }) {
  return (
    <Link
      to={item.to}
      aria-current={active ? 'page' : undefined}
      aria-label={item.label}
      className={clsx(
        'flex flex-1 flex-col items-center justify-center gap-0.5 px-1 py-2 text-[10px] font-medium min-h-[56px]',
        active
          ? 'text-brand-600 dark:text-brand-400'
          : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200',
      )}
    >
      <Icon name={item.icon} size="lg" />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}
