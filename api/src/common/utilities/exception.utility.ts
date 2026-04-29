import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';

export class ExceptionUtility {
  static notFound(resource: string, identifier?: string | number): never {
    throw new NotFoundException(
      identifier !== undefined
        ? `${resource} "${identifier}" not found`
        : `${resource} not found`,
    );
  }

  static badRequest(message: string): never {
    throw new BadRequestException(message);
  }

  static conflict(message: string): never {
    throw new ConflictException(message);
  }

  static forbidden(message: string): never {
    throw new ForbiddenException(message);
  }

  static unauthorized(message?: string): never {
    throw new UnauthorizedException(message);
  }

  static unprocessable(message: string): never {
    throw new UnprocessableEntityException(message);
  }
}
