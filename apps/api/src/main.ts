import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';

// Charge le fichier .env racine ou local s'il existe (Node 22+)
for (const envPath of [resolve(process.cwd(), '../../.env'), resolve(process.cwd(), '.env')]) {
  if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath);
    break;
  }
}
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { APP_ENV } from './common/config.token';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { PiiRedactingLoggingInterceptor } from './common/interceptors/logging.interceptor';
import type { AppEnv } from './config/env';

export function configureApp(
  app: INestApplication & NestExpressApplication,
  env: AppEnv,
): void {
  // Trust proxy strict (nombre exact de proxies, jamais `true` aveugle)
  app.set('trust proxy', env.TRUST_PROXY_HOPS);

  app.setGlobalPrefix('api/v1');

  app.use(cookieParser());

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'none'"],
        },
      },
      referrerPolicy: { policy: 'no-referrer' },
      xContentTypeOptions: true,
    }),
  );

  app.use((req: Request & { requestId?: string }, res: Response, next: NextFunction) => {
    const incomingId = req.headers['x-request-id'];
    const requestId =
      typeof incomingId === 'string' && incomingId.trim().length > 0
        ? incomingId.trim().slice(0, 64)
        : randomUUID();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.enableCors({
    origin: env.APP_ORIGIN,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-CSRF-Token',
      'Idempotency-Key',
      'X-Request-Id',
    ],
  });

  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new PiiRedactingLoggingInterceptor());
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  const env = app.get<AppEnv>(APP_ENV);
  configureApp(app, env);
  await app.listen(env.PORT);
}

if (require.main === module) {
  void bootstrap();
}
