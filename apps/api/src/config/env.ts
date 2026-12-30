import { z } from 'zod';

const BooleanFlagSchema = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((val) => val === true || val === 'true' || val === '1');

export const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    APP_ORIGIN: z.string().url().default('http://localhost:3000'),
    DATABASE_URL: z
      .string()
      .min(1)
      .default('postgresql://postgres:postgres@localhost:5432/sos_juriste'),

    // Proxy strict : nombre exact de reverse proxies de confiance (jamais `true` aveugle)
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(1),

    // Secrets cryptographiques
    OTP_HMAC_SECRET: z
      .string()
      .min(16)
      .default('dev-only-otp-hmac-secret-change-in-prod'),
    MFA_ENCRYPTION_KEY: z
      .string()
      .min(32)
      .default('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'),
    STORAGE_SIGNING_SECRET: z
      .string()
      .min(16)
      .default('dev-only-storage-signing-secret-change-in-prod'),

    // Cookies & sessions
    COOKIE_NAME: z.string().min(1).default('sos_session'),
    CSRF_COOKIE_NAME: z.string().min(1).default('sos_csrf'),
    SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(168),

    // OTP
    OTP_TTL_SECONDS: z.coerce.number().int().min(60).max(900).default(300),
    OTP_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(5),

    // Envoi OTP par SMTP (facultatif au démarrage local, obligatoire pour livrer les e-mails)
    SMTP_HOST: z.string().trim().min(1).optional(),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
    SMTP_SECURE: BooleanFlagSchema.default(false),
    SMTP_USER: z.string().trim().min(1).optional(),
    SMTP_PASSWORD: z.string().min(1).optional(),
    SMTP_FROM: z.string().trim().email().optional(),

    // KYC
    KYC_UPLOAD_MAX_BYTES: z.coerce.number().int().min(1024).max(20 * 1024 * 1024).default(10 * 1024 * 1024),
    KYC_VALIDITY_MONTHS: z.coerce.number().int().min(1).max(60).default(12),
    ENFORCE_ADMIN_MFA: BooleanFlagSchema.default(true),

    // Interrupteurs de sécurité finance (strictement false par défaut)
    BILLING_ENABLED: BooleanFlagSchema.default(false),
    CREDITS_ENABLED: BooleanFlagSchema.default(false),
    ESCROW_ENABLED: BooleanFlagSchema.default(false),

    // Autres flags Lot 1
    AI_ENABLED: BooleanFlagSchema.default(true),
    VIDEO_CONSULTATION_ENABLED: BooleanFlagSchema.default(false),
    REQUEST_EXPIRY_BUSINESS_HOURS: z.coerce.number().int().min(1).max(336).default(48),
  })
  .superRefine((env, ctx) => {
    if (env.SMTP_HOST && !env.SMTP_FROM) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SMTP_FROM'],
        message: 'SMTP_FROM est requis lorsque SMTP_HOST est configuré',
      });
    }
    if (!env.SMTP_HOST && (env.SMTP_FROM || env.SMTP_USER || env.SMTP_PASSWORD)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SMTP_HOST'],
        message: 'SMTP_HOST est requis pour utiliser les autres paramètres SMTP',
      });
    }
    if (Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASSWORD)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SMTP_USER'],
        message: 'SMTP_USER et SMTP_PASSWORD doivent être configurés ensemble',
      });
    }

    if (env.NODE_ENV === 'production') {
      if (env.OTP_HMAC_SECRET.startsWith('dev-only-')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['OTP_HMAC_SECRET'],
          message: 'OTP_HMAC_SECRET doit être défini en production',
        });
      }
      if (env.MFA_ENCRYPTION_KEY.startsWith('0123456789abcdef')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['MFA_ENCRYPTION_KEY'],
          message: 'MFA_ENCRYPTION_KEY doit être défini en production',
        });
      }
      if (env.STORAGE_SIGNING_SECRET.startsWith('dev-only-')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['STORAGE_SIGNING_SECRET'],
          message: 'STORAGE_SIGNING_SECRET doit être défini en production',
        });
      }
    }
  });

export type AppEnv = z.infer<typeof EnvSchema>;

export function loadEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = EnvSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Configuration environnement invalide : ${issues}`);
  }
  return parsed.data;
}
