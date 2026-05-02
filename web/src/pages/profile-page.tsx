import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Icon } from '@/ui/atoms';
import { PageHeader } from '@/ui/layouts/page-header';
import {
  useConnectGoogleCalendar,
  useDisconnectGoogleCalendar,
  useGoogleCalendarStatus,
} from '@/core/hooks/use-hr';
import { usersApi } from '@/core/api/endpoints/users.api';
import { useAuth } from '@/core/hooks/use-auth';
import { useTheme } from '@/core/hooks/use-theme';
import { Card, Button, Input, Select, Avatar } from '@/ui/primitives';
import { useToast } from '@/ui/composites/shared/toast';

export function ProfilePage() {
  const { user: authUser, logout } = useAuth();
  const { theme, toggle, highContrast, toggleHighContrast } = useTheme();
  const { success, error } = useToast();
  const qc = useQueryClient();

  // Use first user as fallback when auth is disabled
  const { data: usersData } = useQuery({
    queryKey: ['users'],
    queryFn: () => usersApi.list({ pageSize: 100 }),
  });
  const currentUser = authUser
    ? usersData?.items?.find((u) => u.email === authUser.email) ?? usersData?.items?.[0]
    : usersData?.items?.[0];

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [touched, setTouched] = useState<{ firstName?: boolean; lastName?: boolean; avatarUrl?: boolean }>({});

  const firstNameError = touched.firstName && !firstName.trim() ? 'First name is required' : undefined;
  const lastNameError = touched.lastName && !lastName.trim() ? 'Last name is required' : undefined;
  const avatarUrlError = (() => {
    if (!touched.avatarUrl || !avatarUrl) return undefined;
    try {
      const u = new URL(avatarUrl);
      return u.protocol === 'http:' || u.protocol === 'https:' ? undefined : 'Avatar URL must use http or https';
    } catch {
      return 'Avatar URL is not a valid URL';
    }
  })();
  const formInvalid = !firstName.trim() || !lastName.trim() || !!avatarUrlError;

  // Preferences stored in localStorage only. The `user` entity does not currently expose
  // columns for theme/density/date-format/notifications, so these do not sync across
  // tabs or devices. See ux-punch-list.md MEDIUM #37 — revisit once the backend adds
  // a `user_preference` shape.
  const [density, setDensity] = useState(() => localStorage.getItem('fp-density') ?? 'comfortable');
  const [dateFormat, setDateFormat] = useState(() => localStorage.getItem('fp-date-format') ?? 'relative');
  const [notifications, setNotifications] = useState(() => localStorage.getItem('fp-notifications') !== 'false');

  useEffect(() => {
    if (!currentUser) return;
    setFirstName(currentUser.firstName);
    setLastName(currentUser.lastName);
    setEmail(currentUser.email);
    setAvatarUrl(currentUser.avatarUrl ?? '');
  }, [currentUser?.uuid]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateUser = useMutation({
    mutationFn: () => {
      if (!currentUser) throw new Error('No user');
      return usersApi.update(currentUser.uuid, {
        firstName,
        lastName,
        avatarUrl: avatarUrl || undefined,
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['users'] });
      success('Profile updated');
    },
    onError: (err) => error((err as Error).message),
  });

  function saveDensity(v: string) {
    setDensity(v);
    localStorage.setItem('fp-density', v);
    success('Density preference saved');
  }

  function saveDateFormat(v: string) {
    setDateFormat(v);
    localStorage.setItem('fp-date-format', v);
    success('Date format preference saved');
  }

  function saveNotifications(v: boolean) {
    setNotifications(v);
    localStorage.setItem('fp-notifications', String(v));
    success(`Notifications ${v ? 'enabled' : 'disabled'}`);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader breadcrumbs={[{ label: 'Profile & Preferences' }]} />

      {/* Profile Section */}
      <Card className="p-6">
        <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">Profile</h2>
        <div className="flex flex-col gap-6 sm:flex-row">
          {/* Avatar */}
          <div className="flex flex-col items-center gap-2">
            <Avatar
              name={`${firstName} ${lastName}`}
              src={avatarUrl || undefined}
              size="lg"
            />
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Paste an image URL below
            </span>
          </div>

          {/* Form fields */}
          <div className="flex-1 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="profile-first-name" className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">
                  First Name
                </label>
                <Input
                  id="profile-first-name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  onBlur={() => setTouched((t) => ({ ...t, firstName: true }))}
                  error={firstNameError}
                  required
                />
              </div>
              <div>
                <label htmlFor="profile-last-name" className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">
                  Last Name
                </label>
                <Input
                  id="profile-last-name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  onBlur={() => setTouched((t) => ({ ...t, lastName: true }))}
                  error={lastNameError}
                  required
                />
              </div>
            </div>
            <div>
              <label htmlFor="profile-email" className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">
                Email
              </label>
              <Input
                id="profile-email"
                value={email}
                disabled
                helperText="Email is managed by your auth provider and cannot be changed here."
                className="bg-slate-50 dark:bg-slate-800 opacity-60"
              />
            </div>
            <div>
              <label htmlFor="profile-avatar-url" className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">
                Avatar URL
              </label>
              <Input
                id="profile-avatar-url"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, avatarUrl: true }))}
                placeholder="https://..."
                error={avatarUrlError}
                helperText={!avatarUrlError ? 'Optional. Paste an https:// link to an image.' : undefined}
              />
            </div>
            <div className="flex justify-end">
              <Button
                size="sm"
                onClick={() => {
                  setTouched({ firstName: true, lastName: true, avatarUrl: true });
                  if (formInvalid) return;
                  updateUser.mutate();
                }}
                disabled={updateUser.isPending || formInvalid}
              >
                <Icon name="Save" size="sm" />
                {updateUser.isPending ? 'Saving...' : 'Save Profile'}
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Appearance */}
      <Card className="p-6">
        <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">Appearance</h2>
        <div className="space-y-4">
          {/* Theme */}
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">Theme</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Switch between light and dark mode</div>
            </div>
            <button
              onClick={toggle}
              className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Icon name="Sun" size="md" /> : <Icon name="Moon" size="md" />}
              {theme === 'dark' ? 'Dark' : 'Light'}
            </button>
          </div>

          {/* High contrast */}
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">High Contrast</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Increase contrast for accessibility</div>
            </div>
            <button
              onClick={toggleHighContrast}
              className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
                highContrast
                  ? 'border-brand-500 bg-brand-50 text-brand-600 dark:border-brand-400 dark:bg-brand-900/20 dark:text-brand-400'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon name="Contrast" size="md" />
              {highContrast ? 'Enabled' : 'Disabled'}
            </button>
          </div>

          {/* Density */}
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">Density</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Compact or comfortable row spacing</div>
            </div>
            <Select
              value={density}
              onChange={(e) => saveDensity(e.target.value)}
              className="w-40"
            >
              <option value="comfortable">Comfortable</option>
              <option value="compact">Compact</option>
            </Select>
          </div>
        </div>
      </Card>

      {/* Preferences */}
      <Card className="p-6">
        <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">Preferences</h2>
        <div className="space-y-4">
          {/* Date format */}
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">Date Format</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">How dates are displayed</div>
            </div>
            <Select
              value={dateFormat}
              onChange={(e) => saveDateFormat(e.target.value)}
              className="w-40"
            >
              <option value="relative">Relative (2d ago)</option>
              <option value="short">Short (Apr 15)</option>
              <option value="full">Full (April 15, 2026)</option>
            </Select>
          </div>

          {/* Notifications */}
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">Notifications</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Show in-app notification inbox</div>
            </div>
            <button
              onClick={() => saveNotifications(!notifications)}
              className={`relative h-6 w-11 rounded-full transition-colors ${
                notifications ? 'bg-brand-500' : 'bg-slate-300 dark:bg-slate-600'
              }`}
              role="switch"
              aria-checked={notifications}
            >
              <span
                className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                  notifications ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      </Card>

      {/* Google Calendar integration */}
      {currentUser && <GoogleCalendarCard userUuid={currentUser.uuid} />}

      {/* Keyboard Shortcuts card */}
      <Card className="p-6">
        <h2 className="mb-2 text-lg font-semibold text-slate-900 dark:text-white">Keyboard Shortcuts</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Press <kbd className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-xs dark:border-slate-600 dark:bg-slate-700">?</kbd> anywhere to see all available shortcuts.
        </p>
      </Card>

      {/* placeholder */}
      {authUser && (
        <Card className="border-red-200 p-6 dark:border-red-800/50">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Sign Out</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Signed in as {authUser.email}
              </p>
            </div>
            <Button size="sm" variant="danger" onClick={logout}>
              <Icon name="LogOut" size="sm" /> Sign out
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

function GoogleCalendarCard({ userUuid }: { userUuid: string }) {
  const { data, isLoading } = useGoogleCalendarStatus(userUuid);
  const connect = useConnectGoogleCalendar();
  const disconnect = useDisconnectGoogleCalendar();

  return (
    <Card className="p-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-brand-500/10 text-brand-400">
            <Icon name="CalendarDays" size={18} />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Google Calendar</h2>
            <p className="truncate text-sm text-slate-500 dark:text-slate-400">
              {isLoading
                ? 'Checking connection...'
                : data?.connected
                  ? `Connected${data.accountEmail ? ` as ${data.accountEmail}` : ''}`
                  : 'Not connected — approved vacations will not sync to your calendar.'}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          {data?.connected ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={disconnect.isPending}
              onClick={() => disconnect.mutate(userUuid)}
              className="whitespace-nowrap shrink-0"
            >
              Disconnect
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={connect.isPending}
              onClick={() => connect.mutate(userUuid)}
              className="whitespace-nowrap shrink-0"
            >
              Connect Google Calendar
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
