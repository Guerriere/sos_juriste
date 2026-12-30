import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AppEnv } from '../../config/env';
import { APP_ENV } from '../config.token';
import { AppException } from '../errors/app.exception';

export type FeatureFlagName =
  | 'BILLING_ENABLED'
  | 'CREDITS_ENABLED'
  | 'ESCROW_ENABLED'
  | 'AI_ENABLED'
  | 'VIDEO_CONSULTATION_ENABLED';

export const FEATURE_FLAG_KEY = 'required_feature_flag';
export const RequireFeatureFlag = (flag: FeatureFlagName) =>
  SetMetadata(FEATURE_FLAG_KEY, flag);

@Injectable()
export class FeatureFlagGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(APP_ENV) private readonly env: AppEnv,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const flag = this.reflector.getAllAndOverride<FeatureFlagName | undefined>(
      FEATURE_FLAG_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!flag) {
      return true;
    }

    if (!this.env[flag]) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        'FEATURE_DISABLED',
        'Cette fonctionnalité est désactivée.',
      );
    }

    return true;
  }
}
