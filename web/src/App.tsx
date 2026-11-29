import { lazy } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { AppShell } from '@/ui/layouts/app-shell';
import { LoginPage } from '@/pages/login-page';
import { AcceptInvitationPage } from '@/pages/accept-invitation-page';
import { Button } from '@/ui/primitives';
import { ErrorBoundary } from '@/ui/composites/shared/error-boundary';
import { useAuth } from '@/core/hooks/use-auth';

const DashboardPage = lazy(() => import('@/pages/dashboard-page').then(m => ({ default: m.DashboardPage })));
const InboxPage = lazy(() => import('@/pages/inbox-page').then(m => ({ default: m.InboxPage })));
const SearchPage = lazy(() => import('@/pages/search-page').then(m => ({ default: m.SearchPage })));
const TrashPage = lazy(() => import('@/pages/trash-page').then(m => ({ default: m.TrashPage })));
const SpacesPage = lazy(() => import('@/pages/spaces-page').then(m => ({ default: m.SpacesPage })));
const BoardPage = lazy(() => import('@/pages/board-page').then(m => ({ default: m.BoardPage })));
const ListFeedPage = lazy(() => import('@/pages/list-feed-page').then(m => ({ default: m.ListFeedPage })));
const EverythingFeedPage = lazy(() => import('@/pages/everything-feed-page').then(m => ({ default: m.EverythingFeedPage })));
const GanttPage = lazy(() => import('@/pages/gantt-page').then(m => ({ default: m.GanttPage })));
const CalendarPage = lazy(() => import('@/pages/calendar-page').then(m => ({ default: m.CalendarPage })));
const MindMapPage = lazy(() => import('@/pages/mindmap-page').then(m => ({ default: m.MindMapPage })));
const TimesheetsPage = lazy(() => import('@/pages/timesheets-page').then(m => ({ default: m.TimesheetsPage })));
const DemosPage = lazy(() => import('@/pages/demos-page').then(m => ({ default: m.DemosPage })));
const WorkloadPage = lazy(() => import('@/pages/workload-page').then(m => ({ default: m.WorkloadPage })));
const StandupPage = lazy(() => import('@/pages/standup-page').then(m => ({ default: m.StandupPage })));
const FocusPage = lazy(() => import('@/pages/focus-page').then(m => ({ default: m.FocusPage })));
const ReportsPage = lazy(() => import('@/pages/reports-page').then(m => ({ default: m.ReportsPage })));
const PullRequestsPage = lazy(() => import('@/pages/pull-requests-page').then(m => ({ default: m.PullRequestsPage })));
const SquadsPage = lazy(() => import('@/pages/squads-page').then(m => ({ default: m.SquadsPage })));
const ProfilePage = lazy(() => import('@/pages/profile-page').then(m => ({ default: m.ProfilePage })));
const MembersPage = lazy(() => import('@/pages/members-page').then(m => ({ default: m.MembersPage })));
const WorkspaceSettingsPermissionsPage = lazy(() => import('@/pages/workspace-settings-permissions-page').then(m => ({ default: m.WorkspaceSettingsPermissionsPage })));
const WorkspaceSettingsAuditLogPage = lazy(() => import('@/pages/workspace-settings-audit-log-page').then(m => ({ default: m.WorkspaceSettingsAuditLogPage })));
const WorkspaceSettingsAgentsPage = lazy(() => import('@/pages/workspace-settings-agents-page').then(m => ({ default: m.WorkspaceSettingsAgentsPage })));
const WorkspaceSettingsClickupPage = lazy(() => import('@/pages/workspace-settings-clickup-page').then(m => ({ default: m.WorkspaceSettingsClickupPage })));
const HrRequestsPage = lazy(() => import('@/pages/hr-requests-page').then(m => ({ default: m.HrRequestsPage })));
const HrCalendarPage = lazy(() => import('@/pages/hr-calendar-page').then(m => ({ default: m.HrCalendarPage })));
const WorkflowsPage = lazy(() => import('@/pages/workflows-page').then(m => ({ default: m.WorkflowsPage })));
const WorkflowEditorPage = lazy(() => import('@/pages/workflow-editor-page').then(m => ({ default: m.WorkflowEditorPage })));

function LoginPageWithReturnTo() {
  // Preserves the current URL so after sign-in the user is routed back to it
  // (e.g. /invite/:token). LoginPage reads `?returnTo=` for post-login redirect;
  // when on a protected path, we set it from the current location.
  const location = useLocation();
  return <LoginPage defaultReturnTo={location.pathname + location.search} />;
}

// Compatibility shims: anyone who bookmarked /list/:uuid/feed during the
// dogfood window is redirected to the now-canonical /list/:uuid. Removed
// once the feed has been the default for a release cycle.
function RedirectToListRoot() {
  const { projectUuid } = useParams();
  return <Navigate to={`/list/${projectUuid}`} replace />;
}
function RedirectToListView() {
  const { projectUuid, viewUuid } = useParams();
  return <Navigate to={`/list/${projectUuid}/v/${viewUuid}`} replace />;
}
function RedirectToWorkspaceRoot() {
  const { workspaceUuid } = useParams();
  return <Navigate to={`/workspace/${workspaceUuid}`} replace />;
}
function RedirectToWorkspaceView() {
  const { workspaceUuid, viewUuid } = useParams();
  return <Navigate to={`/workspace/${workspaceUuid}/v/${viewUuid}`} replace />;
}

