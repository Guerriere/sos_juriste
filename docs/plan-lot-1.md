# Plan de livraison — Lot 1 (MVP pilote SOS Juriste + CabinetPro)

> **Cible du Lot 1** : pilote réel avec **5 à 10 cabinets d'avocats au Cameroun**, **sans argent réel** (`BILLING_ENABLED=false`, `CREDITS_ENABLED=false`, `ESCROW_ENABLED=false`).
>
> **Principe** : une fonctionnalité complète (tranche verticale) à la fois, selon le cycle `metier` → `architecte` → (`backend` ∥ `frontend`) → (`design` + `securite` + `tests`) → corrections → `pnpm typecheck && pnpm test` → petite PR validée par Miss IA.

---

## 0. Prérequis structurels (avant de démarrer F1)

| Étape | Tâche | Agent | Dépendances | Critère de validation |
| --- | --- | --- | --- | --- |
| P0 | Valider la migration vers le monorepo `pnpm` (`apps/api`, `apps/web`, `packages/shared`, `prisma/`), nettoyer `package-lock.json`, configurer `!.env.example`, scripts `typecheck`/`test`/lint/audit | `Chef d'équipe` + `architecte` | Accord Miss IA | `pnpm install`, `pnpm typecheck`, `pnpm test` et `pnpm build` exécutables sur le squelette ; `.env.example` renseigné avec flags finance à `false` |
| P1 | Figer le contrat Lot 1 (`schema.prisma`, `rls-policies.sql`, `packages/shared`, OpenAPI) | `architecte` | Accord Miss IA sur `docs/proposals/lot-1/` | PR `contrat: lot 1` relue par `securite` (RLS `NOBYPASSRLS`, `CaseMember`, `INTERNAL` défaut, `AuditLog` append-only) et `metier` |
| P2 | Bases de design validées (`app/globals.css`, `components/ui/`, `/design` bloqué en prod) | `design` | Captures 360/1280 px validées par Miss IA | Build OK, `/design` → 404 en prod, 14 composants conformes à `DESIGN.md` |
| P3 | Durcissement HTTP Next.js (`poweredByHeader: false`, `headers()` CSP/HSTS/nosniff/Referrer-Policy, `force-dynamic`/`no-store` sur routes privées) | `frontend` | P0 | Test HTTP vérifiant les en-têtes ; `cacheComponents` encadré hors données privées |

---

## 1. Fonctionnalités du Lot 1 (dans l'ordre strict)

### F1 — Identité, comptes, profils publics, KYC manuel et annuaire *(1re tranche pour roder l'équipe)*

- **Inclut** : inscription/connexion (`email` et/ou `phone` +237, OTP hashé, anti-énumération, 2FA pro/admin), sessions/appareils révocables, gestion du profil professionnel (profession, barreau, spécialités, langues, ville, mode consultation, pause/congés), dépôt KYC privé + validation manuelle back-office, badge « Vérifié » distinct de tout abonnement, annuaire public gratuit avec filtres URL + recherche FR insensible aux accents + pagination serveur. *(Avis publics et tarifs d'appel masqués par défaut jusqu'à validation déontologique — voir question Miss IA.)*
- **Dépendances** : P0, P1, P2, P3.
- **Agents** : `metier` (parcours + vocabulaire) → `architecte` (contrat F1) → `backend` + `frontend` → `design` + `securite` + `tests`.
- **Critères d'acceptation vérifiables** :
  - **REC-07** : un profil `PREMIUM` non validé KYC n'affiche jamais le badge « Vérifié » ; `PATCH` client tentant de modifier `kycStatus`/`isVerified` → rejeté/ignoré.
  - **REC-01** : un justiciable ne peut lire ni les pièces KYC ni les écrans admin (`403`).
  - Recherche `Yaounde` retourne `Yaoundé` ; pagination serveur active ; filtres conservés dans l'URL.
  - Brute-force OTP bloqué au 6e essai ; messages identiques compte existant vs inexistant ; `X-Forwarded-For` forgé bloqué (`429`).
  - `GET /annuaire` et `/professionnels/[slug]` lisibles à 360 px et 1280 px, au clavier, zéro fausse donnée, police système.
  - Un professionnel en pause/congé ou KYC expiré/suspendu n'apparaît plus dans l'annuaire.

