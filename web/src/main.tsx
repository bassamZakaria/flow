import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeContext, useThemeProvider } from '@/core/hooks/use-theme';
import { ToastProvider } from '@/ui/composites/shared/toast';
import { ConfirmDialogProvider } from '@/ui/composites/shared/confirm-dialog';
import { AuthProvider } from '@/core/hooks/use-auth';
import { UndoProvider } from '@/core/hooks/use-undo-context';
import { App } from './App';
import 'tippy.js/dist/tippy.css';
import './index.css';

// One-shot cleanup for users who still have the previous PWA service worker
// installed. The SW precached index.html and its response headers, so its
// cached HTML kept being replayed even after the SW was removed from the
// build. Unregister any existing registrations and drop their caches.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => Promise.all(regs.map((r) => r.unregister())))
    .catch(() => {});
  if (typeof caches !== 'undefined') {
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .catch(() => {});
  }
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function Root() {
  const themeCtx = useThemeProvider();
  return (
    <ThemeContext.Provider value={themeCtx}>
      <ToastProvider>
        <ConfirmDialogProvider>
          <UndoProvider>
            <BrowserRouter>
              <AuthProvider>
                <App />
              </AuthProvider>
            </BrowserRouter>
          </UndoProvider>
        </ConfirmDialogProvider>
      </ToastProvider>
    </ThemeContext.Provider>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <Root />
    </QueryClientProvider>
  </React.StrictMode>,
);
