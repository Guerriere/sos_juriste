// =============================================================================
// SOS Juriste + CabinetPro — CONTRATS TYPESCRIPT PARTAGÉS (LOT 1 — FIGÉ)
//
// Règles :
//   - Libellés et tons strictement alignés sur docs/DESIGN.md §7 et §8.
//   - Séparation explicite du badge « Vérifié » (KYC seul) vs abonnement commercial.
//   - Décisions Miss IA M-01 à M-05 intégrées (2026-12-28).
//   - FCFA/XAF en entiers sans décimales ; dates ISO 8601 UTC ; fuseau Africa/Douala.
// =============================================================================

export type Locale = 'FR' | 'EN';
export type AppTimezone = 'Africa/Douala';

// -----------------------------------------------------------------------------
// 1. Statuts & tons (docs/DESIGN.md §7)
// -----------------------------------------------------------------------------

export type StatusTone = 'neutral' | 'blue' | 'warn' | 'ok' | 'danger';

export type LegalRequestStatus =
  | 'BROUILLON'
  | 'ENVOYEE'
  | 'COMPLEMENT_DEMANDE'
  | 'ACCEPTEE'
  | 'REFUSEE'
  | 'EXPIREE'
  | 'CLOTUREE';

export const LEGAL_REQUEST_STATUS_META: Record<
  LegalRequestStatus,
  { labelFr: string; tone: StatusTone }
> = {
  BROUILLON: { labelFr: 'Brouillon', tone: 'neutral' },
  ENVOYEE: { labelFr: 'Envoyée', tone: 'blue' },
  COMPLEMENT_DEMANDE: { labelFr: 'Complément demandé', tone: 'warn' },
  ACCEPTEE: { labelFr: 'Acceptée', tone: 'ok' },
  REFUSEE: { labelFr: 'Refusée', tone: 'danger' },
  EXPIREE: { labelFr: 'Expirée', tone: 'neutral' },
  CLOTUREE: { labelFr: 'Clôturée', tone: 'neutral' },
};

export type KycStatus =
  | 'INCOMPLET'
  | 'SOUMIS'
  | 'EN_VERIFICATION'
  | 'COMPLEMENT_DEMANDE'
  | 'VALIDE'
  | 'EXPIRE'
  | 'SUSPENDU'
  | 'REJETE';

export const KYC_STATUS_META: Record<
  KycStatus,
  { labelFr: string; tone: StatusTone }
> = {
  INCOMPLET: { labelFr: 'Incomplet', tone: 'neutral' },
  SOUMIS: { labelFr: 'Soumis', tone: 'blue' },
  EN_VERIFICATION: { labelFr: 'En vérification', tone: 'blue' },
  COMPLEMENT_DEMANDE: { labelFr: 'Complément demandé', tone: 'warn' },
  VALIDE: { labelFr: 'Validé', tone: 'ok' },
  EXPIRE: { labelFr: 'Expiré', tone: 'warn' },
  SUSPENDU: { labelFr: 'Suspendu', tone: 'danger' },
  REJETE: { labelFr: 'Rejeté', tone: 'danger' },
};

export type WorkItemStatus =
  | 'A_FAIRE'
  | 'EN_COURS'
  | 'BIENTOT_DUE'
  | 'TERMINEE'
  | 'EN_RETARD';

export const WORK_ITEM_STATUS_META: Record<
  WorkItemStatus,
  { labelFr: string; tone: StatusTone }
> = {
  A_FAIRE: { labelFr: 'À faire', tone: 'neutral' },
  EN_COURS: { labelFr: 'En cours', tone: 'blue' },
  BIENTOT_DUE: { labelFr: 'Bientôt due', tone: 'warn' },
  TERMINEE: { labelFr: 'Terminée', tone: 'ok' },
  EN_RETARD: { labelFr: 'En retard', tone: 'danger' },
};

// -----------------------------------------------------------------------------
// 2. Rôles, professions, disponibilité, visibilité
// -----------------------------------------------------------------------------

export type GlobalRole =
  | 'JUSTICIABLE'
  | 'PROFESSIONNEL'
  | 'ADMIN_SOS'
  | 'ADMIN_PLATEFORME'
  | 'SUPPORT_AUDIT';

/** Identité et rôles retournés par les routes d'authentification. */
export interface AuthUser {
  id: string;
  email: string | null;
  phone: string | null;
  firstName: string;
  lastName: string;
  preferredLocale: Locale;
  roles: GlobalRole[];
  mfaEnabled: boolean;
  mfaRequired: boolean;
}

/**
 * Réponse de GET /api/v1/auth/me.
 * L'absence/l'invalidité de session est distincte des erreurs serveur.
 */
export type AuthMeResponse =
  | { user: null }
  | {
      user: AuthUser;
      activeCabinetId: string | null;
      professionalProfileId?: string;
    };

export type CabinetRole =
  | 'ASSOCIE_TITULAIRE'
  | 'COLLABORATEUR'
  | 'ASSISTANT_JURISTE'
  | 'SECRETAIRE_ACCUEIL'
  | 'COMPTABLE_CAISSIER'
  | 'STAGIAIRE';