### F2 — Demande guidée vers un professionnel choisi + IA optionnelle (résumé/classement)

- **Inclut** : brouillon sauvegardé serveur, demande pour soi / proche / mineur / entreprise, marqueur d'urgence (garde à vue, expulsion, délai demain), saisie partie adverse + accord de révélation préalable pour contrôle de conflit d'intérêts avant acceptation, cycle complet (`Brouillon`, `Envoyée`, `Complément demandé`, `Acceptée`, `Refusée`, `Expirée`, `Clôturée`), annulation avant acceptation, expiration automatique (48 h ouvrées « À VALIDER » + job BullMQ rejouable), renvoi vers un autre professionnel sans ressaisie (`parentRequestId`). Module `ai` derrière `AI_ENABLED=false` par défaut + consentement explicite opt-in, minimisation, anti-injection, relecture/correction humaine obligatoire, parcours complet sans IA.
- **Dépendances** : F1.
- **Critères d'acceptation vérifiables** :
  - Avant acceptation, `GET /pro/requests/:id` masque téléphone/e-mail/adresse directe du justiciable (**SEC-14**).
  - Double clic sur « Envoyer la demande » ou « Accepter » ne crée ni doublon ni double transition (clé d'idempotence + verrou optimiste).
  - Test d'injection de prompt dans la description/pièce jointe : schéma JSON intact, aucune action exécutée ; sans consentement IA actif, 0 appel LLM (**SEC-13**).
  - Le parcours complet fonctionne intégralement avec `AI_ENABLED=false`.
  - Après refus ou expiration, renvoi vers un autre pro en 1 clic sans ressaisie.

### F3 — Messagerie par demande, pièces jointes, rendez-vous et notifications neutres

- **Inclut** : fil de messages interne par demande (justiciable ↔ pro), pièces jointes S3 privé (magic bytes, taille max, interdiction SVG/HTML, quarantaine + scan ClamAV, URLs présignées ≤ 5 min), rendez-vous proposé/confirmé/annulé/reprogrammé dans le fil (anti double réservation, fuseau `Africa/Douala`), notifications in-app/e-mail/SMS strictement neutres (écran verrouillé).
- **Dépendances** : F2.
- **Critères d'acceptation vérifiables** :
  - Un utilisateur C ne peut lire ni messages ni pièces jointes d'une demande entre A et B (`403`/`404`).
  - Upload SVG renommé `.png`, HTML renommé `.pdf` ou fichier EICAR → rejeté/quarantaine, téléchargement bloqué (**SEC-12**).
  - Test unitaire sur tous les gabarits de notification : zéro nom, sujet, partie adverse, montant ou nom de fichier (**SEC-22**).
  - Deux réservations simultanées sur le même créneau → une seule réussit.

### F4 — CabinetPro socle + Pack Avocat + interconnexion SOS → dossier

- **Inclut** : création/paramétrage cabinet, invitation membres & RBAC complet (§3.2 : titulaire, collaborateur, assistant, secrétaire, comptable, stagiaire avec expiration), transfert de propriété (jamais de cabinet sans titulaire), départ collaborateur (révocation sessions + réaffectation dossiers), clients (physique/morale + détection/résolution doublons), dossiers (référence unique atomique, confidentialité/restriction nominative `DossierMember`, corbeille/restauration, verrou optimiste), pack avocat (juridiction, chambre, RG, juge, montant, audiences/renvois/délibérés/décisions, actes/significations), tâches, échéances validées (source + date vérif. + valideur + jours fériés CM + escalade rappel non lu + suppression tracée), agenda (jour/semaine/mois), documents avec versions (`INTERNAL` par défaut + `VisibilityTag` obligatoire + partage client explicite/révocable + `ShareLink` temporaire hashé), notes internes (`INTERNAL` strict), conversion en 1 clic « Créer dans CabinetPro » depuis demande SOS acceptée (`SyncEvent` idempotent + dédoublonnage client), export complet et fermeture encadrée du cabinet.
- **Dépendances** : F1, F2, F3.
- **Critères d'acceptation vérifiables** :
  - **REC-02** : tests SQL bruts sous rôle `NOBYPASSRLS` + tests API prouvant zéro fuite entre cabinet A et cabinet B.
  - **REC-01** : matrice complète rôles × endpoints (secrétaire sans notes/montants, comptable sans juridique, stagiaire expiré bloqué, dossier confidentiel filtré).
  - **REC-03** : deux clics simultanés sur « Créer dans CabinetPro » créent exactement 1 dossier sans doublon client.
  - **REC-04** : zéro fuite de notes/documents `INTERNAL` vers SOS Juriste, client, recherche ou lien partagé.
  - **REC-09** : aucune échéance créée sans source et mention de validation humaine ; jours fériés CM visibles ; suppression impossible sans trace.
  - **REC-10** : échec de sync visible et rejouable sans doublon.
  - CabinetPro fonctionne de bout en bout même sans lien SOS Juriste activé.

### F5 — Back-office, journal d'audit et conformité loi n° 2024/017

- **Inclut** : administration utilisateurs/suspensions, file KYC + journal décisions, signalements/litiges (relance 48h, rapport humain 72h, aucune décision auto), paramètres/textes légaux versionnés, feature flags (`BILLING_ENABLED`, `CREDITS_ENABLED`, `ESCROW_ENABLED`, `AI_ENABLED`), journal d'audit append-only consultable/exportable selon droits, accès support *break-glass* temporisé/motivé/notifié/audité, pages légales (CGU, confidentialité, mentions, aide, contact), parcours droits loi n° 2024/017 (consulter, corriger, exporter, retirer consentement, demande d'effacement avec arbitrage conservation légale), registre des traitements et procédure incident/fuite.
- **Dépendances** : F1 à F4.
- **Critères d'acceptation vérifiables** :
  - `UPDATE`/`DELETE` sur `AuditLog` rejeté par PostgreSQL sous le rôle applicatif (**SEC-18**).
  - Admin VELLORA sans *break-glass* actif → `403` sur tout dossier client (**SEC-10**).
  - Tous les endpoints finance/crédits/fonds tiers renvoient `403`/`503` tant que les flags sont à `false` (**SEC-20**).
  - Un utilisateur peut consulter, corriger, exporter ses données et retirer son consentement IA/CGU avec preuve horodatée.

