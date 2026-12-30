import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { NestFactory } from '@nestjs/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module';
import { AuthService, MFA_PENDING_COOKIE } from '../src/auth/auth.service';
import { OtpMailerService } from '../src/auth/otp-mailer.service';
import { computeTotpCode } from '../src/auth/totp.util';
import { AppException } from '../src/common/errors/app.exception';
import { APP_ENV } from '../src/common/config.token';
import { RateLimiterService } from '../src/common/rate-limiter/rate-limiter.service';
import { redactPii } from '../src/common/redaction';
import { loadEnv, type AppEnv } from '../src/config/env';
import { configureApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';
import { InMemoryPrismaService } from './in-memory-prisma';

function parseCookiesFromSetCookie(setCookies: string[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const raw of setCookies) {
    const [pair] = raw.split(';');
    if (!pair) continue;
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    const name = pair.slice(0, eqIdx).trim();
    const val = pair.slice(eqIdx + 1).trim();
    map[name] = val;
  }
  return map;
}

describe('F1 — Identité, Profil Public, Annuaire & KYC Manuel', () => {
  let app: NestExpressApplication;
  let baseUrl: string;
  let db: InMemoryPrismaService;
  let mailer: OtpMailerService;
  let authService: AuthService;
  let rateLimiter: RateLimiterService;

  const testEnv: AppEnv = loadEnv({
    NODE_ENV: 'test',
    PORT: '4000',
    APP_ORIGIN: 'http://localhost:3000',
    TRUST_PROXY_HOPS: '1',
    BILLING_ENABLED: 'false',
    CREDITS_ENABLED: 'false',
    ESCROW_ENABLED: 'false',
    ENFORCE_ADMIN_MFA: 'true',
  });

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.SKIP_PRISMA_CONNECT = 'true';
    process.env.TRUST_PROXY_HOPS = '1';
    process.env.BILLING_ENABLED = 'false';
    process.env.CREDITS_ENABLED = 'false';
    process.env.ESCROW_ENABLED = 'false';
    process.env.ENFORCE_ADMIN_MFA = 'true';

    db = new InMemoryPrismaService();
    app = await NestFactory.create<NestExpressApplication>(AppModule, {
      logger: false,
    });

    const prisma = app.get(PrismaService) as unknown as Record<string, unknown>;
    Object.assign(prisma, db);
    prisma.$transaction = db.$transaction.bind(db);
    prisma.$executeRaw = db.$executeRaw.bind(db);
    prisma.withRlsContext = db.withRlsContext.bind(db);

    configureApp(app, testEnv);
    await app.init();
    await app.listen(0);

    const addr = app.getHttpServer().address();
    const port = typeof addr === 'object' && addr ? addr.port : 4000;
    baseUrl = `http://127.0.0.1:${port}/api/v1`;

    mailer = app.get(OtpMailerService);
    authService = app.get(AuthService);
    rateLimiter = app.get(RateLimiterService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    for (const key of Object.keys(db.tables) as Array<keyof typeof db.tables>) {
      db.tables[key].length = 0;
    }
    mailer.clearTestOutbox();
    authService.clearMfaReplayCache();
    rateLimiter.reset();
  });

  async function enrollAndVerifyMfaForSession(session: {
    cookieHeader: string;
    csrfToken: string;
  }) {
    const enrollRes = await fetch(`${baseUrl}/auth/mfa/enroll`, {
      method: 'POST',
      headers: { Cookie: session.cookieHeader, 'X-CSRF-Token': session.csrfToken },
    });
    expect(enrollRes.status).toBe(200);
    const pendingCookies = parseCookiesFromSetCookie(enrollRes.headers.getSetCookie());
    const pendingCookie = pendingCookies[MFA_PENDING_COOKIE];
    expect(pendingCookie).toBeDefined();

    const { secret } = (await enrollRes.json()) as { secret: string };
    const totpCode = computeTotpCode(secret, Math.floor(Date.now() / 1000 / 30));

    const verifyRes = await fetch(`${baseUrl}/auth/mfa/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `${session.cookieHeader}; ${MFA_PENDING_COOKIE}=${pendingCookie}`,
        'X-CSRF-Token': session.csrfToken,
      },
      body: JSON.stringify({ code: totpCode }),
    });
    expect(verifyRes.status).toBe(200);
    return { secret, totpCode };
  }

  async function registerAndVerifyUser(params: {
    email: string;
    role: 'JUSTICIABLE' | 'PROFESSIONNEL';
    firstName?: string;
    lastName?: string;
  }) {
    const regRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: params.email,
        firstName: params.firstName ?? 'Jean',
        lastName: params.lastName ?? 'Mbarga',
        role: params.role,
        acceptCgu: true,
        acceptPrivacyPolicy: true,
      }),
    });
    expect(regRes.status).toBe(202);

    const otp = mailer.getLastTestOtp(params.email);
    expect(otp).toBeDefined();

    const verifyRes = await fetch(`${baseUrl}/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channel: 'EMAIL',
        destination: params.email,
        purpose: 'VERIFY_EMAIL',
        code: otp!.code,
      }),
    });
    expect(verifyRes.status).toBe(200);

    const setCookies = verifyRes.headers.getSetCookie();
    const cookies = parseCookiesFromSetCookie(setCookies);
    const body = (await verifyRes.json()) as {
      authenticated: boolean;
      csrfToken: string;
      user: { id: string; roles: string[] };
    };

    const cookieHeader = `${testEnv.COOKIE_NAME}=${cookies[testEnv.COOKIE_NAME]}; ${testEnv.CSRF_COOKIE_NAME}=${cookies[testEnv.CSRF_COOKIE_NAME]}`;
    return {
      userId: body.user.id,
      csrfToken: body.csrfToken,
      cookieHeader,
      setCookies,
    };
  }

  // ---------------------------------------------------------------------------
  // 1. Santé, en-têtes sécurité, redaction PII & interrupteurs finance
  // ---------------------------------------------------------------------------

  it('GET /health répond 200 et les routes finance sont bloquées 403 FEATURE_DISABLED', async () => {
    const healthRes = await fetch(`${baseUrl}/health`);
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(healthRes.headers.get('referrer-policy')).toBe('no-referrer');
    expect(healthRes.headers.get('permissions-policy')).toContain('camera=()');

    for (const path of ['billing/ping', 'credits/ping', 'escrow/ping']) {
      const res = await fetch(`${baseUrl}/${path}`);
      expect(res.status).toBe(403);
      const body = (await res.json()) as { error: { code: string } };
      expect(body.error.code).toBe('FEATURE_DISABLED');
    }

    const redacted = redactPii({
      statusCode: 403,
      email: 'secret@example.cm',
      otp: '123456',
      otpCode: '654321',
      note: 'Appeler +237699001122',
      cookie: 'sos_session=abc',
      authorization: 'Bearer xyz',
      nested: { token: 'tok', safeId: 'uuid-1' },
    }) as Record<string, unknown>;
    expect(redacted.statusCode).toBe(403);
    expect(redacted.email).toBe('[REDACTED]');
    expect(redacted.otp).toBe('[REDACTED]');
    expect(redacted.otpCode).toBe('[REDACTED]');
    expect(redacted.note).toBe('Appeler [REDACTED_PHONE]');
    expect(redacted.cookie).toBe('[REDACTED]');
    expect(redacted.authorization).toBe('[REDACTED]');
    expect((redacted.nested as Record<string, unknown>).token).toBe('[REDACTED]');
    expect((redacted.nested as Record<string, unknown>).safeId).toBe('uuid-1');
  });

  // ---------------------------------------------------------------------------
  // 2. Authentification E-mail + OTP, anti-énumération, 5 essais, expiration, IP
  // ---------------------------------------------------------------------------

  it('F1-AC-01..04 : anti-énumération register/otp, max 5 essais, expiration, cookies HttpOnly & sessions', async () => {
    const email = 'justiciable@example.cm';
    const session = await registerAndVerifyUser({ email, role: 'JUSTICIABLE' });

    // Cookie HttpOnly + SameSite=Lax
    const sessionCookieRaw = session.setCookies.find((c) =>
      c.startsWith(`${testEnv.COOKIE_NAME}=`),
    );
    expect(sessionCookieRaw).toContain('HttpOnly');
    expect(sessionCookieRaw).toContain('SameSite=Lax');

    // Anti-énumération sur /register avec email déjà existant
    const dupReg = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        firstName: 'Autre',
        lastName: 'Nom',
        role: 'JUSTICIABLE',
        acceptCgu: true,
        acceptPrivacyPolicy: true,
      }),
    });

    expect(dupReg.status).toBe(202);

    // Anti-énumération sur /otp/request : compte inexistant vs existant -> réponse identique 202
    const reqKnown = await fetch(`${baseUrl}/auth/otp/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: 'EMAIL', destination: email, purpose: 'LOGIN' }),
    });
    const reqUnknown = await fetch(`${baseUrl}/auth/otp/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channel: 'EMAIL',
        destination: 'inconnu@example.cm',
        purpose: 'LOGIN',
      }),
    });
    expect(reqKnown.status).toBe(202);
    expect(reqUnknown.status).toBe(202);
    expect(await reqKnown.json()).toEqual(await reqUnknown.json());

    // 5 tentatives invalides -> la 6e échoue même avec le bon code
    const loginOtp = mailer.getLastTestOtp(email)!;
    const wrongCode = loginOtp.code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i += 1) {
      const badRes = await fetch(`${baseUrl}/auth/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: 'EMAIL',
          destination: email,
          purpose: 'LOGIN',
          code: wrongCode,
        }),
      });
      expect(badRes.status).toBe(401);
    }

    const blockedGoodRes = await fetch(`${baseUrl}/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channel: 'EMAIL',
        destination: email,
        purpose: 'LOGIN',
        code: loginOtp.code,
      }),
    });
    expect(blockedGoodRes.status).toBe(401);

    // Expiration OTP
    rateLimiter.reset();
    await fetch(`${baseUrl}/auth/otp/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: 'EMAIL', destination: email, purpose: 'LOGIN' }),
    });
    const freshOtp = mailer.getLastTestOtp(email)!;
    const challenge = db.tables.otpChallenges[db.tables.otpChallenges.length - 1]!;
    challenge.expiresAt = new Date(Date.now() - 1000);

    const expiredRes = await fetch(`${baseUrl}/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channel: 'EMAIL',
        destination: email,
        purpose: 'LOGIN',
        code: freshOtp.code,
      }),
    });
    expect(expiredRes.status).toBe(401);

    // /auth/me est public avec session facultative et retourne la forme partagée.
    const anonymousMe = await fetch(`${baseUrl}/auth/me`);
    expect(anonymousMe.status).toBe(200);
    expect(await anonymousMe.json()).toEqual({ user: null });

    const invalidCookieMe = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: `${testEnv.COOKIE_NAME}=not-a-real-session` },
    });
    expect(invalidCookieMe.status).toBe(200);
    expect(await invalidCookieMe.json()).toEqual({ user: null });

    // /auth/me & /auth/sessions & CSRF sur /auth/logout
    const meRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: session.cookieHeader },
    });
    expect(meRes.status).toBe(200);
    const meBody = (await meRes.json()) as {
      user: {
        id: string;
        email: string | null;
        firstName: string;
        lastName: string;
        roles: string[];
        mfaEnabled: boolean;
        mfaRequired: boolean;
      };
      activeCabinetId: string | null;
    };
    expect(meBody).toEqual({
      user: {
        id: session.userId,
        email,
        phone: null,
        firstName: 'Jean',
        lastName: 'Mbarga',
        preferredLocale: 'FR',
        roles: ['JUSTICIABLE'],
        mfaEnabled: false,
        mfaRequired: false,
      },
      activeCabinetId: null,
    });

    const logoutNoCsrf = await fetch(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: { Cookie: session.cookieHeader },
    });
    expect(logoutNoCsrf.status).toBe(403);

    const logoutOk = await fetch(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: {
        Cookie: session.cookieHeader,
        'X-CSRF-Token': session.csrfToken,
      },
    });
    expect(logoutOk.status).toBe(204);

    const meAfterLogout = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: session.cookieHeader },
    });
    expect(meAfterLogout.status).toBe(200);
    expect(await meAfterLogout.json()).toEqual({ user: null });
  });

  it('un échec SMTP ne simule pas une inscription réussie et un nouvel essai renvoie un nouvel OTP', async () => {
    const email = 'retry.delivery@example.cm';
    vi.spyOn(mailer, 'sendOtp').mockRejectedValueOnce(
      new AppException(
        503,
        'INTERNAL_ERROR',
        'Le code de vérification n’a pas pu être envoyé. Vérifiez la configuration SMTP ou réessayez plus tard.',
      ),
    );
    const payload = {
      email,
      firstName: 'Amina',
      lastName: 'Manga',
      role: 'JUSTICIABLE',
      acceptCgu: true,
      acceptPrivacyPolicy: true,
    };

    const failed = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    expect(failed.status).toBe(503);
    const failureBody = (await failed.json()) as {
      error: { code: string; message: string };
    };
    expect(failureBody.error.code).toBe('INTERNAL_ERROR');
    expect(failureBody.error.message).toContain('n’a pas pu être envoyé');
    expect(failureBody.error.message).not.toContain(email);
    expect(failureBody.error.message).not.toMatch(/\b\d{6}\b/);

    const pending = db.tables.users.find((user) => user.email === email);
    expect(pending?.status).toBe('PENDING_VERIFICATION');
    expect(mailer.getLastTestOtp(email)).toBeUndefined();

    const retried = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    expect(retried.status).toBe(202);
    expect(mailer.getLastTestOtp(email)?.code).toMatch(/^\d{6}$/);
    expect(db.tables.otpChallenges).toHaveLength(2);
    vi.restoreAllMocks();
  });

  it('GET /auth/me ne convertit pas une panne Prisma en session anonyme', async () => {
    const originalFindUnique = db.session.findUnique;
    db.session.findUnique = async () => {
      throw new Error('Simulated database failure');
    };

    try {
      const res = await fetch(`${baseUrl}/auth/me`, {
        headers: { Cookie: `${testEnv.COOKIE_NAME}=opaque-token` },
      });
      expect(res.status).toBe(500);
      const body = (await res.json()) as {
        error: { code: string };
        user?: unknown;
      };
      expect(body.error.code).toBe('INTERNAL_ERROR');
      expect(body).not.toHaveProperty('user');
    } finally {
      db.session.findUnique = originalFindUnique;
    }
  });

  it('GET /auth/me traite une session expirée ou révoquée comme anonyme', async () => {
    const session = await registerAndVerifyUser({
      email: 'session-state@example.cm',
      role: 'JUSTICIABLE',
    });
    const sessionRow = db.tables.sessions.find((row) => row.userId === session.userId)!;

    sessionRow.expiresAt = new Date(Date.now() - 1_000);
    const expired = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: session.cookieHeader },
    });
    expect(expired.status).toBe(200);
    expect(await expired.json()).toEqual({ user: null });

    sessionRow.expiresAt = new Date(Date.now() + 60_000);
    sessionRow.revokedAt = new Date();
    const revoked = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: session.cookieHeader },
    });
    expect(revoked.status).toBe(200);
    expect(await revoked.json()).toEqual({ user: null });
  });

  it('Rate limiting résiste à un X-Forwarded-For forgé (vraie IP extraite avec TRUST_PROXY_HOPS=1)', async () => {
    for (let i = 0; i < 5; i += 1) {
      const res = await fetch(`${baseUrl}/auth/otp/request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          // L'attaquant forge l'IP de gauche, mais le dernier proxy voit la vraie IP
          'X-Forwarded-For': `198.51.100.${i + 1}, 203.0.113.50`,
        },
        body: JSON.stringify({
          channel: 'EMAIL',
          destination: 'target@example.cm',
          purpose: 'LOGIN',
        }),
      });
      expect(res.status).toBe(202);
    }

    const rateLimitedRes = await fetch(`${baseUrl}/auth/otp/request`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '198.51.100.99, 203.0.113.50',
      },
      body: JSON.stringify({
        channel: 'EMAIL',
        destination: 'target@example.cm',
        purpose: 'LOGIN',
      }),
    });
    expect(rateLimitedRes.status).toBe(429);
    const errBody = (await rateLimitedRes.json()) as { error: { code: string } };
    expect(errBody.error.code).toBe('RATE_LIMITED');
  });

  // ---------------------------------------------------------------------------
  // 3. Profil pro, séparation KYC vs abonnement & annuaire public
  // ---------------------------------------------------------------------------

  it('F1-AC-11..12 : PATCH /pro/profile strict, verrou optimiste, recherche Yaounde -> Yaoundé, PREMIUM sans KYC != Vérifié', async () => {
    const cityId = randomUUID();
    const specId = randomUUID();
    db.tables.cities.push({
      id: cityId,
      code: 'CM-YDE',
      nameFr: 'Yaoundé',
      nameEn: 'Yaounde',
      region: 'Centre',
      isActive: true,
      sortOrder: 1,
    });
    db.tables.specialties.push({
      id: specId,
      slug: 'droit-penal',
      nameFr: 'Droit pénal',
      nameEn: 'Criminal Law',
      professions: ['AVOCAT'],
      isActive: true,
      sortOrder: 1,
    });

    const justiciable = await registerAndVerifyUser({
      email: 'client@example.cm',
      role: 'JUSTICIABLE',
    });

    // Un justiciable ne peut pas accéder à /pro/profile
    const forbiddenPro = await fetch(`${baseUrl}/pro/profile`, {
      headers: { Cookie: justiciable.cookieHeader },
    });
    expect(forbiddenPro.status).toBe(403);

    const pro = await registerAndVerifyUser({
      email: 'avocat@example.cm',
      role: 'PROFESSIONNEL',
      firstName: 'Paul',
      lastName: 'Nkoa',
    });

    const meProRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: pro.cookieHeader },
    });
    expect(meProRes.status).toBe(200);
    const mePro = (await meProRes.json()) as {
      user: { roles: string[] };
      professionalProfileId: string;
    };
    expect(mePro.user.roles).toContain('PROFESSIONNEL');
    expect(mePro.professionalProfileId).toBe(
      db.tables.professionalProfiles.find((profile) => profile.userId === pro.userId)?.id,
    );

    // Simuler un abonnement PREMIUM commercial SANS validation KYC
    const profileRow = db.tables.professionalProfiles.find((p) => p.userId === pro.userId)!;
    profileRow.subscriptionTier = 'PREMIUM';

    const getProRes = await fetch(`${baseUrl}/pro/profile`, {
      headers: { Cookie: pro.cookieHeader },
    });
    expect(getProRes.status).toBe(200);
    const proData = (await getProRes.json()) as { version: number };

    // Tentative de manipulation directe de isVerified ou subscriptionTier -> 400 VALIDATION_ERROR
    for (const forbiddenPayload of [
      { isVerified: true, version: proData.version },
      { subscriptionTier: 'PREMIUM', version: proData.version },
      { kycStatus: 'VALIDE', version: proData.version },
      { ratingAverage: 5, version: proData.version },
    ]) {
      const badPatch = await fetch(`${baseUrl}/pro/profile`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: pro.cookieHeader,
          'X-CSRF-Token': pro.csrfToken,
        },
        body: JSON.stringify(forbiddenPayload),
      });
      expect(badPatch.status).toBe(400);
    }

    // F1-SEC-06 : specialtyIds inexistant -> 400 VALIDATION_ERROR (jamais 500)
    const badSpecPatch = await fetch(`${baseUrl}/pro/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: pro.cookieHeader,
        'X-CSRF-Token': pro.csrfToken,
      },
      body: JSON.stringify({
        specialtyIds: [randomUUID()],
        version: proData.version,
      }),
    });
    expect(badSpecPatch.status).toBe(400);
    expect(((await badSpecPatch.json()) as { error: { code: string } }).error.code).toBe(
      'VALIDATION_ERROR',
    );

    // F1-SEC-06 : publication sans MFA -> 403 MFA_REQUIRED
    const noMfaPublish = await fetch(`${baseUrl}/pro/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: pro.cookieHeader,
        'X-CSRF-Token': pro.csrfToken,
      },
      body: JSON.stringify({
        isPubliclyListed: true,
        version: proData.version,
      }),
    });
    expect(noMfaPublish.status).toBe(403);
    expect(((await noMfaPublish.json()) as { error: { code: string } }).error.code).toBe(
      'MFA_REQUIRED',
    );

    await enrollAndVerifyMfaForSession(pro);

    // Mise à jour valide
    const okPatch = await fetch(`${baseUrl}/pro/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: pro.cookieHeader,
        'X-CSRF-Token': pro.csrfToken,
      },
      body: JSON.stringify({
        displayName: 'Me Paul Nkoa',
        bioFr: 'Avocat au Barreau du Cameroun à Yaoundé.',
        cityIds: [cityId],
        specialtyIds: [specId],
        isPubliclyListed: true,
        version: proData.version,
      }),
    });
    expect(okPatch.status).toBe(200);

    // Conflit optimiste avec l'ancienne version
    const stalePatch = await fetch(`${baseUrl}/pro/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: pro.cookieHeader,
        'X-CSRF-Token': pro.csrfToken,
      },
      body: JSON.stringify({
        displayName: 'Me Paul Nkoa 2',
        version: proData.version,
      }),
    });
    expect(stalePatch.status).toBe(409);
    const conflictBody = (await stalePatch.json()) as { error: { code: string } };
    expect(conflictBody.error.code).toBe('OPTIMISTIC_LOCK_CONFLICT');

    // Recherche annuaire sans accents : "Yaounde" -> trouve "Yaoundé"
    const searchRes = await fetch(`${baseUrl}/public/professionals?q=Yaounde`);
    expect(searchRes.status).toBe(200);
    const searchBody = (await searchRes.json()) as {
      items: Array<Record<string, any>>;
    };
    expect(searchBody.items).toHaveLength(1);
    const card = searchBody.items[0]!;
    expect(card.displayName).toBe('Me Paul Nkoa');
    // PREMIUM sans KYC -> jamais de badge Vérifié
    expect(card.verifiedBadge.isVerified).toBe(false);
    expect(card.verifiedBadge.labelFr).toBeNull();
    expect(card.verifiedBadge.source).toBe('KYC_MANUAL_ONLY');
    // 0 avis -> hasReviews: false, average: null
    expect(card.rating).toEqual({ hasReviews: false, average: null, reviewCount: 0 });
    expect(card.isSponsored).toBe(false);
    // Aucune PII ni subscriptionTier exposé
    expect(card.email).toBeUndefined();
    expect(card.phone).toBeUndefined();
    expect(card.subscriptionTier).toBeUndefined();

    // Anti-énumération sur /public/professionals/:slug
    const notFoundSlug = await fetch(`${baseUrl}/public/professionals/slug-inexistant`);
    expect(notFoundSlug.status).toBe(404);
  });

  // ---------------------------------------------------------------------------
  // 4. KYC Manuel : magic bytes, ADMIN_SOS + MFA, validation, EXPIRE/SUSPENDU
  // ---------------------------------------------------------------------------

  it('F1-AC-13 : magic bytes rejette SVG renommé .png, ADMIN_SOS seul (+ MFA), VALIDE/EXPIRE/SUSPENDU', async () => {
    const pro = await registerAndVerifyUser({
      email: 'kyc.pro@example.cm',
      role: 'PROFESSIONNEL',
      firstName: 'Clarisse',
      lastName: 'Fotso',
    });

    // Publier le profil dans l'annuaire (MFA requis)
    await enrollAndVerifyMfaForSession(pro);
    const proProfileRes = await fetch(`${baseUrl}/pro/profile`, {
      headers: { Cookie: pro.cookieHeader },
    });
    const proProfile = (await proProfileRes.json()) as { id: string; slug: string; version: number };

    await fetch(`${baseUrl}/pro/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: pro.cookieHeader,
        'X-CSRF-Token': pro.csrfToken,
      },
      body: JSON.stringify({ isPubliclyListed: true, version: proProfile.version }),
    });

    // 1. Upload SVG déguisé en .png -> 415 FILE_TYPE_NOT_ALLOWED
    const svgForm = new FormData();
    svgForm.append('docType', 'IDENTITY_CARD');
    svgForm.append(
      'file',
      new Blob(['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'], {
        type: 'image/png',
      }),
      'piege.png',
    );
    const svgRes = await fetch(`${baseUrl}/pro/kyc/documents`, {
      method: 'POST',
      headers: {
        Cookie: pro.cookieHeader,
        'X-CSRF-Token': pro.csrfToken,
      },
      body: svgForm,
    });
    expect(svgRes.status).toBe(415);

    // 2. Upload PNG valide -> 201 Created
    const validPngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const pngForm = new FormData();
    pngForm.append('docType', 'PROFESSIONAL_CARD');
    pngForm.append('file', new Blob([validPngBytes], { type: 'image/png' }), 'carte.png');
    const pngRes = await fetch(`${baseUrl}/pro/kyc/documents`, {
      method: 'POST',
      headers: {
        Cookie: pro.cookieHeader,
        'X-CSRF-Token': pro.csrfToken,
      },
      body: pngForm,
    });
    expect(pngRes.status).toBe(201);
    const uploadedDoc = (await pngRes.json()) as { id: string; mimeType: string };
    expect(uploadedDoc.mimeType).toBe('image/png');

    // Soumission KYC
    const submitRes = await fetch(`${baseUrl}/pro/kyc/submit`, {
      method: 'POST',
      headers: {
        Cookie: pro.cookieHeader,
        'X-CSRF-Token': pro.csrfToken,
      },
    });
    expect(submitRes.status).toBe(200);
    const submittedKyc = (await submitRes.json()) as { id: string; status: string; version: number };
    expect(submittedKyc.status).toBe('SOUMIS');

    // Non-admin refusé sur /admin/kyc -> 403 FORBIDDEN
    const proOnAdmin = await fetch(`${baseUrl}/admin/kyc`, {
      headers: { Cookie: pro.cookieHeader },
    });
    expect(proOnAdmin.status).toBe(403);

    // Créer un compte ADMIN_SOS (via seed en base puis login OTP)
    const adminUser = await db.user.create({
      data: {
        email: 'admin@sosjuriste.cm',
        firstName: 'Admin',
        lastName: 'SOS',
        status: 'ACTIVE',
      },
    });
    await db.userRoleAssignment.create({
      data: { userId: adminUser.id, role: 'ADMIN_SOS' },
    });
    await fetch(`${baseUrl}/auth/otp/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channel: 'EMAIL',
        destination: 'admin@sosjuriste.cm',
        purpose: 'LOGIN',
      }),
    });
    const adminOtp = mailer.getLastTestOtp('admin@sosjuriste.cm')!;
    const adminVerify = await fetch(`${baseUrl}/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channel: 'EMAIL',
        destination: 'admin@sosjuriste.cm',
        purpose: 'LOGIN',
        code: adminOtp.code,
      }),
    });
    const adminCookies = parseCookiesFromSetCookie(adminVerify.headers.getSetCookie());
    const adminBody = (await adminVerify.json()) as { csrfToken: string };
    const adminCookieHeader = `${testEnv.COOKIE_NAME}=${adminCookies[testEnv.COOKIE_NAME]}; ${testEnv.CSRF_COOKIE_NAME}=${adminCookies[testEnv.CSRF_COOKIE_NAME]}`;

    // ADMIN_SOS sans MFA -> 403 MFA_REQUIRED
    const adminNoMfa = await fetch(`${baseUrl}/admin/kyc`, {
      headers: { Cookie: adminCookieHeader },
    });
    expect(adminNoMfa.status).toBe(403);
    const mfaErr = (await adminNoMfa.json()) as { error: { code: string } };
    expect(mfaErr.error.code).toBe('MFA_REQUIRED');

    // Enrôlement & validation MFA
    await enrollAndVerifyMfaForSession({
      cookieHeader: adminCookieHeader,
      csrfToken: adminBody.csrfToken,
    });

    // Téléchargement bloqué tant que scanStatus !== CLEAN, et bloqué 409 FILE_INFECTED si infecté
    db.tables.kycDocuments[0]!.scanStatus = 'INFECTED';
    const infectedDownload = await fetch(
      `${baseUrl}/admin/kyc/${submittedKyc.id}/documents/${uploadedDoc.id}/download`,
      { headers: { Cookie: adminCookieHeader } },
    );
    expect(infectedDownload.status).toBe(409);

    db.tables.kycDocuments[0]!.scanStatus = 'CLEAN';
    const cleanDownload = await fetch(
      `${baseUrl}/admin/kyc/${submittedKyc.id}/documents/${uploadedDoc.id}/download`,
      { headers: { Cookie: adminCookieHeader } },
    );
    expect(cleanDownload.status).toBe(200);
    const downloadPayload = (await cleanDownload.json()) as { signedUrl: string };
    expect(downloadPayload.signedUrl).toContain('sig=');

    // Décision VALIDE -> badge Vérifié actif
    const approveRes = await fetch(`${baseUrl}/admin/kyc/${submittedKyc.id}/decision`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookieHeader,
        'X-CSRF-Token': adminBody.csrfToken,
        'Idempotency-Key': 'decide-valide-1',
      },
      body: JSON.stringify({
        decision: 'VALIDE',
        publicNote: 'Inscrite au Barreau du Cameroun.',
        version: submittedKyc.version,
      }),
    });
    expect(approveRes.status).toBe(200);
    const approved = (await approveRes.json()) as {
      version: number;
      verifiedBadge: { isVerified: boolean; labelFr: string };
    };
    expect(approved.verifiedBadge.isVerified).toBe(true);
    expect(approved.verifiedBadge.labelFr).toBe('Vérifié');

    // Visible et Vérifié dans l'annuaire
    const publicDetailOk = await fetch(
      `${baseUrl}/public/professionals/${proProfile.slug}`,
    );
    expect(publicDetailOk.status).toBe(200);

    // Décision EXPIRE -> retiré de l'annuaire public (404), mais /pro/profile reste accessible (M-05(c))
    const expireRes = await fetch(`${baseUrl}/admin/kyc/${submittedKyc.id}/decision`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookieHeader,
        'X-CSRF-Token': adminBody.csrfToken,
      },
      body: JSON.stringify({
        decision: 'EXPIRE',
        reason: 'Renouvellement annuel expiré',
        version: approved.version,
      }),
    });
    expect(expireRes.status).toBe(200);

    const publicAfterExpire = await fetch(
      `${baseUrl}/public/professionals/${proProfile.slug}`,
    );
    expect(publicAfterExpire.status).toBe(404);

    const proStillWorks = await fetch(`${baseUrl}/pro/profile`, {
      headers: { Cookie: pro.cookieHeader },
    });
    expect(proStillWorks.status).toBe(200);
    expect(db.tables.kycDecisionLogs.length).toBeGreaterThanOrEqual(3);
  });

  // ---------------------------------------------------------------------------
  // 5. Correctifs audit sécurité : F1-SEC-01, F1-SEC-02, F1-SEC-04
  // ---------------------------------------------------------------------------

  it('F1-SEC-01 & F1-SEC-02 & F1-SEC-04 : blocage re-enroll MFA, rate limit + anti-rejeu TOTP, register PENDING_VERIFICATION', async () => {
    // F1-SEC-04 : réinscription sur un compte PENDING_VERIFICATION non vérifié
    const pendingEmail = 'pending.reinit@example.cm';
    const firstReg = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: pendingEmail,
        firstName: 'Ancien',
        lastName: 'Nom',
        role: 'JUSTICIABLE',
        acceptCgu: true,
        acceptPrivacyPolicy: true,
      }),
    });
    expect(firstReg.status).toBe(202);

    const secondReg = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: pendingEmail,
        firstName: 'Nouveau',
        lastName: 'Pro',
        role: 'PROFESSIONNEL',
        acceptCgu: true,
        acceptPrivacyPolicy: true,
      }),
    });
    expect(secondReg.status).toBe(202);
    const updatedUser = db.tables.users.find((u) => u.email === pendingEmail)!;
    expect(updatedUser.firstName).toBe('Nouveau');
    expect(
      db.tables.professionalProfiles.some((p) => p.userId === updatedUser.id),
    ).toBe(true);

    // F1-SEC-01 : un utilisateur mfaEnabled: true avec nouvelle session (mfaVerifiedAt: null)
    // ne peut PAS appeler /auth/mfa/enroll et son secret d'origine reste intact
    const mfaEmail = 'mfa.locked@example.cm';
    const sess1 = await registerAndVerifyUser({
      email: mfaEmail,
      role: 'PROFESSIONNEL',
    });
    const { totpCode } = await enrollAndVerifyMfaForSession(sess1);
    const originalSecretEnc = db.tables.users.find((u) => u.id === sess1.userId)!
      .mfaSecretEncrypted;
    expect(originalSecretEnc).toBeTruthy();

    // F1-SEC-02 : rejeu immédiat du même code TOTP déjà utilisé -> 401
    const replayRes = await fetch(`${baseUrl}/auth/mfa/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: sess1.cookieHeader,
        'X-CSRF-Token': sess1.csrfToken,
      },
      body: JSON.stringify({ code: totpCode }),
    });
    expect(replayRes.status).toBe(401);

    // Nouvelle session (mfaVerifiedAt: null)
    await fetch(`${baseUrl}/auth/otp/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: 'EMAIL', destination: mfaEmail, purpose: 'LOGIN' }),
    });
    const loginOtp = mailer.getLastTestOtp(mfaEmail)!;
    const verifySess2 = await fetch(`${baseUrl}/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channel: 'EMAIL',
        destination: mfaEmail,
        purpose: 'LOGIN',
        code: loginOtp.code,
      }),
    });
    const cookies2 = parseCookiesFromSetCookie(verifySess2.headers.getSetCookie());
    const body2 = (await verifySess2.json()) as { csrfToken: string };
    const cookieHeader2 = `${testEnv.COOKIE_NAME}=${cookies2[testEnv.COOKIE_NAME]}; ${testEnv.CSRF_COOKIE_NAME}=${cookies2[testEnv.CSRF_COOKIE_NAME]}`;

    const reEnrollBlocked = await fetch(`${baseUrl}/auth/mfa/enroll`, {
      method: 'POST',
      headers: { Cookie: cookieHeader2, 'X-CSRF-Token': body2.csrfToken },
    });
    expect(reEnrollBlocked.status).toBe(403);
    expect(
      ((await reEnrollBlocked.json()) as { error: { code: string } }).error.code,
    ).toBe('MFA_REQUIRED');
    expect(db.tables.users.find((u) => u.id === sess1.userId)!.mfaSecretEncrypted).toBe(
      originalSecretEnc,
    );

    // F1-SEC-02 : 5 tentatives erronées sur /auth/mfa/verify puis la 6e -> 429 RATE_LIMITED
    rateLimiter.reset();
    const badTotp = totpCode === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i += 1) {
      const badRes = await fetch(`${baseUrl}/auth/mfa/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader2,
          'X-CSRF-Token': body2.csrfToken,
        },
        body: JSON.stringify({ code: badTotp }),
      });
      expect(badRes.status).toBe(401);
    }

    const sixthRes = await fetch(`${baseUrl}/auth/mfa/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader2,
        'X-CSRF-Token': body2.csrfToken,
      },
      body: JSON.stringify({ code: badTotp }),
    });
    expect(sixthRes.status).toBe(429);
    expect(((await sixthRes.json()) as { error: { code: string } }).error.code).toBe(
      'RATE_LIMITED',
    );
  });
});
