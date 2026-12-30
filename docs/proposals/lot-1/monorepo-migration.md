# Plan de migration sûr vers le monorepo pnpm

> **Statut** : PROPOSITION — à n'exécuter **qu'après validation écrite de Miss IA**.
> **Objectif** : passer du prototype autonome Next.js 16.5.3 actuel à la cible `pnpm` workspace (`apps/api`, `apps/web`, `packages/shared`, `prisma/`) sans casser l'existant ni perdre l'historique Git.

---

## 1. Constat actuel du dépôt

- Prototype autonome à la racine : `app/`, `public/`, `next.config.ts` (`cacheComponents: true`, `partialPrefetching: true`, Tailwind 4.3.3 via `@tailwindcss/turbopack`), `tsconfig.json`, `eslint.config.mjs`.
- Versions actuelles : `next@16.5.3`, `react@19.3.1`, `react-dom@19.3.1`, `lucide-react@^1.94.0`, `tailwindcss@4.3.3`, `eslint@^10`, `typescript@^5`.
- **Anomalie à nettoyer** : cohabitation de `package-lock.json` **et** `pnpm-lock.yaml` à la racine (ne garder que `pnpm-lock.yaml`).
- **Modifications locales existantes** à commiter ou isoler avant tout déplacement (voir `docs/AVANCEMENT.md`).

---

## 2. Structure cible

```text
sos_juriste/
├── pnpm-workspace.yaml
├── package.json              # Scripts racine : dev, build, lint, typecheck, test
├── tsconfig.base.json
├── apps/
│   ├── web/                  # Next.js 16.5.3 App Router (actuelle racine déplacée via git mv)
│   │   ├── app/
│   │   ├── components/ui/
│   │   ├── public/
│   │   ├── next.config.ts
│   │   └── package.json
│   └── api/                  # NestJS + Prisma + BullMQ + Redis + S3
│       ├── src/
│       ├── test/
│       └── package.json
├── packages/
│   └── shared/               # Contrats TS, enums, guards, DTOs (issu de shared-contracts.ts)
│       ├── src/
│       └── package.json
├── prisma/
│   ├── schema.prisma         # Issu de docs/proposals/lot-1/schema.prisma
│   ├── migrations/           # Inclut rls-policies.sql en migration custom
│   └── seed.ts               # Référentiels CM, pack AVOCAT, feature flags (false)
├── e2e/                      # Playwright (agent tests)
├── docker-compose.yml        # PostgreSQL 16 + Redis 7 + MinIO (dev local)
└── docs/
```

---

## 3. Étapes ordonnées (réversibles, sur branche dédiée)

1. **Pré-requis** : créer une branche `chore/monorepo-init`, sauvegarder/commiter les changements prototype en cours et supprimer `package-lock.json`.
2. **Workspace racine** : créer `pnpm-workspace.yaml` (`apps/*`, `packages/*`), `tsconfig.base.json` et mettre à jour `package.json` racine avec les scripts `typecheck`, `lint`, `test`, `build`, `dev:web`, `dev:api`.
3. **Déplacement web (`git mv`)** : déplacer `app/`, `public/`, `next.config.ts`, `eslint.config.mjs` (et `components/` s'il existe) dans `apps/web/`. Conserver `next@16.5.3` et `@tailwindcss/turbopack` dans `apps/web/package.json`. Vérifier `pnpm --filter web build` et `pnpm --filter web lint` avant d'aller plus loin.
4. **Création de `packages/shared`** : copier `docs/proposals/lot-1/shared-contracts.ts` en source compilable/exportée (`@sos/shared`), référencé par `workspace:*` dans `apps/web` et `apps/api`.
5. **Initialisation `prisma/` et infra locale** :
   - Ajouter `docker-compose.yml` (PostgreSQL 16, Redis 7, MinIO S3 local) et rôle applicatif `app_runtime` **sans `BYPASSRLS`**.
   - Copier `docs/proposals/lot-1/schema.prisma` vers `prisma/schema.prisma` et intégrer `docs/proposals/lot-1/rls-policies.sql` dans la migration SQL initiale (`prisma migrate dev --create-only` puis ajout des politiques/triggers).
   - Écrire `prisma/seed.ts` avec `BILLING_ENABLED=false`, `CREDITS_ENABLED=false`, `ESCROW_ENABLED=false`, villes CM, spécialités, pack `AVOCAT` actif, jours fériés CM marqués « À VALIDER » si non sourcés.
6. **Initialisation `apps/api` (NestJS)** :
   - Module Prisma avec helper obligatoire `forCabinet(cabinetId, userId, role)` posant `SET LOCAL` dans chaque transaction.
   - Guard RBAC + MFA + CSRF + vraie IP derrière proxy + filtre d'exception renvoyant `ApiErrorResponse`.
   - Première tranche verticale : modules `public-directory` + `auth` + `kyc` (selon `api-contracts.md`).
7. **Vérification globale** : `pnpm typecheck && pnpm lint && pnpm test && pnpm build` + premier test Playwright d'annuaire (360 px et 1280 px).

---

## 4. Risques & garde-fous

- **Next.js 16 + `AGENTS.md`** : garder le bloc auto-généré `AGENTS.md` (ne pas le supprimer) et vérifier la résolution de `node_modules/next/dist/docs/` depuis `apps/web`.
- **Variables d'environnement** : documenter `.env.example` sans jamais commiter de secrets ; `apps/web` ne parle **jamais** directement à PostgreSQL (tout transite par `apps/api`).
- **Roll-back** : chaque étape fait l'objet d'un commit atomique sur `chore/monorepo-init` ; le prototype racine reste intact sur `main` jusqu'à validation de l'étape 7.
