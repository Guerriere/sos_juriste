// =============================================================================
// SOS Juriste + CabinetPro — SCHÉMAS ZOD FONCTIONNALITÉ 1 (LOT 1 — FIGÉ)
// Identité e-mail + OTP (M-03), Profil public/privé, Annuaire, KYC manuel.
// =============================================================================

import { z } from 'zod';

// -----------------------------------------------------------------------------
// Enums Zod réutilisables
// -----------------------------------------------------------------------------

export const LocaleSchema = z.enum(['FR', 'EN']);

export const OtpChannelSchema = z.enum(['EMAIL', 'PHONE']);

export const OtpPurposeSchema = z.enum([
  'SIGNUP',
  'LOGIN',
  'VERIFY_EMAIL',
  'VERIFY_PHONE',
  'PASSWORD_RESET',
  'MFA_CHALLENGE',
  'SENSITIVE_ACTION',
]);

export const ProfessionTypeSchema = z.enum([
  'AVOCAT',
  'HUISSIER',
  'NOTAIRE',
  'EXPERT_COMPTABLE',
  'FISCALISTE',
  'JURISTE_CONSEIL',
]);

export const ConsultationModeSchema = z.enum(['IN_PERSON', 'PHONE', 'VIDEO']);

export const AvailabilityStatusSchema = z.enum([
  'AVAILABLE',
  'LIMITED',
  'ON_LEAVE',
  'NOT_ACCEPTING',
]);

export const KycStatusSchema = z.enum([
  'INCOMPLET',
  'SOUMIS',
  'EN_VERIFICATION',
  'COMPLEMENT_DEMANDE',
  'VALIDE',
  'EXPIRE',
  'SUSPENDU',
  'REJETE',
]);

export const DirectorySortOptionSchema = z.enum([
  'RELEVANCE',
  'VERIFIED_FIRST',
  'AVAILABILITY',
  'RATING_DESC',
  'FEE_ASC',
  'RECENT',
]);

const QueryBooleanSchema = z
  .union([z.boolean(), z.enum(['true', 'false'])])
  .transform((val) => (typeof val === 'boolean' ? val : val === 'true'));

const NormalizedEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Adresse e-mail invalide')
  .max(254);

const NormalizedPhoneE164Schema = z
  .string()
  .trim()
  .regex(/^\+[1-9]\d{6,14}$/, 'Numéro de téléphone attendu au format E.164 (ex. +2376XXXXXXXX)');

// -----------------------------------------------------------------------------
// 1. Authentification E-mail + OTP (M-03)
// -----------------------------------------------------------------------------

export const OtpRequestSchema = z
  .object({
    /** M-03 : EMAIL actif dès le Lot 1 ; PHONE réservé pour activation SMS ultérieure. */
    channel: OtpChannelSchema.default('EMAIL'),
    destination: z.string().trim().min(3).max(254),
    purpose: OtpPurposeSchema.default('LOGIN'),
  })
  .superRefine((data, ctx) => {
    if (data.channel === 'EMAIL') {
      const parsed = NormalizedEmailSchema.safeParse(data.destination);
      if (!parsed.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['destination'],
          message: 'Adresse e-mail invalide',
        });
      }
    } else if (data.channel === 'PHONE') {
      const parsed = NormalizedPhoneE164Schema.safeParse(data.destination);
      if (!parsed.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['destination'],
          message: 'Numéro de téléphone invalide (format E.164 attendu)',
        });
      }
    }
  });

export type OtpRequestInput = z.infer<typeof OtpRequestSchema>;

export const OtpVerifySchema = z.object({
  channel: OtpChannelSchema.default('EMAIL'),
  destination: z.string().trim().min(3).max(254),
  purpose: OtpPurposeSchema.default('LOGIN'),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Le code OTP doit contenir exactement 6 chiffres'),
});

export type OtpVerifyInput = z.infer<typeof OtpVerifySchema>;

export const RegisterSchema = z.object({
  /** M-03 : e-mail requis au pilote Lot 1 ; téléphone optionnel normalisé E.164. */
  email: NormalizedEmailSchema,
  phone: NormalizedPhoneE164Schema.optional().nullable(),
  firstName: z.string().trim().min(1, 'Prénom requis').max(80),
  lastName: z.string().trim().min(1, 'Nom requis').max(80),
  preferredLocale: LocaleSchema.default('FR'),
  role: z.enum(['JUSTICIABLE', 'PROFESSIONNEL']).default('JUSTICIABLE'),
  acceptCgu: z.literal(true, {
    errorMap: () => ({ message: 'L’acceptation des CGU est obligatoire' }),
  }),
  acceptPrivacyPolicy: z.literal(true, {
    errorMap: () => ({ message: 'L’acceptation de la politique de confidentialité est obligatoire' }),
  }),
});

export type RegisterInput = z.infer<typeof RegisterSchema>;

// -----------------------------------------------------------------------------
// 2. Profil professionnel privé (F1)
// -----------------------------------------------------------------------------

