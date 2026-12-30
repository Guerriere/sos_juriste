import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  buildVerifiedBadge,
  type CreateUnavailabilityInput,
  type KycStatus,
  type UpdateProProfileInput,
} from '@sos/shared';
import type { AppEnv } from '../config/env';
import type { AuthContext } from '../common/auth-context';
import { APP_ENV } from '../common/config.token';
import { AppException } from '../common/errors/app.exception';
import { PrismaService } from '../prisma/prisma.service';

export function computeProfileVersion(updatedAt: Date): number {
  return Math.max(1, updatedAt.getTime());
}

@Injectable()
export class ProProfileService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(APP_ENV) private readonly env: AppEnv,
  ) {}

  private async loadProfileByUserId(userId: string) {
    const profile = await this.prisma.professionalProfile.findUnique({
      where: { userId },
      include: {
        kycDossier: {
          select: { status: true, validUntil: true, publicNote: true },
        },
        specialties: {
          include: {
            specialty: {
              select: { id: true, slug: true, nameFr: true, nameEn: true },
            },
          },
        },
        zones: {
          include: {
            city: {
              select: { id: true, code: true, nameFr: true, nameEn: true, region: true },
            },
          },
        },
        unavailabilities: {
          orderBy: { startsAt: 'asc' },
        },
      },
    });

    if (!profile) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        'NOT_FOUND',
        'Profil professionnel introuvable.',
      );
    }

    return profile;
  }

  private formatProfileResponse(
    profile: Awaited<ReturnType<ProProfileService['loadProfileByUserId']>>,
  ) {
    const kycStatus: KycStatus = (profile.kycDossier?.status as KycStatus) ?? 'INCOMPLET';
    const verifiedBadge = buildVerifiedBadge({
      kycStatus,
      verifiedAt: profile.verifiedAt ? profile.verifiedAt.toISOString() : null,
      validUntil: profile.kycDossier?.validUntil
        ? profile.kycDossier.validUntil.toISOString()
        : profile.verifiedExpiresAt
          ? profile.verifiedExpiresAt.toISOString()
          : null,
      publicNote: profile.kycDossier?.publicNote ?? null,
    });

    return {
      id: profile.id,
      slug: profile.slug,
      displayName: profile.displayName,
      profession: profile.profession,
      barAssociation: profile.barAssociation,
      barNumber: profile.barNumber,
      oathDate: profile.oathDate ? profile.oathDate.toISOString() : null,
      bioFr: profile.bioFr,
      bioEn: profile.bioEn,
      languages: profile.languages,
      consultationModes: profile.consultationModes,
      indicativeFeeMinXaf: profile.indicativeFeeMinXaf,
      indicativeFeeMaxXaf: profile.indicativeFeeMaxXaf,
      indicativeFeeNote: profile.indicativeFeeNote,
      yearsExperience: profile.yearsExperience,
      availabilityStatus: profile.availabilityStatus,
      availabilityUntil: profile.availabilityUntil
        ? profile.availabilityUntil.toISOString()
        : null,
      acceptingNewRequests: profile.acceptingNewRequests,
      isPubliclyListed: profile.isPubliclyListed,
      kycStatus,
      verifiedBadge,
      specialties: profile.specialties.map((s) => ({
        ...s.specialty,
        isPrimary: s.isPrimary,
      })),
      cities: profile.zones.map((z) => ({
        ...z.city,
        isPrimary: z.isPrimary,
      })),
      unavailabilities: profile.unavailabilities.map((u) => ({
        id: u.id,
        startsAt: u.startsAt.toISOString(),
        endsAt: u.endsAt.toISOString(),
        reasonPublic: u.reasonPublic,
        noteInternal: u.noteInternal,
        createdAt: u.createdAt.toISOString(),
      })),
      version: computeProfileVersion(profile.updatedAt),
    };
  }

  async getMyProfile(auth: AuthContext) {
    const profile = await this.loadProfileByUserId(auth.userId);
    return this.formatProfileResponse(profile);
  }

  async updateMyProfile(auth: AuthContext, input: UpdateProProfileInput) {
    if (
      input.isPubliclyListed === true &&
      (this.env.ENFORCE_ADMIN_MFA || this.env.NODE_ENV === 'production') &&
      !auth.mfaVerifiedAt
    ) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        'MFA_REQUIRED',
        'La validation MFA est obligatoire pour publier votre profil dans l’annuaire.',
      );
    }

    if (input.specialtyIds && input.specialtyIds.length > 0) {
      const uniqueIds = [...new Set(input.specialtyIds)];
      const found = await this.prisma.specialty.findMany({
        where: { id: { in: uniqueIds }, isActive: true },
        select: { id: true },
      });
      if (found.length !== uniqueIds.length) {
        throw new AppException(
          HttpStatus.BAD_REQUEST,
          'VALIDATION_ERROR',
          'Une ou plusieurs spécialités sélectionnées sont invalides.',
        );
      }
    }

    if (input.cityIds && input.cityIds.length > 0) {
      const uniqueIds = [...new Set(input.cityIds)];
      const found = await this.prisma.city.findMany({
        where: { id: { in: uniqueIds }, isActive: true },
        select: { id: true },
      });
      if (found.length !== uniqueIds.length) {
        throw new AppException(
          HttpStatus.BAD_REQUEST,
          'VALIDATION_ERROR',
          'Une ou plusieurs villes sélectionnées sont invalides.',
        );
      }
    }

    const existing = await this.loadProfileByUserId(auth.userId);
    const currentVersion = computeProfileVersion(existing.updatedAt);

    if (input.version !== currentVersion) {
      throw new AppException(
        HttpStatus.CONFLICT,
        'OPTIMISTIC_LOCK_CONFLICT',
        'Le profil a été modifié entre-temps. Veuillez recharger la page.',
      );
    }

    const nextUpdatedAt = new Date(
      Math.max(Date.now(), existing.updatedAt.getTime() + 1),
    );

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.professionalProfile.updateMany({
        where: {
          id: existing.id,
          updatedAt: existing.updatedAt,
        },
        data: {
          ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
          ...(input.barAssociation !== undefined ? { barAssociation: input.barAssociation } : {}),
          ...(input.barNumber !== undefined ? { barNumber: input.barNumber } : {}),
          ...(input.oathDate !== undefined
            ? { oathDate: input.oathDate ? new Date(input.oathDate) : null }
            : {}),
          ...(input.bioFr !== undefined ? { bioFr: input.bioFr } : {}),
          ...(input.bioEn !== undefined ? { bioEn: input.bioEn } : {}),
          ...(input.languages !== undefined ? { languages: input.languages } : {}),
          ...(input.consultationModes !== undefined
            ? { consultationModes: input.consultationModes }
            : {}),
          ...(input.indicativeFeeMinXaf !== undefined
            ? { indicativeFeeMinXaf: input.indicativeFeeMinXaf }
            : {}),
          ...(input.indicativeFeeMaxXaf !== undefined
            ? { indicativeFeeMaxXaf: input.indicativeFeeMaxXaf }
            : {}),
          ...(input.indicativeFeeNote !== undefined
            ? { indicativeFeeNote: input.indicativeFeeNote }
            : {}),
          ...(input.yearsExperience !== undefined
            ? { yearsExperience: input.yearsExperience }
            : {}),
          ...(input.availabilityStatus !== undefined
            ? { availabilityStatus: input.availabilityStatus }
            : {}),
          ...(input.availabilityUntil !== undefined
            ? {
                availabilityUntil: input.availabilityUntil
                  ? new Date(input.availabilityUntil)
                  : null,
              }
            : {}),
          ...(input.acceptingNewRequests !== undefined
            ? { acceptingNewRequests: input.acceptingNewRequests }
            : {}),
          ...(input.isPubliclyListed !== undefined
            ? { isPubliclyListed: input.isPubliclyListed }
            : {}),
          updatedAt: nextUpdatedAt,
        },
      });

      if (updated.count === 0) {
        throw new AppException(
          HttpStatus.CONFLICT,
          'OPTIMISTIC_LOCK_CONFLICT',
          'Le profil a été modifié entre-temps. Veuillez recharger la page.',
        );
      }

      if (input.specialtyIds !== undefined) {
        await tx.professionalSpecialty.deleteMany({
          where: { profileId: existing.id },
        });
        if (input.specialtyIds.length > 0) {
          await tx.professionalSpecialty.createMany({
            data: input.specialtyIds.map((specialtyId, idx) => ({
              profileId: existing.id,
              specialtyId,
              isPrimary: input.primarySpecialtyId
                ? specialtyId === input.primarySpecialtyId
                : idx === 0,
            })),
          });
        }
      }

      if (input.cityIds !== undefined) {
        await tx.professionalZone.deleteMany({
          where: { profileId: existing.id },
        });
        if (input.cityIds.length > 0) {
          await tx.professionalZone.createMany({
            data: input.cityIds.map((cityId, idx) => ({
              profileId: existing.id,
              cityId,
              isPrimary: input.primaryCityId ? cityId === input.primaryCityId : idx === 0,
            })),
          });
        }
      }
    });

    const refreshed = await this.loadProfileByUserId(auth.userId);
    return this.formatProfileResponse(refreshed);
  }

  async addUnavailability(auth: AuthContext, input: CreateUnavailabilityInput) {
    const profile = await this.loadProfileByUserId(auth.userId);

    const created = await this.prisma.professionalUnavailability.create({
      data: {
        profileId: profile.id,
        startsAt: new Date(input.startsAt),
        endsAt: new Date(input.endsAt),
        reasonPublic: input.reasonPublic ?? null,
        noteInternal: input.noteInternal ?? null,
      },
    });

    return {
      id: created.id,
      startsAt: created.startsAt.toISOString(),
      endsAt: created.endsAt.toISOString(),
      reasonPublic: created.reasonPublic,
      noteInternal: created.noteInternal,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async removeUnavailability(auth: AuthContext, unavailabilityId: string): Promise<void> {
    const profile = await this.loadProfileByUserId(auth.userId);

    const existing = await this.prisma.professionalUnavailability.findFirst({
      where: {
        id: unavailabilityId,
        profileId: profile.id,
      },
    });

    if (!existing) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        'NOT_FOUND',
        'Indisponibilité introuvable.',
      );
    }

    await this.prisma.professionalUnavailability.delete({
      where: { id: existing.id },
    });
  }
}
