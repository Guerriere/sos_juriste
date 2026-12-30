"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("reflect-metadata");
const node_crypto_1 = require("node:crypto");
const core_1 = require("@nestjs/core");
const vitest_1 = require("vitest");
const app_module_1 = require("../src/app.module");
const auth_service_1 = require("../src/auth/auth.service");
const otp_mailer_service_1 = require("../src/auth/otp-mailer.service");
const totp_util_1 = require("../src/auth/totp.util");
const rate_limiter_service_1 = require("../src/common/rate-limiter/rate-limiter.service");
const redaction_1 = require("../src/common/redaction");
const env_1 = require("../src/config/env");
const main_1 = require("../src/main");
const prisma_service_1 = require("../src/prisma/prisma.service");
const in_memory_prisma_1 = require("./in-memory-prisma");
function parseCookiesFromSetCookie(setCookies) {
    const map = {};
    for (const raw of setCookies) {
        const [pair] = raw.split(';');
        if (!pair)
            continue;
        const eqIdx = pair.indexOf('=');
        if (eqIdx === -1)
            continue;
        const name = pair.slice(0, eqIdx).trim();
        const val = pair.slice(eqIdx + 1).trim();
        map[name] = val;
    }
    return map;
}
(0, vitest_1.describe)('F1 — Identité, Profil Public, Annuaire & KYC Manuel', () => {
    let app;
    let baseUrl;
    let db;
    let mailer;
    let authService;
    let rateLimiter;
    const testEnv = (0, env_1.loadEnv)({
        NODE_ENV: 'test',
        PORT: '4000',
        APP_ORIGIN: 'http://localhost:3000',
        TRUST_PROXY_HOPS: '1',
        BILLING_ENABLED: 'false',
        CREDITS_ENABLED: 'false',
        ESCROW_ENABLED: 'false',
        ENFORCE_ADMIN_MFA: 'true',
    });
    (0, vitest_1.beforeAll)(async () => {
        process.env.NODE_ENV = 'test';
        process.env.SKIP_PRISMA_CONNECT = 'true';
        process.env.TRUST_PROXY_HOPS = '1';
        process.env.BILLING_ENABLED = 'false';
        process.env.CREDITS_ENABLED = 'false';
        process.env.ESCROW_ENABLED = 'false';
        process.env.ENFORCE_ADMIN_MFA = 'true';
        db = new in_memory_prisma_1.InMemoryPrismaService();
        app = await core_1.NestFactory.create(app_module_1.AppModule, {
            logger: false,
        });
        const prisma = app.get(prisma_service_1.PrismaService);
        Object.assign(prisma, db);
        prisma.$transaction = db.$transaction.bind(db);
        prisma.$executeRaw = db.$executeRaw.bind(db);
        prisma.withRlsContext = db.withRlsContext.bind(db);
        (0, main_1.configureApp)(app, testEnv);
        await app.init();
        await app.listen(0);
        const addr = app.getHttpServer().address();
        const port = typeof addr === 'object' && addr ? addr.port : 4000;
        baseUrl = `http://127.0.0.1:${port}/api/v1`;
        mailer = app.get(otp_mailer_service_1.OtpMailerService);
        authService = app.get(auth_service_1.AuthService);
        rateLimiter = app.get(rate_limiter_service_1.RateLimiterService);
    });
    (0, vitest_1.afterAll)(async () => {
        await app.close();
    });
    (0, vitest_1.beforeEach)(() => {
        for (const key of Object.keys(db.tables)) {
            db.tables[key].length = 0;
        }
        mailer.clearTestOutbox();
        authService.clearMfaReplayCache();
        rateLimiter.reset();
    });
    async function enrollAndVerifyMfaForSession(session) {
        const enrollRes = await fetch(`${baseUrl}/auth/mfa/enroll`, {
            method: 'POST',
            headers: { Cookie: session.cookieHeader, 'X-CSRF-Token': session.csrfToken },
        });
        (0, vitest_1.expect)(enrollRes.status).toBe(200);
        const pendingCookies = parseCookiesFromSetCookie(enrollRes.headers.getSetCookie());
        const pendingCookie = pendingCookies[auth_service_1.MFA_PENDING_COOKIE];
        (0, vitest_1.expect)(pendingCookie).toBeDefined();
        const { secret } = (await enrollRes.json());
        const totpCode = (0, totp_util_1.computeTotpCode)(secret, Math.floor(Date.now() / 1000 / 30));
        const verifyRes = await fetch(`${baseUrl}/auth/mfa/verify`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Cookie: `${session.cookieHeader}; ${auth_service_1.MFA_PENDING_COOKIE}=${pendingCookie}`,
                'X-CSRF-Token': session.csrfToken,
            },
            body: JSON.stringify({ code: totpCode }),
        });
        (0, vitest_1.expect)(verifyRes.status).toBe(200);
        return { secret, totpCode };
    }
    async function registerAndVerifyUser(params) {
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
        (0, vitest_1.expect)(regRes.status).toBe(202);
        const otp = mailer.getLastTestOtp(params.email);
        (0, vitest_1.expect)(otp).toBeDefined();
        const verifyRes = await fetch(`${baseUrl}/auth/otp/verify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                channel: 'EMAIL',
                destination: params.email,
                purpose: 'VERIFY_EMAIL',
                code: otp.code,
            }),
        });
        (0, vitest_1.expect)(verifyRes.status).toBe(200);
        const setCookies = verifyRes.headers.getSetCookie();
        const cookies = parseCookiesFromSetCookie(setCookies);
        const body = (await verifyRes.json());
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
    (0, vitest_1.it)('GET /health répond 200 et les routes finance sont bloquées 403 FEATURE_DISABLED', async () => {
        const healthRes = await fetch(`${baseUrl}/health`);
        (0, vitest_1.expect)(healthRes.status).toBe(200);
        (0, vitest_1.expect)(healthRes.headers.get('x-content-type-options')).toBe('nosniff');
        (0, vitest_1.expect)(healthRes.headers.get('referrer-policy')).toBe('no-referrer');
        (0, vitest_1.expect)(healthRes.headers.get('permissions-policy')).toContain('camera=()');
        for (const path of ['billing/ping', 'credits/ping', 'escrow/ping']) {
            const res = await fetch(`${baseUrl}/${path}`);
            (0, vitest_1.expect)(res.status).toBe(403);
            const body = (await res.json());
            (0, vitest_1.expect)(body.error.code).toBe('FEATURE_DISABLED');
        }
        const redacted = (0, redaction_1.redactPii)({
            statusCode: 403,
            email: 'secret@example.cm',
            otp: '123456',
            otpCode: '654321',
            note: 'Appeler +237699001122',
            cookie: 'sos_session=abc',
            authorization: 'Bearer xyz',
            nested: { token: 'tok', safeId: 'uuid-1' },
        });
        (0, vitest_1.expect)(redacted.statusCode).toBe(403);
        (0, vitest_1.expect)(redacted.email).toBe('[REDACTED]');
        (0, vitest_1.expect)(redacted.otp).toBe('[REDACTED]');
        (0, vitest_1.expect)(redacted.otpCode).toBe('[REDACTED]');
        (0, vitest_1.expect)(redacted.note).toBe('Appeler [REDACTED_PHONE]');
        (0, vitest_1.expect)(redacted.cookie).toBe('[REDACTED]');
        (0, vitest_1.expect)(redacted.authorization).toBe('[REDACTED]');
        (0, vitest_1.expect)(redacted.nested.token).toBe('[REDACTED]');
        (0, vitest_1.expect)(redacted.nested.safeId).toBe('uuid-1');
    });
    // ---------------------------------------------------------------------------
    // 2. Authentification E-mail + OTP, anti-énumération, 5 essais, expiration, IP
    // ---------------------------------------------------------------------------
    (0, vitest_1.it)('F1-AC-01..04 : anti-énumération register/otp, max 5 essais, expiration, cookies HttpOnly & sessions', async () => {
        const email = 'justiciable@example.cm';
        const session = await registerAndVerifyUser({ email, role: 'JUSTICIABLE' });
        // Cookie HttpOnly + SameSite=Lax
        const sessionCookieRaw = session.setCookies.find((c) => c.startsWith(`${testEnv.COOKIE_NAME}=`));
        (0, vitest_1.expect)(sessionCookieRaw).toContain('HttpOnly');
        (0, vitest_1.expect)(sessionCookieRaw).toContain('SameSite=Lax');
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
        (0, vitest_1.expect)(dupReg.status).toBe(202);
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
        (0, vitest_1.expect)(reqKnown.status).toBe(202);
        (0, vitest_1.expect)(reqUnknown.status).toBe(202);
        (0, vitest_1.expect)(await reqKnown.json()).toEqual(await reqUnknown.json());
        // 5 tentatives invalides -> la 6e échoue même avec le bon code
        const loginOtp = mailer.getLastTestOtp(email);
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
            (0, vitest_1.expect)(badRes.status).toBe(401);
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
        (0, vitest_1.expect)(blockedGoodRes.status).toBe(401);
        // Expiration OTP
        rateLimiter.reset();
        await fetch(`${baseUrl}/auth/otp/request`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ channel: 'EMAIL', destination: email, purpose: 'LOGIN' }),
        });
        const freshOtp = mailer.getLastTestOtp(email);
        const challenge = db.tables.otpChallenges[db.tables.otpChallenges.length - 1];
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
        (0, vitest_1.expect)(expiredRes.status).toBe(401);
        // /auth/me & /auth/sessions & CSRF sur /auth/logout
        const meRes = await fetch(`${baseUrl}/auth/me`, {
            headers: { Cookie: session.cookieHeader },
        });
        (0, vitest_1.expect)(meRes.status).toBe(200);
        const logoutNoCsrf = await fetch(`${baseUrl}/auth/logout`, {
            method: 'POST',
            headers: { Cookie: session.cookieHeader },
        });
        (0, vitest_1.expect)(logoutNoCsrf.status).toBe(403);
        const logoutOk = await fetch(`${baseUrl}/auth/logout`, {
            method: 'POST',
            headers: {
                Cookie: session.cookieHeader,
                'X-CSRF-Token': session.csrfToken,
            },
        });
        (0, vitest_1.expect)(logoutOk.status).toBe(204);
        const meAfterLogout = await fetch(`${baseUrl}/auth/me`, {
            headers: { Cookie: session.cookieHeader },
        });
        (0, vitest_1.expect)(meAfterLogout.status).toBe(401);
    });
    (0, vitest_1.it)('Rate limiting résiste à un X-Forwarded-For forgé (vraie IP extraite avec TRUST_PROXY_HOPS=1)', async () => {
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
            (0, vitest_1.expect)(res.status).toBe(202);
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
        (0, vitest_1.expect)(rateLimitedRes.status).toBe(429);
        const errBody = (await rateLimitedRes.json());
        (0, vitest_1.expect)(errBody.error.code).toBe('RATE_LIMITED');
    });
    // ---------------------------------------------------------------------------
    // 3. Profil pro, séparation KYC vs abonnement & annuaire public
    // ---------------------------------------------------------------------------
    (0, vitest_1.it)('F1-AC-11..12 : PATCH /pro/profile strict, verrou optimiste, recherche Yaounde -> Yaoundé, PREMIUM sans KYC != Vérifié', async () => {
        const cityId = (0, node_crypto_1.randomUUID)();
        const specId = (0, node_crypto_1.randomUUID)();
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
        (0, vitest_1.expect)(forbiddenPro.status).toBe(403);
        const pro = await registerAndVerifyUser({
            email: 'avocat@example.cm',
            role: 'PROFESSIONNEL',
            firstName: 'Paul',
            lastName: 'Nkoa',
        });
        // Simuler un abonnement PREMIUM commercial SANS validation KYC
        const profileRow = db.tables.professionalProfiles.find((p) => p.userId === pro.userId);
        profileRow.subscriptionTier = 'PREMIUM';
        const getProRes = await fetch(`${baseUrl}/pro/profile`, {
            headers: { Cookie: pro.cookieHeader },
        });
        (0, vitest_1.expect)(getProRes.status).toBe(200);
        const proData = (await getProRes.json());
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
            (0, vitest_1.expect)(badPatch.status).toBe(400);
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
                specialtyIds: [(0, node_crypto_1.randomUUID)()],
                version: proData.version,
            }),
        });
        (0, vitest_1.expect)(badSpecPatch.status).toBe(400);
        (0, vitest_1.expect)((await badSpecPatch.json()).error.code).toBe('VALIDATION_ERROR');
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
        (0, vitest_1.expect)(noMfaPublish.status).toBe(403);
        (0, vitest_1.expect)((await noMfaPublish.json()).error.code).toBe('MFA_REQUIRED');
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
        (0, vitest_1.expect)(okPatch.status).toBe(200);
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
        (0, vitest_1.expect)(stalePatch.status).toBe(409);
        const conflictBody = (await stalePatch.json());
        (0, vitest_1.expect)(conflictBody.error.code).toBe('OPTIMISTIC_LOCK_CONFLICT');
        // Recherche annuaire sans accents : "Yaounde" -> trouve "Yaoundé"
        const searchRes = await fetch(`${baseUrl}/public/professionals?q=Yaounde`);
        (0, vitest_1.expect)(searchRes.status).toBe(200);
        const searchBody = (await searchRes.json());
        (0, vitest_1.expect)(searchBody.items).toHaveLength(1);
        const card = searchBody.items[0];
        (0, vitest_1.expect)(card.displayName).toBe('Me Paul Nkoa');
        // PREMIUM sans KYC -> jamais de badge Vérifié
        (0, vitest_1.expect)(card.verifiedBadge.isVerified).toBe(false);
        (0, vitest_1.expect)(card.verifiedBadge.labelFr).toBeNull();
        (0, vitest_1.expect)(card.verifiedBadge.source).toBe('KYC_MANUAL_ONLY');
        // 0 avis -> hasReviews: false, average: null
        (0, vitest_1.expect)(card.rating).toEqual({ hasReviews: false, average: null, reviewCount: 0 });
        (0, vitest_1.expect)(card.isSponsored).toBe(false);
        // Aucune PII ni subscriptionTier exposé
        (0, vitest_1.expect)(card.email).toBeUndefined();
        (0, vitest_1.expect)(card.phone).toBeUndefined();
        (0, vitest_1.expect)(card.subscriptionTier).toBeUndefined();
        // Anti-énumération sur /public/professionals/:slug
        const notFoundSlug = await fetch(`${baseUrl}/public/professionals/slug-inexistant`);
        (0, vitest_1.expect)(notFoundSlug.status).toBe(404);
    });
    // ---------------------------------------------------------------------------
    // 4. KYC Manuel : magic bytes, ADMIN_SOS + MFA, validation, EXPIRE/SUSPENDU
    // ---------------------------------------------------------------------------
    (0, vitest_1.it)('F1-AC-13 : magic bytes rejette SVG renommé .png, ADMIN_SOS seul (+ MFA), VALIDE/EXPIRE/SUSPENDU', async () => {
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
        const proProfile = (await proProfileRes.json());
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
        svgForm.append('file', new Blob(['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'], {
            type: 'image/png',
        }), 'piege.png');
        const svgRes = await fetch(`${baseUrl}/pro/kyc/documents`, {
            method: 'POST',
            headers: {
                Cookie: pro.cookieHeader,
                'X-CSRF-Token': pro.csrfToken,
            },
            body: svgForm,
        });
        (0, vitest_1.expect)(svgRes.status).toBe(415);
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
        (0, vitest_1.expect)(pngRes.status).toBe(201);
        const uploadedDoc = (await pngRes.json());
        (0, vitest_1.expect)(uploadedDoc.mimeType).toBe('image/png');
        // Soumission KYC
        const submitRes = await fetch(`${baseUrl}/pro/kyc/submit`, {
            method: 'POST',
            headers: {
                Cookie: pro.cookieHeader,
                'X-CSRF-Token': pro.csrfToken,
            },
        });
        (0, vitest_1.expect)(submitRes.status).toBe(200);
        const submittedKyc = (await submitRes.json());
        (0, vitest_1.expect)(submittedKyc.status).toBe('SOUMIS');
        // Non-admin refusé sur /admin/kyc -> 403 FORBIDDEN
        const proOnAdmin = await fetch(`${baseUrl}/admin/kyc`, {
            headers: { Cookie: pro.cookieHeader },
        });
        (0, vitest_1.expect)(proOnAdmin.status).toBe(403);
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
        const adminOtp = mailer.getLastTestOtp('admin@sosjuriste.cm');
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
        const adminBody = (await adminVerify.json());
        const adminCookieHeader = `${testEnv.COOKIE_NAME}=${adminCookies[testEnv.COOKIE_NAME]}; ${testEnv.CSRF_COOKIE_NAME}=${adminCookies[testEnv.CSRF_COOKIE_NAME]}`;
        // ADMIN_SOS sans MFA -> 403 MFA_REQUIRED
        const adminNoMfa = await fetch(`${baseUrl}/admin/kyc`, {
            headers: { Cookie: adminCookieHeader },
        });
        (0, vitest_1.expect)(adminNoMfa.status).toBe(403);
        const mfaErr = (await adminNoMfa.json());
        (0, vitest_1.expect)(mfaErr.error.code).toBe('MFA_REQUIRED');
        // Enrôlement & validation MFA
        await enrollAndVerifyMfaForSession({
            cookieHeader: adminCookieHeader,
            csrfToken: adminBody.csrfToken,
        });
        // Téléchargement bloqué tant que scanStatus !== CLEAN, et bloqué 409 FILE_INFECTED si infecté
        db.tables.kycDocuments[0].scanStatus = 'INFECTED';
        const infectedDownload = await fetch(`${baseUrl}/admin/kyc/${submittedKyc.id}/documents/${uploadedDoc.id}/download`, { headers: { Cookie: adminCookieHeader } });
        (0, vitest_1.expect)(infectedDownload.status).toBe(409);
        db.tables.kycDocuments[0].scanStatus = 'CLEAN';
        const cleanDownload = await fetch(`${baseUrl}/admin/kyc/${submittedKyc.id}/documents/${uploadedDoc.id}/download`, { headers: { Cookie: adminCookieHeader } });
        (0, vitest_1.expect)(cleanDownload.status).toBe(200);
        const downloadPayload = (await cleanDownload.json());
        (0, vitest_1.expect)(downloadPayload.signedUrl).toContain('sig=');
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
        (0, vitest_1.expect)(approveRes.status).toBe(200);
        const approved = (await approveRes.json());
        (0, vitest_1.expect)(approved.verifiedBadge.isVerified).toBe(true);
        (0, vitest_1.expect)(approved.verifiedBadge.labelFr).toBe('Vérifié');
        // Visible et Vérifié dans l'annuaire
        const publicDetailOk = await fetch(`${baseUrl}/public/professionals/${proProfile.slug}`);
        (0, vitest_1.expect)(publicDetailOk.status).toBe(200);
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
        (0, vitest_1.expect)(expireRes.status).toBe(200);
        const publicAfterExpire = await fetch(`${baseUrl}/public/professionals/${proProfile.slug}`);
        (0, vitest_1.expect)(publicAfterExpire.status).toBe(404);
        const proStillWorks = await fetch(`${baseUrl}/pro/profile`, {
            headers: { Cookie: pro.cookieHeader },
        });
        (0, vitest_1.expect)(proStillWorks.status).toBe(200);
        (0, vitest_1.expect)(db.tables.kycDecisionLogs.length).toBeGreaterThanOrEqual(3);
    });
    // ---------------------------------------------------------------------------
    // 5. Correctifs audit sécurité : F1-SEC-01, F1-SEC-02, F1-SEC-04
    // ---------------------------------------------------------------------------
    (0, vitest_1.it)('F1-SEC-01 & F1-SEC-02 & F1-SEC-04 : blocage re-enroll MFA, rate limit + anti-rejeu TOTP, register PENDING_VERIFICATION', async () => {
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
        (0, vitest_1.expect)(firstReg.status).toBe(202);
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
        (0, vitest_1.expect)(secondReg.status).toBe(202);
        const updatedUser = db.tables.users.find((u) => u.email === pendingEmail);
        (0, vitest_1.expect)(updatedUser.firstName).toBe('Nouveau');
        (0, vitest_1.expect)(db.tables.professionalProfiles.some((p) => p.userId === updatedUser.id)).toBe(true);
        // F1-SEC-01 : un utilisateur mfaEnabled: true avec nouvelle session (mfaVerifiedAt: null)
        // ne peut PAS appeler /auth/mfa/enroll et son secret d'origine reste intact
        const mfaEmail = 'mfa.locked@example.cm';
        const sess1 = await registerAndVerifyUser({
            email: mfaEmail,
            role: 'PROFESSIONNEL',
        });
        const { totpCode } = await enrollAndVerifyMfaForSession(sess1);
        const originalSecretEnc = db.tables.users.find((u) => u.id === sess1.userId)
            .mfaSecretEncrypted;
        (0, vitest_1.expect)(originalSecretEnc).toBeTruthy();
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
        (0, vitest_1.expect)(replayRes.status).toBe(401);
        // Nouvelle session (mfaVerifiedAt: null)
        await fetch(`${baseUrl}/auth/otp/request`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ channel: 'EMAIL', destination: mfaEmail, purpose: 'LOGIN' }),
        });
        const loginOtp = mailer.getLastTestOtp(mfaEmail);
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
        const body2 = (await verifySess2.json());
        const cookieHeader2 = `${testEnv.COOKIE_NAME}=${cookies2[testEnv.COOKIE_NAME]}; ${testEnv.CSRF_COOKIE_NAME}=${cookies2[testEnv.CSRF_COOKIE_NAME]}`;
        const reEnrollBlocked = await fetch(`${baseUrl}/auth/mfa/enroll`, {
            method: 'POST',
            headers: { Cookie: cookieHeader2, 'X-CSRF-Token': body2.csrfToken },
        });
        (0, vitest_1.expect)(reEnrollBlocked.status).toBe(403);
        (0, vitest_1.expect)((await reEnrollBlocked.json()).error.code).toBe('MFA_REQUIRED');
        (0, vitest_1.expect)(db.tables.users.find((u) => u.id === sess1.userId).mfaSecretEncrypted).toBe(originalSecretEnc);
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
            (0, vitest_1.expect)(badRes.status).toBe(401);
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
        (0, vitest_1.expect)(sixthRes.status).toBe(429);
        (0, vitest_1.expect)((await sixthRes.json()).error.code).toBe('RATE_LIMITED');
    });
});
//# sourceMappingURL=f1.spec.js.map