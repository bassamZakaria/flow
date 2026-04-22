import { Link } from 'react-router-dom';
import { BarChart3, Calendar, List, Trello } from 'lucide-react';
import { Button } from '@/ui/primitives/button';
import { useFeatureFlags } from '@/core/hooks/use-feature-flags';

type View = 'board' | 'list' | 'gantt' | 'calendar';

interface Props {
  projectUuid: string;
  current: View;
}

const VIEWS: { view: View; label: string; icon: typeof List; flag?: 'ganttEnabled' }[] = [
  { view: 'board', label: 'Board', icon: Trello },
  { view: 'list', label: 'List', icon: List },
  { view: 'gantt', label: 'Gantt', icon: BarChart3, flag: 'ganttEnabled' },
  { view: 'calendar', label: 'Calendar', icon: Calendar },
];

/**
 * View toggle cluster — Board / List / Gantt / Calendar. The current view
 * gets the secondary (solid-ish) button treatment, siblings are ghost, and
 * Gantt hides behind its feature flag.
 */
export function ViewSwitcher({ projectUuid, current }: Props) {
  const flags = useFeatureFlags();

  return (
    <>
      {VIEWS.map(({ view, label, icon: Icon, flag }) => {
        if (flag && !flags[flag]) return null;
        const isCurrent = view === current;
        const href = `/${view}/${projectUuid}`;
        const button = (
          <Button
            variant={isCurrent ? 'secondary' : 'ghost'}
            size="sm"
            className="whitespace-nowrap shrink-0"
          >
            <Icon size={14} /> <span className="hidden sm:inline">{label}</span>
          </Button>
        );
        return isCurrent ? (
          <span key={view}>{button}</span>
        ) : (
          <Link key={view} to={href}>{button}</Link>
        );
      })}
    </>
  );
}
