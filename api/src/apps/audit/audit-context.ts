import { AsyncLocalStorage } from 'node:async_hooks';

export interface AuditRequestContext {
  ipAddress: string | null;
  userAgent: string | null;
  actorUserUuid: string | null;
  workspaceUuid?: string | null;
  workspaceId?: number | null;
}

export const auditContext = new AsyncLocalStorage<AuditRequestContext>();

export function getAuditContext(): AuditRequestContext {
  return (
    auditContext.getStore() ?? {
      ipAddress: null,
      userAgent: null,
      actorUserUuid: null,
      workspaceUuid: null,
      workspaceId: null,
    }
  );
}
