import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/core/hooks/use-auth';
import { useFeatureFlags } from '@/core/hooks/use-feature-flags';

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
  const { login, loginWithEmail } = useAuth();
  const flags = useFeatureFlags();
  const btnRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [emailValue, setEmailValue] = useState('');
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

  const handleEmailSubmit = useCallback(
    async (ev: React.FormEvent<HTMLFormElement>) => {
      ev.preventDefault();
      const trimmed = emailValue.trim();
      if (!trimmed) return;
      setError(null);
      setLoading(true);
      try {
        await loginWithEmail(trimmed);
        goReturnTo();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Sign-in failed';
        setError(msg);
      } finally {
        setLoading(false);
      }
    },
    [emailValue, loginWithEmail, goReturnTo],
  );

  useEffect(() => {
    if (!flags.googleClientId || initialized.current) return;

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (!window.google || !btnRef.current) return;
      initialized.current = true;
      window.google.accounts.id.initialize({
        client_id: flags.googleClientId!,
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
  }, [flags.googleClientId, handleCredentialResponse]);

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
          {flags.googleClientId && <div ref={btnRef} className="flex justify-center" />}
          {!flags.googleClientId && (
            <form
              onSubmit={handleEmailSubmit}
              className="flex w-full flex-col gap-3"
              data-cy="login-email-form"
            >
              <label
                htmlFor="login-email"
                className="text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Work email
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoFocus
                autoComplete="email"
                value={emailValue}
                onChange={(e) => setEmailValue(e.target.value)}
                placeholder="you@acme.test"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                disabled={loading || !emailValue.trim()}
                className="w-full whitespace-nowrap rounded-md bg-brand px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? 'Signing in…' : 'Continue with email'}
              </button>
            </form>
          )}
          {loading && flags.googleClientId && (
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
