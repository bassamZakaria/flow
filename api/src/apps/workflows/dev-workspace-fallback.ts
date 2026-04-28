import { DataSource } from 'typeorm';
import { AuthenticatedUser } from '@/apps/auth/current-user.decorator';

/**
 * Resolves workspaceId for workflow controllers in dev-mode (FEATURE_AUTH_ENABLED=false).
 * When auth is on, the WorkspaceScopeGuard sets req.workspaceId from the route's
 * :workspaceUuid param, which CurrentUser then exposes as user.workspaceId.
 * When auth is off, no guard runs and user is undefined, so we fall back to the
 * first workspace in the database — matching the dev-mode pattern used by
 * notifications.controller.resolveUserUuid().
 */
export async function resolveWorkspaceIdOrDevFallback(
  ds: DataSource,
  user: AuthenticatedUser | undefined,
): Promise<number> {
  if (user?.workspaceId) return user.workspaceId;
  const rows = await ds.query<Array<{ id: number }>>(
    'SELECT id FROM workspace WHERE deleted_at IS NULL ORDER BY id ASC LIMIT 1',
  );
  return Array.isArray(rows) && rows[0]?.id ? rows[0].id : 0;
}
