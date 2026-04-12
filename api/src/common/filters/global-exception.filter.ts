import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { Response } from 'express';
import { EntityNotFoundError, QueryFailedError } from 'typeorm';
import { ApiResponseDto } from '../dtos/api-response.dto';
import { ErrorCode } from '../enums/error-code.enum';
import { isProd } from '@/environments';

interface MappedException {
  status: number;
  code: ErrorCode;
  message: string;
  details?: unknown;
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  constructor(private readonly cls: ClsService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const mapped = this.map(exception);

    const correlationId = this.safeGetCorrelationId();
    if (mapped.status >= 500) {
      this.logger.error(
        `[${correlationId}] ${mapped.code}: ${mapped.message}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    } else {
      this.logger.warn(`[${correlationId}] ${mapped.code}: ${mapped.message}`);
    }

    response
      .status(mapped.status)
      .json(
        ApiResponseDto.fail({
          code: mapped.code,
          message: mapped.message,
          ...(mapped.details !== undefined ? { details: mapped.details } : {}),
        }),
      );
  }

  private safeGetCorrelationId(): string {
    try {
      return (this.cls.get('correlationId') as string) ?? 'no-cls';
    } catch {
      return 'no-cls';
    }
  }

  private map(exception: unknown): MappedException {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const details =
        typeof body === 'object' && body !== null && 'message' in body ? (body as { message: unknown }).message : body;

      return {
        status,
        code: this.httpStatusToErrorCode(status),
        message: exception.message || 'Request failed',
        details,
      };
    }

    if (exception instanceof EntityNotFoundError) {
      return { status: HttpStatus.NOT_FOUND, code: ErrorCode.NotFound, message: 'Resource not found' };
    }

    if (exception instanceof QueryFailedError) {
      const msg = (exception as QueryFailedError).message || '';
      if (/unique|duplicate|UNIQUE constraint/i.test(msg)) {
        return {
          status: HttpStatus.CONFLICT,
          code: ErrorCode.Conflict,
          message: 'Conflict with existing resource',
          details: isProd() ? undefined : msg,
        };
      }
      return {
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        code: ErrorCode.Internal,
        message: 'Database error',
        details: isProd() ? undefined : msg,
      };
    }

    const err = exception as Error;
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: ErrorCode.Internal,
      message: isProd() ? 'Internal server error' : err?.message ?? String(exception),
    };
  }

  private httpStatusToErrorCode(status: number): ErrorCode {
    switch (status) {
      case 400:
        return ErrorCode.ValidationError;
      case 401:
        return ErrorCode.Unauthorized;
      case 403:
        return ErrorCode.Forbidden;
      case 404:
        return ErrorCode.NotFound;
      case 409:
        return ErrorCode.Conflict;
      case 422:
        return ErrorCode.Unprocessable;
      case 429:
        return ErrorCode.RateLimited;
      default:
        return status >= 500 ? ErrorCode.Internal : ErrorCode.ValidationError;
    }
  }
}
