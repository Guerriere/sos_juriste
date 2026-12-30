# Avancement — SOS Juriste + CabinetPro

> À lire au début de chaque session et à mettre à jour à chaque jalon.

## État du dépôt

- **Dernière mise à jour** : 2026-12-30 (contrat `auth/me` implémenté)
- **Architecture actuelle** : monorepo `pnpm` (`apps/web` Next.js 16.5.3, `apps/api` NestJS 11, `packages/shared`, `prisma/`, `e2e/`).

## Fait

- **Étape 1 & 2** : équipe de 7 agents (`.claude/agents/`), documents de référence (`AGENTS.md`, `PROMPT_AGENTS.md`, `DESIGN.md`, `cahier-des-charges.md`, `elements-manquants.md`, `plan-lot-1.md`), bases UI (`app/globals.css`, 14 composants `components/ui/`, `/design` bloqué en prod), décisions Miss IA (`docs/decisions/miss-ia.md`).
- **Étape 3 — P0 & P1 (Monorepo + Contrat Lot 1/F1)** :
  - Monorepo `pnpm` initialisé (`pnpm-workspace.yaml`, `tsconfig.base.json`, `.env.example`, suppression `package-lock.json`).
  - Schéma Prisma figé ([schema.prisma](file:///home/merveille/Documents/Projet/VELLORA/sos_juriste/prisma/schema.prisma)) + politiques RLS/triggers ([rls-policies.sql](file:///home/merveille/Documents/Projet/VELLORA/sos_juriste/prisma/rls-policies.sql)) + contrat `@sos/shared` + [F1-profil-annuaire.md](file:///home/merveille/Documents/Projet/VELLORA/sos_juriste/docs/contracts/F1-profil-annuaire.md).
- **Étape 3 — F1 (Identité e-mail + OTP, profil public, KYC manuel et annuaire)** :
  - `backend` (`apps/api/`) : auth e-mail + OTP hashé (anti-énumération, 5 essais atomiques), livraison e-mail SMTP configurable, erreur `503` explicite si SMTP absent/indisponible, MFA TOTP (anti-rejeu, ré-enrôlement protégé), CSRF, rate-limit résistant aux `X-Forwarded-For` forgés, annuaire public sans PII ni `subscriptionTier`, profil pro avec verrou optimiste, dépôt KYC (magic bytes PDF/JPEG/PNG, rejet SVG/HTML, 10 Mo, SHA-256), validation manuelle `ADMIN_SOS` + audit, feature flags finance bloqués à `403`.
  - `frontend` (`apps/web/`) : `/`, `/annuaire` (filtres URL, `VerifiedBadge` non-or, « Aucun avis pour le moment », `Skeleton`, `EmptyState`), `/professionnels/[slug]`, `/connexion`, `/espace-pro`, `/admin/kyc`, en-têtes CSP/`no-store` sur routes privées.
  - Revues & tests : `securite` verdict **`OK`** (après correction de `F1-SEC-01`..`06`), `apps/api/test/f1.spec.ts` **6/6**, `e2e/f1.spec.ts` **8/8**, `pnpm typecheck && pnpm lint && pnpm test && pnpm build` verts.
- **Accueil responsive** : bannière principale et recherche pleine largeur, professions en grille fluide et étapes de parcours réorganisées, sans profils fictifs. Vérifié à 360, 768 et 1280 px; test Playwright responsive de l’accueil, typecheck, lint et build web réussis.
- **Session anonyme** : `GET /api/v1/auth/me` renvoie `200 { user: null }` sans session valide et `200` avec les informations utilisateur si la session est valide. Les autres routes protégées conservent leur `401`; les erreurs serveur restent visibles et réessayables. Typecheck, lint, tests, build et E2E F1 (**10/10**) réussis.

## En cours / Prochaine étape

- Relecture et fusion de la tranche F1 par Miss IA.
- Ensuite, **F2 — Demande guidée (multi-destinataires, 1er qui accepte annule les autres) + IA optionnelle**.

## Bloqué

- Pour activer la réception réelle des OTP, configurer les variables SMTP dans `.env` à partir de `.env.example` puis redémarrer l'API ; sans SMTP valide, l'envoi répond explicitement `503` et ne prétend pas avoir envoyé le code. Aucun envoi vers un fournisseur externe n'a été testé faute d'identifiants SMTP.
- Pour passer en pilote réel avec base PostgreSQL persistante : exécuter la migration Prisma + `rls-policies.sql` sur une instance PostgreSQL dédiée et raccorder l'adaptateur S3 réel.

## Décisions actées

| Date | Sujet | Décision | Raison | Statut |
| --- | --- | --- | --- | --- |
| 2026-12-28 | Décisions Miss IA M-01..M-05 | Monorepo pnpm, envoi multi-pro (1er accepte annule les autres), e-mail+OTP pilote, lisibilité IA/avis/tarifs, 48h ouvrées / coordonnées post-acceptation / retrait annuaire KYC sans bloquer CabinetPro | Arbitrage direct de Miss IA | Acté |
| 2026-12-28 | Enrôlement MFA | Secret en attente chiffré dans cookie `HttpOnly` `sos_mfa_pending` jusqu'à confirmation d'un 1er TOTP | Évite modification schéma tout en corrigeant `F1-SEC-01` | Acté |
