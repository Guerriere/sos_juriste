import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  buildVerifiedBadge,
  type CityRefDto,
  type ConsultationMode,
  type KycStatus,
  type Locale,
  type PaginatedResponse,
  type ProfessionType,
  type PublicDirectoryQueryInput,
  type PublicProfessionalCardDto,
  type PublicProfessionalDetailDto,
  type PublicReferentialsDto,
  type SpecialtyRefDto,
} from '@sos/shared';
import { AppException } from '../common/errors/app.exception';
import { PrismaService } from '../prisma/prisma.service';

const EXCLUDED_KYC_STATUSES = new Set<string>(['EXPIRE', 'SUSPENDU', 'REJETE']);

const ALL_PROFESSIONS: ProfessionType[] = [
  'AVOCAT',
  'HUISSIER',
  'NOTAIRE',
  'EXPERT_COMPTABLE',
  'FISCALISTE',
  'JURISTE_CONSEIL',
];

export function normalizeForSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

@Injectable()
export class PublicDirectoryService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async getReferentials(): Promise<PublicReferentialsDto> {
    const [cities, specialties] = await Promise.all([
      this.prisma.city.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
        select: { id: true, code: true, nameFr: true, nameEn: true, region: true },
      }),
      this.prisma.specialty.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
        select: { id: true, slug: true, nameFr: true, nameEn: true },
      }),
    ]);

    return {
      cities,
      specialties,
      professions: ALL_PROFESSIONS,
    };
  }

  private isPubliclyVisible(profile: {
    isPubliclyListed: boolean;
    user: { status: string; deletedAt: Date | null };
    kycDossier: { status: string; validUntil: Date | null } | null;
  }): boolean {
    if (!profile.isPubliclyListed) return false;
    if (profile.user.deletedAt !== null || profile.user.status !== 'ACTIVE') return false;
    if (profile.kycDossier && EXCLUDED_KYC_STATUSES.has(profile.kycDossier.status)) {
      return false;
    }
    return true;
  }

  private mapToCard(
    profile: {
      id: string;
      slug: string;
      displayName: string;
      profession: string;
      barAssociation: string | null;
      languages: string[];
      consultationModes: string[];
      indicativeFeeMinXaf: number | null;
      indicativeFeeMaxXaf: number | null;
      availabilityStatus: string;
      availabilityUntil: Date | null;
      acceptingNewRequests: boolean;
      ratingAverage: unknown;
      reviewCount: number;
      avatarObjectKey: string | null;
      verifiedAt: Date | null;
      verifiedExpiresAt: Date | null;
      kycDossier: {
        status: string;
        validUntil: Date | null;
        publicNote: string | null;
      } | null;
      specialties: Array<{ specialty: SpecialtyRefDto }>;
      zones: Array<{ city: CityRefDto }>;
    },
    now: Date,
  ): PublicProfessionalCardDto {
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
      now,
    });

    const hasReviews = profile.reviewCount > 0;
    const avgNumber =
      hasReviews && profile.ratingAverage !== null && profile.ratingAverage !== undefined
        ? Number(profile.ratingAverage)
        : null;

    return {
      id: profile.id,
      slug: profile.slug,
      displayName: profile.displayName,
      profession: profile.profession as ProfessionType,
      barAssociation: profile.barAssociation,
      specialties: profile.specialties.map((s) => s.specialty),
      cities: profile.zones.map((z) => z.city),
      languages: profile.languages as Locale[],
      consultationModes: profile.consultationModes as ConsultationMode[],
      indicativeFeeMinXaf: profile.indicativeFeeMinXaf,
      indicativeFeeMaxXaf: profile.indicativeFeeMaxXaf,
      availabilityStatus: profile.availabilityStatus as PublicProfessionalCardDto['availabilityStatus'],
      availabilityUntil: profile.availabilityUntil
        ? profile.availabilityUntil.toISOString()
        : null,
      acceptingNewRequests: profile.acceptingNewRequests,
      rating: {
        hasReviews,
        average: avgNumber,
        reviewCount: profile.reviewCount,
      },
      verifiedBadge,
      avatarUrl: profile.avatarObjectKey ? `/api/v1/public/avatars/${profile.id}` : null,
      isSponsored: false,
    };
  }

  async searchProfessionals(
    query: PublicDirectoryQueryInput,
  ): Promise<PaginatedResponse<PublicProfessionalCardDto>> {
    const now = new Date();
    const pageSize = Math.min(query.pageSize ?? 12, 24);
    const page = Math.max(query.page ?? 1, 1);

    const candidates = await this.prisma.professionalProfile.findMany({
      where: {
        isPubliclyListed: true,
        user: {
          status: 'ACTIVE',
          deletedAt: null,
        },
        ...(query.profession ? { profession: query.profession } : {}),
        ...(query.acceptingOnly ? { acceptingNewRequests: true } : {}),
        ...(query.language ? { languages: { has: query.language } } : {}),
        ...(query.mode ? { consultationModes: { has: query.mode } } : {}),
        ...(query.maxFeeXaf !== undefined
          ? { indicativeFeeMinXaf: { lte: query.maxFeeXaf } }
          : {}),
        ...(query.specialtySlug
          ? { specialties: { some: { specialty: { slug: query.specialtySlug } } } }
          : {}),
        ...(query.cityCode
          ? { zones: { some: { city: { code: query.cityCode } } } }
          : {}),
      },
      include: {
        user: { select: { status: true, deletedAt: true } },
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
      },
    });

    const normalizedQ = query.q ? normalizeForSearch(query.q) : '';

    const visible = candidates
      .filter((p) => this.isPubliclyVisible(p))
      .map((p) => ({
        raw: p,
        card: this.mapToCard(p, now),
      }))
      .filter(({ card }) => {
        if (query.verifiedOnly && !card.verifiedBadge.isVerified) {
          return false;
        }
        return true;
      })
      .filter(({ raw, card }) => {
        if (!normalizedQ) return true;
        const haystack = [
          card.displayName,
          card.barAssociation ?? '',
          raw.bioFr ?? '',
          raw.bioEn ?? '',
          ...card.specialties.flatMap((s) => [s.nameFr, s.nameEn]),
          ...card.cities.flatMap((c) => [c.nameFr, c.nameEn, c.region]),
        ]
          .map(normalizeForSearch)
          .join(' ');
        return haystack.includes(normalizedQ);
      });

    visible.sort((a, b) => {
      switch (query.sort) {
        case 'VERIFIED_FIRST': {
          if (a.card.verifiedBadge.isVerified !== b.card.verifiedBadge.isVerified) {
            return a.card.verifiedBadge.isVerified ? -1 : 1;
          }
          if (a.card.acceptingNewRequests !== b.card.acceptingNewRequests) {
            return a.card.acceptingNewRequests ? -1 : 1;
          }
          return b.raw.createdAt.getTime() - a.raw.createdAt.getTime();
        }
        case 'AVAILABILITY': {
          if (a.card.acceptingNewRequests !== b.card.acceptingNewRequests) {
            return a.card.acceptingNewRequests ? -1 : 1;
          }
          return (a.card.verifiedBadge.isVerified ? 0 : 1) - (b.card.verifiedBadge.isVerified ? 0 : 1);
        }
        case 'RATING_DESC': {
          // Équité M-04 : un professionnel sans avis n'est pas pénalisé comme 0/5
          const scoreA = a.card.rating.hasReviews ? (a.card.rating.average ?? 3.5) : 3.5;
          const scoreB = b.card.rating.hasReviews ? (b.card.rating.average ?? 3.5) : 3.5;
          return scoreB - scoreA;
        }
        case 'FEE_ASC': {
          const feeA = a.card.indicativeFeeMinXaf ?? Number.MAX_SAFE_INTEGER;
          const feeB = b.card.indicativeFeeMinXaf ?? Number.MAX_SAFE_INTEGER;
          return feeA - feeB;
        }
        case 'RECENT':
          return b.raw.createdAt.getTime() - a.raw.createdAt.getTime();
        case 'RELEVANCE':
        default:
          return (a.card.verifiedBadge.isVerified ? 0 : 1) - (b.card.verifiedBadge.isVerified ? 0 : 1);
      }
    });

    const totalItems = visible.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const start = (page - 1) * pageSize;
    const items = visible.slice(start, start + pageSize).map((v) => v.card);

    return {
      items,
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
      serverTime: now.toISOString(),
    };
  }

  async getProfessionalBySlug(slug: string): Promise<PublicProfessionalDetailDto> {
    const now = new Date();
    const profile = await this.prisma.professionalProfile.findUnique({
      where: { slug },
      include: {
        user: { select: { status: true, deletedAt: true } },
        kycDossier: {
          select: { status: true, validUntil: true, publicNote: true },
        },
        primaryCabinet: { select: { name: true } },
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
        reviews: {
          where: { status: 'PUBLISHED' },
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: {
            author: { select: { firstName: true, lastName: true } },
          },
        },
      },
    });

    if (!profile || !this.isPubliclyVisible(profile)) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        'NOT_FOUND',
        'Professionnel introuvable.',
      );
    }

    const card = this.mapToCard(profile, now);

    return {
      ...card,
      bioFr: profile.bioFr,
      bioEn: profile.bioEn,
      yearsExperience: profile.yearsExperience,
      oathYear: profile.oathDate ? profile.oathDate.getUTCFullYear() : null,
      indicativeFeeNote: profile.indicativeFeeNote,
      cabinetPublicName: profile.primaryCabinet?.name ?? null,
      contactPolicyNoteFr:
        'Les coordonnées directes sont communiquées uniquement après acceptation de votre demande et votre consentement.',
      recentReviews: profile.reviews.map((r) => {
        const lastInitial = r.author.lastName ? `${r.author.lastName.charAt(0).toUpperCase()}.` : '';
        return {
          id: r.id,
          rating: r.rating,
          comment: r.comment,
          authorDisplayLabel: `${r.author.firstName} ${lastInitial}`.trim(),
          professionalReply: r.professionalReply,
          createdAt: r.createdAt.toISOString(),
        };
      }),
    };
  }
}
