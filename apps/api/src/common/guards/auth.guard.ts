import { createHash } from 'node:crypto';
import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import type { GlobalRole } from '@sos/shared';
import type { Request } from 'express';
import type { AppEnv } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthContext } from '../auth-context';
import { APP_ENV } from '../config.token';
import { AppException } from '../errors/app.exception';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(APP_ENV) private readonly env: AppEnv,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<
      Request & { auth?: AuthContext }
    >();

    const rawToken = req.cookies?.[this.env.COOKIE_NAME];
    if (!rawToken || typeof rawToken !== 'string') {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        'UNAUTHENTICATED',
        'Authentification requise.',
      );
    }

    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const now = new Date();

    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            roles: { where: { revokedAt: null } },
            professionalProfile: { select: { id: true } },
          },
        },
      },
    });

    if (
      !session ||
      session.revokedAt !== null ||
      session.expiresAt <= now ||
      !session.user ||
      session.user.deletedAt !== null ||
      session.user.status !== 'ACTIVE'
    ) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        'UNAUTHENTICATED',
        'Session invalide ou expirée.',
      );
    }

    req.auth = {
      userId: session.user.id,
      sessionId: session.id,
      roles: session.user.roles.map((r) => r.role as GlobalRole),
      activeCabinetId: session.activeCabinetId,
      professionalProfileId: session.user.professionalProfile?.id ?? null,
      mfaEnabled: session.user.mfaEnabled,
      mfaVerifiedAt: session.mfaVerifiedAt,
    };

    return true;
  }
}
