import { useState } from 'react';
import { MessageSquare, Send, Trash2 } from 'lucide-react';
import { useComments, useAddComment, useRemoveComment } from '@/core/hooks/use-tasks';
import { useUsers } from '@/core/hooks/use-users';
import { Avatar } from '../shared/avatar';
import { Button } from '@/ui/primitives/button';
import { Textarea } from '@/ui/primitives/input';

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

export function CommentsSection({ taskUuid }: Props) {
  const { data: comments } = useComments(taskUuid);
  const addComment = useAddComment();
  const removeComment = useRemoveComment();
  const { data: usersData } = useUsers();
  const firstUser = (usersData?.items ?? [])[0];

  const [draft, setDraft] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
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
    <div className="space-y-4">
      {/* Add comment form */}
      <form onSubmit={handleSubmit} className="space-y-2">
        <div className="flex items-start gap-3">
          {firstUser && (
            <Avatar name={`${firstUser.firstName} ${firstUser.lastName}`} size="md" className="mt-1 shrink-0" />
          )}
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a comment..."
            className="min-h-[72px] flex-1 text-sm"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                void handleSubmit(e);
              }
            }}
          />
        </div>
        <div className="flex justify-end">
          <Button
            size="sm"
            type="submit"
            disabled={addComment.isPending || !draft.trim()}
          >
            <Send size={14} /> Comment
          </Button>
        </div>
      </form>

      {/* Comments list */}
      {sorted.length > 0 ? (
        <div className="space-y-3">
          {sorted.map((comment) => {
            const authorName = comment.author
              ? `${comment.author.firstName} ${comment.author.lastName}`
              : 'Unknown';
            return (
              <div
                key={comment.uuid}
                className="group flex gap-3 rounded-md border border-slate-100 p-3 dark:border-slate-700"
              >
                <Avatar name={authorName} size="sm" className="mt-0.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {authorName}
                    </span>
                    <span className="text-xs text-slate-400 dark:text-slate-500">
                      {timeAgo(comment.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
                    {comment.content}
                  </p>
                </div>
                <button
                  onClick={() => removeComment.mutate(comment.uuid)}
                  className="rounded p-1 text-slate-300 opacity-0 transition-opacity hover:text-red-500 group-hover:opacity-100 dark:text-slate-600 dark:hover:text-red-400"
                  aria-label="Delete comment"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-md border border-dashed border-slate-200 p-6 text-center dark:border-slate-600">
          <MessageSquare size={24} className="mx-auto mb-2 text-slate-300 dark:text-slate-600" />
          <p className="text-sm text-slate-400 dark:text-slate-500">No comments yet</p>
        </div>
      )}
    </div>
  );
}
