import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/core/hooks/use-auth';
import { useAcceptInvitation } from '@/core/hooks/use-invitations';
import { Button } from '@/ui/primitives/button';
import { Spinner } from '@/ui/components/shared/spinner';

export function AcceptInvitationPage() {
  const { token = '' } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { token: authToken, loading } = useAuth();
  const accept = useAcceptInvitation();
  const [error, setError] = useState<string | null>(null);
  const triggered = useRef(false);

  useEffect(() => {
    if (loading) return;
    if (!authToken) {
      const returnTo = encodeURIComponent(`/invite/${token}`);
      navigate(`/login?returnTo=${returnTo}`, { replace: true });
      return;
    }
    if (triggered.current) return;
    triggered.current = true;
    accept.mutate(token, {
      onSuccess: ({ workspaceUuid }) => {
        navigate(`/?workspace=${workspaceUuid}`, { replace: true });
      },
      onError: (err: unknown) => {
        setError(
          (err as { message?: string })?.message ?? 'Failed to accept invitation.',
        );
      },
    });
  }, [authToken, loading, token, navigate, accept]);

  if (error) {
    return (
      <div className="mx-auto mt-24 max-w-md space-y-4 rounded-lg border border-red-200 bg-red-50 p-6 text-center dark:border-red-800 dark:bg-red-950/30">
        <h1 className="text-lg font-semibold text-red-700 dark:text-red-300">
          Invitation problem
        </h1>
        <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
        <div className="flex justify-center">
          <Button
            variant="secondary"
            onClick={() => navigate('/')}
            className="whitespace-nowrap shrink-0"
            aria-label="Go home"
          >
            Go home
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto mt-24 flex max-w-md flex-col items-center gap-3 text-sm text-slate-600 dark:text-slate-400">
      <Spinner />
      <span>Accepting your invitation...</span>
    </div>
  );
}
