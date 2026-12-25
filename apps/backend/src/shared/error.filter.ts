import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { SteamApiError } from '../steam/application/steam-gateway.ts';
import { AppError, describeError } from './errors.ts';

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('Http');

  catch(error: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const { status, code, message } = this.describe(error);
    response.status(status).json({ error: { code, message } });
  }

  private describe(error: unknown): { status: number; code: string; message: string } {
    if (error instanceof AppError) return error;
    if (error instanceof SteamApiError) {
      this.logger.warn({ event: 'steam_request_failed', reason: describeError(error) });
      return {
        status: HttpStatus.SERVICE_UNAVAILABLE,
        code: 'STEAM_UNAVAILABLE',
        message: 'Steam is not answering. Try again in a moment.',
      };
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
