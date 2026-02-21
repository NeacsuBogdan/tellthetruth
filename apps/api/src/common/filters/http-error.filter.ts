import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { statusToErrorCode } from '../http/status-to-error-code';
import type { RequestWithId } from '../http/request-with-id';
import { JsonLoggerService } from '../logging/json-logger.service';

interface ErrorPayload {
  code: string;
  message: string;
  details?: unknown;
  requestId: string;
}

@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  constructor(private readonly logger: JsonLoggerService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<RequestWithId>();
    const response = context.getResponse<Response>();
    const requestId = request.requestId ?? String(response.getHeader('x-request-id') ?? 'unknown');
    const path = request.originalUrl ?? request.url;

    const { status, payload } = this.formatException(exception, requestId);
    response.setHeader('x-request-id', requestId);

    this.logger.error(
      {
        requestId,
        status,
        code: payload.code,
        message: payload.message,
        method: request.method,
        path,
      },
      'HTTP',
    );

    response.status(status).json(payload);
  }

  private formatException(exception: unknown, requestId: string): {
    status: number;
    payload: ErrorPayload;
  } {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();

      if (typeof response === 'string') {
        return {
          status,
          payload: {
            code: statusToErrorCode(status),
            message: response,
            requestId,
          },
        };
      }

      if (response && typeof response === 'object') {
        const source = response as Record<string, unknown>;
        const rawMessage = source.message;
        const message =
          typeof rawMessage === 'string'
            ? rawMessage
            : Array.isArray(rawMessage)
              ? String(rawMessage[0] ?? 'Request failed.')
              : exception.message;

        return {
          status,
          payload: {
            code: typeof source.code === 'string' ? source.code : statusToErrorCode(status),
            message,
            ...(source.details !== undefined ? { details: source.details } : {}),
            requestId,
          },
        };
      }
    }

    if (exception instanceof Error) {
      return {
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        payload: {
          code: 'INTERNAL_SERVER_ERROR',
          message:
            process.env.NODE_ENV === 'production'
              ? 'Unexpected server error.'
              : exception.message || 'Unexpected server error.',
          requestId,
        },
      };
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      payload: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Unexpected server error.',
        requestId,
      },
    };
  }
}
