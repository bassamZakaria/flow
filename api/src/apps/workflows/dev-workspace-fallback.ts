import { DataSource } from 'typeorm';
import { AuthenticatedUser } from '@/apps/auth/current-user.decorator';
import { ExceptionUtility } from '@/common/utilities/exception.utility';

/**
 * Resolves workspaceId for workflow controllers from the authenticated caller.
 * The WorkspaceScopeGuard sets `req.workspaceId` from the route's `:workspaceUuid`
 * param when the caller is a member; CurrentUser exposes that as user.workspaceId.
 *
 * Throws when no workspace is bound to the request — workflow routes always
 * require a workspace context.
 */
export async function resolveWorkspaceIdOrFail(
  _ds: DataSource,
  user: AuthenticatedUser | undefined,
): Promise<number> {
  if (user?.workspaceId) return user.workspaceId;
  ExceptionUtility.badRequest('Workspace context is required for this route');
}
