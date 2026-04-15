import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/ui/layouts/app-shell';
import { BoardPage } from '@/pages/board-page';
import { ListPage } from '@/pages/list-page';
import { ProjectsPage } from '@/pages/projects-page';
import { ImportPage } from '@/pages/import-page';
import { DashboardPage } from '@/pages/dashboard-page';
import { GanttPage } from '@/pages/gantt-page';
import { CalendarPage } from '@/pages/calendar-page';
import { TimesheetsPage } from '@/pages/timesheets-page';
import { WorkloadPage } from '@/pages/workload-page';
import { StandupPage } from '@/pages/standup-page';
import { Button } from '@/ui/primitives/button';
import { ErrorBoundary } from '@/ui/components/shared/error-boundary';

function NotFoundPage() {
  return (
    <div className="flex h-64 flex-col items-center justify-center gap-4">
      <div className="text-6xl font-bold text-slate-200 dark:text-slate-700">404</div>
      <p className="text-sm text-slate-500 dark:text-slate-400">Page not found</p>
      <Link to="/dashboard">
        <Button variant="secondary" size="sm">Back to Dashboard</Button>
      </Link>
    </div>
  );
}

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<ErrorBoundary><DashboardPage /></ErrorBoundary>} />
        <Route path="/projects" element={<ErrorBoundary><ProjectsPage /></ErrorBoundary>} />
        <Route path="/board/:projectUuid" element={<ErrorBoundary><BoardPage /></ErrorBoundary>} />
        <Route path="/list/:projectUuid" element={<ErrorBoundary><ListPage /></ErrorBoundary>} />
        <Route path="/gantt/:projectUuid" element={<ErrorBoundary><GanttPage /></ErrorBoundary>} />
        <Route path="/calendar/:projectUuid" element={<ErrorBoundary><CalendarPage /></ErrorBoundary>} />
        <Route path="/timesheets" element={<ErrorBoundary><TimesheetsPage /></ErrorBoundary>} />
        <Route path="/workload" element={<ErrorBoundary><WorkloadPage /></ErrorBoundary>} />
        <Route path="/standup" element={<ErrorBoundary><StandupPage /></ErrorBoundary>} />
        <Route path="/import" element={<ErrorBoundary><ImportPage /></ErrorBoundary>} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
