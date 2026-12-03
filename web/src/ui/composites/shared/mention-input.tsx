import { useRef, useState, useCallback, useEffect, KeyboardEvent, ChangeEvent } from 'react';
import clsx from 'clsx';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useWorkspaceMembers } from '@/core/hooks/use-workspaces';
import { User } from '@/core/types/domain';

export interface MentionInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  onSubmit?: () => void; // Cmd+Enter
}

/**
 * Extracts the @mention query from text at a given cursor position.
 * Returns the text after @ if the user is mid-mention, or null.
 */
function getMentionQuery(text: string, cursorPos: number): string | null {
  // Walk backwards from cursor to find @
  const before = text.slice(0, cursorPos);
  const atIdx = before.lastIndexOf('@');
  if (atIdx === -1) return null;

  // The @ must be at start of text or preceded by whitespace/newline
  if (atIdx > 0 && !/\s/.test(before[atIdx - 1])) return null;

  const query = before.slice(atIdx + 1);
  // If query contains a space followed by another space, the mention is "complete"
  // Allow at most one space (for "FirstName LastN..." partial)
  const spaceCount = (query.match(/ /g) || []).length;
  if (spaceCount > 1) return null;
  // If query contains newline, not a mention
  if (/\n/.test(query)) return null;

  return query;
}

export function MentionInput({ value, onChange, placeholder, className, onSubmit }: MentionInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [dropdownPosition, setDropdownPosition] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const { workspace } = useCurrentWorkspace();
  const { data: wsMembers } = useWorkspaceMembers(workspace?.uuid);
  const allUsers: User[] = (wsMembers ?? []).map((m) => m.user);

  const filteredUsers = mentionQuery !== null
    ? allUsers.filter((u) => {
        const fullName = `${u.firstName} ${u.lastName}`.toLowerCase();
        const q = mentionQuery.toLowerCase();
        return fullName.includes(q) || u.firstName.toLowerCase().includes(q) || u.lastName.toLowerCase().includes(q);
      }).slice(0, 8)
    : [];

  const showDropdown = mentionQuery !== null && filteredUsers.length > 0;

  // Reset selection when filtered list changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [mentionQuery]);

  const computeDropdownPosition = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    // Use a hidden div to measure cursor position
    const mirror = document.createElement('div');
    const style = window.getComputedStyle(textarea);
    const props = [
      'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing',
      'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
      'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
      'wordWrap', 'whiteSpace', 'overflowWrap',
    ] as const;
    mirror.style.position = 'absolute';
    mirror.style.visibility = 'hidden';
    mirror.style.width = style.width;
    props.forEach((p) => {
      mirror.style[p as any] = style[p as any];
    });

    const text = textarea.value.substring(0, textarea.selectionEnd);
    mirror.textContent = text;

    const span = document.createElement('span');
    span.textContent = '|';
    mirror.appendChild(span);
    document.body.appendChild(mirror);

    const spanRect = span.getBoundingClientRect();
    const mirrorRect = mirror.getBoundingClientRect();

    const top = spanRect.top - mirrorRect.top + parseInt(style.borderTopWidth, 10);
    const left = spanRect.left - mirrorRect.left + parseInt(style.borderLeftWidth, 10);

    document.body.removeChild(mirror);

    setDropdownPosition({
      top: top + 20, // below the line
      left: Math.min(left, textarea.clientWidth - 200), // keep dropdown visible
    });
  }, []);

  const handleChange = useCallback(
    (e: ChangeEvent<HTMLTextAreaElement>) => {
      const newValue = e.target.value;
      onChange(newValue);

      const cursorPos = e.target.selectionEnd;
      const query = getMentionQuery(newValue, cursorPos);
      setMentionQuery(query);

      if (query !== null) {
        // Defer position calculation to after render
        requestAnimationFrame(computeDropdownPosition);
      }
    },
    [onChange, computeDropdownPosition],
  );

  const insertMention = useCallback(
    (user: User) => {
      const textarea = textareaRef.current;
      if (!textarea) return;

      const cursorPos = textarea.selectionEnd;
      const before = value.slice(0, cursorPos);
      const atIdx = before.lastIndexOf('@');
      if (atIdx === -1) return;

      // Canonical token form so the backend parseMentions util detects this
      // as a real user mention and fans out a notification.
      const displayName = `${user.firstName} ${user.lastName}`.trim();
      const mention = `@[${displayName}](${user.uuid}) `;
      const newValue = value.slice(0, atIdx) + mention + value.slice(cursorPos);
      onChange(newValue);
      setMentionQuery(null);

      requestAnimationFrame(() => {
        textarea.focus();
        const newPos = atIdx + mention.length;
        textarea.setSelectionRange(newPos, newPos);
      });
    },
    [value, onChange],
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      // Cmd+Enter to submit
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        onSubmit?.();
        return;
      }

      if (!showDropdown) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % filteredUsers.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + filteredUsers.length) % filteredUsers.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        insertMention(filteredUsers[selectedIndex]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMentionQuery(null);
        return;
      }
    },
    [showDropdown, filteredUsers, selectedIndex, insertMention, onSubmit],
  );

  // Scroll the selected item into view
  useEffect(() => {
    if (!showDropdown || !dropdownRef.current) return;
    const item = dropdownRef.current.children[selectedIndex] as HTMLElement | undefined;
    item?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex, showDropdown]);

  return (
    <div className="relative">
      <textarea
        ref={textareaRef}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        onClick={(e) => {
          const target = e.target as HTMLTextAreaElement;
          const query = getMentionQuery(target.value, target.selectionEnd);
          setMentionQuery(query);
          if (query !== null) requestAnimationFrame(computeDropdownPosition);
        }}
        className={clsx(
          'min-h-[96px] w-full rounded-md border border-slate-300 bg-white p-3 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500',
          className,
        )}
      />

      {showDropdown && (
        <div
          ref={dropdownRef}
          className="absolute z-modal max-h-48 w-56 overflow-y-auto rounded-md border border-slate-200 bg-white shadow-lg dark:border-slate-600 dark:bg-slate-800"
          style={{ top: dropdownPosition.top, left: dropdownPosition.left }}
        >
          {filteredUsers.map((user, idx) => (
            <button
              key={user.uuid}
              type="button"
              className={clsx(
                'flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors',
                idx === selectedIndex
                  ? 'bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300'
                  : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700',
              )}
              onMouseDown={(e) => {
                e.preventDefault(); // Prevent textarea blur
                insertMention(user);
              }}
              onMouseEnter={() => setSelectedIndex(idx)}
            >
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-2xs font-semibold text-brand-700">
                {user.firstName[0]}
                {user.lastName[0]}
              </div>
              <span className="truncate">
                {user.firstName} {user.lastName}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
