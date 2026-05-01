import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { Button } from '@/ui/primitives/button';
import { Menu, MenuItem, MenuSeparator } from '@/ui/primitives/menu';
import { Icon } from '@/ui/atoms/icon';
import type { Workflow, WorkflowVersion, WorkflowStatus } from '@/core/types/workflow';
import { WorkflowVersionStatus, WorkflowStatus as WorkflowStatusEnum } from '@/core/types/workflow';
import { SaveStatePill } from './save-state-pill';

interface Props {
  workflow: Workflow;
  version: WorkflowVersion;
  versions?: WorkflowVersion[];
  onSelectVersion?: (versionUuid: string) => void;
  isSaving: boolean;
  dirty: boolean;
  lastSavedAt: number | null;
  saveError: Error | null;
  onSaveNow: () => void;
  onPublish: () => void;
  onCreateDraft?: () => void;
  isCreatingDraft?: boolean;
  onToggleStatus?: (next: WorkflowStatus) => void;
  onDelete?: () => void;
}

function statusToneClass(status: WorkflowVersionStatus) {
  if (status === WorkflowVersionStatus.Published) {
    return 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:ring-emerald-800';
  }
  if (status === WorkflowVersionStatus.Draft) {
    return 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:ring-amber-800';
  }
  return 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700';
}

function statusLabel(status: WorkflowVersionStatus) {
  if (status === WorkflowVersionStatus.Published) return 'Published';
  if (status === WorkflowVersionStatus.Draft) return 'Draft';
  return 'Archived';
}

export function WorkflowEditorHeader({
  workflow,
  version,
  versions,
  onSelectVersion,
  isSaving,
  dirty,
  lastSavedAt,
  saveError,
  onSaveNow,
  onPublish,
  onCreateDraft,
  isCreatingDraft,
  onToggleStatus,
  onDelete,
}: Props) {
  const isPublished = version.status === WorkflowVersionStatus.Published;
  const isDraft = version.status === WorkflowVersionStatus.Draft;
  const isActive = workflow.status === WorkflowStatusEnum.Active;
  const showMenu = !!onToggleStatus || (!!onDelete && !workflow.isSystem);
  const sortedVersions = versions
    ? [...versions].sort((a, b) => b.versionNumber - a.versionNumber)
    : [];
  const hasVersionPicker = !!onSelectVersion && sortedVersions.length > 1;

  return (
    <header className="flex flex-wrap items-center gap-4 border-b border-slate-200 bg-slate-50 px-6 py-3 dark:border-slate-800 dark:bg-slate-950">
      {/* Zone 1 — identity */}
      <div className="flex min-w-0 items-center gap-3">
        <Link
          to="/workflows"
          aria-label="Back to workflows"
          className="-ml-1 inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <Icon name="ArrowLeft" size="sm" />
        </Link>
        <span
          className="h-7 w-7 shrink-0 rounded-md ring-1 ring-inset ring-slate-200 dark:ring-slate-700"
          style={{ background: workflow.color }}
          aria-hidden
        />
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold leading-tight text-slate-900 dark:text-white">
            {workflow.name}
          </h1>
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            {hasVersionPicker ? (
              <Menu
                align="start"
                trigger={
                  <button
                    type="button"
                    aria-label="Switch version"
                    data-cy="workflow-version-picker"
                    className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-[11px] text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                  >
                    <span>v{version.versionNumber}</span>
                    <span aria-hidden>·</span>
                    <span
                      className={clsx(
                        'inline-flex items-center rounded-full px-1.5 py-0 text-[10px] font-medium ring-1 ring-inset',
                        statusToneClass(version.status),
                      )}
                    >
                      {statusLabel(version.status)}
                    </span>
                    <Icon name="ChevronDown" size="xs" className="text-slate-400" />
                  </button>
                }
                className="max-h-80 min-w-[14rem] overflow-auto"
              >
                {sortedVersions.map((v) => {
                  const isCurrent = v.uuid === version.uuid;
                  return (
                    <MenuItem
                      key={v.uuid}
                      onClick={() => {
                        if (!isCurrent) onSelectVersion?.(v.uuid);
                      }}
                      className={clsx(isCurrent && 'bg-slate-100 dark:bg-slate-700')}
                    >
                      <span className="flex w-full items-center gap-2">
                        <span className="font-medium">v{v.versionNumber}</span>
                        <span
                          className={clsx(
                            'inline-flex items-center rounded-full px-1.5 py-0 text-[10px] font-medium ring-1 ring-inset',
                            statusToneClass(v.status),
                          )}
                        >
                          {statusLabel(v.status)}
                        </span>
                        {isCurrent && (
                          <Icon name="Check" size="xs" className="ml-auto text-slate-500 dark:text-slate-400" />
                        )}
                      </span>
                    </MenuItem>
                  );
                })}
              </Menu>
            ) : (
              <>
                <span>v{version.versionNumber}</span>
                <span aria-hidden>·</span>
                <span
                  className={clsx(
                    'inline-flex items-center rounded-full px-1.5 py-0 text-[10px] font-medium ring-1 ring-inset',
                    statusToneClass(version.status),
                  )}
                >
                  {statusLabel(version.status)}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Vertical divider */}
      <span aria-hidden className="hidden h-6 w-px shrink-0 bg-slate-200 sm:inline-block dark:bg-slate-800" />

      {/* Zone 2 — save state */}
      <div className="flex items-center">
        <SaveStatePill
          isSaving={isSaving}
          dirty={dirty}
          lastSavedAt={lastSavedAt}
          saveError={saveError}
          onSaveNow={onSaveNow}
          readOnly={isPublished}
        />
      </div>

      {/* Zone 3 — primary actions */}
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {isDraft && (
          <Button
            variant="secondary"
            onClick={onSaveNow}
            disabled={!dirty || isSaving}
            title="Save changes (⌘S)"
            className="whitespace-nowrap"
          >
            <Icon name="Save" size="xs" /> {isSaving ? 'Saving…' : 'Save'}
          </Button>
        )}
        {isDraft && (
          <Button
            onClick={onPublish}
            disabled={dirty || isSaving}
            title={dirty ? 'Save before publishing' : 'Publish this version'}
            className="whitespace-nowrap"
          >
            <Icon name="Send" size="xs" /> Publish
          </Button>
        )}
        {isPublished && (
          <Button
            variant="secondary"
            onClick={onCreateDraft}
            disabled={isCreatingDraft}
            className="whitespace-nowrap"
          >
            <Icon name="Pencil" size="xs" /> Edit
          </Button>
        )}
        {showMenu && (
          <Menu
            align="end"
            trigger={
              <button
                type="button"
                aria-label="Workflow actions"
                data-cy="workflow-editor-menu"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <Icon name="MoreHorizontal" size="sm" />
              </button>
            }
          >
            {onToggleStatus && (
              <MenuItem
                icon={isActive ? 'PauseCircle' : 'PlayCircle'}
                onClick={() => onToggleStatus(isActive ? WorkflowStatusEnum.Inactive : WorkflowStatusEnum.Active)}
              >
                {isActive ? 'Deactivate workflow' : 'Activate workflow'}
              </MenuItem>
            )}
            {onDelete && !workflow.isSystem && (
              <>
                <MenuSeparator />
                <MenuItem icon="Trash2" danger onClick={onDelete}>
                  Delete workflow
                </MenuItem>
              </>
            )}
          </Menu>
        )}
      </div>
    </header>
  );
}
