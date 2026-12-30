import type {
  AdminKycDecisionInput,
  ApiErrorResponse,
  AuthMeResponse,
  AuthUser,
  AvailabilityStatus,
  CityRefDto,
  ConsultationMode,
  CreateUnavailabilityInput,
  FileScanStatus,
  KycDocumentReviewStatus,
  KycDocumentType,
  KycStatus,
  Locale,
  OtpChannel,
  OtpRequestInput,
  OtpVerifyInput,
  PaginatedResponse,
  ProfessionType,
  PublicDirectoryQueryInput,
  PublicProfessionalCardDto,
  PublicProfessionalDetailDto,
  PublicReferentialsDto,
  RegisterInput,
  SpecialtyRefDto,
  StandardErrorCode,
  UpdateProProfileInput,
  VerifiedBadgeInfo,
} from "@sos/shared";
import { FR_MESSAGES } from "@/messages/fr";

// -----------------------------------------------------------------------------
// Types DTO complémentaires (alignés sur docs/contracts/F1-profil-annuaire.md)
// -----------------------------------------------------------------------------

export interface OtpRequestResponseDto {
  accepted: boolean;
  channel: OtpChannel;
  expiresInSeconds: number;
  message: string;
}

export interface OtpVerifyResponseDto {
  authenticated: boolean;
  user: AuthUser;
}

export interface RegisterResponseDto {
  registered: boolean;
  nextStep: "VERIFY_EMAIL_OTP";
  message: string;
}

export interface ProUnavailabilityDto {
  id: string;
  startsAt: string;
  endsAt: string;
  reasonPublic: string | null;
  noteInternal: string | null;
}

export interface ProProfilePrivateDto {
  id: string;
  slug: string;
  displayName: string;
  profession: ProfessionType;
  barAssociation: string | null;
  barNumber: string | null;
  oathDate: string | null;
  bioFr: string | null;
  bioEn: string | null;
  languages: Locale[];
  consultationModes: ConsultationMode[];
  indicativeFeeMinXaf: number | null;
  indicativeFeeMaxXaf: number | null;
  indicativeFeeNote: string | null;
  yearsExperience: number | null;
  availabilityStatus: AvailabilityStatus;
  availabilityUntil: string | null;
  acceptingNewRequests: boolean;
  isPubliclyListed: boolean;
  specialties: SpecialtyRefDto[];
  primarySpecialtyId: string | null;
  cities: CityRefDto[];
  primaryCityId: string | null;
  kycStatus: KycStatus;
  verifiedBadge: VerifiedBadgeInfo;
  unavailabilities: ProUnavailabilityDto[];
  version: number;
}

export interface KycDocumentSummaryDto {
  id: string;
  docType: KycDocumentType;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  scanStatus: FileScanStatus;
  reviewStatus: KycDocumentReviewStatus;
  uploadedAt: string;
}

export interface ProKycDossierDto {
  id: string;
  status: KycStatus;
  statusMeta: { labelFr: string; tone: string };
  submittedAt: string | null;
  validUntil: string | null;
  decisionReason: string | null;
  publicNote: string | null;
  version: number;
  verifiedBadge: VerifiedBadgeInfo;
  documents: KycDocumentSummaryDto[];
}

export interface AdminKycSummaryDto {
  id: string;
  professionalProfileId: string;
  displayName: string;
  profession: ProfessionType;
  barAssociation: string | null;
  status: KycStatus;
  submittedAt: string | null;
  validUntil: string | null;
  decisionReason: string | null;
  publicNote: string | null;
  version: number;
  verifiedBadge: VerifiedBadgeInfo;
  documents: KycDocumentSummaryDto[];
}

// -----------------------------------------------------------------------------
// Erreur typée + gestion hors ligne / CSRF / HTTP
// -----------------------------------------------------------------------------

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: StandardErrorCode | "OFFLINE" | "NETWORK_ERROR";
  readonly requestId?: string;
  readonly details?: Array<{ field: string; code: string; message: string }>;

  constructor(params: {
    status: number;
    code: StandardErrorCode | "OFFLINE" | "NETWORK_ERROR";
    message: string;
    requestId?: string;
    details?: Array<{ field: string; code: string; message: string }>;
  }) {
    super(params.message);
    this.name = "ApiClientError";
    this.status = params.status;
    this.code = params.code;
    this.requestId = params.requestId;
    this.details = params.details;
  }
}

export function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "AbortError"
  );
}

export function getApiErrorMessage(error: unknown): string {
  return error instanceof ApiClientError
    ? error.message
    : FR_MESSAGES.errors.generic;
}

function readCsrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const cookies = document.cookie ? document.cookie.split("; ") : [];
  for (const name of ["sos_csrf", "XSRF-TOKEN", "csrf_token"]) {
    const found = cookies.find((c) => c.startsWith(`${name}=`));
    if (found) {
      return decodeURIComponent(found.slice(name.length + 1));
    }
  }
  return null;
}

export function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function mapStatusFallbackMessage(status: number, fallback?: string): string {
  if (fallback && fallback.trim().length > 0) return fallback;
  switch (status) {
    case 401:
      return FR_MESSAGES.errors.unauthenticated;
    case 403:
      return FR_MESSAGES.errors.forbidden;
    case 409:
      return FR_MESSAGES.errors.optimisticConflict;
    case 429:
      return FR_MESSAGES.errors.rateLimited;
    default:
      return FR_MESSAGES.errors.generic;
  }
}

function getBaseUrl(): string {
  if (typeof window !== "undefined") {
    return "";
  }
  return process.env.API_INTERNAL_URL || "http://localhost:4000";
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    throw new ApiClientError({
      status: 0,
      code: "OFFLINE",
      message: FR_MESSAGES.errors.offlineDescription,
    });
  }

  const method = options.method ?? "GET";
  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (method !== "GET") {
    const csrf = readCsrfToken();
    if (csrf) {
      headers["X-CSRF-Token"] = csrf;
    }
  }

  if (options.idempotencyKey) {
    headers["Idempotency-Key"] = options.idempotencyKey;
  }

  let response: Response;
  try {
    response = await fetch(`${getBaseUrl()}${path}`, {
      method,
      headers,
      credentials: "include",
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
      cache: "no-store",
    });
  } catch (err) {
    if (isAbortError(err)) {
      throw err;
    }
    throw new ApiClientError({
      status: 0,
      code: "NETWORK_ERROR",
      message: FR_MESSAGES.errors.offlineDescription,
    });
  }

  if (response.status === 204) {
    return undefined as T;
  }

  let parsed: unknown = null;
  try {
    parsed = await response.json();
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const errBody = parsed as Partial<ApiErrorResponse> | null;
    const apiErr = errBody?.error;
    const code = apiErr?.code ?? "INTERNAL_ERROR";
    const message =
      code === "MFA_REQUIRED"
        ? FR_MESSAGES.errors.mfaRequired
        : mapStatusFallbackMessage(response.status, apiErr?.message);

    throw new ApiClientError({
      status: response.status,
      code,
      message,
      requestId: apiErr?.requestId,
      details: apiErr?.details,
    });
  }

  return parsed as T;
}

// -----------------------------------------------------------------------------
// Endpoints F1
// -----------------------------------------------------------------------------

