import { useState } from 'react';
import { Dialog, DialogFieldLabel } from '@/ui/primitives/dialog';
import { Button } from '@/ui/primitives/button';
import { Textarea } from '@/ui/primitives/input';
import { useBounceFromDemo } from '@/core/hooks/use-lifecycle';

interface Props {
  taskUuid: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function BounceFromDemoDialog({ taskUuid, open, onOpenChange }: Props) {
  const [feedback, setFeedback] = useState('');
  const bounce = useBounceFromDemo();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    bounce.mutate(
      { taskUuid, feedback: feedback.trim() || null },
      {
        onSuccess: () => {
          setFeedback('');
          onOpenChange(false);
        },
      },
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Send back to Development"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            data-cy="bounce-submit-button"
            type="submit"
            form="bounce-from-demo-form"
            variant="danger"
            disabled={bounce.isPending}
          >
            {bounce.isPending ? 'Sending…' : 'Send back to Dev'}
          </Button>
        </>
      }
    >
      <form id="bounce-from-demo-form" onSubmit={handleSubmit} className="space-y-4">
        <div>
          <DialogFieldLabel>Feedback (optional)</DialogFieldLabel>
          <Textarea
            data-cy="bounce-feedback-input"
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="What needs to change?"
            rows={4}
            autoFocus
          />
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            This will reset the Development phase. The current attempt's history is preserved.
          </p>
        </div>
      </form>
    </Dialog>
  );
}