export type ProfessionType =
  | 'AVOCAT'
  | 'HUISSIER'
  | 'NOTAIRE'
  | 'EXPERT_COMPTABLE'
  | 'FISCALISTE'
  | 'JURISTE_CONSEIL';

export type ConsultationMode = 'IN_PERSON' | 'PHONE' | 'VIDEO';

export type AvailabilityStatus =
  | 'AVAILABLE'
  | 'LIMITED'
  | 'ON_LEAVE'
  | 'NOT_ACCEPTING';

export type DocumentVisibility = 'INTERNAL' | 'CLIENT_VISIBLE';
export type InternalOnlyVisibility = 'INTERNAL_ONLY';

/// Offre commerciale — NE DOIT JAMAIS être confondue avec VerifiedBadge.
export type SubscriptionTier = 'NONE' | 'SOLO' | 'BUSINESS' | 'PREMIUM';

export type SyncEventStatus =
  | 'EN_ATTENTE'
  | 'LIVRE'
  | 'ECHOUE'
  | 'A_REESSAYER'
  | 'ANNULE'
  | 'CONFLIT';

export type OtpChannel = 'EMAIL' | 'PHONE';

export type OtpPurpose =
  | 'SIGNUP'
  | 'LOGIN'
  | 'VERIFY_EMAIL'
  | 'VERIFY_PHONE'
  | 'PASSWORD_RESET'
  | 'MFA_CHALLENGE'
  | 'SENSITIVE_ACTION';

export type KycDocumentType =
  | 'IDENTITY_CARD'
  | 'PROFESSIONAL_CARD'
  | 'ORDER_ATTESTATION'
  | 'OATH_CERTIFICATE'
  | 'TAX_ATTESTATION'
  | 'OTHER';

export type KycDocumentReviewStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'EXPIRED';

export type FileScanStatus = 'PENDING' | 'CLEAN' | 'INFECTED' | 'FAILED';

// -----------------------------------------------------------------------------
// 3. Garde de séparation : Badge « Vérifié » vs abonnement commercial (REC-07)
// -----------------------------------------------------------------------------

export interface VerifiedBadgeInfo {
  /** Vrai uniquement si le dossier KYC est au statut VALIDE et non expiré. */
  readonly isVerified: boolean;
  /** Explication courte affichée dans le badge (jamais de jargon ni « Certifié »). */
  readonly labelFr: 'Vérifié' | null;
  readonly verificationScopeFr: string | null;
  readonly verifiedAt: string | null;
  readonly validUntil: string | null;
  /** Marqueur de type empêchant toute confusion avec une offre payante. */
  readonly source: 'KYC_MANUAL_ONLY';
}

export function buildVerifiedBadge(input: {
  kycStatus: KycStatus;
  verifiedAt: string | null;
  validUntil: string | null;
  publicNote?: string | null;
  now?: Date;
}): VerifiedBadgeInfo {
  const now = input.now ?? new Date();
  const notExpired =
    input.validUntil === null || new Date(input.validUntil).getTime() > now.getTime();
  const isVerified = input.kycStatus === 'VALIDE' && notExpired;

  return {
    isVerified,
    labelFr: isVerified ? 'Vérifié' : null,
    verificationScopeFr: isVerified
      ? input.publicNote ??
        'Identité et justificatifs professionnels vérifiés manuellement par l’équipe SOS Juriste.'
      : null,
    verifiedAt: isVerified ? input.verifiedAt : null,
    validUntil: isVerified ? input.validUntil : null,
    source: 'KYC_MANUAL_ONLY',
  };
}

// -----------------------------------------------------------------------------
// 4. Feature flags & paramètres Lot 1 (Miss IA M-04, M-05)
// -----------------------------------------------------------------------------

export interface Lot1FeatureFlags {
  /** Interrupteur strict : false tant que Miss IA n'a pas validé par écrit. */
  billingEnabled: false | boolean;
  creditsEnabled: false | boolean;
  escrowEnabled: false | boolean;
  /** M-04 : IA activable avec consentement explicite + mention claire (repli sans IA garanti). */
  aiEnabled: boolean;
  /** Visio reportée Lot 3. */
  videoConsultationEnabled: boolean;
  /** M-05(a) : expiration par défaut des demandes SOS Juriste en heures ouvrées. */
  requestExpiryBusinessHours: number;
}

export const LOT_1_DEFAULT_FEATURE_FLAGS: Readonly<Lot1FeatureFlags> = {
  billingEnabled: false,
  creditsEnabled: false,
  escrowEnabled: false,
  aiEnabled: true,
  videoConsultationEnabled: false,
  requestExpiryBusinessHours: 48,
};

// -----------------------------------------------------------------------------
// 5. Enveloppe de réponse paginée & format d'erreur standardisé
// -----------------------------------------------------------------------------

export interface PaginationMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: PaginationMeta;
  /** Horodatage serveur UTC (ISO 8601) */
  serverTime: string;
}

