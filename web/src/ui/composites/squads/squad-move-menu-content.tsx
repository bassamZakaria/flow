import { MenuItem, MenuSeparator } from '@/ui/primitives';
import type { SquadTreeNode } from '@/core/types/domain';
import { collectDescendantUuids } from './build-squad-tree';

interface Props {
  squad: SquadTreeNode;
  allSquads: SquadTreeNode[];
  onPick: (parentUuid: string | null) => void;
}

/** Renders the candidate parent list. Used inside a Menu. */
export function SquadMoveMenuContent({ squad, allSquads, onPick }: Props) {
  const blocked = collectDescendantUuids(allSquads, squad.uuid);
  const candidates = allSquads.filter((s) => !blocked.has(s.uuid));

  return (
    <>
      <MenuItem
        icon="ArrowUpFromLine"
        onClick={() => onPick(null)}
        data-cy="squad-move-top-level"
      >
        Top level
      </MenuItem>
      {candidates.length > 0 && <MenuSeparator />}
      {candidates.map((s) => (
        <MenuItem
          key={s.uuid}
          onClick={() => onPick(s.uuid)}
          data-cy={`squad-move-target-${s.uuid}`}
        >
          <span className="inline-flex w-full items-center gap-2">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: s.color }}
              aria-hidden
            />
            <span className="truncate">{s.name}</span>
          </span>
        </MenuItem>
      ))}
    </>
  );
}
