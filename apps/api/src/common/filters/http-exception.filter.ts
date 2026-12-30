import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { ApiErrorResponse, FieldValidationError, StandardErrorCode } from '@sos/shared';
import type { Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppException } from '../errors/app.exception';
import { redactString } from '../redaction';

function mapHttpStatusToCode(status: number): StandardErrorCode {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return 'VALIDATION_ERROR';
    case HttpStatus.UNAUTHORIZED:
      return 'UNAUTHENTICATED';
    case HttpStatus.FORBIDDEN:
      return 'FORBIDDEN';
    case HttpStatus.NOT_FOUND:
      return 'NOT_FOUND';
    case HttpStatus.CONFLICT:
      return 'CONFLICT';
    case HttpStatus.PAYLOAD_TOO_LARGE:
      return 'FILE_TOO_LARGE';
    case HttpStatus.UNSUPPORTED_MEDIA_TYPE:
      return 'FILE_TYPE_NOT_ALLOWED';
    case HttpStatus.TOO_MANY_REQUESTS:
      return 'RATE_LIMITED';
    default:
      return 'INTERNAL_ERROR';
  }
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request & { requestId?: string }>();
    const res = ctx.getResponse<Response>();
    const requestId = req.requestId ?? 'unknown';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: StandardErrorCode = 'INTERNAL_ERROR';
    let message = 'Une erreur interne est survenue.';
    let details: FieldValidationError[] | undefined;

    if (exception instanceof AppException) {
      status = exception.getStatus();
      code = exception.code;
      message = redactString(exception.message);
      details = exception.details;
    } else if (exception instanceof ZodError) {
      status = HttpStatus.BAD_REQUEST;
      code = 'VALIDATION_ERROR';
      message = 'Les données fournies sont invalides.';
      details = exception.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        code: issue.code,
        message: redactString(issue.message),
      }));
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      code = mapHttpStatusToCode(status);
      const response = exception.getResponse();
      if (typeof response === 'string') {
        message = redactString(response);
      } else if (response && typeof response === 'object' && 'message' in response) {
        const rawMsg = (response as { message?: unknown }).message;
        message = Array.isArray(rawMsg)
          ? redactString(String(rawMsg[0] ?? 'Requête invalide.'))
          : redactString(String(rawMsg ?? 'Requête invalide.'));
      }
    }

    const body: ApiErrorResponse = {
      error: {
        code,
        message,
        requestId,
        ...(details && details.length > 0 ? { details } : {}),
      },
    };

    res.status(status).json(body);
  }
}
