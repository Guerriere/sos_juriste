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
import { extractRealIp } from '../ip.util';
import { RateLimiterService } from './rate-limiter.service';

export const RATE_LIMIT_KEY = 'rate_limit_options';

export interface RateLimitOptions {
  keyPrefix: string;
  max: number;
  windowMs: number;
  keyBy?: 'ip' | 'ip+destination' | 'user';
}

export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT_KEY, options);

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(RateLimiterService) private readonly rateLimiter: RateLimiterService,
    @Inject(APP_ENV) private readonly env: AppEnv,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const options = this.reflector.getAllAndOverride<RateLimitOptions | undefined>(
      RATE_LIMIT_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!options) {
      return true;
    }

    const req = context.switchToHttp().getRequest<
      Request & { auth?: { userId?: string } }
    >();
    const realIp = extractRealIp(req, this.env.TRUST_PROXY_HOPS);

    let key = `${options.keyPrefix}:ip:${realIp}`;
    if (options.keyBy === 'ip+destination') {
      const dest =
        typeof req.body?.destination === 'string'
          ? req.body.destination.trim().toLowerCase()
          : 'none';
      key = `${options.keyPrefix}:ip:${realIp}:dest:${dest}`;
    } else if (options.keyBy === 'user' && req.auth?.userId) {
      key = `${options.keyPrefix}:user:${req.auth.userId}`;
    }

    const allowed = this.rateLimiter.consume(key, options.max, options.windowMs);
    if (!allowed) {
      throw new AppException(
        HttpStatus.TOO_MANY_REQUESTS,
        'RATE_LIMITED',
        'Trop de tentatives. Veuillez réessayer dans quelques minutes.',
      );
    }

    return true;
  }
}