function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
      <div className="text-6xl font-bold text-slate-200 dark:text-slate-700">404</div>
      <p className="text-sm text-slate-500 dark:text-slate-400">Page not found</p>
      <Link to="/focus">
        <Button variant="secondary" size="sm">Back to Focus</Button>
      </Link>
    </div>
  );
}

export function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-sm text-slate-500">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/invite/:token" element={<AcceptInvitationPage />} />
        <Route path="*" element={<LoginPageWithReturnTo />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/invite/:token" element={<AcceptInvitationPage />} />
      <Route element={<AppShell />}>
        <Route index element={<Navigate to="/focus" replace />} />
        <Route path="/dashboard" element={<ErrorBoundary><DashboardPage /></ErrorBoundary>} />
        <Route path="/inbox" element={<ErrorBoundary><InboxPage /></ErrorBoundary>} />
        <Route path="/search" element={<ErrorBoundary><SearchPage /></ErrorBoundary>} />
        <Route path="/trash" element={<ErrorBoundary><TrashPage /></ErrorBoundary>} />
        <Route path="/workspace/:workspaceUuid" element={<ErrorBoundary><EverythingFeedPage /></ErrorBoundary>} />
        <Route path="/workspace/:workspaceUuid/v/:viewUuid" element={<ErrorBoundary><EverythingFeedPage /></ErrorBoundary>} />
        <Route path="/workspace/:workspaceUuid/feed" element={<RedirectToWorkspaceRoot />} />
        <Route path="/workspace/:workspaceUuid/feed/v/:viewUuid" element={<RedirectToWorkspaceView />} />
        <Route path="/everything" element={<ErrorBoundary><EverythingFeedPage /></ErrorBoundary>} />
        <Route path="/spaces" element={<ErrorBoundary><SpacesPage /></ErrorBoundary>} />
        <Route path="/board/:projectUuid" element={<ErrorBoundary><BoardPage /></ErrorBoundary>} />
        <Route path="/board/:projectUuid/v/:viewUuid" element={<ErrorBoundary><BoardPage /></ErrorBoundary>} />
        <Route path="/list/:projectUuid" element={<ErrorBoundary><ListFeedPage /></ErrorBoundary>} />
        <Route path="/list/:projectUuid/v/:viewUuid" element={<ErrorBoundary><ListFeedPage /></ErrorBoundary>} />
        <Route path="/list/:projectUuid/feed" element={<RedirectToListRoot />} />
        <Route path="/list/:projectUuid/feed/v/:viewUuid" element={<RedirectToListView />} />
        <Route path="/gantt/:projectUuid" element={<ErrorBoundary><GanttPage /></ErrorBoundary>} />
        <Route path="/gantt/:projectUuid/v/:viewUuid" element={<ErrorBoundary><GanttPage /></ErrorBoundary>} />
        <Route path="/calendar/:projectUuid" element={<ErrorBoundary><CalendarPage /></ErrorBoundary>} />
        <Route path="/mindmap/:projectUuid" element={<ErrorBoundary><MindMapPage /></ErrorBoundary>} />
        <Route path="/calendar/:projectUuid/v/:viewUuid" element={<ErrorBoundary><CalendarPage /></ErrorBoundary>} />
        <Route path="/timesheets" element={<ErrorBoundary><TimesheetsPage /></ErrorBoundary>} />
        <Route path="/demos" element={<ErrorBoundary><DemosPage /></ErrorBoundary>} />
        <Route path="/squads" element={<ErrorBoundary><SquadsPage /></ErrorBoundary>} />
        <Route path="/workload" element={<ErrorBoundary><WorkloadPage /></ErrorBoundary>} />
        <Route path="/standup" element={<ErrorBoundary><StandupPage /></ErrorBoundary>} />
        <Route path="/focus" element={<ErrorBoundary><FocusPage /></ErrorBoundary>} />
        {/* Deprecation redirect — preserves bookmarks during the rename window.
            Removed one release after Focus ships. */}
        <Route path="/today" element={<Navigate to="/focus" replace />} />
        <Route path="/pull-requests" element={<ErrorBoundary><PullRequestsPage /></ErrorBoundary>} />
        <Route path="/members" element={<ErrorBoundary><MembersPage /></ErrorBoundary>} />
        <Route path="/workspace/settings/permissions" element={<ErrorBoundary><WorkspaceSettingsPermissionsPage /></ErrorBoundary>} />
        <Route path="/workspace/settings/audit-log" element={<ErrorBoundary><WorkspaceSettingsAuditLogPage /></ErrorBoundary>} />
        <Route path="/workspace/settings/agents" element={<ErrorBoundary><WorkspaceSettingsAgentsPage /></ErrorBoundary>} />
        <Route path="/workspace/settings/clickup" element={<ErrorBoundary><WorkspaceSettingsClickupPage /></ErrorBoundary>} />
        <Route path="/reports" element={<ErrorBoundary><ReportsPage /></ErrorBoundary>} />
        <Route path="/profile" element={<ErrorBoundary><ProfilePage /></ErrorBoundary>} />
        <Route path="/hr/requests" element={<ErrorBoundary><HrRequestsPage /></ErrorBoundary>} />
        <Route path="/hr/calendar" element={<ErrorBoundary><HrCalendarPage /></ErrorBoundary>} />
        <Route path="/workflows" element={<ErrorBoundary><WorkflowsPage /></ErrorBoundary>} />
        <Route path="/workflows/:workflowUuid" element={<ErrorBoundary><WorkflowEditorPage /></ErrorBoundary>} />
        <Route path="/workflows/:workflowUuid/v/:versionUuid" element={<ErrorBoundary><WorkflowEditorPage /></ErrorBoundary>} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
