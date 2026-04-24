import { useState } from 'react';
import { Dialog, DialogFieldLabel } from '@/ui/primitives/dialog';
import { Button } from '@/ui/primitives/button';
import { Textarea, Select } from '@/ui/primitives/input';
import { useCreateInvitations } from '@/core/hooks/use-invitations';
import { WorkspaceRole } from '@/core/types/domain';
import { InvitationMode, type InvitationResult } from '@/core/types/invitation';

interface Props {
  workspaceUuid: string;
  open: boolean;
  onClose: () => void;
}

function labelFor(status: InvitationResult['status']): string {
  switch (status) {
    case 'created':
      return 'Sent';
    case 'skipped-already-member':
      return 'Already a member';
    case 'skipped-duplicate':
      return 'Already pending';
    case 'error':
      return 'Error';
  }
}

function statusTone(status: InvitationResult['status']): string {
  if (status === 'created') return 'text-green-600 dark:text-green-400';
  if (status === 'error') return 'text-red-600 dark:text-red-400';
  return 'text-slate-500 dark:text-slate-400';
}

export function InviteMembersDialog({ workspaceUuid, open, onClose }: Props) {
  const [text, setText] = useState('');
  const [role, setRole] = useState<WorkspaceRole>(WorkspaceRole.Viewer);
  const [mode, setMode] = useState<InvitationMode>(InvitationMode.EmailLink);
  const [results, setResults] = useState<InvitationResult[] | null>(null);
  const mutation = useCreateInvitations(workspaceUuid);

  const handleSubmit = async () => {
    const emails = text
      .split(/[\s,;]+/)
      .map((e) => e.trim())
      .filter(Boolean);
    if (emails.length === 0) return;
    const res = await mutation.mutateAsync({ emails, role, mode });
    setResults(res.results);
  };

  const reset = () => {
    setText('');
    setResults(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const footer = !results ? (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={handleClose}
        className="whitespace-nowrap shrink-0"
        aria-label="Cancel invite"
      >
        Cancel
      </Button>
      <Button
        size="sm"
        onClick={handleSubmit}
        disabled={mutation.isPending || !text.trim()}
        className="whitespace-nowrap shrink-0"
        aria-label="Send invitations"
      >
        {mutation.isPending ? 'Sending...' : 'Send invitations'}
      </Button>
    </>
  ) : (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={handleClose}
        className="whitespace-nowrap shrink-0"
        aria-label="Close invite dialog"
      >
        Close
      </Button>
      <Button
        size="sm"
        onClick={reset}
        className="whitespace-nowrap shrink-0"
        aria-label="Invite more members"
      >
        Invite more
      </Button>
    </>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && handleClose()}
      title="Invite members"
      size="md"
      footer={footer}
    >
      {!results ? (
        <div className="space-y-4">
          <div>
            <DialogFieldLabel>Email addresses</DialogFieldLabel>
            <Textarea
              rows={4}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="alice@example.com, bob@example.com"
              aria-label="Email addresses to invite"
            />
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Comma, space, or newline separated.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex min-w-0 items-center gap-2">
              <label
                htmlFor="invite-role"
                className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400 shrink-0"
              >
                Role
              </label>
              <Select
                id="invite-role"
                value={role}
                onChange={(e) => setRole(e.target.value as WorkspaceRole)}
                className="w-32 shrink-0"
                aria-label="Invitation role"
              >
                <option value={WorkspaceRole.Viewer}>Viewer</option>
                <option value={WorkspaceRole.Member}>Member</option>
                <option value={WorkspaceRole.Admin}>Admin</option>
              </Select>
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={mode === InvitationMode.PreRegister}
                onChange={(e) =>
                  setMode(
                    e.target.checked ? InvitationMode.PreRegister : InvitationMode.EmailLink,
                  )
                }
                aria-label="Pre-register mode (no email sent)"
                className="h-4 w-4 shrink-0 rounded border-slate-300 dark:border-slate-600"
              />
              <span className="whitespace-nowrap">Pre-register (no email sent)</span>
            </label>
          </div>

          {mutation.isError && (
            <p className="text-sm text-red-600 dark:text-red-400">
              {(mutation.error as Error)?.message ?? 'Failed to send invitations.'}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Results</p>
          <ul className="max-h-64 overflow-auto rounded border border-slate-200 dark:border-slate-700">
            {results.map((r) => (
              <li
                key={r.email}
                className="flex items-center justify-between gap-3 border-b border-slate-100 px-3 py-2 text-sm last:border-0 dark:border-slate-800"
              >
                <span className="min-w-0 flex-1 truncate text-slate-700 dark:text-slate-200">
                  {r.email}
                </span>
                <span className={`shrink-0 text-xs ${statusTone(r.status)}`}>
                  {labelFor(r.status)}
                  {r.message ? ` — ${r.message}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Dialog>
  );
}
