import { useState } from 'react';
import { Button, Dialog, DialogFieldLabel, Input, Chip } from '@/ui/primitives';
import { Icon } from '@/ui/atoms';
import {
  isOrgEntry,
  isValidEntry,
  normalizeEntry,
  PrDashboardSettings,
} from '@/core/utils/pr-dashboard-settings';

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: PrDashboardSettings;
  onSave: (next: PrDashboardSettings) => void;
}

export function SettingsDialog({ open, onOpenChange, initial, onSave }: SettingsDialogProps) {
  const [token, setToken] = useState(initial.token);
  const [entries, setEntries] = useState<string[]>(initial.entries);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const addEntry = () => {
    const value = normalizeEntry(draft);
    if (!isValidEntry(value)) {
      setError('Use `org` for a whole organization or `owner/repo` for a single repository.');
      return;
    }
    if (entries.includes(value)) {
      setError('That entry is already in the list.');
      return;
    }
    setEntries((prev) => [...prev, value]);
    setDraft('');
    setError(null);
  };

  const removeEntry = (entry: string) => setEntries((prev) => prev.filter((e) => e !== entry));

  const handleSave = () => {
    onSave({ token: token.trim(), entries });
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="PR dashboard settings"
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSave}>Save</Button>
        </div>
      }
    >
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
            helperText="Stored in your browser's localStorage. Required for private repos and orgs (scopes: repo:read, read:org). Public repos work without it."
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
                  addEntry();
                }
              }}
              placeholder="acme-org  or  acme-org/mobile"
              aria-label="Add organization or repository"
              error={error ?? undefined}
            />
            <Button variant="secondary" onClick={addEntry} type="button">
              <Icon name="Plus" size="sm" /> Add
            </Button>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Add a whole organization (e.g. <code>acme-org</code>) to track every non-archived repo it owns,
            or a specific repo as <code>owner/repo</code>. Cross-org is fine.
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
                    {isOrg ? `${entry} (org)` : entry}
                  </Chip>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
}