export const apiClient = {
  // Auth
  requestOtp(input: OtpRequestInput) {
    return apiFetch<OtpRequestResponseDto>("/api/v1/auth/otp/request", {
      method: "POST",
      body: input,
    });
  },

  verifyOtp(input: OtpVerifyInput) {
    return apiFetch<OtpVerifyResponseDto>("/api/v1/auth/otp/verify", {
      method: "POST",
      body: input,
    });
  },

  register(input: RegisterInput, idempotencyKey = createIdempotencyKey()) {
    return apiFetch<RegisterResponseDto>("/api/v1/auth/register", {
      method: "POST",
      body: input,
      idempotencyKey,
    });
  },

  getMe(signal?: AbortSignal): Promise<AuthMeResponse> {
    return apiFetch<AuthMeResponse>("/api/v1/auth/me", { signal });
  },

  logout() {
    return apiFetch<void>("/api/v1/auth/logout", { method: "POST" });
  },

  // Public
  getReferentials(signal?: AbortSignal) {
    return apiFetch<PublicReferentialsDto>("/api/v1/public/referentials", {
      signal,
    });
  },

  searchProfessionals(
    query: Partial<PublicDirectoryQueryInput>,
    signal?: AbortSignal,
  ) {
    const params = new URLSearchParams();
    if (query.q) params.set("q", query.q);
    if (query.profession) params.set("profession", query.profession);
    if (query.specialtySlug) params.set("specialtySlug", query.specialtySlug);
    if (query.cityCode) params.set("cityCode", query.cityCode);
    if (query.language) params.set("language", query.language);
    if (query.mode) params.set("mode", query.mode);
    if (query.verifiedOnly) params.set("verifiedOnly", "true");
    if (query.acceptingOnly) params.set("acceptingOnly", "true");
    if (query.maxFeeXaf !== undefined) {
      params.set("maxFeeXaf", String(query.maxFeeXaf));
    }
    if (query.sort) params.set("sort", query.sort);
    if (query.page) params.set("page", String(query.page));
    if (query.pageSize) params.set("pageSize", String(query.pageSize));

    const qs = params.toString();
    return apiFetch<PaginatedResponse<PublicProfessionalCardDto>>(
      `/api/v1/public/professionals${qs ? `?${qs}` : ""}`,
      { signal },
    );
  },

  getProfessionalBySlug(slug: string, signal?: AbortSignal) {
    return apiFetch<PublicProfessionalDetailDto>(
      `/api/v1/public/professionals/${encodeURIComponent(slug)}`,
      { signal },
    );
  },

  // Pro
  getProProfile(signal?: AbortSignal) {
    return apiFetch<ProProfilePrivateDto>("/api/v1/pro/profile", { signal });
  },

  updateProProfile(input: UpdateProProfileInput) {
    return apiFetch<ProProfilePrivateDto>("/api/v1/pro/profile", {
      method: "PATCH",
      body: input,
    });
  },

  createUnavailability(
    input: CreateUnavailabilityInput,
    idempotencyKey = createIdempotencyKey(),
  ) {
    return apiFetch<ProUnavailabilityDto>(
      "/api/v1/pro/profile/unavailabilities",
      {
        method: "POST",
        body: input,
        idempotencyKey,
      },
    );
  },

  deleteUnavailability(id: string) {
    return apiFetch<void>(
      `/api/v1/pro/profile/unavailabilities/${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );
  },

  getProKyc(signal?: AbortSignal) {
    return apiFetch<ProKycDossierDto>("/api/v1/pro/kyc", { signal });
  },

  uploadKycDocument(
    docType: KycDocumentType,
    file: File,
    onProgress?: (percent: number) => void,
    idempotencyKey = createIdempotencyKey(),
  ): Promise<KycDocumentSummaryDto> {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return Promise.reject(
        new ApiClientError({
          status: 0,
          code: "OFFLINE",
          message: FR_MESSAGES.errors.offlineDescription,
        }),
      );
    }

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/v1/pro/kyc/documents");
      xhr.withCredentials = true;

      const csrf = readCsrfToken();
      if (csrf) {
        xhr.setRequestHeader("X-CSRF-Token", csrf);
      }
      xhr.setRequestHeader("Idempotency-Key", idempotencyKey);

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      };

      xhr.onload = () => {
        let parsed: unknown = null;
        try {
          parsed = JSON.parse(xhr.responseText);
        } catch {
          parsed = null;
        }

        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed as KycDocumentSummaryDto);
          return;
        }

        const errBody = parsed as Partial<ApiErrorResponse> | null;
        const apiErr = errBody?.error;
        reject(
          new ApiClientError({
            status: xhr.status,
            code: apiErr?.code ?? "INTERNAL_ERROR",
            message: mapStatusFallbackMessage(xhr.status, apiErr?.message),
            requestId: apiErr?.requestId,
            details: apiErr?.details,
          }),
        );
      };

      xhr.onerror = () => {
        reject(
          new ApiClientError({
            status: 0,
            code: "NETWORK_ERROR",
            message: FR_MESSAGES.errors.offlineDescription,
          }),
        );
      };

      const formData = new FormData();
      formData.append("docType", docType);
      formData.append("file", file);
      xhr.send(formData);
    });
  },

  submitKyc() {
    return apiFetch<ProKycDossierDto>("/api/v1/pro/kyc/submit", {
      method: "POST",
    });
  },

  // Admin KYC
  getAdminKycList(
    params: { status?: KycStatus; page?: number; pageSize?: number },
    signal?: AbortSignal,
  ) {
    const qs = new URLSearchParams();
    if (params.status) qs.set("status", params.status);
    if (params.page) qs.set("page", String(params.page));
    if (params.pageSize) qs.set("pageSize", String(params.pageSize));
    const str = qs.toString();
    return apiFetch<PaginatedResponse<AdminKycSummaryDto>>(
      `/api/v1/admin/kyc${str ? `?${str}` : ""}`,
      { signal },
    );
  },

  getAdminKycDocumentDownload(dossierId: string, docId: string) {
    return apiFetch<{ signedUrl: string; expiresAt: string }>(
      `/api/v1/admin/kyc/${encodeURIComponent(dossierId)}/documents/${encodeURIComponent(docId)}/download`,
    );
  },

  submitAdminKycDecision(
    dossierId: string,
    input: AdminKycDecisionInput,
    idempotencyKey = createIdempotencyKey(),
  ) {
    return apiFetch<AdminKycSummaryDto>(
      `/api/v1/admin/kyc/${encodeURIComponent(dossierId)}/decision`,
      {
        method: "POST",
        body: input,
        idempotencyKey,
      },
    );
  },
};
