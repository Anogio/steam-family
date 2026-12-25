import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  ConflictError,
  describeError,
  InvalidInputError,
  NotFoundError,
  UnavailableError,
} from './errors.ts';

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('Http');

  catch(error: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const { status, code, message } = this.describe(error);
    response.status(status).json({ error: { code, message } });
  }

  private describe(error: unknown): { status: number; code: string; message: string } {
    if (error instanceof NotFoundError) {
      return { status: HttpStatus.NOT_FOUND, code: error.code, message: error.message };
    }
    if (error instanceof ConflictError) {
      return { status: HttpStatus.CONFLICT, code: error.code, message: error.message };
    }
    if (error instanceof InvalidInputError) {
      return { status: HttpStatus.BAD_REQUEST, code: error.code, message: error.message };
    }
    if (error instanceof UnavailableError) {
      return { status: HttpStatus.SERVICE_UNAVAILABLE, code: error.code, message: error.message };
    }
    if (error instanceof HttpException) {
      const status = error.getStatus();
      return { status, code: HttpStatus[status] ?? 'HTTP_ERROR', message: error.message };
    }
    this.logger.error(describeError(error), error instanceof Error ? error.stack : undefined);
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong',
    };
  }
}
