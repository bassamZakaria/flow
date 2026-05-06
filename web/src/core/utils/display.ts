import type { User } from '@/core/types/domain';

/**
 * The user's display name. Falls back to the email's local part when first/last
 * names are empty — the case for invited employees who haven't accepted yet.
 */
export function displayUserName(user: Pick<User, 'firstName' | 'lastName' | 'email'>): string {
  const full = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim();
  if (full) return full;
  const local = (user.email ?? '').split('@')[0];
  return local || user.email || 'Unknown';
}

/**
 * Two-letter initials for the avatar. Uses email initial(s) when names are empty.
 */
export function displayUserInitials(user: Pick<User, 'firstName' | 'lastName' | 'email'>): string {
  const a = (user.firstName ?? '').trim();
  const b = (user.lastName ?? '').trim();
  if (a || b) return `${a[0] ?? ''}${b[0] ?? ''}`.toUpperCase() || '?';
  const local = (user.email ?? '').split('@')[0];
  return (local.slice(0, 2) || '?').toUpperCase();
}

export function isInvited(user: Pick<User, 'invitedAt'>): boolean {
  return !!user.invitedAt;
}
