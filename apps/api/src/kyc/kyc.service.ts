import { createHash, randomUUID } from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  buildVerifiedBadge,
  KYC_STATUS_META,
  type AdminKycDecisionInput,
  type KycDocumentType,
  type KycStatus,
} from '@sos/shared';
import type { AppEnv } from '../config/env';
import { AuditService } from '../common/audit.service';
import type { AuthContext } from '../common/auth-context';
import { APP_ENV } from '../common/config.token';
import { AppException } from '../common/errors/app.exception';
import { detectAllowedMagicMime } from '../common/multipart.util';
import { StorageService } from '../common/storage.service';
import { PrismaService } from '../prisma/prisma.service';

const ALLOWED_DOC_TYPES = new Set<KycDocumentType>([
  'IDENTITY_CARD',
  'PROFESSIONAL_CARD',
  'ORDER_ATTESTATION',
  'OATH_CERTIFICATE',
  'TAX_ATTESTATION',
  'OTHER',
]);

@Injectable()
export class KycService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(StorageService) private readonly storage: StorageService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(APP_ENV) private readonly env: AppEnv,
  ) {}

  private async getProDossierByUserId(userId: string) {
    const profile = await this.prisma.professionalProfile.findUnique({
      where: { userId },
      include: {
        kycDossier: {
          include: {
            documents: { orderBy: { uploadedAt: 'desc' } },
          },
        },
      },
    });

    if (!profile?.kycDossier) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        'NOT_FOUND',
        'Dossier KYC introuvable.',
      );
    }

    return { profile, dossier: profile.kycDossier };
  }

  private formatDossier(
    dossier: {
      id: string;
      status: string;
      submittedAt: Date | null;
      validUntil: Date | null;
      decisionReason: string | null;
      publicNote: string | null;
      version: number;
      documents: Array<{
        id: string;
        docType: string;
        originalName: string;
        mimeType: string;
        sizeBytes: number;
        scanStatus: string;
        reviewStatus: string;
        rejectionReason: string | null;
        uploadedAt: Date;
      }>;
    },
    verifiedAt: Date | null,
  ) {
    const status = dossier.status as KycStatus;
    const verifiedBadge = buildVerifiedBadge({
      kycStatus: status,
      verifiedAt: verifiedAt ? verifiedAt.toISOString() : null,
      validUntil: dossier.validUntil ? dossier.validUntil.toISOString() : null,
      publicNote: dossier.publicNote,
    });

    return {
      id: dossier.id,
      status,
      statusMeta: KYC_STATUS_META[status],
      submittedAt: dossier.submittedAt ? dossier.submittedAt.toISOString() : null,
      validUntil: dossier.validUntil ? dossier.validUntil.toISOString() : null,
      decisionReason: dossier.decisionReason,
      publicNote: dossier.publicNote,
      version: dossier.version,
      verifiedBadge,
      documents: dossier.documents.map((d) => ({
        id: d.id,
        docType: d.docType,
        originalName: d.originalName,
        mimeType: d.mimeType,
        sizeBytes: d.sizeBytes,
        scanStatus: d.scanStatus,
        reviewStatus: d.reviewStatus,
        rejectionReason: d.rejectionReason,
        uploadedAt: d.uploadedAt.toISOString(),
      })),
    };
  }

  async getMyKyc(auth: AuthContext) {
    const { profile, dossier } = await this.getProDossierByUserId(auth.userId);
    return this.formatDossier(dossier, profile.verifiedAt);
  }

  async uploadDocument(
    auth: AuthContext,
    input: {
      docTypeRaw?: string;
      originalName: string;
      buffer: Buffer;
    },
    meta: { ipAddress: string; userAgent?: string; requestId?: string },
  ) {
    const docType = input.docTypeRaw as KycDocumentType;
    if (!docType || !ALLOWED_DOC_TYPES.has(docType)) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_ERROR',
        'Type de pièce KYC invalide.',
      );
    }

    if (input.buffer.length === 0) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_ERROR',
        'Le fichier fourni est vide.',
      );
    }

    if (input.buffer.length > this.env.KYC_UPLOAD_MAX_BYTES) {
      throw new AppException(
        HttpStatus.PAYLOAD_TOO_LARGE,
        'FILE_TOO_LARGE',
        'Le fichier dépasse la taille maximale autorisée de 10 Mo.',
      );
    }

    const detectedMime = detectAllowedMagicMime(input.buffer);
    if (!detectedMime) {
      throw new AppException(
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
        'FILE_TYPE_NOT_ALLOWED',
        'Format de fichier non autorisé. Seuls les fichiers PDF, JPEG et PNG valides sont acceptés.',
      );
    }

    const { dossier } = await this.getProDossierByUserId(auth.userId);
    const sha256Checksum = createHash('sha256').update(input.buffer).digest('hex');
    const storageKey = `kyc/${dossier.id}/${randomUUID()}`;

    await this.storage.putPrivateObject(storageKey, input.buffer);

    const created = await this.prisma.kycDocument.create({
      data: {
        kycDossierId: dossier.id,
        docType,
        storageKey,
        originalName: input.originalName.slice(0, 180),
        mimeType: detectedMime,
        sizeBytes: input.buffer.length,
        sha256Checksum,
        scanStatus: 'PENDING',
        reviewStatus: 'PENDING',
      },
    });

    await this.audit.log({
      actorUserId: auth.userId,
      actorRole: auth.roles[0] ?? 'PROFESSIONNEL',
      action: 'KYC_DOCUMENT_UPLOADED',
      resourceType: 'KycDocument',
      resourceId: created.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
      metadata: {
        kycDossierId: dossier.id,
        docType,
        mimeType: detectedMime,
        sizeBytes: input.buffer.length,
      },
    });

    return {
      id: created.id,
      docType: created.docType,
      originalName: created.originalName,
      mimeType: created.mimeType,
      sizeBytes: created.sizeBytes,
      sha256Checksum: created.sha256Checksum,
      scanStatus: created.scanStatus,
      reviewStatus: created.reviewStatus,
      uploadedAt: created.uploadedAt.toISOString(),
    };
  }

  async submitKyc(
    auth: AuthContext,
    meta: { ipAddress: string; userAgent?: string; requestId?: string },
  ) {
    const { profile, dossier } = await this.getProDossierByUserId(auth.userId);

    if (dossier.status !== 'INCOMPLET' && dossier.status !== 'COMPLEMENT_DEMANDE') {
      throw new AppException(
        HttpStatus.CONFLICT,
        'CONFLICT',
        'Ce dossier KYC ne peut pas être soumis dans son statut actuel.',
      );
    }

    const hasInfected = dossier.documents.some((d) => d.scanStatus === 'INFECTED');
    if (hasInfected) {
      throw new AppException(
        HttpStatus.CONFLICT,
        'FILE_INFECTED',
        'Une pièce jointe est signalée comme infectée. Supprimez-la avant de soumettre.',
      );
    }

    const eligibleDocs = dossier.documents.filter((d) => d.scanStatus !== 'INFECTED');
    if (eligibleDocs.length === 0) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_ERROR',
        'Au moins une pièce justificative est requise pour soumettre votre dossier KYC.',
      );
    }

    const now = new Date();

    const updatedDossier = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.kycDossier.update({
        where: { id: dossier.id },
        data: {
          status: 'SOUMIS',
          submittedAt: now,
          version: { increment: 1 },
        },
        include: {
          documents: { orderBy: { uploadedAt: 'desc' } },
        },
      });

      await tx.kycDecisionLog.create({
        data: {
          kycDossierId: dossier.id,
          previousStatus: dossier.status,
          newStatus: 'SOUMIS',
          actorUserId: auth.userId,
          reason: 'Soumission par le professionnel',
        },
      });

      await this.audit.log(
        {
          actorUserId: auth.userId,
          actorRole: auth.roles[0] ?? 'PROFESSIONNEL',
          action: 'KYC_SUBMITTED',
          resourceType: 'KycDossier',
          resourceId: dossier.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
          metadata: { previousStatus: dossier.status, newStatus: 'SOUMIS' },
        },
        tx,
      );

      return updated;
    });

    return this.formatDossier(updatedDossier, profile.verifiedAt);
  }

  async listAdminKyc(query: { status?: KycStatus; page: number; pageSize: number }) {
    const now = new Date();
    const page = Math.max(1, query.page);
    const pageSize = Math.min(50, Math.max(1, query.pageSize));
    const where = query.status ? { status: query.status } : {};

    const [totalItems, rows] = await Promise.all([
      this.prisma.kycDossier.count({ where }),
      this.prisma.kycDossier.findMany({
        where,
        orderBy: [{ submittedAt: 'asc' }, { createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          profile: {
            select: {
              id: true,
              slug: true,
              displayName: true,
              profession: true,
              barAssociation: true,
            },
          },
          _count: { select: { documents: true } },
        },
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

    return {
      items: rows.map((r) => ({
        id: r.id,
        status: r.status as KycStatus,
        statusMeta: KYC_STATUS_META[r.status as KycStatus],
        submittedAt: r.submittedAt ? r.submittedAt.toISOString() : null,
        validUntil: r.validUntil ? r.validUntil.toISOString() : null,
        version: r.version,
        documentCount: r._count.documents,
        profile: r.profile,
      })),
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

  async getAdminDocumentDownloadUrl(
    auth: AuthContext,
    kycDossierId: string,
    documentId: string,
    meta: { ipAddress: string; userAgent?: string; requestId?: string },
  ) {
    const doc = await this.prisma.kycDocument.findFirst({
      where: {
        id: documentId,
        kycDossierId,
      },
    });

    if (!doc) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        'NOT_FOUND',
        'Document KYC introuvable.',
      );
    }

    if (doc.scanStatus === 'INFECTED') {
      throw new AppException(
        HttpStatus.CONFLICT,
        'FILE_INFECTED',
        'Téléchargement bloqué : ce fichier est signalé comme infecté.',
      );
    }

    if (doc.scanStatus !== 'CLEAN') {
      throw new AppException(
        HttpStatus.CONFLICT,
        'CONFLICT',
        'Téléchargement indisponible tant que l’analyse antivirus n’est pas terminée.',
      );
    }

    const signed = this.storage.generateSignedDownloadUrl(doc.storageKey, 120);

    await this.audit.log({
      actorUserId: auth.userId,
      actorRole: 'ADMIN_SOS',
      action: 'KYC_DOCUMENT_DOWNLOAD_REQUESTED',
      resourceType: 'KycDocument',
      resourceId: doc.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
      metadata: { kycDossierId, docType: doc.docType },
    });

    return signed;
  }

  async decideKyc(
    auth: AuthContext,
    kycDossierId: string,
    input: AdminKycDecisionInput,
    meta: { ipAddress: string; userAgent?: string; requestId?: string },
  ) {
    const existing = await this.prisma.kycDossier.findUnique({
      where: { id: kycDossierId },
      include: {
        profile: true,
        documents: { orderBy: { uploadedAt: 'desc' } },
      },
    });

    if (!existing) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        'NOT_FOUND',
        'Dossier KYC introuvable.',
      );
    }

    if (existing.version !== input.version) {
      throw new AppException(
        HttpStatus.CONFLICT,
        'OPTIMISTIC_LOCK_CONFLICT',
        'Ce dossier KYC a été modifié par un autre administrateur.',
      );
    }

    const now = new Date();
    const isValidated = input.decision === 'VALIDE';
    const computedValidUntil = isValidated
      ? input.validUntil
        ? new Date(input.validUntil)
        : new Date(now.getTime() + this.env.KYC_VALIDITY_MONTHS * 30 * 24 * 60 * 60 * 1000)
      : existing.validUntil;

    const updated = await this.prisma.$transaction(async (tx) => {
      const lockCheck = await tx.kycDossier.updateMany({
        where: {
          id: existing.id,
          version: input.version,
        },
        data: {
          status: input.decision,
          reviewedById: auth.userId,
          reviewedAt: now,
          validUntil: computedValidUntil,
          decisionReason: input.reason ?? null,
          publicNote: input.publicNote ?? null,
          version: { increment: 1 },
        },
      });

      if (lockCheck.count === 0) {
        throw new AppException(
          HttpStatus.CONFLICT,
          'OPTIMISTIC_LOCK_CONFLICT',
          'Ce dossier KYC a été modifié par un autre administrateur.',
        );
      }

      await tx.professionalProfile.update({
        where: { id: existing.professionalProfileId },
        data: {
          isVerified: isValidated,
          verifiedAt: isValidated ? now : null,
          verifiedExpiresAt: isValidated ? computedValidUntil : null,
        },
      });

      await tx.kycDecisionLog.create({
        data: {
          kycDossierId: existing.id,
          previousStatus: existing.status,
          newStatus: input.decision,
          actorUserId: auth.userId,
          reason: input.reason ?? null,
        },
      });

      await this.audit.log(
        {
          actorUserId: auth.userId,
          actorRole: 'ADMIN_SOS',
          action: 'KYC_STATUS_CHANGED',
          resourceType: 'KycDossier',
          resourceId: existing.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
          metadata: {
            previousStatus: existing.status,
            newStatus: input.decision,
            professionalProfileId: existing.professionalProfileId,
          },
        },
        tx,
      );

      return tx.kycDossier.findUniqueOrThrow({
        where: { id: existing.id },
        include: {
          documents: { orderBy: { uploadedAt: 'desc' } },
        },
      });
    });

    return this.formatDossier(updated, isValidated ? now : null);
  }
}
