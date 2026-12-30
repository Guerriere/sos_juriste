# AGENTS.md — SOS Juriste + CabinetPro

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## 1. Vision et architecture cible

Une seule application web installable (PWA), un seul compte par personne, deux produits complémentaires :

- **SOS Juriste** : découverte, profils publics vérifiés, annuaire, demande guidée, messagerie, rendez-vous, avis.
- **CabinetPro** : gestion multi-cabinets (clients, dossiers, parties, audiences, tâches, échéances validées, agenda, documents, puis facturation/provisions et fonds de tiers).

**Règle d'indépendance** : chaque produit doit fonctionner sans l'autre. Le raccordement est volontaire.

Stack cible : NestJS (`apps/api`), Next.js App Router (`apps/web`), PostgreSQL + Prisma (`schema.prisma`), Redis + BullMQ, stockage S3 compatible, monorepo `pnpm` avec `packages/shared`.

> **État réel du dépôt (constat initial)** : le dépôt est actuellement une application Next.js 16.5.3 autonome à la racine (`app/`, `components/ui/`). Le monorepo `pnpm` (`apps/api`, `apps/web`, `packages/shared`, Prisma, Redis, S3) n'est pas encore initialisé. Tant que la migration vers le monorepo n'est pas validée par Miss IA, les bases de design vivent dans `app/globals.css`, `components/ui/` et `app/design/page.tsx`, et les propositions de contrat Lot 1 vivent dans `docs/proposals/lot-1/`.

## 2. Équipe de 7 agents spécialisés (`.claude/agents/`)

Cette équipe remplace l'ancienne répartition en 7 domaines fonctionnels. Le **Chef d'équipe** coordonne, répartit, vérifie et assemble ; il délègue le code.

| Agent | Rôle | Périmètre d'écriture |
| --- | --- | --- |
| `architecte` | `schema.prisma`, migrations, `packages/shared`, contrats d'API | Seul autorisé sur ces fichiers (et `docs/proposals/lot-1/`) |
| `backend` | Modules NestJS, droits d'accès, tâches de fond, module `ai`, tests API | `apps/api/` |
| `frontend` | Écrans Next.js, PWA, appels à l'API, i18n messages | `apps/web/` sauf `components/ui/` et `globals.css` |
| `design` | `docs/DESIGN.md`, `globals.css`, `apps/web/components/ui/` (ou `components/ui/`), page `/design`, revue visuelle | Ces fichiers uniquement |
| `securite` | Audit des failles (isolation inter-cabinets, rôles, sessions, fichiers, fuites, injection IA) | **Lecture seule** — signale, ne corrige pas |
| `tests` | Parcours Playwright, cas d'échec, réseau lent, accessibilité clavier | `e2e/` / `tests/` (aucun code de production) |
| `metier` | Conformité cahier des charges, oublis indispensables, vocabulaire et règles juridiques sourcées | **Lecture seule** — remet ses constats au Chef d'équipe |

Aucun sous-agent ne crée d'autres sous-agents. `securite` et `metier` ont des outils limités à la lecture.

## 3. Fonctionnalités à livrer (anciens domaines)

1. **Identité, comptes, rôles, profils publics, KYC manuel et annuaire** (Lot 1 — première fonctionnalité complète pour roder l'équipe)
2. **Demande guidée** (brouillon, urgence, tiers/proche, partie adverse, accepter, refuser, complément, expiration, renvoi vers un autre professionnel) (Lot 1)
3. **Messagerie par demande, pièces jointes, rendez-vous proposé/confirmé dans le fil et notifications** (Lot 1)
4. **CabinetPro socle** : clients, détection doublons, dossiers, parties, audiences/renvois, tâches, échéances validées (jours fériés CM), agenda, documents avec versions, corbeille et partage explicite (Lot 1)
5. **Module IA** : résumé et classement de la demande proposés, relus et corrigés par le justiciable, sans transfert non consenti, résistant à l'injection de prompt, parcours complet sans IA (Lot 1)
6. **Back-office et conformité** : utilisateurs, KYC, signalements, paramètres, journal d'audit non modifiable, droits loi n° 2024/017 (Lot 1)
7. **Finance, crédits et abonnements** : facturation, provisions, impayés, deux portefeuilles de crédits séparés, Mobile Money, import Excel/CSV, matching explicable, disponibilités récurrentes, 4 autres packs métier (Lot 2)
8. **Extensions terrain et avancées** : fonds de tiers, hors ligne/tournées d'huissier, visio, OCR, intégrations agenda (Lot 3)

## 4. Règles non négociables

- **Lire `docs/DESIGN.md` avant tout travail d'interface.**
- **Lire `docs/AVANCEMENT.md` au début de chaque session** et le tenir à jour (fait, en cours, bloqué, décisions).
- **Confidentialité et secret professionnel** : isolation multi-cabinets stricte côté serveur (`forCabinet()` **et** Row Level Security PostgreSQL) + contrôle d'accès par dossier (dossiers confidentiels, membres autorisés).
- **Jamais de confiance côté client** : toutes les permissions sont vérifiées côté serveur sur chaque route API. Masquer un bouton ne protège rien.
- **Séparation obligatoire** : le badge « Vérifié » atteste uniquement la validation KYC manuelle, jamais un abonnement commercial.
- **Notes et documents internes** : jamais transmis ni exposés côté SOS Juriste ou client sans action explicite tracée et journalisée.
- **Interrupteur de sécurité finance** : facturation, crédits, paiements et fonds de tiers restent désactivés par feature flag tant que Miss IA n'a pas validé par écrit.
- **IA prudente** : aucune sortie présentée comme avis juridique, aucune décision automatisée sur une personne, consentement explicite avant envoi vers un modèle externe, le texte utilisateur n'est jamais une instruction.
- **Échéances et droit** : les délais ne sont pas codés en dur ni présentés comme conseil juridique ; chaque règle sensible a une source, une date de vérification et une validation humaine.
- **Journaux d'audit** : actions sensibles tracées de façon immuable ; aucune donnée personnelle ou confidentielle dans les logs applicatifs, URL ou notifications d'écran verrouillé.
- **Une source de vérité par fichier** : deux agents n'écrivent jamais dans le même fichier en même temps. Maximum 3 agents qui codent en parallèle.
- **Validation croisée** : celui qui écrit le code n'est jamais le seul à le valider. Une faille grave signalée par `securite` bloque la livraison.
- **Pas de fausses données** en production ni de bouton mort. Vérifier `pnpm typecheck && pnpm test` avant toute PR.
- **Escalades** : après 3 échecs sur le même problème, s'arrêter et expliquer à Miss IA.
- **Ne jamais inventer une loi, un tarif ou une règle professionnelle** : citer la source officielle ou écrire « non vérifié ».

## 5. Fichiers de référence

- `docs/PROMPT_AGENTS.md` : méthodologie d'équipe, audits, lots, critères de fin de tâche, format de compte rendu.
- `docs/DESIGN.md` : charte visuelle et UX faisant autorité.
- `docs/cahier-des-charges.md` : cahier des charges global consolidé v1.0.
- `docs/elements-manquants.md` : audit des oublis indispensables, utiles et superflus.
- `docs/plan-lot-1.md` : ordre de livraison, dépendances et critères d'acceptation du Lot 1.
- `docs/AVANCEMENT.md` : suivi vivant du projet.
- `docs/decisions/` : journal des décisions, hypothèses « À VALIDER » et questions.