/**
 * Champs strictement interdits en modification directe par le professionnel :
 * isVerified, verifiedAt, verifiedExpiresAt, kycStatus, subscriptionTier,
 * ratingAverage, reviewCount.
 * `.strict()` rejette toute clé inconnue ou interdite avec 400 VALIDATION_ERROR.
 */
export const UpdateProProfileSchema = z
  .object({
    displayName: z.string().trim().min(2).max(120).optional(),
    barAssociation: z.string().trim().max(120).nullable().optional(),
    barNumber: z.string().trim().max(60).nullable().optional(),
    oathDate: z.string().datetime({ offset: true }).nullable().optional(),
    bioFr: z.string().trim().max(2000).nullable().optional(),
    bioEn: z.string().trim().max(2000).nullable().optional(),
    languages: z.array(LocaleSchema).min(1).max(2).optional(),
    consultationModes: z
      .array(z.enum(['IN_PERSON', 'PHONE']))
      .min(1, 'Au moins un mode de consultation requis')
      .optional(),
    indicativeFeeMinXaf: z.number().int().min(0).max(50_000_000).nullable().optional(),
    indicativeFeeMaxXaf: z.number().int().min(0).max(50_000_000).nullable().optional(),
    indicativeFeeNote: z.string().trim().max(300).nullable().optional(),
    yearsExperience: z.number().int().min(0).max(80).nullable().optional(),
    availabilityStatus: AvailabilityStatusSchema.optional(),
    availabilityUntil: z.string().datetime({ offset: true }).nullable().optional(),
    acceptingNewRequests: z.boolean().optional(),
    isPubliclyListed: z.boolean().optional(),
    specialtyIds: z.array(z.string().uuid()).max(10).optional(),
    primarySpecialtyId: z.string().uuid().nullable().optional(),
    cityIds: z.array(z.string().uuid()).max(10).optional(),
    primaryCityId: z.string().uuid().nullable().optional(),
    version: z.number().int().min(1),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.indicativeFeeMinXaf !== undefined &&
      data.indicativeFeeMinXaf !== null &&
      data.indicativeFeeMaxXaf !== undefined &&
      data.indicativeFeeMaxXaf !== null &&
      data.indicativeFeeMaxXaf < data.indicativeFeeMinXaf
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['indicativeFeeMaxXaf'],
        message: 'Le tarif indicatif maximum doit être supérieur ou égal au minimum',
      });
    }
  });

export type UpdateProProfileInput = z.infer<typeof UpdateProProfileSchema>;

export const CreateUnavailabilitySchema = z
  .object({
    startsAt: z.string().datetime({ offset: true }),
    endsAt: z.string().datetime({ offset: true }),
    reasonPublic: z.string().trim().max(200).nullable().optional(),
    noteInternal: z.string().trim().max(500).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (new Date(data.endsAt).getTime() <= new Date(data.startsAt).getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endsAt'],
        message: 'La date de fin doit être postérieure à la date de début',
      });
    }
  });

export type CreateUnavailabilityInput = z.infer<typeof CreateUnavailabilitySchema>;

// -----------------------------------------------------------------------------
// 3. Annuaire public (F1)
// -----------------------------------------------------------------------------

export const PublicDirectoryQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  profession: ProfessionTypeSchema.optional(),
  specialtySlug: z.string().trim().max(80).optional(),
  cityCode: z.string().trim().max(20).optional(),
  language: LocaleSchema.optional(),
  mode: ConsultationModeSchema.optional(),
  verifiedOnly: QueryBooleanSchema.optional(),
  acceptingOnly: QueryBooleanSchema.optional(),
  maxFeeXaf: z.coerce.number().int().min(0).max(50_000_000).optional(),
  sort: DirectorySortOptionSchema.default('VERIFIED_FIRST'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(24).default(12),
});

export type PublicDirectoryQueryInput = z.infer<typeof PublicDirectoryQuerySchema>;

// -----------------------------------------------------------------------------
// 4. Décision KYC manuelle (Admin SOS — REC-07, M-05(c))
// -----------------------------------------------------------------------------

export const AdminKycDecisionStatusSchema = z.enum([
  'EN_VERIFICATION',
  'COMPLEMENT_DEMANDE',
  'VALIDE',
  'REJETE',
  'SUSPENDU',
  'EXPIRE',
]);

export const AdminKycDecisionSchema = z
  .object({
    decision: AdminKycDecisionStatusSchema,
    reason: z.string().trim().max(1000).nullable().optional(),
    publicNote: z.string().trim().max(300).nullable().optional(),
    validUntil: z.string().datetime({ offset: true }).nullable().optional(),
    version: z.number().int().min(1),
  })
  .superRefine((data, ctx) => {
    const requiresReason = ['COMPLEMENT_DEMANDE', 'REJETE', 'SUSPENDU'].includes(data.decision);
    if (requiresReason && (!data.reason || data.reason.trim().length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message: 'Un motif explicite (5 caractères minimum) est requis pour cette décision',
      });
    }
  });

export type AdminKycDecisionInput = z.infer<typeof AdminKycDecisionSchema>;
