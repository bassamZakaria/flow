import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth, useAuthProviders } from '@/core/hooks/use-auth';
import { Button } from '@/ui/primitives/button';
import { Input } from '@/ui/primitives/input';
import { Skeleton } from '@/ui/primitives/skeleton';

const DEMO_EMAIL = 'alex@example.com';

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
  const { login, loginAsDemoUser } = useAuth();
  const providers = useAuthProviders();
  const [demoEmail, setDemoEmail] = useState(DEMO_EMAIL);
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || undefined;
  const googleEnabled = !!googleClientId && !!providers.data?.google;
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

  async function handleDemoSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await loginAsDemoUser(demoEmail.trim());
      goReturnTo();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!googleEnabled || !googleClientId || initialized.current) return;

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
  }, [googleEnabled, googleClientId, handleCredentialResponse]);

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
          {providers.data?.demo && (
            <form onSubmit={handleDemoSubmit} className="w-full space-y-2" aria-label="Demo sign-in">
              <label htmlFor="demo-email" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Demo account
              </label>
              <Input
                id="demo-email"
                type="email"
                value={demoEmail}
                onChange={(e) => setDemoEmail(e.target.value)}
                autoComplete="email"
                spellCheck={false}
                required
              />
              <Button type="submit" disabled={loading} className="w-full justify-center whitespace-nowrap">
                {loading ? 'Signing in…' : 'Sign in as demo user'}
              </Button>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No password needed. Try alex, priya, jordan, sam, taylor or chris @example.com.
              </p>
            </form>
          )}
          {providers.isPending && <Skeleton className="h-24 w-full" />}
          {googleEnabled && <div ref={btnRef} className="flex justify-center" />}
          {providers.isSuccess && !providers.data.demo && !googleEnabled && (
            <div className="w-full rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
              Sign-in is not configured. Set <code>AUTH_DEMO_LOGIN=true</code> in <code>api/.env</code> for local use, or configure Google sign-in.
            </div>
          )}
          {providers.isError && (
            <div className="w-full rounded-md bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-400">
              Can&apos;t reach the server. Try again in a moment.
            </div>
          )}
          {loading && googleEnabled && (
            <p className="text-sm text-slate-500 dark:text-slate-400">Signing in...</p>
          )}
          {error && (
            <div className="w-full rounded-md bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-400">
              {error}
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
