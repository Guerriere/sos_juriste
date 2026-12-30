# Contrats d'API REST — Lot 1 (MVP pilote)

> **Statut** : PROPOSITION (`docs/proposals/lot-1/`). Aucun code d'API n'est encore généré.
> **Préfixe** : `/api/v1` (derrière proxy HTTPS ; vraie IP lue via `trust proxy` configuré de manière stricte).
> **Formats** : JSON UTF-8, dates ISO 8601 UTC (affichage client `Africa/Douala`), montants en `XAF` entiers sans décimales.
> **Sécurité transversale** :
> - Authentification par cookie `HttpOnly; Secure; SameSite=Lax` + jeton CSRF sur toute mutation (ou bearer court terme pour tests API).
> - En-têtes de sécurité obligatoires (`CSP`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`).
> - Permissions vérifiées **côté serveur** sur chaque route + contexte PostgreSQL RLS (`SET LOCAL app.current_user_id`, `app.current_cabinet_id`, `app.current_role`).
> - Idempotence par en-tête `Idempotency-Key` sur toute création sensible ou conversion.
> - Verrou optimiste (`version`) sur les ressources modifiables en parallèle (`LegalRequest`, `Dossier`, `Task`, `Deadline`, `Appointment`, `DossierNote`).
> - Anti-énumération : réponses neutres sur inscription/OTP/récupération de mot de passe.
> - Format d'erreur standard : `ApiErrorResponse` (voir `shared-contracts.ts`). Pagination : `PaginatedResponse<T>` (`page`, `pageSize` max `50`, `24` sur l'annuaire).
> - **Interrupteurs de sécurité** : toute route finance/crédits/fonds de tiers renvoie `403 FEATURE_DISABLED` tant que `BILLING_ENABLED`, `CREDITS_ENABLED` ou `ESCROW_ENABLED` valent `false`.

---

## 1. Fonctionnalité 1 (prioritaire — tranche verticale) : Profil public & Annuaire

### `GET /api/v1/public/referentials`
- **Rôle** : Public (anonyme autorisé)
- **Isolation** : Données publiques de référence uniquement (`cities`, `specialties`, `professions`).
- **Idempotence** : Oui (GET lecture seule, cache HTTP court `max-age=300`).
- **Rate limit** : 60 req/min/IP.
- **Réponse `200`** : `{ cities: CityRefDto[], specialties: SpecialtyRefDto[], professions: ProfessionType[] }`.
- **Erreurs** : `429 RATE_LIMITED`, `500 INTERNAL_ERROR`.

### `GET /api/v1/public/professionals`
- **Rôle** : Public (découverte gratuite — cahier des charges §7.3).
- **Isolation** : Retourne uniquement `isPubliclyListed = true` et utilisateur `status = ACTIVE`. **Jamais** de téléphone, e-mail, pièces KYC, `subscriptionTier`, notes internes ni identifiant de dossier.
- **Paramètres de requête** (`PublicDirectoryQueryDto`) : `q` (recherche `unaccent` + `pg_trgm` tolérante), `profession`, `specialtySlug`, `cityCode`, `language`, `mode`, `verifiedOnly`, `acceptingOnly`, `maxFeeXaf`, `sort` (`RELEVANCE`, `VERIFIED_FIRST`, `AVAILABILITY`, `RATING_DESC`, `FEE_ASC`, `RECENT`), `page` (défaut `1`), `pageSize` (défaut `12`, max `24`).
- **Règle d'équité** : les profils sans avis (`reviewCount = 0`) retournent `rating: { hasReviews: false, average: null, reviewCount: 0 }` et ne sont pas classés comme `0/5`. `isSponsored` est toujours `false` au Lot 1 (D-08 À VALIDER).
- **Idempotence** : Oui (GET).
- **Rate limit** : 45 req/min/IP.
- **Réponse `200`** : `PaginatedResponse<PublicProfessionalCardDto>`.
- **Erreurs** : `400 VALIDATION_ERROR`, `429 RATE_LIMITED`.

### `GET /api/v1/public/professionals/:slug`
- **Rôle** : Public.
- **Isolation** : Uniquement profil listé publiquement (`isPubliclyListed = true`). Aucune coordonnée directe exposée tant que D-20 n'est pas validé (`contactPolicyNoteFr` explicite).
- **Badge** : `verifiedBadge` construit par `buildVerifiedBadge()` exclusivement à partir de `KycDossier.status = VALIDE` non expiré (REC-07).
- **Idempotence** : Oui (GET).
- **Rate limit** : 60 req/min/IP.
- **Réponse `200`** : `PublicProfessionalDetailDto` (inclut derniers avis `PUBLISHED` anonymisés).
- **Erreurs** : `404 NOT_FOUND` (profil inconnu ou non public — message identique anti-énumération), `429 RATE_LIMITED`.

### `GET /api/v1/pro/profile` et `PATCH /api/v1/pro/profile`
- **Rôle** : `PROFESSIONNEL` (MFA obligatoire en production pour publication).
- **Isolation** : Propriétaire du profil uniquement (`userId = app.current_user_id`). Impossible de modifier `isVerified`, `verifiedAt`, `verifiedExpiresAt`, `ratingAverage`, `reviewCount` ou `subscriptionTier` via cette route (champs ignorés/rejetés côté DTO).
- **Idempotence** : `GET` oui ; `PATCH` oui si `version` cohérente.
- **Rate limit** : 20 req/min/utilisateur.
- **Réponse `200`** : profil complet éditable + état `kycStatus` + `verifiedBadge`.
- **Erreurs** : `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN` / `MFA_REQUIRED`, `409 OPTIMISTIC_LOCK_CONFLICT`.

### `POST /api/v1/pro/profile/unavailabilities` & `DELETE /api/v1/pro/profile/unavailabilities/:id`
- **Rôle** : `PROFESSIONNEL`.
- **Isolation** : Propriétaire du profil.
- **Idempotence** : `Idempotency-Key` sur POST.
- **Rate limit** : 20 req/min/utilisateur.
- **Réponse** : `201` / `204`.
- **Erreurs** : `400 VALIDATION_ERROR`, `401`, `403`, `404`.

---

## 2. Identité, authentification, sessions, MFA & consentements

| Méthode & Route | Rôle | Isolation | Idempotence | Rate limit | Réponse / Erreurs clés |
| --- | --- | --- | --- | --- | --- |
| `POST /api/v1/auth/otp/request` | Public | Anti-énumération (réponse identique) | Non (fenêtre cooldown) | 5 req/15 min/IP + destination | `202` neutre ; `400`, `429` |
| `POST /api/v1/auth/otp/verify` | Public | Vérifie hash OTP + `maxAttempts=5` | Oui (code à usage unique) | 10 req/15 min/IP | `200` (session + user) ; `400`, `401`, `429` |
| `POST /api/v1/auth/register` | Public | `email` **et/ou** `phone` + consentement CGU/confidentialité | `Idempotency-Key` | 5 req/15 min/IP | `201` / `202` neutre ; `400`, `429` |
| `POST /api/v1/auth/login` | Public | Anti-énumération + cookie HttpOnly | Non | 10 req/15 min/IP | `200` ou `200 { mfaRequired: true }` ; `401`, `429` |
| `POST /api/v1/auth/mfa/enroll` / `verify` / `disable` | Authentifié | Secret chiffré + codes secours | Oui sur confirm | 10 req/15 min/user | `200` ; `401`, `403` |
| `GET /api/v1/auth/me` | Public (session facultative) | Retourne l'utilisateur et son contexte courant si la session est valide | Oui (GET) | Non spécifié | `200 { user: AuthUser, activeCabinetId, professionalProfileId? }` ou `200 { user: null }` si session absente/invalide ; erreurs serveur restent des erreurs |
| `POST /api/v1/auth/logout` | Authentifié | Révoque la session courante | Oui | 30 req/min | `204` |
| `GET /api/v1/auth/sessions` | Authentifié | Ses propres sessions uniquement | Oui (GET) | 30 req/min | `200` liste sans tokenHash |
| `DELETE /api/v1/auth/sessions/:id` | Authentifié | Sa propre session uniquement | Oui | 20 req/min | `204` ; `404` |
| `POST /api/v1/auth/switch-cabinet` | Authentifié | Vérifie `CabinetMember ACTIVE` non expiré | Oui | 20 req/min | `200` (activeCabinetId mis à jour + audit) ; `403 CABINET_SCOPE_MISMATCH` |
| `GET /api/v1/consents` / `POST /api/v1/consents` / `DELETE /api/v1/consents/:id` | Authentifié | Propres consentements versionnés | `Idempotency-Key` sur POST | 20 req/min | `200`/`201`/`200` (`withdrawnAt`) ; `400`, `401` |

---

#### Détail de `GET /api/v1/auth/me`

- Sans session, ou si le cookie référence une session inconnue, expirée ou révoquée : `200 OK` avec exactement `{ "user": null }`; aucun champ de contexte n'est renvoyé dans ce cas.
- Avec une session valide : `200 OK` avec `{ "user": AuthUser, "activeCabinetId": string | null, "professionalProfileId"?: string }`. `professionalProfileId` est présent pour un professionnel. `AuthUser` reprend les champs utilisateur établis par le contrat d'authentification (`id`, `email`, `phone`, `firstName`, `lastName`, `preferredLocale`, `roles`, `mfaEnabled`, `mfaRequired`).
- Seule l'absence ou l'invalidité de session devient la réponse anonyme. Une erreur interne, notamment une panne de base de données ou l'impossibilité de charger le contexte, reste une erreur serveur (`ApiErrorResponse`, par ex. `500 INTERNAL_ERROR`) et ne doit pas être absorbée en `{ "user": null }`.
- Cette route ne renvoie donc pas `401 UNAUTHENTICATED` pour une session absente/invalide.

## 3. Vérification KYC manuelle (badge « Vérifié » — REC-07)

| Méthode & Route | Rôle | Isolation | Idempotence | Rate limit | Réponse / Erreurs clés |
| --- | --- | --- | --- | --- | --- |
| `GET /api/v1/pro/kyc` | `PROFESSIONNEL` | Propre dossier KYC | GET | 30 req/min | `200` statut + liste pièces (sans URL S3 permanente) |
| `POST /api/v1/pro/kyc/documents` | `PROFESSIONNEL` | Upload privé S3, MIME allowlist, taille max (À VALIDER 10 Mo), SHA-256, scan AV async | `Idempotency-Key` | 10 req/min | `201` (`scanStatus=PENDING`) ; `413 FILE_TOO_LARGE`, `415 FILE_TYPE_NOT_ALLOWED` |
| `POST /api/v1/pro/kyc/submit` | `PROFESSIONNEL` | Passe `INCOMPLET`/`COMPLEMENT_DEMANDE` → `SOUMIS` (exige pièces requises D-09) | Oui (si déjà soumis) | 5 req/min | `200` + audit ; `400`, `409` |
| `GET /api/v1/admin/kyc` | `ADMIN_SOS` (+ MFA) | Liste paginée filtrable par statut | GET | 30 req/min | `200` `PaginatedResponse` |
| `GET /api/v1/admin/kyc/:id/documents/:docId/download` | `ADMIN_SOS` (+ MFA) | URL signée courte durée + **audit systématique** | GET | 20 req/min | `200 { signedUrl, expiresAt }` ; `403`, `409 FILE_INFECTED` |
| `POST /api/v1/admin/kyc/:id/decision` | `ADMIN_SOS` (+ MFA) | Transition manuelle contrôlée + `KycDecisionLog` immuable + mise à jour `isVerified` | `Idempotency-Key` + `version` | 20 req/min | `200` ; `400`, `409 OPTIMISTIC_LOCK_CONFLICT` |

---

## 4. SOS Juriste : Demandes, IA prudente, Messagerie, Rendez-vous, Avis, Signalements

| Méthode & Route | Rôle | Isolation | Idempotence | Rate limit | Réponse / Erreurs clés |
| --- | --- | --- | --- | --- | --- |
| `POST /api/v1/legal-requests` | `JUSTICIABLE` | Crée brouillon (ou copie via `parentRequestId` sans ressaisie) | `Idempotency-Key` | 20 req/min | `201` ; `400`, `409` |
| `PATCH /api/v1/legal-requests/:id` | `JUSTICIABLE` | Auteur uniquement, tant que `BROUILLON` ou `COMPLEMENT_DEMANDE` | `version` optimiste | 30 req/min | `200` ; `403`, `409 OPTIMISTIC_LOCK_CONFLICT` |
| `POST /api/v1/legal-requests/:id/ai-suggest` | `JUSTICIABLE` | Exige `Consent(EXTERNAL_AI_PROCESSING)` valide et `aiDisabled=false`. Minimisation + cloisonnement anti-injection. | `Idempotency-Key` | 5 req/min/user (plafond coût mensuel) | `200` `AiRequestSuggestionDto` ; `403 AI_CONSENT_REQUIRED`, `503 AI_UNAVAILABLE` (parcours sans IA OK) |
| `POST /api/v1/legal-requests/:id/submit` | `JUSTICIABLE` | Exige partie adverse consentie si renseignée + confirmation relecture si `aiGenerated=true` + pro disponible. `expiresAt` **À VALIDER D-18**. | `Idempotency-Key` | 10 req/min | `200` (`ENVOYEE`) ; `400`, `409` |
| `GET /api/v1/legal-requests` / `/:id` | `JUSTICIABLE` (ses demandes) / `PROFESSIONNEL` (reçues) | Jamais accessible aux autres pros/utilisateurs. Coordonnées masquées avant acceptation selon D-20. | GET | 60 req/min | `200` ; `403`, `404` |
| `POST /api/v1/legal-requests/:id/actions` | `PROFESSIONNEL` (accept/refuse/complement/conflict-check/close) / `JUSTICIABLE` (complement-provided) | Vérifie destinataire exact. Motif de refus facultatif. Conflit d'intérêts journalisé avant acceptation. | `Idempotency-Key` + `version` | 20 req/min | `200` + audit + notification neutre ; `403`, `409` |
| `POST /api/v1/legal-requests/:id/forward` | `JUSTICIABLE` | Crée une nouvelle demande `BROUILLON` liée (`parentRequestId`) vers un autre pro sans ressaisie | `Idempotency-Key` | 10 req/min | `201` ; `400`, `403`, `409` |
| `POST /api/v1/legal-requests/:id/attachments` | Participant autorisé | Upload S3 privé, scan AV, sensibilité, taille max | `Idempotency-Key` | 10 req/min | `201` ; `413`, `415` |
| `GET /api/v1/conversations/:id/messages` | Participant | `SOS_REQUEST` : `CLIENT_VISIBLE` uniquement (garanti API + trigger SQL) | GET | 60 req/min | `200` paginé ; `403` |
| `POST /api/v1/conversations/:id/messages` | Participant | Déduplication via `clientGeneratedId` (réseau lent mobile) | Oui (`clientGeneratedId`) | 30 req/min | `201` + notif neutre ; `403` |
| `POST /api/v1/appointments` | Participant | Anti double réservation (contrainte GiST PostgreSQL + message clair) | `Idempotency-Key` | 15 req/min | `201` (`PROPOSED`) ; `409 APPOINTMENT_SLOT_UNAVAILABLE` |
| `POST /api/v1/appointments/:id/transition` | Participant | `confirm` / `reschedule` / `cancel` / `complete` | `version` optimiste | 20 req/min | `200` ; `403`, `409` |
| `GET /api/v1/notifications` & `POST /api/v1/notifications/:id/read` | Authentifié | Propres notifications (payload écran verrouillé neutre) | Oui | 60 req/min | `200` |
| `POST /api/v1/legal-requests/:id/review` | `JUSTICIABLE` | Uniquement après `CLOTUREE` ; recalcul atomique `ratingAverage`/`reviewCount` | Unique par demande | 5 req/min | `201` ; `403`, `409` |
| `POST /api/v1/reports` | Authentifié | Crée signalement avec échéances humaines `48h`/`72h` (pas de décision auto) | `Idempotency-Key` | 5 req/15 min | `201` |

---

## 5. Interconnexion SOS Juriste ↔ CabinetPro (REC-03, REC-10)

| Méthode & Route | Rôle | Isolation | Idempotence | Rate limit | Réponse / Erreurs clés |
| --- | --- | --- | --- | --- | --- |
| `POST /api/v1/cabinet/integrations/sos-requests/:requestId/convert` | `ASSOCIE_TITULAIRE` / `COLLABORATEUR` (cabinet lié) | Demande `ACCEPTEE` et destinée au pro lié ; recherche doublon client préalable ; **uniquement données autorisées** (jamais de brouillon ni note interne) | `Idempotency-Key` + `ExternalLink` unique | 15 req/min | `201` (`{ clientId, dossierId, externalLinkId, syncEventId }`) ; `403`, `409` |
| `GET /api/v1/cabinet/sync-events` | `ASSOCIE_TITULAIRE` / `COLLABORATEUR` | RLS `cabinet_id` | GET | 30 req/min | `200` (états `EN_ATTENTE`, `LIVRE`, `ECHOUE`, `A_REESSAYER`, `ANNULE`, `CONFLIT`) |
| `POST /api/v1/cabinet/sync-events/:id/retry` | `ASSOCIE_TITULAIRE` | RLS `cabinet_id`, rejouable sans doublon | Oui | 10 req/min | `202` ; `409` |
| `POST /api/v1/cabinet/external-links/:id/revoke` | `ASSOCIE_TITULAIRE` | Révocation volontaire + audit | Oui | 10 req/min | `200` |

---

## 6. CabinetPro — Cabinet, Équipe, Clients, Dossiers, Audiences, Tâches, Échéances, GED

Toutes les routes `/api/v1/cabinet/*` exigent :
1. `activeCabinetId` vérifié côté serveur (`CabinetMember ACTIVE` non expiré),
2. `SET LOCAL app.current_cabinet_id` pour PostgreSQL RLS,
3. contrôle de rôle §3.2 (`SECRETAIRE_ACCUEIL` : pas de notes internes ni montants par défaut ; `COMPTABLE_CAISSIER` : pas de contenu juridique par défaut ; `STAGIAIRE` : `validUntil` actif + journalisation renforcée),
4. contrôle `app_can_access_dossier()` pour les dossiers `RESTRICTED_MEMBERS`.

| Domaine | Routes principales | Points clés / Erreurs |
| --- | --- | --- |
| Cabinet & Équipe | `POST /api/v1/cabinets` (crée cabinet + titulaire + pack `AVOCAT`), `GET/PATCH /api/v1/cabinet`, `GET/POST /api/v1/cabinet/members`, `POST /api/v1/cabinet/invitations`, `POST /api/v1/cabinet/members/:id/deactivate` (révoque sessions + transfert dossiers/tâches), `POST /api/v1/cabinet/ownership-transfer` (MFA requis) | Trigger SQL interdit cabinet actif sans titulaire (`409 CABINET_OWNER_REQUIRED`). `validUntil` obligatoire pour `STAGIAIRE`. |
| Clients & Tiers | `GET/POST/PATCH /api/v1/cabinet/clients`, `POST /api/v1/cabinet/clients/check-duplicates` (`unaccent`/`pg_trgm` + email/phone normalisés), `DELETE` (soft-delete corbeille), `POST /:id/restore`, `GET/POST/PATCH /api/v1/cabinet/third-parties` | Détection doublons avant création/conversion. Rate limit 60 req/min. |
| Dossiers | `GET/POST /api/v1/cabinet/dossiers`, `GET/PATCH /api/v1/cabinet/dossiers/:id`, `PATCH /api/v1/cabinet/dossiers/:id/avocat-meta`, `POST /:id/trash`, `POST /:id/restore`, `PUT /api/v1/cabinet/dossiers/:id/members` (restriction nominative), `PUT /:id/parties`, `GET /:id/events` (chronologie immuable), `POST /:id/publish-status` (publication explicite vers SOS) | Verrou optimiste `version`. `403 DOSSIER_ACCESS_DENIED` si non autorisé sur dossier restreint. |
| Notes internes | `GET/POST/PATCH /api/v1/cabinet/dossiers/:id/notes`, `POST /:id/notes/:noteId/trash` | `visibility` figée à `INTERNAL_ONLY`. Interdit à `SECRETAIRE_ACCUEIL` et `COMPTABLE_CAISSIER`. **Jamais** exposées côté SOS/client (REC-04). |
| Audiences & Actes | `GET/POST/PATCH /api/v1/cabinet/dossiers/:id/hearings`, `POST .../postpone` (crée renvoi lié via `postponedFromId`), `GET/POST/PATCH /api/v1/cabinet/dossiers/:id/acts`, `GET /api/v1/cabinet/agenda` (jour/semaine/mois + export ICS) | `internalNotes` jamais renvoyées côté client. |
| Tâches & Échéances | `GET/POST/PATCH /api/v1/cabinet/tasks`, `GET/POST/PATCH /api/v1/cabinet/deadlines`, `POST /api/v1/cabinet/deadlines/:id/validate` (valideur + source + date vérif), `POST /api/v1/cabinet/deadlines/:id/cancel` (motif obligatoire, pas de `DELETE`), `POST /api/v1/cabinet/deadlines/:id/ack-reminder`, `GET /api/v1/public/holidays?country=CM&year=2026` | Suppression physique `Deadline` bloquée par trigger SQL. Rappels non acquittés escaladés via BullMQ. Jamais présenté comme avis juridique (REC-09). |
| Documents & GED | `GET/POST /api/v1/cabinet/documents`, `POST /api/v1/cabinet/documents/:id/versions`, `POST /api/v1/cabinet/documents/:id/publish` (passage explicite `INTERNAL` → `CLIENT_VISIBLE` + audit), `GET /api/v1/cabinet/documents/:id/download` (URL signée courte, refuse si `INFECTED`), `POST /api/v1/cabinet/documents/:id/share-links`, `DELETE /api/v1/cabinet/share-links/:linkId` | `INTERNAL` par défaut (REC-04). Antivirus async, SHA-256, liens temporaires/révocables/journalisés. |
| Corbeille & Export | `GET /api/v1/cabinet/trash`, `POST /api/v1/cabinet/export` (export complet cabinet réservé `ASSOCIE_TITULAIRE` + MFA + audit) | Continuité cabinet garantie. |

---

## 7. Back-office, Audit & Conformité loi n° 2024/017

| Méthode & Route | Rôle | Isolation | Idempotence | Rate limit | Réponse / Erreurs clés |
| --- | --- | --- | --- | --- | --- |
| `GET /api/v1/admin/users` / `PATCH /:id/status` | `ADMIN_PLATEFORME` / `ADMIN_SOS` (+ MFA) | Aucun accès courant aux contenus dossiers | `Idempotency-Key` | 30 req/min | `200` + audit |
| `GET /api/v1/admin/reports` / `POST /:id/resolve` | `ADMIN_SOS` (+ MFA) | Décision humaine motivée obligatoire | `Idempotency-Key` | 20 req/min | `200` + audit |
| `GET /api/v1/admin/audit-logs` & `GET /api/v1/cabinet/audit-logs` | `ADMIN_PLATEFORME` / `SUPPORT_AUDIT` / `ASSOCIE_TITULAIRE` (son cabinet) | Lecture seule, exportable, aucune PII en metadata | GET | 20 req/min | `200` paginé |
| `GET/PATCH /api/v1/admin/settings` | `ADMIN_PLATEFORME` (+ MFA) | Bloque activation `BILLING_ENABLED`/`CREDITS_ENABLED`/`ESCROW_ENABLED` sans garde de validation écrite | `Idempotency-Key` | 10 req/min | `200` + audit |
| `POST /api/v1/privacy/requests` & `GET /api/v1/privacy/requests` | Authentifié | Demandes loi n° 2024/017 (export, rectification, effacement, opposition) | `Idempotency-Key` | 5 req/15 min | `201` (délai À VALIDER D-14) |
| `GET/POST/PATCH /api/v1/admin/privacy/requests/:id` | `ADMIN_PLATEFORME` (+ MFA) | Gère `PARTIAL_LEGAL_HOLD` (conflit effacement vs conservation légale) | `Idempotency-Key` | 20 req/min | `200` + audit |
| `GET/POST/PATCH /api/v1/admin/privacy/processing-register` | `ADMIN_PLATEFORME` (+ MFA) | Registre des traitements | `Idempotency-Key` | 20 req/min | `200` |
| `POST /api/v1/admin/support-access` | `SUPPORT_AUDIT` (+ approbation `ADMIN_PLATEFORME` + MFA) | Rare, temporaire, motif + ticketRef, audité | `Idempotency-Key` | 5 req/min | `201` |

---

## 8. Routes Lot 2 / Lot 3 (non ouvertes — `403 FEATURE_DISABLED`)

- `/api/v1/billing/*`, `/api/v1/invoices/*`, `/api/v1/payments/*`, `/api/v1/webhooks/mobile-money/*` (`BILLING_ENABLED=false`, D-01..D-04, D-10, D-11, D-15)
- `/api/v1/wallets/justiciable/*`, `/api/v1/wallets/professional/*` (`CREDITS_ENABLED=false`, deux portefeuilles séparés, D-05..D-07, D-16..D-19)
- `/api/v1/cabinet/trust-accounts/*` (`ESCROW_ENABLED=false`, Lot 3, D-15)
