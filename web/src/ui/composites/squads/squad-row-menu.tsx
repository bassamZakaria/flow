import { Menu, MenuItem, MenuSeparator } from '@/ui/primitives';
import { Icon } from '@/ui/atoms';
import type { SquadTreeNode } from '@/core/types/domain';
import { SquadMoveMenuContent } from './squad-move-menu-content';

interface Props {
  squad: SquadTreeNode;
  allSquads: SquadTreeNode[];
  onAddMember: () => void;
  onMove: (parentUuid: string | null) => void;
  onDelete: () => void;
}

export function SquadRowMenu({ squad, allSquads, onAddMember, onMove, onDelete }: Props) {
  return (
    <Menu
      align="end"
      trigger={
        <button
          type="button"
          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-slate-200"
          aria-label="Squad actions"
          data-cy="squad-row-menu"
          onClick={(e) => e.stopPropagation()}
        >
          <Icon name="MoreHorizontal" size="sm" />
        </button>
      }
    >
      <MenuItem icon="UserPlus" onClick={onAddMember} data-cy="squad-menu-add-member">
        Add member
      </MenuItem>
      <MenuSeparator />
      <SquadMoveMenuContent squad={squad} allSquads={allSquads} onPick={onMove} />
      <MenuSeparator />
      <MenuItem icon="Trash2" danger onClick={onDelete} data-cy="squad-menu-delete">
        Delete squad
      </MenuItem>
    </Menu>
  );
}
