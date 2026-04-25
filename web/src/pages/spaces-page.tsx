import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Calendar,
  ChevronDown,
  ChevronRight,
  FileText,
  FolderClosed,
  FolderOpen,
  FolderPlus,
  Layers,
  List,
  Plus,
  Settings,
  Star,
  Trello,
} from 'lucide-react';
import { useWorkspaces, useCreateWorkspace, useWorkspaceMembers } from '@/core/hooks/use-workspaces';
import { useAuth } from '@/core/hooks/use-auth';
import { useWorkspacePermissions } from '@/core/hooks/use-permissions';
import { PermissionKey } from '@/core/types/permission';
import { ManageAccessDialog } from '@/ui/settings/manage-access-dialog';
import { useProjectsForWorkspace, useCreateProject } from '@/core/hooks/use-projects';
import { useHierarchy, useCreateSpace, useCreateFolder } from '@/core/hooks/use-spaces';
import { useFavorites } from '@/core/hooks/use-favorites';
import { useMutation, useQuery } from '@tanstack/react-query';
import { tasksApi } from '@/core/api/endpoints/tasks.api';
import { usersApi } from '@/core/api/endpoints/users.api';
import { HierarchySpace } from '@/core/api/endpoints/spaces.api';
import { Project, Folder } from '@/core/types/domain';
import { Card } from '@/ui/primitives/card';
import { Button } from '@/ui/primitives/button';
import { Dialog } from '@/ui/primitives/dialog';
import { Input, Select } from '@/ui/primitives/input';
import { EmptyState } from '@/ui/components/shared/empty-state';
import { PageSpinner } from '@/ui/components/shared/spinner';
import { PageHeader } from '@/ui/layouts/page-header';

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export function SpacesPage() {
  const { data: workspacesData, isLoading } = useWorkspaces();
  const workspaces = workspacesData?.items ?? [];
  const primaryWorkspace = workspaces[0];

  const { data: hierarchyData } = useHierarchy(primaryWorkspace?.uuid);
  const spaces = hierarchyData?.spaces ?? [];

  // Fallback to flat project list when hierarchy API is not available yet
  const { data: projectsData } = useProjectsForWorkspace(primaryWorkspace?.uuid);
  const flatProjects = projectsData?.items ?? [];

  const [showCreateWs, setShowCreateWs] = useState(false);
  const [showCreateSpace, setShowCreateSpace] = useState(false);
  const [showCreateFolder, setShowCreateFolder] = useState<string | null>(null); // spaceUuid
  const [showCreateProject, setShowCreateProject] = useState<{
    spaceUuid?: string;
    folderUuid?: string;
  } | null>(null);

  if (isLoading) {
    return <PageSpinner label="Loading spaces..." />;
  }

  const hasHierarchy = spaces.length > 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Spaces' }]}
        subtitle={
          primaryWorkspace
            ? `Workspace: ${primaryWorkspace.name}`
            : 'Create a workspace to get started'
        }
        tools={
          primaryWorkspace ? (
            <Button variant="secondary" data-cy="new-space-button" onClick={() => setShowCreateSpace(true)}>
              <Layers size={16} /> New space
            </Button>
          ) : undefined
        }
        primaryAction={
          primaryWorkspace ? (
            <Button data-cy="new-project-button" onClick={() => setShowCreateProject({})}>
              <Plus size={16} /> New project
            </Button>
          ) : undefined
        }
      />

      {/* No workspace */}
      {!primaryWorkspace && (
        <EmptyState
          icon={FolderOpen}
          title="No workspace yet"
          description="Create your first workspace — this is where projects and teams live."
          action={
            <Button onClick={() => setShowCreateWs(true)}>
              <Plus size={16} /> Create workspace
            </Button>
          }
        />
      )}

      {/* Hierarchy tree */}
      {primaryWorkspace && hasHierarchy && (
        <div className="space-y-2">
          {spaces.map((space) => (
            <SpaceNode
              key={space.uuid}
              space={space}
              workspaceUuid={primaryWorkspace.uuid}
              onCreateFolder={() => setShowCreateFolder(space.uuid)}
              onCreateProject={(folderUuid) =>
                setShowCreateProject({ spaceUuid: space.uuid, folderUuid })
              }
            />
          ))}
        </div>
      )}

      {/* Flat project list fallback when no hierarchy data */}
      {primaryWorkspace && !hasHierarchy && flatProjects.length === 0 && (
        <EmptyState
          icon={FolderOpen}
          title="No projects yet"
          description="Create your first space and project to start tracking tasks."
          action={
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setShowCreateSpace(true)}>
                <Layers size={16} /> Create space
              </Button>
              <Button onClick={() => setShowCreateProject({})}>
                <Plus size={16} /> Create project
              </Button>
            </div>
          }
        />
      )}

      {primaryWorkspace && !hasHierarchy && flatProjects.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
            All projects (no spaces configured)
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {flatProjects.map((p) => (
              <ProjectCard key={p.uuid} project={p} />
            ))}
          </div>
        </div>
      )}

      {/* Dialogs */}
      <CreateWorkspaceDialog open={showCreateWs} onOpenChange={setShowCreateWs} />

      {primaryWorkspace && (
        <CreateSpaceDialog
          workspaceUuid={primaryWorkspace.uuid}
          open={showCreateSpace}
          onOpenChange={setShowCreateSpace}
        />
      )}

      {showCreateFolder && (
        <CreateFolderDialog
          spaceUuid={showCreateFolder}
          open={!!showCreateFolder}
          onOpenChange={(v) => !v && setShowCreateFolder(null)}
        />
      )}

      {primaryWorkspace && showCreateProject !== null && (
        <CreateProjectDialog
          workspaceUuid={primaryWorkspace.uuid}
          spaceUuid={showCreateProject.spaceUuid}
          folderUuid={showCreateProject.folderUuid}
          spaces={spaces}
          open={true}
          onOpenChange={(v) => !v && setShowCreateProject(null)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Space tree node
// ---------------------------------------------------------------------------

function SpaceNode({
  space,
  workspaceUuid,
  onCreateFolder,
  onCreateProject,
}: {
  space: HierarchySpace;
  workspaceUuid: string | undefined;
  onCreateFolder: () => void;
  onCreateProject: (folderUuid?: string) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const [manageOpen, setManageOpen] = useState(false);

  const { user } = useAuth();
  const { data: members } = useWorkspaceMembers(workspaceUuid);
  const currentMember = members?.find((m) => m.user?.uuid === user?.uuid);
  const { can } = useWorkspacePermissions(workspaceUuid, currentMember?.role);
  const canEditSettings = can(PermissionKey.SettingsEdit);

  const totalProjects =
    space.projects.length +
    space.folders.reduce((sum, f) => sum + f.projects.length, 0);

  return (
    <Card className="overflow-hidden">
      {/* Space header */}
      <div className="flex w-full items-center gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50">
        <button
          onClick={() => setExpanded(!expanded)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
          aria-label={`${expanded ? 'Collapse' : 'Expand'} space ${space.name}`}
        >
          {expanded ? (
            <ChevronDown size={16} className="text-slate-400 shrink-0" />
          ) : (
            <ChevronRight size={16} className="text-slate-400 shrink-0" />
          )}
          <span
            className="h-3 w-3 rounded-full shrink-0"
            style={{ background: space.color }}
            aria-hidden
          />
          <span className="truncate font-semibold text-slate-900 dark:text-white">{space.name}</span>
        </button>
        <span className="shrink-0 text-xs text-slate-400 dark:text-slate-500">
          {totalProjects} {totalProjects === 1 ? 'project' : 'projects'}
        </span>
        <button
          type="button"
          onClick={() => setManageOpen(true)}
          className="shrink-0 rounded p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
          aria-label={`Manage access for space ${space.name}`}
          title="Manage access"
        >
          <Settings size={14} />
        </button>
      </div>
      <ManageAccessDialog
        open={manageOpen}
        onOpenChange={setManageOpen}
        resourceType="Space"
        resourceUuid={space.uuid}
        resourceName={space.name}
        canEdit={canEditSettings}
      />

      {expanded && (
        <div className="border-t border-slate-100 dark:border-slate-700/50">
          {/* Folders */}
          {space.folders.map((folder) => (
            <FolderNode
              key={folder.uuid}
              folder={folder}
              onCreateProject={() => onCreateProject(folder.uuid)}
            />
          ))}

          {/* Folderless projects */}
          {space.projects.map((project) => (
            <ProjectRow key={project.uuid} project={project} indent={1} />
          ))}

          {/* Empty state */}
          {space.folders.length === 0 && space.projects.length === 0 && (
            <div className="px-6 sm:px-10 py-4 text-sm text-slate-400 dark:text-slate-500">
              No folders or projects in this space yet.
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2 border-t border-slate-100 px-4 py-2 dark:border-slate-700/50">
            <button
              onClick={onCreateFolder}
              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-300"
            >
              <FolderPlus size={14} /> Add folder
            </button>
            <button
              onClick={() => onCreateProject()}
              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-300"
            >
              <Plus size={14} /> Add project
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Folder tree node
// ---------------------------------------------------------------------------

function FolderNode({
  folder,
  onCreateProject,
}: {
  folder: Folder & { projects: Project[] };
  onCreateProject: () => void;
}) {
  const [expanded, setExpanded] = useState(true);

  return (
    <div>
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center gap-2 py-2 pl-6 sm:pl-10 pr-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50"
      >
        {expanded ? (
          <ChevronDown size={14} className="text-slate-400 dark:text-slate-500" />
        ) : (
          <ChevronRight size={14} className="text-slate-400 dark:text-slate-500" />
        )}
        {expanded ? (
          <FolderOpen size={14} className="text-amber-500" />
        ) : (
          <FolderClosed size={14} className="text-amber-500" />
        )}
        <span className="truncate text-sm font-medium text-slate-700 dark:text-slate-300">
          {folder.name}
        </span>
        <span className="ml-auto text-xs text-slate-400 dark:text-slate-500">
          {folder.projects.length}
        </span>
      </button>

      {expanded && (
        <div>
          {folder.projects.map((project) => (
            <ProjectRow key={project.uuid} project={project} indent={2} />
          ))}
          {folder.projects.length === 0 && (
            <div className="py-2 pl-10 sm:pl-20 text-xs text-slate-400 dark:text-slate-500">
              No projects in this folder.
            </div>
          )}
          <button
            onClick={onCreateProject}
            className="flex items-center gap-1.5 py-1.5 pl-10 sm:pl-20 pr-4 text-xs font-medium text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-400"
          >
            <Plus size={12} /> Add project
          </button>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Project row inside tree
// ---------------------------------------------------------------------------

function ProjectRow({ project: p, indent }: { project: Project; indent: number }) {
  const { isFavorite, addFavorite, removeFavorite } = useFavorites();
  const projectPath = `/list/${p.uuid}`;
  const fav = isFavorite(projectPath);

  const paddingLeft = indent === 1 ? 'pl-6 sm:pl-10' : 'pl-10 sm:pl-20';

  return (
    <div
      className={`group flex items-center gap-2 py-1.5 pr-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 ${paddingLeft}`}
    >
      <FileText size={14} className="shrink-0 text-slate-400 dark:text-slate-500" />
      <span
        className="h-2.5 w-2.5 rounded-full shrink-0"
        style={{ background: p.color }}
        aria-hidden
      />
      <Link
        to={projectPath}
        className="flex-1 truncate text-sm text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
      >
        {p.name}
      </Link>
      <span className="font-mono text-xs text-slate-400 dark:text-slate-500">{p.key}</span>

      {/* Quick-nav buttons */}
      <div className="ml-2 flex items-center gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 sm:transition-opacity">
        <Link
          to={`/board/${p.uuid}`}
          className="rounded p-1.5 sm:p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-600 dark:hover:text-slate-200"
          title="Board"
        >
          <Trello size={13} />
        </Link>
        <Link
          to={`/list/${p.uuid}`}
          className="rounded p-1.5 sm:p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-600 dark:hover:text-slate-200"
          title="List"
        >
          <List size={13} />
        </Link>
        <Link
          to={`/gantt/${p.uuid}`}
          className="rounded p-1.5 sm:p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-600 dark:hover:text-slate-200"
          title="Gantt"
        >
          <BarChart3 size={13} />
        </Link>
        <Link
          to={`/calendar/${p.uuid}`}
          className="rounded p-1.5 sm:p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-600 dark:hover:text-slate-200"
          title="Calendar"
        >
          <Calendar size={13} />
        </Link>
        <button
          onClick={() =>
            fav ? removeFavorite(projectPath) : addFavorite(`${p.name} / List`, projectPath)
          }
          className="rounded p-1.5 sm:p-1 text-slate-400 hover:text-amber-500 dark:hover:text-amber-400"
          aria-label={fav ? 'Remove from favorites' : 'Add to favorites'}
        >
          <Star size={13} className={fav ? 'fill-amber-400 text-amber-400' : ''} />
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// ProjectCard (flat fallback)
// ---------------------------------------------------------------------------

function ProjectCard({
  project: p,
}: {
  project: { uuid: string; key: string; name: string; color: string };
}) {
  const { data: tasksData } = useQuery({
    queryKey: ['project-task-counts', p.uuid],
    queryFn: () => tasksApi.listForProject(p.uuid, { pageSize: 1 }),
    enabled: !!p.uuid,
  });
  const taskCount = tasksData?.meta?.total ?? 0;

  const { isFavorite, addFavorite, removeFavorite } = useFavorites();
  const projectPath = `/list/${p.uuid}`;
  const fav = isFavorite(projectPath);

  return (
    <Card className="p-4 transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-xs font-mono text-slate-500 dark:text-slate-400">{p.key}</div>
          <div className="mt-1 truncate text-base font-semibold text-slate-900 dark:text-white">
            {p.name}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() =>
              fav ? removeFavorite(projectPath) : addFavorite(`${p.name} / List`, projectPath)
            }
            className="rounded p-1 text-slate-400 hover:text-amber-500 dark:hover:text-amber-400"
            aria-label={fav ? 'Remove from favorites' : 'Add to favorites'}
          >
            <Star size={14} className={fav ? 'fill-amber-400 text-amber-400' : ''} />
          </button>
          <span
            className="h-3 w-3 rounded-full"
            style={{ background: p.color }}
            aria-hidden
          />
        </div>
      </div>
      <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">
        {taskCount} {taskCount === 1 ? 'task' : 'tasks'}
      </div>
      <div className="mt-3 flex gap-2">
        <Link to={`/board/${p.uuid}`}>
          <Button size="sm" variant="secondary">
            <Trello size={14} /> Board
          </Button>
        </Link>
        <Link to={`/list/${p.uuid}`}>
          <Button size="sm" variant="ghost">
            <List size={14} /> List
          </Button>
        </Link>
        <Link to={`/gantt/${p.uuid}`}>
          <Button size="sm" variant="ghost">
            <BarChart3 size={14} /> Gantt
          </Button>
        </Link>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// CreateWorkspaceDialog
// ---------------------------------------------------------------------------

function CreateWorkspaceDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [name, setName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const createWorkspace = useCreateWorkspace();
  const createUser = useMutation({ mutationFn: usersApi.create });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;
    const user = await createUser.mutateAsync({
      email: email.trim(),
      firstName: firstName.trim() || 'Workspace',
      lastName: lastName.trim() || 'Owner',
    });
    await createWorkspace.mutateAsync({ name: name.trim(), ownerUuid: user.uuid });
    setName('');
    setEmail('');
    setFirstName('');
    setLastName('');
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Create workspace"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="create-workspace-form" disabled={createWorkspace.isPending || createUser.isPending}>
            Create
          </Button>
        </>
      }
    >
      <form id="create-workspace-form" onSubmit={submit} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Workspace name
          </label>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="My team" autoFocus />
        </div>
        <div className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Owner</div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">First name</label>
            <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">Last name</label>
            <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">Email</label>
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
          />
        </div>
        {(createWorkspace.isError || createUser.isError) && (
          <div className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700">
            {(createWorkspace.error ?? createUser.error) instanceof Error
              ? ((createWorkspace.error ?? createUser.error) as Error).message
              : 'Error creating workspace'}
          </div>
        )}
      </form>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// CreateSpaceDialog
// ---------------------------------------------------------------------------

function CreateSpaceDialog({
  workspaceUuid,
  open,
  onOpenChange,
}: {
  workspaceUuid: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [name, setName] = useState('');
  const [color, setColor] = useState('#6366f1');
  const createSpace = useCreateSpace();

  const presetColors = [
    '#6366f1', '#8b5cf6', '#ec4899', '#ef4444', '#f97316',
    '#eab308', '#22c55e', '#14b8a6', '#3b82f6', '#64748b',
  ];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    await createSpace.mutateAsync({ workspaceUuid, name: name.trim(), color });
    setName('');
    setColor('#6366f1');
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Create space"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="create-space-form" disabled={createSpace.isPending}>
            {createSpace.isPending ? 'Creating...' : 'Create space'}
          </Button>
        </>
      }
    >
      <form id="create-space-form" onSubmit={submit} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Space name
          </label>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Engineering" autoFocus />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Color
          </label>
          <div className="flex gap-2">
            {presetColors.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`h-7 w-7 rounded-full border-2 transition-transform hover:scale-110 ${
                  color === c ? 'border-slate-900 dark:border-white scale-110' : 'border-transparent'
                }`}
                style={{ background: c }}
                aria-label={c}
              />
            ))}
          </div>
        </div>
        {createSpace.isError && (
          <div className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-400">
            {(createSpace.error as Error).message}
          </div>
        )}
      </form>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// CreateFolderDialog
// ---------------------------------------------------------------------------

function CreateFolderDialog({
  spaceUuid,
  open,
  onOpenChange,
}: {
  spaceUuid: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [name, setName] = useState('');
  const createFolder = useCreateFolder();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    await createFolder.mutateAsync({ spaceUuid, name: name.trim() });
    setName('');
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Create folder"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="create-folder-form" disabled={createFolder.isPending}>
            {createFolder.isPending ? 'Creating...' : 'Create folder'}
          </Button>
        </>
      }
    >
      <form id="create-folder-form" onSubmit={submit} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Folder name
          </label>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sprint 1" autoFocus />
        </div>
        {createFolder.isError && (
          <div className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-400">
            {(createFolder.error as Error).message}
          </div>
        )}
      </form>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// CreateProjectDialog (enhanced with space/folder selectors)
// ---------------------------------------------------------------------------

function CreateProjectDialog({
  workspaceUuid,
  spaceUuid: initialSpaceUuid,
  folderUuid: initialFolderUuid,
  spaces,
  open,
  onOpenChange,
}: {
  workspaceUuid: string;
  spaceUuid?: string;
  folderUuid?: string;
  spaces: HierarchySpace[];
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const initialSpace = initialSpaceUuid ?? (spaces.length === 1 ? spaces[0].uuid : '');
  const [selectedSpaceUuid, setSelectedSpaceUuid] = useState(initialSpace);
  const [selectedFolderUuid, setSelectedFolderUuid] = useState(initialFolderUuid ?? '');
  const createProject = useCreateProject();

  const selectedSpace = spaces.find((s) => s.uuid === selectedSpaceUuid);
  const foldersForSpace = selectedSpace?.folders ?? [];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !key.trim() || !selectedSpaceUuid) return;
    await createProject.mutateAsync({
      workspaceUuid,
      spaceUuid: selectedSpaceUuid,
      name: name.trim(),
      key: key.trim(),
      folderUuid: selectedFolderUuid || undefined,
    });
    setName('');
    setKey('');
    setSelectedSpaceUuid('');
    setSelectedFolderUuid('');
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Create project"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="create-project-form"
            disabled={!name.trim() || !key.trim() || !selectedSpaceUuid || createProject.isPending}
          >
            {createProject.isPending ? 'Creating...' : 'Create project'}
          </Button>
        </>
      }
    >
      <form id="create-project-form" onSubmit={submit} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Name
          </label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="My cool project"
            autoFocus
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Key
          </label>
          <Input
            value={key}
            onChange={(e) => setKey(e.target.value.toUpperCase())}
            placeholder="e.g. APP"
            maxLength={8}
          />
          <p className="mt-1 text-xs text-slate-500">
            Used as task number prefix (e.g. {key || 'APP'}-42)
          </p>
        </div>

        {spaces.length === 0 ? (
          <p className="text-sm text-red-600 dark:text-red-400">
            No spaces yet. Create a space before creating a project.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Space
              </label>
              <Select
                value={selectedSpaceUuid}
                onChange={(e) => {
                  setSelectedSpaceUuid(e.target.value);
                  setSelectedFolderUuid('');
                }}
              >
                <option value="">Select a space…</option>
                {spaces.map((s) => (
                  <option key={s.uuid} value={s.uuid}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Folder
              </label>
              <Select
                value={selectedFolderUuid}
                onChange={(e) => setSelectedFolderUuid(e.target.value)}
                disabled={!selectedSpaceUuid || foldersForSpace.length === 0}
              >
                <option value="">No folder (standalone)</option>
                {foldersForSpace.map((f) => (
                  <option key={f.uuid} value={f.uuid}>
                    {f.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        )}

        {createProject.isError && (
          <div className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-400">
            {(createProject.error as Error).message}
          </div>
        )}
      </form>
    </Dialog>
  );
}
