import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiResponseDto } from '../dtos/api-response.dto';

/**
 * Wraps successful responses in the standard ApiResponseDto envelope.
 * - If the handler already returned an ApiResponseDto, pass it through.
 * - Otherwise wrap it as { success: true, data }.
 * - Pagination handlers may return { items, meta } and it will be split appropriately.
 */
@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<T, ApiResponseDto<unknown>> {
  intercept(_: ExecutionContext, next: CallHandler<T>): Observable<ApiResponseDto<unknown>> {
    return next.handle().pipe(
      map((value) => {
        if (value instanceof ApiResponseDto) return value;
        return ApiResponseDto.ok(value);
      }),
    );
  }
}
