# Contrat API Figé — Fonctionnalité 1 : Identité E-mail + OTP, Profil public, KYC manuel & Annuaire

> **Statut** : FIGÉ (Étape 3.2 — Lot 1 MVP Pilote).
> **Références** : `packages/shared` (`@sos/shared`), `prisma/schema.prisma`, `prisma/rls-policies.sql`, `docs/decisions/miss-ia.md` (M-01 à M-05), `docs/DESIGN.md` §7–§8.
> **Usage** : `backend` (`apps/api`) et `frontend` (`apps/web`) implémentent en parallèle contre ce contrat et les schémas/DTOs de `@sos/shared`.

---

## 1. Conventions transversales

- **Préfixe** : `/api/v1`
- **Formats** : JSON UTF-8, dates ISO 8601 UTC (affichage client `Africa/Douala`), montants en `XAF` (entiers sans décimales).
- **Authentification & sessions** :
  - Cookie `HttpOnly; Secure; SameSite=Lax` (session opaque hashée en base dans `sessions`).
  - Jeton CSRF requis sur toute mutation authentifiée (sauf routes publiques d'authentification initiale).
  - En-têtes sécurité : `CSP`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`.
- **Idempotence** : en-tête `Idempotency-Key` sur toute création sensible (`POST /auth/register`, `POST /pro/profile/unavailabilities`, `POST /pro/kyc/documents`, `POST /admin/kyc/:id/decision`).
- **Verrou optimiste** : champ `version` entier requis sur `PATCH /pro/profile` et `POST /admin/kyc/:id/decision` (`409 OPTIMISTIC_LOCK_CONFLICT` en cas de conflit).
- **Erreurs** : format strict `ApiErrorResponse` (`@sos/shared`).
- **Pagination** : format strict `PaginatedResponse<T>` (`@sos/shared`).
- **Règle d'indépendance & M-05(c)** :
  - Le badge « Vérifié » (`VerifiedBadgeInfo`, construit via `buildVerifiedBadge()`) dépend **exclusivement** de `KycDossier.status === 'VALIDE'` non expiré — jamais de `subscriptionTier`.
  - Si le KYC d'un professionnel passe à `EXPIRE` ou `SUSPENDU`, son profil est **retiré de l'annuaire public SOS Juriste**, mais son accès aux dossiers **CabinetPro** existants est **maintenu**.

---

## 2. Authentification E-mail + OTP (M-03)

> Au démarrage du pilote Lot 1, le flux principal est **E-mail + OTP** (`channel: 'EMAIL'`, code 6 chiffres hashé en base, TTL **5 min**, max **5 essais**, anti-énumération). Le champ `phone` (E.164 `+237...`) est conservé optionnel et normalisé pour activation SMS ultérieure.

### `POST /api/v1/auth/otp/request`
- **Accès** : Public.
- **Validation** : `OtpRequestSchema` (`@sos/shared`).
- **Rate limit** : 5 req / 15 min / IP + destination.
- **Réponse `202 Accepted`** (toujours neutre, anti-énumération) :
  ```json
  {
    "accepted": true,
    "channel": "EMAIL",
    "expiresInSeconds": 300,
    "message": "Si un compte correspond ou peut être créé, un code de vérification a été envoyé."
  }
  ```
- **Erreurs** : `400 VALIDATION_ERROR`, `429 RATE_LIMITED`.

### `POST /api/v1/auth/otp/verify`
- **Accès** : Public.
- **Validation** : `OtpVerifySchema` (`@sos/shared`).
- **Règles** :
  - Vérifie le hash HMAC du code, l'expiration (`expiresAt > now()`), `consumedAt IS NULL`, et incrémente `attempts` (bloqué au-delà de `maxAttempts = 5`).
  - Marque `emailVerifiedAt` (ou `phoneVerifiedAt`) si non encore vérifié.
  - Si l'utilisateur existe et est `ACTIVE` (ou `PENDING_VERIFICATION` lors de l'activation), crée une `Session` et pose le cookie `HttpOnly`.
- **Rate limit** : 10 req / 15 min / IP.
- **Réponse `200 OK`** :
  ```json
  {
    "authenticated": true,
    "user": {
      "id": "uuid",
      "email": "string|null",
      "phone": "string|null",
      "firstName": "string",
      "lastName": "string",
      "preferredLocale": "FR",
      "roles": ["JUSTICIABLE"],
      "mfaEnabled": false,
      "mfaRequired": false
    }
  }
  ```
- **Erreurs** : `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED` (code invalide/expiré/épuisé — message neutre), `429 RATE_LIMITED`.

### `POST /api/v1/auth/register`
- **Accès** : Public.
- **Validation** : `RegisterSchema` (`@sos/shared`) — exige `email`, `firstName`, `lastName`, `acceptCgu: true`, `acceptPrivacyPolicy: true` ; `phone` optionnel (E.164).
- **Idempotence** : `Idempotency-Key`.
- **Règles** :
  - Crée l'utilisateur (`PENDING_VERIFICATION`), assigne le rôle `JUSTICIABLE` ou `PROFESSIONNEL`, enregistre les `Consent` (`CGU`, `PRIVACY_POLICY`) liés aux `LegalDocumentVersion` courantes.
  - Si `role === 'PROFESSIONNEL'`, initialise un `ProfessionalProfile` (`isPubliclyListed: false`, `isVerified: false`) et un `KycDossier` (`status: 'INCOMPLET'`).
  - Déclenche l'envoi d'un OTP `VERIFY_EMAIL`.
  - Anti-énumération : si l'e-mail existe déjà, renvoie la même réponse `202` neutre sans divulguer l'existence du compte.
- **Rate limit** : 5 req / 15 min / IP.
- **Réponse `202 Accepted`** :
  ```json
  {
    "registered": true,
    "nextStep": "VERIFY_EMAIL_OTP",
    "message": "Vérifiez votre boîte e-mail pour valider votre inscription."
  }
  ```
- **Erreurs** : `400 VALIDATION_ERROR`, `429 RATE_LIMITED`.

### `GET /api/v1/auth/me`
- **Accès** : public (session facultative).
- **Réponse `200 OK` sans session valide** :
  ```json
  { "user": null }
  ```
- **Réponse `200 OK` avec session valide** : `{ user: AuthUser, activeCabinetId, professionalProfileId? }`, où `AuthUser` est l'objet utilisateur courant décrit ci-dessous. `activeCabinetId` est l'identifiant du cabinet actif ou `null`; `professionalProfileId` est présent pour un professionnel.
  ```json
  {
    "user": {
      "id": "uuid",
      "email": "string|null",
      "phone": "string|null",
      "firstName": "string",
      "lastName": "string",
      "preferredLocale": "FR",
      "roles": ["JUSTICIABLE"],
      "mfaEnabled": false,
      "mfaRequired": false
    },
    "activeCabinetId": null
  }
  ```
  Pour un professionnel, la réponse inclut aussi `"professionalProfileId": "uuid"`.
- **Règle de traitement** : seule l'absence ou l'invalidité de la session (cookie absent/inconnu, expiré ou révoqué) produit la réponse anonyme `200 { "user": null }`. Une session valide produit `200` avec `user` et le contexte courant. Une erreur interne (par exemple indisponibilité de la base, erreur serveur ou échec de lecture du contexte) **reste une erreur** et ne doit jamais être convertie en réponse anonyme; elle suit le format `ApiErrorResponse` et le statut d'erreur correspondant.
- **Erreurs** : `500 INTERNAL_ERROR` (et autres erreurs serveur applicables); pas de `401 UNAUTHENTICATED` pour l'absence/l'invalidité de session sur cette route.

### `POST /api/v1/auth/logout`
- **Accès** : Authentifié.
- **Effet** : Révoque la session courante (`revokedAt = now()`) et efface le cookie.
- **Réponse `204 No Content`**.

### `GET /api/v1/auth/sessions` & `DELETE /api/v1/auth/sessions/:id`
- **Accès** : Authentifié (ses propres sessions uniquement).
- **`GET` `200 OK`** : liste des sessions actives (sans `tokenHash`).
- **`DELETE` `204 No Content`** (`404 NOT_FOUND` si absente ou appartenant à un autre utilisateur).

---

## 3. Référentiels & Annuaire public (Découverte gratuite)

### `GET /api/v1/public/referentials`
- **Accès** : Public (anonyme autorisé).
- **Cache** : `Cache-Control: public, max-age=300`.
- **Rate limit** : 60 req / min / IP.
- **Réponse `200 OK`** : `PublicReferentialsDto` (`cities`, `specialties`, `professions`).

### `GET /api/v1/public/professionals`
- **Accès** : Public (découverte gratuite).
- **Validation query** : `PublicDirectoryQuerySchema` (`@sos/shared`).
- **Rate limit** : 45 req / min / IP.
- **Filtres serveur obligatoires (M-05(c) & isolation)** :
  - `isPubliclyListed = true`
  - `user.status = 'ACTIVE'` et `user.deletedAt IS NULL`
  - **Exclure** les profils dont `kycDossier.status IN ('EXPIRE', 'SUSPENDU', 'REJETE')` (retrait de l'annuaire SOS sans bloquer CabinetPro).
  - Si `verifiedOnly = true`, filtrer en plus sur `kycDossier.status = 'VALIDE'` et `(kycDossier.validUntil IS NULL OR kycDossier.validUntil > now())`.
- **Règles d'équité & lisibilité (M-04)** :
  - Recherche `q` tolérante aux accents et fautes légères via `f_unaccent` + `pg_trgm`.
  - Si `reviewCount === 0`, `rating` vaut `{ hasReviews: false, average: null, reviewCount: 0 }` (jamais affiché comme `0/5`, ni classé comme mauvaise note).
  - `isSponsored` est toujours `false` au Lot 1.
  - **Aucune** coordonnée directe (`email`, `phone`, adresse personnelle), pièce KYC, `subscriptionTier` ou note interne n'est exposée.
- **Réponse `200 OK`** : `PaginatedResponse<PublicProfessionalCardDto>`.
- **Erreurs** : `400 VALIDATION_ERROR`, `429 RATE_LIMITED`.

### `GET /api/v1/public/professionals/:slug`
- **Accès** : Public.
- **Rate limit** : 60 req / min / IP.
- **Règles** :
  - Mêmes critères de visibilité publique que l'annuaire (`isPubliclyListed = true`, `user.status = 'ACTIVE'`, KYC non `EXPIRE`/`SUSPENDU`/`REJETE`).
  - `verifiedBadge` construit exclusivement par `buildVerifiedBadge()`.
  - `contactPolicyNoteFr` : ex. `"Les coordonnées directes sont communiquées uniquement après acceptation de votre demande et votre consentement."` (M-05(b)).
  - Inclut uniquement les avis `status = 'PUBLISHED'` avec `authorDisplayLabel` anonymisé.
- **Réponse `200 OK`** : `PublicProfessionalDetailDto`.
- **Erreurs** : `404 NOT_FOUND` (message identique si inexistant ou non public — anti-énumération), `429 RATE_LIMITED`.

---

## 4. Profil professionnel privé (`PROFESSIONNEL`)

### `GET /api/v1/pro/profile`
- **Accès** : `PROFESSIONNEL` (propre profil uniquement : `userId = currentUser.id`).
- **Réponse `200 OK`** : profil éditable complet + `kycStatus` + `verifiedBadge` + `unavailabilities` + `version`.
- **Erreurs** : `401 UNAUTHENTICATED`, `403 FORBIDDEN`.

### `PATCH /api/v1/pro/profile`
- **Accès** : `PROFESSIONNEL` (MFA obligatoire en production pour passer `isPubliclyListed: true`).
- **Validation** : `UpdateProProfileSchema` (`@sos/shared`).
- **Sécurité stricte** : `.strict()` rejette avec `400 VALIDATION_ERROR` toute tentative d'envoi de `isVerified`, `verifiedAt`, `verifiedExpiresAt`, `kycStatus`, `subscriptionTier`, `ratingAverage`, `reviewCount` ou tout autre champ non autorisé.
- **Verrou optimiste** : vérifie `version` (`409 OPTIMISTIC_LOCK_CONFLICT` si obsolète) et incrémente `version`.
- **Rate limit** : 20 req / min / utilisateur.
- **Réponse `200 OK`** : profil mis à jour + `verifiedBadge`.
- **Erreurs** : `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN` / `MFA_REQUIRED`, `409 OPTIMISTIC_LOCK_CONFLICT`.

### `POST /api/v1/pro/profile/unavailabilities` & `DELETE /api/v1/pro/profile/unavailabilities/:id`
- **Accès** : `PROFESSIONNEL` (propriétaire du profil).
- **Validation POST** : `CreateUnavailabilitySchema` (`@sos/shared`).
- **Idempotence** : `Idempotency-Key` sur `POST`.
- **Réponse** : `201 Created` (POST) / `204 No Content` (DELETE).
- **Erreurs** : `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `404 NOT_FOUND`.

---

## 5. Vérification KYC manuelle (Badge « Vérifié » — REC-07)

### `GET /api/v1/pro/kyc`
- **Accès** : `PROFESSIONNEL` (propre dossier KYC).
- **Réponse `200 OK`** : `{ id, status, statusMeta: KYC_STATUS_META[status], submittedAt, validUntil, decisionReason, publicNote, version, verifiedBadge, documents: KycDocumentSummary[] }` (jamais d'URL S3 permanente).

### `POST /api/v1/pro/kyc/documents`
- **Accès** : `PROFESSIONNEL`.
- **Upload** : multipart/form-data (`docType`, fichier PDF/JPEG/PNG, taille max `10 Mo`, calcul SHA-256, stockage S3 privé chiffré, `scanStatus = 'PENDING'` puis scan AV async).
- **Idempotence** : `Idempotency-Key`.
- **Rate limit** : 10 req / min / utilisateur.
- **Réponse `201 Created`**.
- **Erreurs** : `400 VALIDATION_ERROR`, `413 FILE_TOO_LARGE`, `415 FILE_TYPE_NOT_ALLOWED`.

### `POST /api/v1/pro/kyc/submit`
- **Accès** : `PROFESSIONNEL`.
- **Effet** : transition `INCOMPLET` / `COMPLEMENT_DEMANDE` → `SOUMIS` (exige au moins les pièces obligatoires non infectées), journalise dans `KycDecisionLog` et `AuditLog`.
- **Réponse `200 OK`**.
- **Erreurs** : `400 VALIDATION_ERROR` (pièces manquantes), `409 CONFLICT` (statut incompatible ou fichier `INFECTED`).

### `GET /api/v1/admin/kyc`
- **Accès** : `ADMIN_SOS` (+ MFA requis).
- **Query** : `status` (`KycStatus` optionnel), `page`, `pageSize` (max 50).
- **Réponse `200 OK`** : `PaginatedResponse<AdminKycSummaryDto>`.

### `GET /api/v1/admin/kyc/:id/documents/:docId/download`
- **Accès** : `ADMIN_SOS` (+ MFA requis).
- **Effet** : refuse si `scanStatus !== 'CLEAN'` (`409 FILE_INFECTED` si infecté), génère une URL signée courte durée (ex. 120 s) et écrit une entrée **obligatoire** dans `AuditLog`.
- **Réponse `200 OK`** : `{ signedUrl, expiresAt }`.

### `POST /api/v1/admin/kyc/:id/decision`
- **Accès** : `ADMIN_SOS` (+ MFA requis).
- **Validation** : `AdminKycDecisionSchema` (`@sos/shared`).
- **Idempotence** : `Idempotency-Key` + verrou optimiste `version`.
- **Effet atomique (transaction DB)** :
  1. Met à jour `KycDossier.status`, `reviewedById`, `reviewedAt`, `validUntil`, `decisionReason`, `publicNote`, `version + 1`.
  2. Met à jour `ProfessionalProfile.isVerified`, `verifiedAt`, `verifiedExpiresAt` : `true` **uniquement** si `decision === 'VALIDE'`, sinon `false`.
  3. Si `decision === 'EXPIRE'` ou `'SUSPENDU'`, le profil est automatiquement exclu de l'annuaire public SOS Juriste (M-05(c)) tout en conservant l'accès CabinetPro existant.
  4. Insère une ligne immuable dans `KycDecisionLog` et `AuditLog` (sans PII).
- **Réponse `200 OK`** : dossier KYC mis à jour + `verifiedBadge`.
- **Erreurs** : `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN` / `MFA_REQUIRED`, `404 NOT_FOUND`, `409 OPTIMISTIC_LOCK_CONFLICT`.
