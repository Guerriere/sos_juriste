# Audit des éléments manquants — SOS Juriste + CabinetPro

> Consolidation par le Chef d'équipe des audits en lecture seule de **`metier`** (`MET-01` à `MET-44`) et **`securite`** (`SEC-01` à `SEC-23`), réalisée avant tout développement du Lot 1 (MVP pilote : 5 à 10 cabinets d'avocats, sans argent réel).
>
> **Verdict sécurité actuel sur le dépôt prototype** : **`BLOQUANT`** pour toute mise en pilote/production (aucune API serveur, absence de RLS/RBAC/en-têtes HTTP, fausses données dans `app/page.tsx`).

---

## 1. Sources juridiques vérifiées vs « non vérifié »

| Texte / règle | Statut | Détail vérifié / réserve |
| --- | --- | --- |
| **Loi n° 2024/017 du 23 décembre 2024** (protection des données personnelles, Cameroun) | Vérifié (web, 2026-12-28) | Délai transitoire de 18 mois (art. 73) **expiré le 23 juin 2026**. Autorisation préalable requise auprès de l'Autorité de protection des données pour certains transferts vers l'étranger. Textes d'application précis, formalités et durées légales de conservation : **non vérifié — revue juriste requise**. |
| **Loi n° 90/059 du 19 décembre 1990 — art. 27** (profession d'avocat, Cameroun) | Vérifié (web, 2026-12-28) | Interdit le pacte de quota litis (honoraires aléatoires subordonnés à l'issue du procès), l'acquisition de droits litigieux et la perception d'honoraires en commission d'office/assistance judiciaire. Usage d'un honoraire complémentaire de résultat : à faire valider par conseil. |
| **Loi n° 90/059 du 19 décembre 1990 — art. 37** (compte-clients) | Vérifié (web, 2026-12-28) — **écart détecté !** | L'art. 37 impose bien un **« compte-clients » bancaire séparé et insaisissable**, sans fonds personnel ni prélèvement sans consentement formel et écrit du client. **Attention** : le délai de « reversement sous un mois » évoqué dans l'ancien prompt **ne figure pas dans le texte de l'art. 37** (« dans les plus brefs délais » selon déontologie/usages). Source exacte d'un éventuel délai de 30 jours : **non vérifié**. |
| **Loi n° 73/5 du 7 décembre 1973** (modifiée par **loi n° 76/8**) | Vérifié (web, 2026-12-28) | 4 fêtes légales civiles chômées obligatoirement (1er janv., 11 fév., 1er mai, 20 mai, report au lundi si dimanche) + 6 fêtes religieuses (Vendredi Saint, Ascension, 15 août, 25 déc., fin Ramadan, Fête du Mouton) + arrêtés/ponts présidentiels. Règles précises de prorogation des délais judiciaires : **non vérifié**. |
| **Règlement intérieur du Barreau du Cameroun** (publicité, tarifs d'appel, avis/étoiles, « Groupe juridique », cloud/secret pro, pièces KYC, apport d'affaires) | **Non vérifié** | Avis écrit d'un avocat camerounais indispensable avant activation publique des avis, tarifs, commissions ou IA externe. |
| **Cadre CEMAC / COBAC** (encaissement Mobile Money, comptes de tiers, Lot 2/3) | **Non vérifié** | Bloqué par interrupteurs finance (`BILLING_ENABLED=false`, `CREDITS_ENABLED=false`, `ESCROW_ENABLED=false`). |

---

## 2. Oublis et écarts métier / UX / produit (`metier`)