export interface FieldValidationError {
  field: string;
  code: string;
  message: string;
}

export type StandardErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHENTICATED'
  | 'MFA_REQUIRED'
  | 'FORBIDDEN'
  | 'CABINET_SCOPE_MISMATCH'
  | 'DOSSIER_ACCESS_DENIED'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'OPTIMISTIC_LOCK_CONFLICT'
  | 'IDEMPOTENCY_KEY_REUSED'
  | 'APPOINTMENT_SLOT_UNAVAILABLE'
  | 'FEATURE_DISABLED'
  | 'RATE_LIMITED'
  | 'FILE_TYPE_NOT_ALLOWED'
  | 'FILE_TOO_LARGE'
  | 'FILE_INFECTED'
  | 'AI_CONSENT_REQUIRED'
  | 'AI_UNAVAILABLE'
  | 'CABINET_OWNER_REQUIRED'
  | 'INTERNAL_ERROR';

export interface ApiErrorResponse {
  error: {
    code: StandardErrorCode;
    /** Message en français simple, sans donnée confidentielle ni stack trace. */
    message: string;
    requestId: string;
    details?: FieldValidationError[];
  };
}

// -----------------------------------------------------------------------------
// 6. DTOs — Annuaire & profil public (Fonctionnalité 1 — tranche verticale)
// -----------------------------------------------------------------------------

export interface SpecialtyRefDto {
  id: string;
  slug: string;
  nameFr: string;
  nameEn: string;
}

export interface CityRefDto {
  id: string;
  code: string;
  nameFr: string;
  nameEn: string;
  region: string;
}

export interface PublicReferentialsDto {
  cities: CityRefDto[];
  specialties: SpecialtyRefDto[];
  professions: ProfessionType[];
}

export type DirectorySortOption =
  | 'RELEVANCE'
  | 'VERIFIED_FIRST'
  | 'AVAILABILITY'
  | 'RATING_DESC'
  | 'FEE_ASC'
  | 'RECENT';

export interface PublicDirectoryQueryDto {
  q?: string;
  profession?: ProfessionType;
  specialtySlug?: string;
  cityCode?: string;
  language?: Locale;
  mode?: ConsultationMode;
  verifiedOnly?: boolean;
  acceptingOnly?: boolean;
  maxFeeXaf?: number;
  sort?: DirectorySortOption;
  page?: number;
  pageSize?: number; // Plafond serveur : 24
}

/**
 * Résumé public d'un avis : distingue explicitement l'absence d'avis
 * (`hasReviews = false`, `average = null`) d'une mauvaise évaluation (M-04).
 */
export interface PublicRatingSummaryDto {
  hasReviews: boolean;
  average: number | null;
  reviewCount: number;
}

export interface PublicProfessionalCardDto {
  id: string;
  slug: string;
  displayName: string;
  profession: ProfessionType;
  barAssociation: string | null;
  specialties: SpecialtyRefDto[];
  cities: CityRefDto[];
  languages: Locale[];
  consultationModes: ConsultationMode[];
  /** FCFA sans décimales — montant indicatif uniquement (M-04). */
  indicativeFeeMinXaf: number | null;
  indicativeFeeMaxXaf: number | null;
  availabilityStatus: AvailabilityStatus;
  availabilityUntil: string | null;
  acceptingNewRequests: boolean;
  rating: PublicRatingSummaryDto;
  /** Piloté exclusivement par KYC manuel validé (jamais par l'abonnement). */
  verifiedBadge: VerifiedBadgeInfo;
  avatarUrl: string | null;
  /** Placement sponsorisé désactivé / séparé (À VALIDER — D-08). */
  isSponsored: false;
}

export interface PublicProfessionalDetailDto extends PublicProfessionalCardDto {
  bioFr: string | null;
  bioEn: string | null;
  yearsExperience: number | null;
  oathYear: number | null;
  indicativeFeeNote: string | null;
  cabinetPublicName: string | null;
  /** M-05(b) : coordonnées directes révélées uniquement après acceptation + consentement. */
  contactPolicyNoteFr: string;
  recentReviews: PublicReviewDto[];
}

export interface PublicReviewDto {
  id: string;
  rating: number;
  comment: string | null;
  /** Prénom ou initiale anonymisée, jamais de données de dossier. */
  authorDisplayLabel: string;
  professionalReply: string | null;
  createdAt: string;
}

// -----------------------------------------------------------------------------
// 7. DTOs — Résumé IA prudent (M-04 : revue obligatoire par le justiciable)
// -----------------------------------------------------------------------------

export interface AiRequestSuggestionDto {
  aiGenerated: true;
  disclaimerFr: 'Proposition automatique à relire. Ceci ne constitue pas un avis juridique.';
  suggestedSummary: string;
  suggestedCategorySlug: string | null;
  suggestedUrgency:
    | 'NORMAL'
    | 'HIGH'
    | 'URGENT_DETENTION'
    | 'URGENT_EVICTION'
    | 'URGENT_DEADLINE_TOMORROW';
  modelVersion: string;
  reviewedByUserAt: string | null;
}
