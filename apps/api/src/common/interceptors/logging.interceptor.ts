import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';
import { redactPii } from '../redaction';

@Injectable()
export class PiiRedactingLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request & { requestId?: string }>();
    const res = http.getResponse<Response>();
    const start = Date.now();

    return next.handle().pipe(
      tap({
        next: () => {
          const durationMs = Date.now() - start;
          const entry = redactPii({
            requestId: req.requestId ?? 'unknown',
            method: req.method,
            path: req.originalUrl?.split('?')[0] ?? req.url,
            statusCode: res.statusCode,
            durationMs,
          });
          if (process.env.NODE_ENV !== 'test') {
            this.logger.log(JSON.stringify(entry));
          }
        },
        error: (err: unknown) => {
          const durationMs = Date.now() - start;
          const entry = redactPii({
            requestId: req.requestId ?? 'unknown',
            method: req.method,
            path: req.originalUrl?.split('?')[0] ?? req.url,
            statusCode: res.statusCode,
            durationMs,
            errorName: err instanceof Error ? err.name : 'UnknownError',
          });
          if (process.env.NODE_ENV !== 'test') {
            this.logger.warn(JSON.stringify(entry));
          }
        },
      }),
    );
  }
}