| ID | Domaine | Personne touchée | Risque / qui est bloqué sans cela | Classement | Lot | Agent responsable | Source / statut |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MET-01 | Urgence (garde à vue, expulsion, délai demain) | Justiciable | Retard critique / perte de droits ; absent du CdC §4.2 et de `page.tsx` | Indispensable | 1 | `architecte`, `backend`, `frontend` | PROMPT §5 |
| MET-02 | Impasse après refus/expiration + renvoi sans ressaisie | Justiciable | Utilisateur bloqué, ressaisie pénible ; CdC §4.6 omet `Expirée` ; `page.tsx` diffuse au pluriel | Indispensable | 1 | `architecte`, `backend`, `frontend` | PROMPT §5, DESIGN §7 (D-18) |
| MET-03 | Demande pour un proche / mineur / entreprise | Justiciable, Pro | Confusion demandeur ≠ personne concernée (capacité, consentement, secret) | Indispensable | 1 | `architecte`, `frontend` | PROMPT §5 |
| MET-04 | Inscription/connexion par téléphone (+237) + récupération perte SIM/e-mail | Justiciable Android | Exclusion des utilisateurs sans e-mail régulier ; blocage si perte téléphone | Indispensable | 1 | `architecte`, `backend`, `frontend` | PROMPT §5, CdC §4.1 (D-11) |
| MET-05 | Vocabulaire simple et explication des termes juridiques à 1re apparition | Justiciable | Incompréhension (`TPI`, `RG`, `délibéré`, `signification`, `provision`) | Indispensable | 1 | `frontend`, `design` | DESIGN §8 |
| MET-06 | Distinction « absence d'avis » vs mauvaise note + non-pénalisation nouveaux profils | Justiciable, Nouveau pro | Biais / rejet injustifié ; fausses notes dans `page.tsx` | Indispensable | 1 | `frontend`, `backend` | CdC §4.3/§4.4 (déontologie avis non vérifiée) |
| MET-07 | Avis après clôture : modération, droit de réponse pro, anti-fuite secret | Pro, Justiciable | Diffamation, divulgation involontaire du dossier | Utile (Indispensable si avis publics actifs) | 1/2 | `backend`, `frontend`, `securite` | CdC §4.6/§4.10 |
| MET-08 | Messagerie par demande, pièces jointes, RDV proposé/confirmé dans le fil | Justiciable, Pro | Parcours Lot 1 inexistant dans `page.tsx` | Indispensable | 1 | `architecte`, `backend`, `frontend` | PROMPT §4, CdC §4.7/§4.8 |
| MET-09 | Annulation / modification d'une demande avant lecture/acceptation | Justiciable | Erreur d'envoi irréversible | Indispensable | 1 | `backend`, `frontend` | PROMPT §5 |
| MET-10 | Signalement / litige / usurpation d'identité (suivi humain 48h/72h) | Justiciable, Pro, Admin | Aucun recours en cas d'abus ou faux profil | Indispensable | 1 | `backend`, `frontend` | CdC §4.10/§4.11 |
| MET-11 | Contrôle conflit d'intérêts **avant** acceptation SOS (partie adverse) | Pro, Cabinet | Faute déontologique grave ; absent de §4.6/§8.1 | Indispensable | 1 | `architecte`, `backend`, `frontend` | PROMPT §5, CdC §6.1 (règles Barreau non vérifiées) |
| MET-12 | Absences, congés, indisponibilité pro (pause demandes, délégation) | Pro, Justiciable | Demandes expirant dans le vide / échéances sans porteur | Indispensable | 1 | `architecte`, `backend`, `frontend` | PROMPT §5 |
| MET-13 | Continuité cabinet : transfert propriété, jamais sans titulaire, départ collaborateur | Titulaire, Cabinet | Cabinet orphelin/bloqué, accès résiduel ex-collaborateur | Indispensable | 1 | `architecte`, `backend` | PROMPT §5, CdC §3.4 |
| MET-14 | Export complet des données cabinet (réversibilité) et fermeture encadrée | Titulaire | Refus des pilotes (enfermement) ou perte de pièces légales | Indispensable | 1 | `backend`, `frontend` | PROMPT §5 |
| MET-15 | Échéances : jours fériés CM, ponts configurables, escalade rappel non lu, trace suppression | Cabinet, Avocat | Échéance manquée = procès perdu | Indispensable | 1 | `architecte`, `backend`, `frontend` | Loi n° 73/5 mod. 76/8 (prorogation non vérifiée) |
| MET-16 | Corbeille et restauration (suppression logique) | Cabinet | Suppression accidentelle définitive | Indispensable | 1 | `architecte`, `backend`, `frontend` | PROMPT §5 |
| MET-17 | Résolution/fusion doublons clients (SOS→CabinetPro + manuel, homonymes) | Cabinet | Deux fiches ou fusion à tort de deux proches | Indispensable | 1 | `architecte`, `backend`, `frontend` | CdC §5.3/§8.1 |
| MET-18 | Numérotation unique atomique des dossiers (`DOS-AAAA-NNN`) | Cabinet | Collision en création simultanée | Indispensable (unicité) / Utile (format perso) | 1 | `architecte`, `backend` | CdC §5.4/§5.10 |
| MET-19 | Pack Avocat Lot 1 : fiche contentieuse, audiences, renvois, délibérés, décisions | Avocat | CabinetPro inutilisable par les 5–10 cabinets pilotes | Indispensable | 1 | `architecte`, `backend`, `frontend` | CdC §6.1 |
| MET-20 | Étiquette visibilité (`Note interne` / `Visible par le client`) + partage révocable tracé | Cabinet, Client | Fuite involontaire vers le justiciable | Indispensable | 1 | `backend`, `frontend`, `design` | CdC §5.6/§5.7/§8.2, DESIGN §6 |
| MET-21 | RBAC strict CabinetPro (Secrétaire sans notes/montants, Stagiaire expirant) | Cabinet | Violation confidentialité interne | Indispensable | 1 | `architecte`, `backend`, `securite` | CdC §3.2/§3.4 |
| MET-22 | Indépendance SOS ↔ CabinetPro et lien/déconnexion volontaire | Pro, Justiciable | Rupture CdC §1.3 | Indispensable | 1 | `architecte`, `backend`, `frontend` | CdC §1.3/§3.3 |
| MET-23 | Interrupteur sécurité finance + revue honoraires/commissions/apports d'affaires | Plateforme, Pro | Illégalité / faute déontologique avant validation écrite | Indispensable (flag OFF) | 2 | `backend`, `metier` | Loi n° 90/059 art. 27 & 37 vérifiés |
| MET-24 | Registre actes & significations et modèles validés avancés | Avocat | Utile mais contournable au pilote via GED/tâches | Utile | 1/2 | `backend`, `frontend` | CdC §6.1 |
| MET-25 | Autres packs métier (huissiers, notaires, experts-comptables, fiscalistes) | Autres pros | Hors pilote avocats ; extensibilité schéma uniquement | Utile (schéma) | 2/3 | `architecte` | CdC §6.2–§6.5 |
| MET-26 | Module IA : consentement explicite transfert étranger + parcours sans IA | Justiciable | Non-conformité loi n° 2024/017 ; absent du CdC v1.0 | Indispensable | 1 | `architecte`, `backend`, `frontend` | Loi n° 2024/017 vérifiée |
| MET-27 | IA : minimisation/pseudonymisation, plafond coût, timeout, repli gracieux | Justiciable, Exploitation | Fuite PII, dérive coût API, blocage parcours | Indispensable | 1 | `backend`, `securite` | AGENTS §4, PROMPT §5 |
| MET-28 | IA : relecture/correction humaine, anti-injection, « pas un avis juridique » | Justiciable, Pro | Détournement prompt, conseil juridique illicite | Indispensable | 1 | `backend`, `frontend`, `securite` | AGENTS §3–4 |
| MET-29 | Droits loi n° 2024/017 (accès, rectif., export, effacement, retrait) vs conservation légale | Tous | Non-conformité active depuis le 23/06/2026 | Indispensable | 1 | `architecte`, `backend`, `frontend` | Loi n° 2024/017 vérifiée |
| MET-30 | Registre des traitements, durées de conservation paramétrées, procédure fuite | Exploitation, Admin | Incapacité à répondre à un contrôle / incident | Indispensable | 1 | `backend`, `metier`, `securite` | D-14 (non vérifié) |
| MET-31 | Pages légales versionnées (CGU, confidentialité, mentions, avertissement) | Tous | Absence de preuve de consentement horodatée | Indispensable | 1 | `frontend`, `backend` | CdC §4.1 |
| MET-32 | KYC complet + journal immuable + effet suspension/expiration (hors annuaire, dossiers maintenus) | Pro, Admin, Justiciable | Ambiguïté critique entre retrait SOS et continuité dossiers | Indispensable | 1 | `architecte`, `backend`, `frontend` | CdC §4.5/§7.5 (pièces KYC non vérifiées) |
| MET-33 | Architecture i18n prête pour EN (textes hors JSX) | Équipe | Refonte coûteuse ultérieure | Utile | 1 (FR+clés), 2 (EN) | `frontend` | CdC §2.1/§11 |
| MET-34 | États vide/chargement/erreur/hors ligne/accès refusé + idempotence | Tous (réseau 3G) | Doublons, écrans cassés ou muets | Indispensable | 1 | `frontend`, `backend`, `tests` | DESIGN §9 |
| MET-35 | Recherche FR tolérante (accents, fautes légères) + pagination serveur | Justiciable, Cabinet | `Yaounde` ne trouve pas `Yaoundé` | Indispensable | 1 | `backend`, `frontend` | PROMPT §5 |
| MET-36 | Suppression fausses données/boutons morts + audit immuable | Tous | Perte de confiance pilote | Indispensable | 1 | `frontend`, `backend` | AGENTS §4 |
| MET-37 | Exploitation pilote : break-glass support audité, sauvegardes/restauration, vraie IP | Exploitation, Admin | Contournement audit, perte irréversible | Indispensable | 1 | `backend`, `securite` | CdC §3.4/§9.1 |
| MET-38 | Notifications neutres écran verrouillé + préférences + gestion échecs | Tous | Fuite sur téléphone partagé / SMS | Indispensable | 1 | `backend`, `frontend` | CdC §4.11, DESIGN §8 |
| MET-39 | Verrou optimiste (`version`) sur éditions concurrentes | Cabinet | Écrasement silencieux du travail d'un confrère | Indispensable | 1 | `architecte`, `backend`, `frontend` | PROMPT §5 |
| MET-40 | Police système sans téléchargement + 360 px + cibles 44 px | Justiciable Android | Lenteur 3G (`Geist` actuel) et boutons trop petits | Indispensable | 1 | `design`, `frontend` | DESIGN §3/§6 |
| MET-41 | SEO/métadonnées dynamiques publiques sans fuite privée | Justiciable, Pro | Metadata statique unique actuellement | Utile | 1 | `frontend` | PROMPT §5 |
| MET-42 | Sélecteur d'espace actif (multi-rôles / multi-cabinets) | Pro multi-cabinets | Action dans le mauvais cabinet | Indispensable | 1 | `frontend`, `backend` | DESIGN §4 |
| MET-43 | KPI financiers (`Honoraires`, `Impayés`) dans le Lot 1 | Cabinet | Contraire au gel finance | Superflu | 2 | `frontend` | AGENTS §4 (flag OFF) |
| MET-44 | Forum, réseau social, formation, fidélité, tickets, signature électr., app native | — | Dispersion hors MVP | Superflu | Hors Lot 1 | — | CdC §2.3/§4.12 |

