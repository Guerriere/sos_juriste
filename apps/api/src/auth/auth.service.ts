import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  type AuthMeResponse,
  type AuthUser,
  type GlobalRole,
  type OtpChannel,
  type OtpPurpose,
  type OtpRequestInput,
  type OtpVerifyInput,
  type RegisterInput,
} from '@sos/shared';
import type { AppEnv } from '../config/env';
import { AuditService } from '../common/audit.service';
import type { AuthContext } from '../common/auth-context';
import { APP_ENV } from '../common/config.token';
import { AppException } from '../common/errors/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { OtpMailerService } from './otp-mailer.service';
import {
  decryptMfaSecret,
  encryptMfaSecret,
  generateBase32Secret,
  verifyTotpCodeWithStep,
} from './totp.util';

export const MFA_PENDING_COOKIE = 'sos_mfa_pending';

interface PendingMfaPayload {
  secret: string;
  userId: string;
  sessionId: string;
  exp: number;
}

function slugifyName(firstName: string, lastName: string): string {
  const base = `${firstName} ${lastName}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const suffix = randomBytes(3).toString('hex');
  return `${base || 'pro'}-${suffix}`;
}

@Injectable()
export class AuthService {
  private readonly lastUsedMfaStep = new Map<string, number>();

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(OtpMailerService) private readonly otpMailer: OtpMailerService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(APP_ENV) private readonly env: AppEnv,
  ) {}

  clearMfaReplayCache(): void {
    this.lastUsedMfaStep.clear();
  }

  private normalizeDestination(channel: OtpChannel, destination: string): string {
    return channel === 'EMAIL' ? destination.trim().toLowerCase() : destination.trim();
  }

  private computeOtpHmac(
    channel: OtpChannel,
    destination: string,
    purpose: OtpPurpose,
    code: string,
  ): string {
    return createHmac('sha256', this.env.OTP_HMAC_SECRET)
      .update(`${channel}:${destination}:${purpose}:${code}`)
      .digest('hex');
  }

  private async createAndDispatchOtp(params: {
    userId: string | null;
    channel: OtpChannel;
    destination: string;
    purpose: OtpPurpose;
    ipAddress: string;
  }): Promise<void> {
    const code = String(randomInt(100000, 1000000));
    const codeHash = this.computeOtpHmac(
      params.channel,
      params.destination,
      params.purpose,
      code,
    );
    const expiresAt = new Date(Date.now() + this.env.OTP_TTL_SECONDS * 1000);

    await this.prisma.otpChallenge.create({
      data: {
        userId: params.userId,
        channel: params.channel,
        destination: params.destination,
        purpose: params.purpose,
        codeHash,
        attempts: 0,
        maxAttempts: this.env.OTP_MAX_ATTEMPTS,
        ipAddress: params.ipAddress,
        expiresAt,
      },
    });

    await this.otpMailer.sendOtp({
      channel: params.channel,
      destination: params.destination,
      purpose: params.purpose,
      code,
    });
  }

  async register(
    input: RegisterInput,
    meta: { ipAddress: string; userAgent?: string; requestId?: string },
  ) {
    const neutralResponse = {
      registered: true,
      nextStep: 'VERIFY_EMAIL_OTP' as const,
      message: 'Vérifiez votre boîte e-mail pour valider votre inscription.',
    };

    const existingByEmail = await this.prisma.user.findUnique({
      where: { email: input.email },
      include: {
        roles: { where: { revokedAt: null } },
        professionalProfile: { select: { id: true } },
      },
    });
    if (existingByEmail) {
      if (
        existingByEmail.status === 'PENDING_VERIFICATION' &&
        !existingByEmail.emailVerifiedAt &&
        existingByEmail.deletedAt === null
      ) {
        await this.prisma.$transaction(async (tx) => {
          await tx.user.update({
            where: { id: existingByEmail.id },
            data: {
              firstName: input.firstName,
              lastName: input.lastName,
              preferredLocale: input.preferredLocale,
            },
          });

          const hasRole = existingByEmail.roles.some((r) => r.role === input.role);
          if (!hasRole) {
            await tx.userRoleAssignment.create({
              data: { userId: existingByEmail.id, role: input.role },
            });
          }

          if (
            input.role === 'PROFESSIONNEL' &&
            !existingByEmail.professionalProfile
          ) {
            const profile = await tx.professionalProfile.create({
              data: {
                userId: existingByEmail.id,
                slug: slugifyName(input.firstName, input.lastName),
                displayName: `${input.firstName} ${input.lastName}`,
                profession: 'AVOCAT',
                isPubliclyListed: false,
                isVerified: false,
                subscriptionTier: 'NONE',
              },
            });
            await tx.kycDossier.create({
              data: {
                professionalProfileId: profile.id,
                status: 'INCOMPLET',
              },
            });
          }
        });

        await this.createAndDispatchOtp({
          userId: existingByEmail.id,
          channel: 'EMAIL',
          destination: input.email,
          purpose: 'VERIFY_EMAIL',
          ipAddress: meta.ipAddress,
        });
      }
      // Anti-énumération : réponse identique sans divulguer l'existence du compte
      return neutralResponse;
    }

    if (input.phone) {
      const existingByPhone = await this.prisma.user.findUnique({
        where: { phone: input.phone },
        select: { id: true },
      });
      if (existingByPhone) {
        return neutralResponse;
      }
    }

    const createdUser = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          phone: input.phone ?? null,
          firstName: input.firstName,
          lastName: input.lastName,
          preferredLocale: input.preferredLocale,
          status: 'PENDING_VERIFICATION',
        },
      });

      await tx.userRoleAssignment.create({
        data: {
          userId: user.id,
          role: input.role,
        },
      });

      const currentDocs = await tx.legalDocumentVersion.findMany({
        where: {
          isCurrent: true,
          type: { in: ['CGU', 'PRIVACY_POLICY'] },
        },
      });
      const cguDoc = currentDocs.find((d) => d.type === 'CGU');
      const privacyDoc = currentDocs.find((d) => d.type === 'PRIVACY_POLICY');

      await tx.consent.createMany({
        data: [
          {
            userId: user.id,
            purpose: 'CGU',
            legalDocumentVersionId: cguDoc?.id ?? null,
            granted: true,
            contextType: 'SIGNUP',
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent ?? null,
          },
          {
            userId: user.id,
            purpose: 'PRIVACY_POLICY',
            legalDocumentVersionId: privacyDoc?.id ?? null,
            granted: true,
            contextType: 'SIGNUP',
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent ?? null,
          },
        ],
      });

      if (input.role === 'PROFESSIONNEL') {
        const profile = await tx.professionalProfile.create({
          data: {
            userId: user.id,
            slug: slugifyName(input.firstName, input.lastName),
            displayName: `${input.firstName} ${input.lastName}`,
            profession: 'AVOCAT',
            isPubliclyListed: false,
            isVerified: false,
            subscriptionTier: 'NONE',
          },
        });

        await tx.kycDossier.create({
          data: {
            professionalProfileId: profile.id,
            status: 'INCOMPLET',
          },
        });
      }

      await this.audit.log(
        {
          actorUserId: user.id,
          actorRole: input.role,
          action: 'USER_REGISTERED',
          resourceType: 'User',
          resourceId: user.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
          metadata: { role: input.role },
        },
        tx,
      );

      return user;
    });

    await this.createAndDispatchOtp({
      userId: createdUser.id,
      channel: 'EMAIL',
      destination: input.email,
      purpose: 'VERIFY_EMAIL',
      ipAddress: meta.ipAddress,
    });

    return neutralResponse;
  }

  async requestOtp(input: OtpRequestInput, ipAddress: string) {
    const destination = this.normalizeDestination(input.channel, input.destination);

    const user =
      input.channel === 'EMAIL'
        ? await this.prisma.user.findUnique({ where: { email: destination } })
        : await this.prisma.user.findUnique({ where: { phone: destination } });

    if (
      user &&
      user.deletedAt === null &&
      user.status !== 'SUSPENDED' &&
      user.status !== 'DEACTIVATED' &&
      user.status !== 'ANONYMIZED'
    ) {
      await this.createAndDispatchOtp({
        userId: user.id,
        channel: input.channel,
        destination,
        purpose: input.purpose,
        ipAddress,
      });
    }

    return {
      accepted: true,
      channel: input.channel,
      expiresInSeconds: this.env.OTP_TTL_SECONDS,
      message:
        'Si un compte correspond ou peut être créé, un code de vérification a été envoyé.',
    };
  }

  async verifyOtp(
    input: OtpVerifyInput,
    meta: { ipAddress: string; userAgent?: string; requestId?: string },
  ) {
    const destination = this.normalizeDestination(input.channel, input.destination);
    const now = new Date();

    const challenge = await this.prisma.otpChallenge.findFirst({
      where: {
        channel: input.channel,
        destination,
        purpose: input.purpose,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (
      !challenge ||
      challenge.expiresAt <= now ||
      challenge.attempts >= challenge.maxAttempts
    ) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        'UNAUTHENTICATED',
        'Code de vérification invalide ou expiré.',
      );
    }

    const expectedHash = this.computeOtpHmac(
      input.channel,
      destination,
      input.purpose,
      input.code,
    );
    const a = Buffer.from(challenge.codeHash, 'hex');
    const b = Buffer.from(expectedHash, 'hex');
    const matches = a.length === b.length && timingSafeEqual(a, b);

    if (!matches) {
      await this.prisma.otpChallenge.updateMany({
        where: {
          id: challenge.id,
          consumedAt: null,
          attempts: { lt: challenge.maxAttempts },
        },
        data: { attempts: { increment: 1 } },
      });
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        'UNAUTHENTICATED',
        'Code de vérification invalide ou expiré.',
      );
    }

    const user =
      input.channel === 'EMAIL'
        ? await this.prisma.user.findUnique({
            where: { email: destination },
            include: {
              roles: { where: { revokedAt: null } },
              professionalProfile: { select: { id: true } },
            },
          })
        : await this.prisma.user.findUnique({
            where: { phone: destination },
            include: {
              roles: { where: { revokedAt: null } },
              professionalProfile: { select: { id: true } },
            },
          });

    if (
      !user ||
      user.deletedAt !== null ||
      user.status === 'SUSPENDED' ||
      user.status === 'DEACTIVATED' ||
      user.status === 'ANONYMIZED'
    ) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        'UNAUTHENTICATED',
        'Code de vérification invalide ou expiré.',
      );
    }

    const rawSessionToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawSessionToken).digest('hex');
    const csrfToken = randomBytes(24).toString('hex');
    const sessionExpiresAt = new Date(
      Date.now() + this.env.SESSION_TTL_HOURS * 60 * 60 * 1000,
    );

    const updatedUser = await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.otpChallenge.updateMany({
        where: {
          id: challenge.id,
          consumedAt: null,
          attempts: { lt: challenge.maxAttempts },
        },
        data: { consumedAt: now },
      });

      if (consumed.count === 0) {
        throw new AppException(
          HttpStatus.UNAUTHORIZED,
          'UNAUTHENTICATED',
          'Code de vérification invalide ou expiré.',
        );
      }

      const u = await tx.user.update({
        where: { id: user.id },
        data: {
          status: user.status === 'PENDING_VERIFICATION' ? 'ACTIVE' : user.status,
          emailVerifiedAt:
            input.channel === 'EMAIL' && !user.emailVerifiedAt
              ? now
              : user.emailVerifiedAt,
          phoneVerifiedAt:
            input.channel === 'PHONE' && !user.phoneVerifiedAt
              ? now
              : user.phoneVerifiedAt,
          lastLoginAt: now,
        },
        include: {
          roles: { where: { revokedAt: null } },
          professionalProfile: { select: { id: true } },
        },
      });

      await tx.session.create({
        data: {
          userId: u.id,
          tokenHash,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent ?? null,
          expiresAt: sessionExpiresAt,
        },
      });

      await this.audit.log(
        {
          actorUserId: u.id,
          actorRole: u.roles[0]?.role ?? null,
          action: 'USER_LOGGED_IN_OTP',
          resourceType: 'User',
          resourceId: u.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
          metadata: { channel: input.channel, purpose: input.purpose },
        },
        tx,
      );

      return u;
    });

    const roles = updatedUser.roles.map((r) => r.role as GlobalRole);
    const mfaRequired =
      updatedUser.mfaEnabled ||
      roles.includes('ADMIN_SOS') ||
      roles.includes('ADMIN_PLATEFORME');

    return {
      rawSessionToken,
      csrfToken,
      sessionExpiresAt,
      response: {
        authenticated: true,
        csrfToken,
        user: {
          id: updatedUser.id,
          email: updatedUser.email,
          phone: updatedUser.phone,
          firstName: updatedUser.firstName,
          lastName: updatedUser.lastName,
          preferredLocale: updatedUser.preferredLocale,
          roles,
          mfaEnabled: updatedUser.mfaEnabled,
          mfaRequired,
        },
      },
    };
  }

  /**
   * Resolves the optional session used by GET /auth/me.
   *
   * Only an absent or invalid session is anonymous. Database and other
   * operational errors intentionally propagate to the HTTP exception filter.
   */
  async getMeFromSessionToken(rawToken: unknown): Promise<AuthMeResponse> {
     if (typeof rawToken !== 'string' || rawToken.length === 0) {
       return { user: null };
     }

     const tokenHash = createHash('sha256').update(rawToken).digest('hex');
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

     const now = new Date();
     if (
       !session ||
       session.revokedAt !== null ||
       session.expiresAt <= now ||
       !session.user ||
       session.user.deletedAt !== null ||
       session.user.status !== 'ACTIVE'
     ) {
       return { user: null };
     }

     const roles = session.user.roles.map((r) => r.role as GlobalRole);
     const user: AuthUser = {
       id: session.user.id,
       email: session.user.email,
       phone: session.user.phone,
       firstName: session.user.firstName,
       lastName: session.user.lastName,
       preferredLocale: session.user.preferredLocale,
       roles,
       mfaEnabled: session.user.mfaEnabled,
       mfaRequired:
         session.user.mfaEnabled ||
         roles.includes('ADMIN_SOS') ||
         roles.includes('ADMIN_PLATEFORME'),
     };

     return {
       user,
       activeCabinetId: session.activeCabinetId,
       ...(roles.includes('PROFESSIONNEL') &&
       session.user.professionalProfile?.id
         ? { professionalProfileId: session.user.professionalProfile.id }
         : {}),
     };
  }

  async logout(auth: AuthContext): Promise<void> {
    await this.prisma.session.update({
      where: { id: auth.sessionId },
      data: { revokedAt: new Date(), revokeReason: 'USER_LOGOUT' },
    });
  }

  async listSessions(auth: AuthContext) {
    const now = new Date();
    const sessions = await this.prisma.session.findMany({
      where: {
        userId: auth.userId,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { lastSeenAt: 'desc' },
      select: {
        id: true,
        deviceLabel: true,
        userAgent: true,
        ipAddress: true,
        activeCabinetId: true,
        mfaVerifiedAt: true,
        lastSeenAt: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    return {
      items: sessions.map((s) => ({
        ...s,
        isCurrent: s.id === auth.sessionId,
      })),
    };
  }

  async revokeSession(auth: AuthContext, sessionId: string): Promise<void> {
    const session = await this.prisma.session.findFirst({
      where: {
        id: sessionId,
        userId: auth.userId,
        revokedAt: null,
      },
    });

    if (!session) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        'NOT_FOUND',
        'Session introuvable.',
      );
    }

    await this.prisma.session.update({
      where: { id: session.id },
      data: { revokedAt: new Date(), revokeReason: 'USER_REVOKED' },
    });
  }

  async enrollMfa(auth: AuthContext) {
    const user = await this.prisma.user.findUnique({
      where: { id: auth.userId },
      select: { id: true, email: true, mfaEnabled: true },
    });
    if (!user) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        'UNAUTHENTICATED',
        'Authentification requise.',
      );
    }

    if (user.mfaEnabled && !auth.mfaVerifiedAt) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        'MFA_REQUIRED',
        'Validation MFA requise avant de reconfigurer votre MFA.',
      );
    }

    const secret = generateBase32Secret(20);
    const pendingPayload: PendingMfaPayload = {
      secret,
      userId: auth.userId,
      sessionId: auth.sessionId,
      exp: Date.now() + 10 * 60 * 1000,
    };
    const pendingToken = encryptMfaSecret(
      JSON.stringify(pendingPayload),
      this.env.MFA_ENCRYPTION_KEY,
    );

    const label = encodeURIComponent(`SOS Juriste:${user.email ?? user.id}`);
    return {
      secret,
      otpauthUrl: `otpauth://totp/${label}?secret=${secret}&issuer=SOS%20Juriste`,
      pendingToken,
    };
  }

  async verifyMfa(auth: AuthContext, code: string, pendingToken?: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: auth.userId },
      select: { id: true, mfaSecretEncrypted: true, mfaEnabled: true },
    });

    if (!user) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        'UNAUTHENTICATED',
        'Authentification requise.',
      );
    }

    let secretToVerify: string;
    let isConfirmingEnrollment = false;

    if (pendingToken && (!user.mfaEnabled || auth.mfaVerifiedAt !== null)) {
      let parsed: PendingMfaPayload;
      try {
        const rawJson = decryptMfaSecret(pendingToken, this.env.MFA_ENCRYPTION_KEY);
        parsed = JSON.parse(rawJson) as PendingMfaPayload;
      } catch {
        throw new AppException(
          HttpStatus.UNAUTHORIZED,
          'UNAUTHENTICATED',
          'Session d’enrôlement MFA invalide.',
        );
      }

      if (
        parsed.userId !== auth.userId ||
        parsed.sessionId !== auth.sessionId ||
        parsed.exp <= Date.now()
      ) {
        throw new AppException(
          HttpStatus.UNAUTHORIZED,
          'UNAUTHENTICATED',
          'Session d’enrôlement MFA expirée ou invalide.',
        );
      }

      secretToVerify = parsed.secret;
      isConfirmingEnrollment = true;
    } else if (user.mfaEnabled && user.mfaSecretEncrypted) {
      secretToVerify = decryptMfaSecret(
        user.mfaSecretEncrypted,
        this.env.MFA_ENCRYPTION_KEY,
      );
    } else {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_ERROR',
        'MFA non initialisée pour ce compte.',
      );
    }

    const { valid, step } = verifyTotpCodeWithStep(secretToVerify, code);
    if (!valid || step === null) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        'UNAUTHENTICATED',
        'Code MFA invalide.',
      );
    }

    const lastStep = this.lastUsedMfaStep.get(auth.userId);
    if (lastStep !== undefined && step <= lastStep) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        'UNAUTHENTICATED',
        'Ce code MFA a déjà été utilisé. Veuillez attendre le prochain code.',
      );
    }
    this.lastUsedMfaStep.set(auth.userId, step);

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      if (isConfirmingEnrollment) {
        const encryptedSecret = encryptMfaSecret(
          secretToVerify,
          this.env.MFA_ENCRYPTION_KEY,
        );
        await tx.user.update({
          where: { id: user.id },
          data: {
            mfaSecretEncrypted: encryptedSecret,
            mfaEnabled: true,
            mfaEnforcedAt: user.mfaEnabled ? undefined : now,
          },
        });
      }
      await tx.session.update({
        where: { id: auth.sessionId },
        data: { mfaVerifiedAt: now },
      });
    });

    return {
      mfaVerified: true,
      verifiedAt: now.toISOString(),
      clearPendingCookie: isConfirmingEnrollment,
    };
  }
}
