import { timingSafeEqual } from 'node:crypto';
import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { AppEnv } from '../../config/env';
import { APP_ENV } from '../config.token';
import { AppException } from '../errors/app.exception';

export const SKIP_CSRF_KEY = 'skip_csrf';
export const SkipCsrf = () => SetMetadata(SKIP_CSRF_KEY, true);

const MUTATING_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(APP_ENV) private readonly env: AppEnv,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const skip = this.reflector.getAllAndOverride<boolean | undefined>(
      SKIP_CSRF_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (skip) {
      return true;
    }

    const req = context.switchToHttp().getRequest<Request>();
    if (!MUTATING_METHODS.has(req.method.toUpperCase())) {
      return true;
    }

    // Si authentifié par cookie de session, le jeton CSRF est obligatoire
    const sessionCookie = req.cookies?.[this.env.COOKIE_NAME];
    if (!sessionCookie) {
      return true;
    }

    const csrfCookie = req.cookies?.[this.env.CSRF_COOKIE_NAME];
    const csrfHeaderRaw = req.headers['x-csrf-token'];
    const csrfHeader = Array.isArray(csrfHeaderRaw) ? csrfHeaderRaw[0] : csrfHeaderRaw;

    if (
      !csrfCookie ||
      !csrfHeader ||
      typeof csrfCookie !== 'string' ||
      typeof csrfHeader !== 'string'
    ) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        'FORBIDDEN',
        'Jeton CSRF manquant ou invalide.',
      );
    }

    const a = Buffer.from(csrfCookie, 'utf8');
    const b = Buffer.from(csrfHeader, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        'FORBIDDEN',
        'Jeton CSRF manquant ou invalide.',
      );
    }

    return true;
  }
}
