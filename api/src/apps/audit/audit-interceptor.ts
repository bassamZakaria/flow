import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import type { Request } from 'express';
import { auditContext, AuditRequestContext } from './audit-context';
import type { JwtPayload } from '@/apps/auth/jwt.util';

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<Request & { user?: JwtPayload }>();
    const ipAddress =
      (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ??
      req.socket?.remoteAddress ??
      null;
    const userAgent = (req.headers['user-agent'] as string | undefined) ?? null;
    const actorUserUuid = req.user?.sub ?? null;
    const store: AuditRequestContext = {
      ipAddress,
      userAgent,
      actorUserUuid,
      workspaceUuid: null,
      workspaceId: null,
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
