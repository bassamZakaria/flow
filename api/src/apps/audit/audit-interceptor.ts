import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import type { Request } from 'express';
import { auditContext, AuditRequestContext } from './audit-context';
import type { JwtPayload } from '@/apps/auth/jwt.util';

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<
      Request & { user?: JwtPayload; workspaceId?: number; workspaceUuid?: string | null }
    >();
    // Use Express's resolved req.ip (main.ts sets `trust proxy`), which is the
    // client IP as seen by the trusted proxy. Reading X-Forwarded-For directly
    // is client-spoofable and defeats the forensic value of the audit trail.
    const ipAddress = req.ip ?? req.socket?.remoteAddress ?? null;
    const userAgent = (req.headers['user-agent'] as string | undefined) ?? null;
    const actorUserUuid = req.user?.sub ?? null;
    // The WorkspaceScopeGuard (which runs before this interceptor) stashes the
    // resolved workspace on the request; carry it into the audit store.
    const store: AuditRequestContext = {
      ipAddress,
      userAgent,
      actorUserUuid,
      workspaceUuid: req.workspaceUuid ?? null,
      workspaceId: req.workspaceId ?? null,
    };
    return new Observable<unknown>(subscriber => {
      auditContext.run(store, () => {
        const sub = next.handle().subscribe({
          next: v => subscriber.next(v),
          error: e => subscriber.error(e),
          complete: () => subscriber.complete(),
        });
        return () => sub.unsubscribe();
      });
    });
  }
}
