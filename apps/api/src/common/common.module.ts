import { Global, Module } from '@nestjs/common';
import { loadEnv } from '../config/env';
import { AuditService } from './audit.service';
import { APP_ENV } from './config.token';
import { AuthGuard } from './guards/auth.guard';
import { CsrfGuard } from './guards/csrf.guard';
import { FeatureFlagGuard } from './guards/feature-flag.guard';
import { RolesGuard } from './guards/roles.guard';
import { HealthController } from './health.controller';
import { IdempotencyService } from './idempotency.service';
import { RateLimitGuard } from './rate-limiter/rate-limit.guard';
import { RateLimiterService } from './rate-limiter/rate-limiter.service';
import { StorageService } from './storage.service';

@Global()
@Module({
  controllers: [HealthController],
  providers: [
    {
      provide: APP_ENV,
      useFactory: () => loadEnv(),
    },
    RateLimiterService,
    RateLimitGuard,
    AuthGuard,
    RolesGuard,
    CsrfGuard,
    FeatureFlagGuard,
    AuditService,
    IdempotencyService,
    StorageService,
  ],
  exports: [
    APP_ENV,
    RateLimiterService,
    RateLimitGuard,
    AuthGuard,
    RolesGuard,
    CsrfGuard,
    FeatureFlagGuard,
    AuditService,
    IdempotencyService,
    StorageService,
  ],
})
export class CommonModule {}