---

## 3. Failles et exigences sécurité (`securite`)

### A. Dépôt prototype actuel

| ID | Gravité | Localisation | Risque / impact | Correction principale | Agent |
| --- | --- | --- | --- | --- | --- |
| SEC-01 | CRITIQUE | `app/page.tsx` | Bascule libre anonyme vers `CabinetApp`, fausses données, aucune API/auth | API NestJS authentifiée, garde serveur `401`/`403`, suppression fausses données | `backend`, `frontend`, `architecte` |
| SEC-02 | HAUTE | `next.config.ts` | Aucun en-tête de sécurité (`CSP`, `HSTS`, `nosniff`, `frame-ancestors`, `Referrer-Policy`, `Permissions-Policy`), `X-Powered-By` actif | `poweredByHeader: false` + `headers()` / CSP nonce | `frontend` |
| SEC-03 | HAUTE | `next.config.ts:5-6` | `cacheComponents: true` & `partialPrefetching: true` risquent de fuiter du cache entre utilisateurs/cabinets sur futures routes privées | `Cache-Control: private, no-store` / `force-dynamic` sur routes privées, zéro `'use cache'` avec PII | `frontend` |
| SEC-04 | HAUTE | `.env.example`, `.gitignore` | `.env.example` vide ; `.gitignore` bloque `.env*` sans `!.env.example` ; aucune validation Zod env | Ajouter `!.env.example`, documenter flags `false` par défaut, validation fail-fast | `architecte`, `backend`, Chef |
| SEC-05 | MOYENNE | `app/page.tsx:24` | `localStorage` sans `try/catch` ni purge à la déconnexion | Jamais de token/PII/dossier en `localStorage` ; purge complète au logout | `frontend` |
| SEC-06 | MOYENNE | `app/page.tsx:29-78` | Badge `ShieldCheck` en dur sans KYC, KPI finance visibles, modale sans consentement ni `maxLength` | Badge = `kycStatus === "VALIDATED"` serveur ; finance masquée ; consentement versionné | `frontend`, `design`, `backend` |
| SEC-07 | MOYENNE | `package.json`, `tsconfig.json`, lockfiles | Pas de `typecheck`/`test`/SAST ; coexistence `package-lock.json` et `pnpm-lock.yaml` ; `allowJs: true` | Un seul lockfile (`pnpm`), scripts CI sécurité (`audit`, gitleaks, SAST), `noUncheckedIndexedAccess` | Chef, `tests` |
| SEC-08 | FAIBLE | `app/layout.tsx`, `/design` | Import `next/font/google` (`Geist`) + blocage prod à garantir sur `/design` | Police système (corrigé par `design`) ; `notFound()` si `NODE_ENV === "production"` | `design` |

