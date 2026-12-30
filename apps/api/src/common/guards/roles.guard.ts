import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { GlobalRole } from '@sos/shared';
import type { Request } from 'express';
import type { AppEnv } from '../../config/env';
import type { AuthContext } from '../auth-context';
import { APP_ENV } from '../config.token';
import { AppException } from '../errors/app.exception';

export const ROLES_KEY = 'required_roles';
export const REQUIRE_MFA_KEY = 'require_mfa';

export const Roles = (...roles: GlobalRole[]) => SetMetadata(ROLES_KEY, roles);
export const RequireMfa = () => SetMetadata(REQUIRE_MFA_KEY, true);

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(APP_ENV) private readonly env: AppEnv,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<GlobalRole[] | undefined>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    const requireMfa = this.reflector.getAllAndOverride<boolean | undefined>(
      REQUIRE_MFA_KEY,
      [context.getHandler(), context.getClass()],
    );

    const req = context.switchToHttp().getRequest<Request & { auth?: AuthContext }>();
    const auth = req.auth;

    if (!auth) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        'UNAUTHENTICATED',
        'Authentification requise.',
      );
    }

    if (requiredRoles && requiredRoles.length > 0) {
      const hasRole = requiredRoles.some((role) => auth.roles.includes(role));
      if (!hasRole) {
        throw new AppException(
          HttpStatus.FORBIDDEN,
          'FORBIDDEN',
          'Vous n’avez pas les droits nécessaires pour cette action.',
        );
      }
    }

    if (requireMfa && this.env.ENFORCE_ADMIN_MFA && !auth.mfaVerifiedAt) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        'MFA_REQUIRED',
        'Validation MFA requise pour cette action sensible.',
      );
    }

    return true;
  }
}
