import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/ui/layouts/app-shell';
import { BoardPage } from '@/pages/board-page';
import { ListPage } from '@/pages/list-page';
import { ProjectsPage } from '@/pages/projects-page';
import { ImportPage } from '@/pages/import-page';

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Navigate to="/projects" replace />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/board/:projectUuid" element={<BoardPage />} />
        <Route path="/list/:projectUuid" element={<ListPage />} />
        <Route path="/import" element={<ImportPage />} />
      </Route>
    </Routes>
  );
}