### F6 — Recette pilote, PWA sûre et préparation terrain Android

- **Inclut** : PWA installable (cache strictement *network-only* sur `/api/*`, `/cabinet/*`, `/admin/*`, `/requests/*`, purge au logout), tests Playwright complets (360 px / 1280 px, clavier, réseau lent/coupé, zoom 200 %, double clic), vérifications sauvegardes/restauration DB + alertes sans PII, checklist de mise en pilote avec 5–10 cabinets.
- **Dépendances** : F1 à F5.
- **Critères d'acceptation vérifiables** :
  - Suite Playwright verte, zéro erreur console, zéro PII dans `localStorage`/`CacheStorage`/`IndexedDB` après déconnexion (**SEC-05**, **SEC-21**).
  - Restauration de sauvegarde testée et documentée.
  - Verdict `securite` : `OK` ou `SOUS RÉSERVE` (aucune faille `CRITIQUE`/`HAUTE` ouverte).

---

## 2. Dépendances globales

```text
P0 (monorepo + CI + .env) ──┐
P1 (contrat + schéma + RLS) ├──▶ F1 (Profils/KYC/Annuaire) ──▶ F2 (Demande + IA opt-in) ──▶ F3 (Messagerie/RDV/Notifs)
P2 (design system + /design)│                                                                        │
P3 (headers HTTP + cache) ──┘                                                                        ▼
                                                                                             F4 (CabinetPro + Avocat + Sync)
                                                                                                     │
                                                                                                     ▼
                                                                                             F5 (Back-office + Audit + 2024/017)
                                                                                                     │
                                                                                                     ▼
                                                                                             F6 (PWA sûre + Recette pilote)
```

---

## 3. Hors Lot 1 (verrouillés derrière feature flags)

- **Lot 2** : facturation, honoraires, provisions, impayés, deux portefeuilles de crédits séparés (justiciable vs pro), abonnements, Mobile Money, import Excel/CSV, matching explicable, disponibilités récurrentes, packs Huissier/Notaire/Expert-comptable/Fiscaliste.
- **Lot 3** : fonds de tiers (compte-clients immuable), hors ligne/tournées d'huissier, visio, OCR, intégrations calendrier Google/Outlook.