### B. Exigences structurelles Lot 1

| ID | Gravité | Cible | Exigence obligatoire | Agent | Test de preuve |
| --- | --- | --- | --- | --- | --- |
| SEC-09 | CRITIQUE | `schema.prisma`, RLS, NestJS | `forCabinet()` obligatoire **et** RLS PostgreSQL (`ENABLE`+`FORCE`, rôle `NOBYPASSRLS`) | `architecte`, `backend` | REC-02 |
| SEC-10 | CRITIQUE | RBAC, `DossierMember`, *break-glass* | Moindre privilège strict (secrétaire, comptable, stagiaire expirant), restriction nominative dossier, révocation immédiate départ, zéro accès courant admin VELLORA | `architecte`, `backend` | REC-01 |
| SEC-11 | CRITIQUE | `Document`, `DossierNote`, DTO | `visibility: INTERNAL` par défaut, allowlist DTO explicite, partage client tracé/révocable | `architecte`, `backend`, `frontend` | REC-04 |
| SEC-12 | CRITIQUE | Uploads S3 + antivirus | Magic bytes, taille max, interdiction SVG/HTML, quarantaine S3 + ClamAV, URLs présignées ≤ 5 min | `architecte`, `backend` | Upload EICAR/SVG bloqué |
| SEC-13 | CRITIQUE | Module `ai` | Opt-in explicite, minimisation, anti-injection, JSON Zod validé, pas d'HTML brut, pas d'avis juridique, timeout/plafond, `AI_ENABLED=false` supporté | `architecte`, `backend`, `frontend` | Test injection + 0 appel sans consentement |
| SEC-14 | HAUTE | Demandes & conflit d'intérêts | Coordonnées masquées avant acceptation + consentement (D-20) ; vérification conflit d'intérêts assistée et auditée | `architecte`, `backend` | GET pré-acceptation sans PII directe |
| SEC-15 | HAUTE | Auth / OTP / 2FA | OTP CSPRNG hashé TTL ≤ 5 min max 5 essais, anti-énumération, 2FA obligatoire pro/admin, rotation refresh token + détection reuse | `architecte`, `backend`, `frontend` | Brute-force & replay bloqués |
| SEC-16 | HAUTE | Proxy Next.js → NestJS | `trust proxy` strict (jamais `true` aveugle), vraie IP pour rate limit et `AuditLog` | `backend`, Chef | `X-Forwarded-For` forgé bloqué (429) |
| SEC-17 | HAUTE | Cookies, CORS, CSRF | `HttpOnly`/`Secure`/`SameSite`, vérification `Origin` + CSRF, CORS liste blanche stricte | `backend`, `frontend` | Mutation cross-site → 403 |
| SEC-18 | HAUTE | `AuditLog` & logs | `AuditLog` append-only (trigger DB + `REVOKE UPDATE/DELETE` + hash chain), redaction PII dans logs, zéro PII en URL | `architecte`, `backend` | UPDATE/DELETE `AuditLog` échoue |
| SEC-19 | HAUTE | Module `kyc` | S3 KYC séparé/audité, `kycStatus` en lecture seule côté pro, expiration auto du badge | `architecte`, `backend` | REC-07 |
| SEC-20 | HAUTE | Feature flags finance | Guard serveur `@RequireFeatureFlag(...)` renvoyant `403`/`503` tant que `false` | `backend`, `architecte` | Endpoints finance fermés |
| SEC-21 | MOYENNE | PWA / Service Worker | *Network-only* sur `/api/*`, `/cabinet/*`, `/admin/*`, `/requests/*` ; purge cache au logout | `frontend`, `tests` | Zero PII dans `CacheStorage` |
| SEC-22 | MOYENNE | Notifications | Gabarits neutres écran verrouillé (zéro nom, domaine, montant, fichier) | `backend`, `design` | Assertion gabarits |
| SEC-23 | MOYENNE | Conversion & `ShareLink` | `Idempotency-Key` + `UNIQUE(requestId)` + verrou optimiste ; liens partage CSPRNG hashés + expirables + révocables | `architecte`, `backend` | REC-03 (2 POST → 1 dossier) |

---

## 4. Écarts relevés dans le prototype `app/page.tsx` vs `docs/DESIGN.md`

- Couleurs vert/crème en dur (`#1f7452`, `#18382b`, `#f4f6f2`), absence des tokens marine/or/bleu.
- Téléchargement Google Fonts (`Geist`), tailles `< 14px` (`9px`, `10px`, `11px`, `12px`), boutons `< 44px`, `outline-none` sans focus visible, `backdrop-blur` et ombres épaisses.
- Statut `Revue` inexistant, `En cours` en vert au lieu de bleu, pastilles couleur sans texte, `ShieldCheck` sans mot « Vérifié » ni explication.
- Boutons vagues/trompeurs (`+ Ajouter`, `Contacter`, `Mes demandes` ouvrant la création), `VELLORA — Groupe juridique` (risque déontologique), montants abrégés `2,84 M` / `420 K`, `VisibilityTag` absent.
