import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '@/ui/atoms';
import { Button, Dialog, DialogFieldLabel, Input, Menu, MenuItem, MenuSeparator, Spinner } from '@/ui/primitives';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useDeleteProject, useRenameProject } from '@/core/hooks/use-projects';

function errorMessage(err: unknown): string | null {
  if (!err) return null;
  return err instanceof Error ? err.message : 'Something went wrong';
}

/**
 * Overflow menu for a project header: rename or delete the project.
 * Follows the board task-card precedent of a composite calling core hooks.
 * Delete is a soft delete (recoverable from Trash); confirmation requires
 * typing the project name exactly.
 */
export function ProjectActionsMenu({
  project,
  hasClickupMapping = false,
}: {
  project: { uuid: string; name: string };
  hasClickupMapping?: boolean;
}) {
  const { workspace } = useCurrentWorkspace();
  const navigate = useNavigate();
  const rename = useRenameProject(workspace?.uuid);
  const del = useDeleteProject(workspace?.uuid);

  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [nextName, setNextName] = useState(project.name);
  const [confirmName, setConfirmName] = useState('');

  const trimmed = nextName.trim();
  const canRename = Boolean(trimmed) && trimmed !== project.name && !rename.isPending;

  const openRename = () => {
    setNextName(project.name);
    setRenameOpen(true);
  };
  const openDelete = () => {
    setConfirmName('');
    setDeleteOpen(true);
  };

  return (
    <>
      <Menu
        trigger={
          <Button variant="ghost" size="sm" aria-label={`Actions for ${project.name}`} className="shrink-0">
            <Icon name="MoreHorizontal" size="sm" aria-hidden />
          </Button>
        }
        align="end"
      >
        <MenuItem icon="Pencil" onClick={openRename}>
          Rename project…
        </MenuItem>
        <MenuSeparator />
        <MenuItem danger icon="Trash2" onClick={openDelete}>
          Delete project…
        </MenuItem>
      </Menu>

      {/* Rename */}
      <Dialog
        open={renameOpen}
        onOpenChange={setRenameOpen}
        title="Rename project"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRenameOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!canRename}
              onClick={() =>
                rename.mutate(
                  { uuid: project.uuid, name: trimmed },
                  { onSuccess: () => setRenameOpen(false) },
                )
              }
            >
              {rename.isPending ? <Spinner /> : null}
              Save
            </Button>
          </div>
        }
      >
        <div className="space-y-2">
          <DialogFieldLabel htmlFor={`rename-${project.uuid}`}>Project name</DialogFieldLabel>
          <Input
            id={`rename-${project.uuid}`}
            value={nextName}
            autoFocus
            onChange={(e) => setNextName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && canRename) {
                rename.mutate({ uuid: project.uuid, name: trimmed }, { onSuccess: () => setRenameOpen(false) });
              }
            }}
          />
          {errorMessage(rename.error) && (
            <p className="text-sm text-red-600 dark:text-red-400">{errorMessage(rename.error)}</p>
          )}
        </div>
      </Dialog>

      {/* Delete */}
      <Dialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete project?"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={confirmName.trim() !== project.name || del.isPending}
              onClick={() =>
                del.mutate(project.uuid, {
                  onSuccess: () => {
                    setDeleteOpen(false);
                    navigate('/spaces');
                  },
                })
              }
            >
              {del.isPending ? <Spinner /> : null}
              Delete project
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            This moves <span className="font-medium">{project.name}</span> to Trash. Its tasks
            disappear from every view until you restore it. You can restore the project from Trash.
          </p>
          {hasClickupMapping && (
            <p className="text-sm text-amber-600 dark:text-amber-400">
              Its ClickUp list mapping will be removed, stopping sync into this project.
            </p>
          )}
          <div className="space-y-1">
            <DialogFieldLabel htmlFor={`delete-${project.uuid}`}>
              Type <span className="font-semibold">{project.name}</span> to confirm
            </DialogFieldLabel>
            <Input
              id={`delete-${project.uuid}`}
              value={confirmName}
              onChange={(e) => setConfirmName(e.target.value)}
              aria-label={`Type ${project.name} to confirm deletion`}
            />
          </div>
          {errorMessage(del.error) && (
            <p className="text-sm text-red-600 dark:text-red-400">{errorMessage(del.error)}</p>
          )}
        </div>
      </Dialog>
    </>
  );
}
