import { useEffect, useState } from 'react';
import { Avatar, Button, SideSheet, Switch } from '@/ui/primitives';
import { Icon } from '@/ui/atoms';
import { Squad, SquadMember, SquadRole } from '@/core/types/domain';

interface Props {
  open: boolean;
  squad: Squad | null;
  member: SquadMember | null;
  onClose: () => void;
  onSave: (updates: { role: SquadRole; capacityPercent: number }) => Promise<void>;
  onRemove: () => void;
  isPending?: boolean;
}

export function EditMemberSideSheet({
  open,
  squad,
  member,
  onClose,
  onSave,
  onRemove,
  isPending,
}: Props) {
  const [role, setRole] = useState<SquadRole>(SquadRole.Member);
  const [capacity, setCapacity] = useState<number>(100);

  useEffect(() => {
    if (member) {
      setRole(member.role);
      setCapacity(member.capacityPercent);
    }
  }, [member]);

  if (!member || !squad) return null;

  async function handleSave() {
    await onSave({ role, capacityPercent: capacity });
    onClose();
  }

  return (
    <SideSheet
      open={open}
      onOpenChange={(v) => !v && onClose()}
      title="Edit member"
    >
      <div className="space-y-5 p-4">
        <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
          <Avatar
            name={`${member.user.firstName} ${member.user.lastName}`}
            src={member.user.avatarUrl}
            size="md"
          />
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-slate-900 dark:text-white">
              {member.user.firstName} {member.user.lastName}
            </div>
            <div className="truncate text-xs text-slate-500 dark:text-slate-400">
              in {squad.name}
            </div>
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Icon name="Crown" size="sm" className="text-amber-500" />
                Lead
              </span>
            </span>
            <Switch
              checked={role === SquadRole.Lead}
              onChange={(c) => setRole(c ? SquadRole.Lead : SquadRole.Member)}
              aria-label="Lead role"
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Leads appear in standup as the squad's contact.
          </p>
        </div>

        <div>
          <label
            htmlFor="member-capacity"
            className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Capacity: <span className="tabular-nums">{capacity}%</span>
          </label>
          <input
            id="member-capacity"
            type="range"
            min={0}
            max={200}
            step={5}
            value={capacity}
            onChange={(e) => setCapacity(Number(e.target.value))}
            className="w-full accent-brand-500"
            data-cy="edit-member-capacity"
          />
          <div className="mt-1 flex justify-between text-2xs text-slate-400 dark:text-slate-500">
            <span>0%</span>
            <span>100%</span>
            <span>200%</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-700">
          <Button
            variant="ghost"
            onClick={onRemove}
            disabled={isPending}
            data-cy="edit-member-remove"
            className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/20"
          >
            <Icon name="UserMinus" size="sm" /> Remove from squad
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={onClose} disabled={isPending}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={isPending} data-cy="edit-member-save">
              {isPending ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      </div>
    </SideSheet>
  );
}
