import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderOpen, Plus, Trello, List } from 'lucide-react';
import { useWorkspaces, useCreateWorkspace } from '@/core/hooks/use-workspaces';
import { useProjectsForWorkspace, useCreateProject } from '@/core/hooks/use-projects';
import { useMutation } from '@tanstack/react-query';
import { usersApi } from '@/core/api/endpoints/users.api';
import { Card } from '@/ui/primitives/card';
import { Button } from '@/ui/primitives/button';
import { Dialog } from '@/ui/primitives/dialog';
import { Input } from '@/ui/primitives/input';
import { EmptyState } from '@/ui/components/shared/empty-state';

export function ProjectsPage() {
  const { data: workspacesData, isLoading } = useWorkspaces();
  const workspaces = workspacesData?.items ?? [];
  const primaryWorkspace = workspaces[0];
  const { data: projectsData } = useProjectsForWorkspace(primaryWorkspace?.uuid);
  const projects = projectsData?.items ?? [];

  const [showCreateWs, setShowCreateWs] = useState(false);
  const [showCreateProj, setShowCreateProj] = useState(false);

  if (isLoading) {
    return <div className="text-sm text-slate-500">Loading…</div>;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Projects</h1>
          <p className="mt-1 text-sm text-slate-500">
            {primaryWorkspace
              ? `Workspace: ${primaryWorkspace.name}`
              : 'Create a workspace to get started'}
          </p>
        </div>
        {primaryWorkspace && (
          <Button onClick={() => setShowCreateProj(true)}>
            <Plus size={16} /> New project
          </Button>
        )}
      </div>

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

      {primaryWorkspace && projects.length === 0 && (
        <EmptyState
          icon={FolderOpen}
          title="No projects yet"
          description="Create your first project to start tracking tasks."
          action={
            <Button onClick={() => setShowCreateProj(true)}>
              <Plus size={16} /> Create project
            </Button>
          }
        />
      )}

      {projects.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <Card key={p.uuid} className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-xs font-mono text-slate-500">{p.key}</div>
                  <div className="mt-1 text-base font-semibold text-slate-900">{p.name}</div>
                </div>
                <span
                  className="h-3 w-3 rounded-full"
                  style={{ background: p.color }}
                  aria-hidden
                />
              </div>
              <div className="mt-4 flex gap-2">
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
              </div>
            </Card>
          ))}
        </div>
      )}

      <CreateWorkspaceDialog open={showCreateWs} onOpenChange={setShowCreateWs} />
      {primaryWorkspace && (
        <CreateProjectDialog
          workspaceUuid={primaryWorkspace.uuid}
          open={showCreateProj}
          onOpenChange={setShowCreateProj}
        />
      )}
    </div>
  );
}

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
    <Dialog open={open} onOpenChange={onOpenChange} title="Create workspace">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium uppercase text-slate-600">Workspace name</label>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="My team" autoFocus />
        </div>
        <div className="text-xs font-medium uppercase text-slate-600">Owner</div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs text-slate-500">First name</label>
            <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">Last name</label>
            <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs text-slate-500">Email</label>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" />
        </div>
        {(createWorkspace.isError || createUser.isError) && (
          <div className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700">
            {(createWorkspace.error ?? createUser.error) instanceof Error
              ? ((createWorkspace.error ?? createUser.error) as Error).message
              : 'Error creating workspace'}
          </div>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={createWorkspace.isPending || createUser.isPending}>
            Create
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function CreateProjectDialog({
  workspaceUuid,
  open,
  onOpenChange,
}: {
  workspaceUuid: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const createProject = useCreateProject();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !key.trim()) return;
    await createProject.mutateAsync({ workspaceUuid, name: name.trim(), key: key.trim() });
    setName('');
    setKey('');
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Create project">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium uppercase text-slate-600">Name</label>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="My cool project" autoFocus />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium uppercase text-slate-600">Key</label>
          <Input
            value={key}
            onChange={(e) => setKey(e.target.value.toUpperCase())}
            placeholder="e.g. APP"
            maxLength={8}
          />
          <p className="mt-1 text-xs text-slate-500">Used as task number prefix (e.g. {key || 'APP'}-42)</p>
        </div>
        {createProject.isError && (
          <div className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700">
            {(createProject.error as Error).message}
          </div>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={createProject.isPending}>
            Create
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
