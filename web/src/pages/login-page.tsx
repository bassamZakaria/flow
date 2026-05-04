import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/core/hooks/use-auth';
import { useFeatureFlagsQuery } from '@/core/hooks/use-feature-flags';
import { Skeleton } from '@/ui/primitives/skeleton';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential: string }) => void;
            auto_select?: boolean;
          }) => void;
          renderButton: (
            element: HTMLElement,
            options: {
              type?: string;
              theme?: string;
              size?: string;
              text?: string;
              width?: number;
              logo_alignment?: string;
            },
          ) => void;
        };
      };
    };
  }
}

interface LoginPageProps {
  /** Fallback returnTo if `?returnTo=` is not in the URL (used when the auth
   * gate intercepts a protected path like `/invite/:token`). */
  defaultReturnTo?: string;
}

export function LoginPage({ defaultReturnTo }: LoginPageProps = {}) {
  const { login } = useAuth();
  const { data: flags, isPending: flagsLoading, isError: flagsError } = useFeatureFlagsQuery();
  const googleClientId = flags?.googleClientId;
  const btnRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const initialized = useRef(false);
  const [searchParams] = useSearchParams();
  const returnTo = searchParams.get('returnTo') ?? defaultReturnTo ?? null;

  const goReturnTo = useCallback(() => {
    if (returnTo) {
      try {
        const decoded = decodeURIComponent(returnTo);
        if (decoded.startsWith('/')) {
          window.location.assign(decoded);
          return;
        }
      } catch {
        // ignore malformed returnTo
      }
    }
    window.location.assign('/');
  }, [returnTo]);

  const handleCredentialResponse = useCallback(
    async (response: { credential: string }) => {
      setError(null);
      setLoading(true);
      try {
        await login(response.credential);
        goReturnTo();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Sign-in failed';
        setError(msg);
      } finally {
        setLoading(false);
      }
    },
    [login, goReturnTo],
  );

  useEffect(() => {
    if (!googleClientId || initialized.current) return;

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (!window.google || !btnRef.current) return;
      initialized.current = true;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: handleCredentialResponse,
      });
      window.google.accounts.id.renderButton(btnRef.current, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: 'signin_with',
        width: 320,
        logo_alignment: 'left',
      });
    };
    document.head.appendChild(script);

    return () => {
      script.remove();
    };
  }, [googleClientId, handleCredentialResponse]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
      <div className="w-full max-w-sm space-y-8 rounded-xl border border-slate-200 bg-white p-8 shadow-lg dark:border-slate-700 dark:bg-slate-900">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-brand text-2xl font-bold text-white">
            F
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Flow</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Sign in to your workspace
          </p>
        </div>

        <div className="flex flex-col items-center gap-4">
          {flagsLoading ? (
            <Skeleton className="h-10 w-[320px] rounded-md" />
          ) : googleClientId ? (
            <div ref={btnRef} className="flex justify-center" />
          ) : flagsError ? (
            <div className="w-full rounded-md bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-400">
              Couldn't reach the server. Check that the API is running and refresh.
            </div>
          ) : (
            <div className="w-full rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
              Sign-in is not configured. Ask an admin to set <code>GOOGLE_CLIENT_ID</code>.
            </div>
          )}
          {loading && googleClientId && (
            <p className="text-sm text-slate-500 dark:text-slate-400">Signing in...</p>
          )}
          {error && (
            <div className="w-full rounded-md bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-400">
              {error}
            </div>
          )}
        </div>

        <p className="text-center text-xs text-slate-400 dark:text-slate-500">
          Only invited members can sign in. Ask an admin to invite you.
        </p>
      </div>
    </div>
  );
}
