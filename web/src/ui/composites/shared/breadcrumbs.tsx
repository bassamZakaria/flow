import { Link } from 'react-router-dom';
import { Icon } from '@/ui/atoms';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
}

export function Breadcrumbs({ items }: BreadcrumbsProps) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex items-center gap-1 text-sm text-slate-500 dark:text-slate-400">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li key={index} className="flex items-center gap-1">
              {index > 0 && <Icon name="ChevronRight" size="sm" className="text-slate-400 dark:text-slate-500" />}
              {isLast || !item.href ? (
                <span className="text-slate-700 dark:text-slate-300 font-medium">{item.label}</span>
              ) : (
                <Link
                  to={item.href}
                  className="hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                >
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
