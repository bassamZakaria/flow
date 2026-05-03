import { useState, useEffect, useMemo } from 'react';
import { Icon } from '@/ui/atoms';
import { useLocation } from 'react-router-dom';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISSED_KEY = 'pwa-install-dismissed';
/** Hide the prompt for a week after dismissal so it doesn't nag. */
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function isDismissed(): boolean {
  const raw = localStorage.getItem(DISMISSED_KEY);
  if (!raw) return false;
  const ts = Number.parseInt(raw, 10);
  if (!Number.isFinite(ts)) return true;
  return Date.now() - ts < DISMISS_TTL_MS;
}

function isStandalone(): boolean {
  // Already installed — display-mode media query, plus iOS-specific flag.
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

type Platform = 'ios' | 'android' | 'desktop';

function detectPlatform(): Platform {
  const ua = navigator.userAgent.toLowerCase();
  // iPadOS 13+ reports as Mac with touch — disambiguate via maxTouchPoints.
  const isIPad = /macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  if (/iphone|ipad|ipod/.test(ua) || isIPad) return 'ios';
  if (/android/.test(ua)) return 'android';
  return 'desktop';
}

function isMobile(): boolean {
  return window.matchMedia?.('(max-width: 767px)').matches ?? false;
}

export function InstallPrompt() {
  const location = useLocation();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(() => isDismissed());
  const [installed, setInstalled] = useState(() => isStandalone());
  const [showIosSheet, setShowIosSheet] = useState(false);
  const platform = useMemo(detectPlatform, []);
  const mobile = useMemo(isMobile, []);

  useEffect(() => {
    function onBeforeInstall(e: Event) {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    }
    function onInstalled() {
      setInstalled(true);
      setDeferredPrompt(null);
    }
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  // iOS Safari never fires beforeinstallprompt — show the manual prompt anyway.
  const eligible =
    !installed &&
    !dismissed &&
    !location.pathname.startsWith('/login') &&
    (deferredPrompt !== null || (platform === 'ios' && mobile));

  if (!eligible) return null;

  function dismiss() {
    localStorage.setItem(DISMISSED_KEY, String(Date.now()));
    setDismissed(true);
    setShowIosSheet(false);
  }

  async function install() {
    if (platform === 'ios') {
      setShowIosSheet(true);
      return;
    }
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    } else {
      dismiss();
    }
  }

  return (
    <>
      <Banner mobile={mobile} platform={platform} onInstall={install} onDismiss={dismiss} />
      {showIosSheet && <IosInstructionsSheet onClose={() => setShowIosSheet(false)} />}
    </>
  );
}

function Banner({
  mobile,
  platform,
  onInstall,
  onDismiss,
}: {
  mobile: boolean;
  platform: Platform;
  onInstall: () => void;
  onDismiss: () => void;
}) {
  // Mobile: full-width sheet docked above the bottom-nav, big tap targets.
  // Desktop: compact bottom-right toast.
  if (mobile) {
    return (
      <div
        role="dialog"
        aria-label="Install Flow"
        className="fixed inset-x-3 z-modal rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl ring-1 ring-black/5 dark:border-slate-700 dark:bg-slate-800 dark:ring-white/10"
        style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 76px)' }}
      >
        <button
          type="button"
          onClick={onDismiss}
          className="absolute right-2 top-2 rounded-full p-2 text-slate-400 hover:bg-slate-100 active:bg-slate-200 dark:hover:bg-slate-700 dark:active:bg-slate-600"
          aria-label="Dismiss"
        >
          <Icon name="X" size="md" />
        </button>
        <div className="flex items-start gap-3 pr-8">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md">
            <Icon name="Smartphone" size="md" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-callout font-semibold text-slate-900 dark:text-slate-100">
              Install Flow for a better experience
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Faster launch, full-screen view, and home-screen access.
            </p>
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={onDismiss}
            className="flex-1 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 active:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700 dark:active:bg-slate-600"
          >
            Not now
          </button>
          <button
            type="button"
            onClick={onInstall}
            className="flex-[2] rounded-lg bg-brand-600 px-3 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 active:bg-brand-800"
          >
            {platform === 'ios' ? 'How to install' : 'Install'}
          </button>
        </div>
      </div>
    );
  }

  // Desktop toast — compact, bottom-right.
  return (
    <div
      role="dialog"
      aria-label="Install Flow"
      className="fixed bottom-6 right-6 z-modal flex max-w-md items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-800"
    >
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-600 dark:bg-brand-900/40 dark:text-brand-400">
        <Icon name="Download" size="md" />
      </div>
      <p className="flex-1 text-sm text-slate-700 dark:text-slate-200">
        Install Flow for a better experience
      </p>
      <button
        type="button"
        onClick={onInstall}
        className="shrink-0 rounded-md bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-700"
      >
        Install
      </button>
      <button
        type="button"
        onClick={onDismiss}
        className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
        aria-label="Dismiss install prompt"
      >
        <Icon name="X" size="md" />
      </button>
    </div>
  );
}

function IosInstructionsSheet({ onClose }: { onClose: () => void }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Install Flow on iOS"
      className="fixed inset-0 z-modalAbove flex items-end justify-center bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-2xl dark:bg-slate-900"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-300 dark:bg-slate-600" />
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Add Flow to your home screen
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 active:bg-slate-200 dark:hover:bg-slate-800"
            aria-label="Close"
          >
            <Icon name="X" size="md" />
          </button>
        </div>
        <ol className="mt-4 space-y-3 text-sm text-slate-700 dark:text-slate-300">
          <li className="flex items-start gap-3">
            <Step n={1} />
            <span>
              Tap the <strong>Share</strong> button{' '}
              <Icon name="Share" size="sm" className="-mt-0.5 inline align-middle" /> in
              Safari's toolbar.
            </span>
          </li>
          <li className="flex items-start gap-3">
            <Step n={2} />
            <span>
              Choose <strong>Add to Home Screen</strong>{' '}
              <Icon name="PlusSquare" size="sm" className="-mt-0.5 inline align-middle" />.
            </span>
          </li>
          <li className="flex items-start gap-3">
            <Step n={3} />
            <span>
              Tap <strong>Add</strong> in the top-right corner.
            </span>
          </li>
        </ol>
        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-lg bg-brand-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 active:bg-brand-800"
        >
          Got it
        </button>
      </div>
    </div>
  );
}

function Step({ n }: { n: number }) {
  return (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
      {n}
    </span>
  );
}
