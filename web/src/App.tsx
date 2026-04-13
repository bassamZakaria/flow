import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/ui/layouts/app-shell';
import { BoardPage } from '@/pages/board-page';
import { ListPage } from '@/pages/list-page';
import { ProjectsPage } from '@/pages/projects-page';
import { ImportPage } from '@/pages/import-page';
import { DashboardPage } from '@/pages/dashboard-page';
import { GanttPage } from '@/pages/gantt-page';
import { TimesheetsPage } from '@/pages/timesheets-page';
import { StandupPage } from '@/pages/standup-page';

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/board/:projectUuid" element={<BoardPage />} />
        <Route path="/list/:projectUuid" element={<ListPage />} />
        <Route path="/gantt/:projectUuid" element={<GanttPage />} />
        <Route path="/timesheets" element={<TimesheetsPage />} />
        <Route path="/standup" element={<StandupPage />} />
        <Route path="/import" element={<ImportPage />} />
      </Route>
    </Routes>
  );
}
