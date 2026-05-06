import { useState, useRef } from 'react';
import { Icon } from '@/ui/atoms';
import { useComments, useAddComment, useRemoveComment } from '@/core/hooks/use-tasks';
import { useUsers } from '@/core/hooks/use-users';
import { useReactions } from '@/core/hooks/use-reactions';
import { Avatar, Badge, Button } from '@/ui/primitives';
import { displayUserName, displayUserInitials } from '@/core/utils/display';
import { MentionInput } from '../shared/mention-input';
import { renderCommentBody } from '../shared/render-comment-body';
import clsx from 'clsx';

interface Props {
  taskUuid: string;
}

function timeAgo(dateStr: string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

const renderCommentContent = renderCommentBody;

const REACTION_EMOJIS = ['\u{1F44D}', '\u{1F44E}', '\u{2764}\u{FE0F}', '\u{1F389}', '\u{1F604}', '\u{1F914}', '\u{1F440}', '\u{1F680}'];

function CommentReactions({ commentUuid, currentUserName }: { commentUuid: string; currentUserName: string }) {
  const { reactions, toggle, hasReacted } = useReactions(commentUuid);
  const [showPicker, setShowPicker] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  const activeEmojis = Object.entries(reactions).filter(([, users]) => users.length > 0);

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
      {activeEmojis.map(([emoji, users]) => (
        <button
          key={emoji}
          type="button"
          onClick={() => toggle(emoji, currentUserName)}
          className={clsx(
            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors',
            hasReacted(emoji, currentUserName)
              ? 'border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-600 dark:bg-brand-900/30 dark:text-brand-300'
              : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-400 dark:hover:border-slate-500',
          )}
          title={users.join(', ')}
        >
          <span>{emoji}</span>
          <span>{users.length}</span>
        </button>
      ))}

      {/* Add reaction button */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setShowPicker((v) => !v)}
          className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-slate-200 text-slate-400 transition-colors hover:border-slate-400 hover:text-slate-600 dark:border-slate-600 dark:text-slate-500 dark:hover:border-slate-500 dark:hover:text-slate-400"
          aria-label="Add reaction"
        >
          <Icon name="SmilePlus" size={12} />
        </button>

        {showPicker && (
          <div
            ref={pickerRef}
            className="absolute bottom-full left-0 z-modal mb-1 flex gap-0.5 rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-600 dark:bg-slate-800"
          >
            {REACTION_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  toggle(emoji, currentUserName);
                  setShowPicker(false);
                }}
                className="rounded p-1 text-base transition-transform hover:scale-125 hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function CommentsSection({ taskUuid }: Props) {
  const { data: comments } = useComments(taskUuid);
  const addComment = useAddComment();
  const removeComment = useRemoveComment();
  const { data: usersData } = useUsers();
  const firstUser = (usersData?.items ?? [])[0];
  const currentUserName = firstUser ? displayUserName(firstUser) : 'You';

  const [draft, setDraft] = useState('');

  async function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!draft.trim()) return;
    await addComment.mutateAsync({
      taskUuid,
      content: draft.trim(),
      authorUuid: firstUser?.uuid,
    });
    setDraft('');
  }

  const sorted = [...(comments ?? [])].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  return (
    <div className="space-y-5">
      {/* Add comment form */}
      <form onSubmit={handleSubmit} className="flex items-start gap-3">
        {firstUser && (
          <Avatar
            name={`${firstUser.firstName} ${firstUser.lastName}`}
            size="sm"
            className="mt-1 shrink-0"
            invited={!!firstUser.invitedAt}
            initials={displayUserInitials(firstUser)}
          />
        )}
        <div className="min-w-0 flex-1 space-y-2">
          <MentionInput
            value={draft}
            onChange={setDraft}
            placeholder="Write a comment... (type @ to mention someone)"
            className="min-h-[64px] w-full text-sm"
            onSubmit={() => void handleSubmit()}
          />
          <div className="flex justify-end">
            <Button
              size="sm"
              type="submit"
              disabled={addComment.isPending || !draft.trim()}
            >
              <Icon name="Send" size="sm" /> Comment
            </Button>
          </div>
        </div>
      </form>

      {/* Comments list */}
      {sorted.length > 0 ? (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {sorted.map((comment) => {
            const author = comment.author ?? null;
            const authorName = author ? displayUserName(author) : 'Unknown';
            return (
              <li
                key={comment.uuid}
                className="group flex gap-3 py-3 first:pt-0"
              >
                <Avatar
                  name={authorName}
                  size="sm"
                  className="mt-0.5 shrink-0"
                  invited={!!author?.invitedAt}
                  initials={author ? displayUserInitials(author) : undefined}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline gap-2">
                    <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {authorName}
                    </span>
                    {author?.invitedAt && (
                      <Badge tone="bg-slate-100 text-slate-500 dark:bg-slate-700/60 dark:text-slate-400" className="shrink-0">
                        Invited
                      </Badge>
                    )}
                    <span className="shrink-0 text-xs text-slate-400 dark:text-slate-500">
                      {timeAgo(comment.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {renderCommentContent(comment.content)}
                  </p>
                  <CommentReactions commentUuid={comment.uuid} currentUserName={currentUserName} />
                </div>
                <button
                  onClick={() => removeComment.mutate(comment.uuid)}
                  className="shrink-0 rounded p-1 text-slate-300 opacity-0 transition-opacity hover:text-red-500 group-hover:opacity-100 dark:text-slate-600 dark:hover:text-red-400"
                  aria-label="Delete comment"
                >
                  <Icon name="Trash2" size="sm" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <Icon name="MessageSquare" size={22} className="text-slate-300 dark:text-slate-600" />
          <p className="text-sm text-slate-400 dark:text-slate-500">No comments yet</p>
        </div>
      )}
    </div>
  );
}
