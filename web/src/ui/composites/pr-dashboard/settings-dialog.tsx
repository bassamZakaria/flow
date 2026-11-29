import { useCallback, useMemo, useState } from 'react';
import { Button, Dialog, DialogFieldLabel, Input, Chip } from '@/ui/primitives';
import { Icon } from '@/ui/atoms';
import {
  isOrgEntry,
  isRepoEntry,
  isValidEntry,
  normalizeEntry,
  PrDashboardSettings,
} from '@/core/utils/pr-dashboard-settings';
import type { OrgRepoSummary } from '@/core/types/github';
import { OrgRepoPicker } from './org-repo-picker';

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: PrDashboardSettings;
  onSave: (next: PrDashboardSettings) => void;
  /** Fetches an org's repos with the given token — provided by the page. */
  loadRepos: (org: string, token: string) => Promise<OrgRepoSummary[]>;
}

type View = { kind: 'main' } | { kind: 'pick'; org: string };

export function SettingsDialog({ open, onOpenChange, initial, onSave, loadRepos }: SettingsDialogProps) {
  const [token, setToken] = useState(initial.token);
  const [entries, setEntries] = useState<string[]>(initial.entries);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>({ kind: 'main' });

  const existingRepoSet = useMemo(() => new Set(entries.filter(isRepoEntry)), [entries]);

  const handleAddClick = () => {
    const value = normalizeEntry(draft);
    if (!isValidEntry(value)) {
      setError('Type `org` to pick repos from a whole organization, or `owner/repo` for a single repository.');
      return;
    }
    if (entries.includes(value)) {
      setError('That entry is already in the list.');
      return;
    }
    if (isOrgEntry(value)) {
      setView({ kind: 'pick', org: value });
      setError(null);
      return;
    }
    setEntries((prev) => [...prev, value]);
    setDraft('');
    setError(null);
  };

  const handlePickerConfirm = (selected: string[]) => {
    if (selected.length > 0) {
      setEntries((prev) => {
        const merged = [...prev];
        for (const repo of selected) {
          if (!merged.includes(repo)) merged.push(repo);
        }
        return merged;
      });
    }
    setDraft('');
    setView({ kind: 'main' });
  };

  const handlePickerCancel = () => setView({ kind: 'main' });

  // Bind the dialog's draft token (it may be newer than the saved settings).
  const handleLoadRepos = useCallback(
    (org: string) => loadRepos(org, token.trim()),
    [loadRepos, token],
  );

  const removeEntry = (entry: string) => setEntries((prev) => prev.filter((e) => e !== entry));

  const handleSave = () => {
    onSave({ token: token.trim(), entries });
    onOpenChange(false);
  };

  const dialogTitle = view.kind === 'pick' ? `Choose repos in ${view.org}` : 'PR dashboard settings';

  const dialogFooter =
    view.kind === 'main' ? (
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button onClick={handleSave}>Save</Button>
      </div>
    ) : null;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={dialogTitle}
      size="lg"
      footer={dialogFooter}
    >
      {view.kind === 'pick' ? (
        <OrgRepoPicker
          org={view.org}
          loadRepos={handleLoadRepos}
          existingRepos={existingRepoSet}
          onCancel={handlePickerCancel}
          onConfirm={handlePickerConfirm}
        />
      ) : (
        <div className="space-y-5">
          <div>
            <DialogFieldLabel>GitHub personal access token</DialogFieldLabel>
            <Input
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="ghp_… or github_pat_…"
              autoComplete="off"
              spellCheck={false}
              helperText="Stored only in this browser's localStorage. Use a read-only token: fine-grained (Pull requests and Metadata: Read) or classic (repo, read:org). Public repos work without it."
            />
          </div>

          <div>
            <DialogFieldLabel>Organizations and repositories</DialogFieldLabel>
            <div className="flex gap-2">
              <Input
                value={draft}
                onChange={(e) => { setDraft(e.target.value); setError(null); }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddClick();
                  }
                }}
                placeholder="your-org  or  owner/repo"
                aria-label="Add organization or repository"
                error={error ?? undefined}
              />
              <Button variant="secondary" onClick={handleAddClick} type="button">
                <Icon name="Plus" size="sm" /> Add
              </Button>
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Type an org (e.g. <code>your-org</code>) to browse and pick which repos to include,
              or a specific repo as <code>owner/repo</code>.
            </p>
            {entries.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">No entries yet.</p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {entries.map((entry) => {
                  const isOrg = isOrgEntry(entry);
                  return (
                    <Chip
                      key={entry}
                      tone={isOrg ? 'info' : 'brand'}
                      iconLeft={isOrg ? 'Building2' : 'GitBranch'}
                      iconRight="X"
                      onClick={() => removeEntry(entry)}
                    >
                      {isOrg ? `${entry} (whole org)` : entry}
                    </Chip>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}
