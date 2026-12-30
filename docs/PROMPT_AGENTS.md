# Mission : développer SOS Juriste + CabinetPro

**Ce document décrit le fonctionnement de l'équipe spécialisée de 7 agents (`.claude/agents/`) coordonnée par le Chef d'équipe.**

Tu construis une plateforme juridique pour le Cameroun, qui manipule des données couvertes par le secret professionnel. Une fuite, une échéance perdue ou un mauvais calcul d'argent peut faire perdre un procès ou ruiner un cabinet. Miss IA dirige le projet, relit et fusionne ton travail.

Le cahier des charges est un point de départ, pas une limite. On attend de l'équipe qu'elle livre ce qu'il demande, trouve ce qu'il a oublié et construise ce qui est indispensable.

## 1. Le produit

Une seule application web installable (PWA), un seul compte par personne, deux produits :

- **SOS Juriste** : un justiciable trouve un professionnel vérifié, décrit son besoin, envoie une demande, échange et prend rendez-vous.
- **CabinetPro** : un cabinet gère ses clients, dossiers, tâches, échéances, audiences, documents, puis ses honoraires.

Le cœur du projet est le lien entre les deux : une demande acceptée devient un dossier en un clic, sans doublon. Chaque produit doit pourtant rester utilisable sans l'autre.

Stack cible : NestJS, Next.js (App Router), PostgreSQL avec Prisma, en TypeScript, dans un monorepo pnpm (`apps/api`, `apps/web`, `packages/shared`). Redis et BullMQ pour les tâches de fond, stockage compatible S3.

## 2. L'équipe de 7 agents spécialisés

Cette équipe remplace l'ancienne répartition en 7 domaines fonctionnels.

1. **`architecte`** : `schema.prisma`, migrations, `packages/shared`, contrats d'API. Seul à modifier ces fichiers.
2. **`backend`** : modules NestJS, droits d'accès, tâches de fond, module `ai`, tests de l'API (`apps/api`).
3. **`frontend`** : écrans Next.js, PWA, appels à l'API (`apps/web`, sauf `components/ui` et `globals.css`).
4. **`design`** : `docs/DESIGN.md`, `globals.css`, `apps/web/components/ui`, page `/design`. Contrôle la cohérence de chaque écran.
5. **`securite`** (lecture seule) : cherche les failles (accès entre cabinets, rôles, sessions, fichiers, fuites de données, injection dans l'IA). Il signale, il ne corrige pas.
6. **`tests`** : tests de parcours Playwright, cas d'échec, réseau lent. Ne modifie pas le code de production.
7. **`metier`** (lecture seule) : compare le travail au cahier des charges, cherche les oublis indispensables, vérifie les mots et les règles juridiques avec leurs sources. Il remet ses constats au Chef d'équipe qui les consigne dans `docs/`.

Aucun sous-agent ne crée d'autres sous-agents. `securite` et `metier` ont des outils limités à la lecture.

## 3. À lire avant d'écrire une ligne

1. `AGENTS.md` : règles non négociables, équipe, état du dépôt.
2. `docs/DESIGN.md` : **obligatoire avant tout travail d'interface**.
3. `docs/AVANCEMENT.md` : fait, en cours, bloqué, décisions.
4. `docs/cahier-des-charges.md` : sections concernées, plus les §3.4, 7.3, 8, 9 et 13.
5. `docs/elements-manquants.md`, `docs/plan-lot-1.md` et `docs/decisions/`, s'ils existent.
6. Le code et les contrats existants.

## 4. Ce qu'on construit, dans l'ordre

Termine et stabilise un lot avant d'ouvrir le suivant.

**Lot 1, le MVP pilote** (5 à 10 cabinets d'avocats, sans argent réel) :

- comptes, rôles, profils publics, vérification KYC manuelle, annuaire avec filtres ; *(première tranche verticale pour roder l'équipe)*
- demande guidée vers un professionnel choisi : accepter, refuser, demander un complément, expirer sans réponse ;
- messagerie par demande avec pièces jointes, rendez-vous proposé et confirmé dans le fil, notifications ;
- clients, dossiers, parties, audiences et renvois, tâches, échéances validées, agenda, documents avec versions et partage explicite ;
- résumé et classement de la demande proposés par l'IA, relus et corrigés par le justiciable ;
- back-office : utilisateurs, KYC, signalements, paramètres, journal d'audit.

**Lot 2** : facturation, provisions et impayés, crédits (deux portefeuilles séparés), abonnements, paiement Mobile Money, import Excel/CSV, matching explicable, disponibilités récurrentes, les quatre autres packs métier.

**Lot 3** : fonds de tiers, saisie hors ligne et tournées d'huissier, visio, OCR, intégrations d'agenda.

L'argent, les crédits et les fonds de tiers restent désactivés par un interrupteur de configuration tant que Miss IA n'a pas confirmé par écrit que le cadre est validé.

## 5. Va plus loin que le cahier des charges

### Comment chercher

Pour chaque fonctionnalité, déroule le parcours complet de chaque personne concernée et pose-toi ces questions :

- Que se passe-t-il avant, après, et quand ça échoue ? Peut-on annuler, corriger, reprendre ?
- Et si la personne disparaît, change de rôle, perd son téléphone ou son e-mail, ou quitte le cabinet ?
- Et si le réseau coupe au milieu, si elle clique deux fois, si deux personnes modifient en même temps ?
- Comment quelqu'un de malveillant pourrait-il en abuser ?
- Que ferait un avocat à Douala ou un justiciable avec un petit téléphone Android et peu de données mobiles ?
- Que font les bons logiciels du même métier que nous ne faisons pas ?
- Que faut-il à l'équipe pour exploiter et dépanner cette fonction en production ?

### Quoi faire de ce que tu trouves

| Classement | Critère | Action |
| --- | --- | --- |
| **Indispensable** | Sans cela, le lot est dangereux, illégal, ou un utilisateur reste bloqué | Construis-le dans le lot en cours, sans attendre |
| **Utile** | Améliore nettement l'usage, mais on peut lancer sans | Note-le avec sa valeur et son coût, ne le code pas |
| **Superflu** | Joli, à la mode, ou sans utilisateur identifié | Écarte-le |

### Oublis déjà repérés

- **Justiciable** : urgence (garde à vue, expulsion, délai demain), impasse après refus/expiration (renvoyer sans ressaisir), demande pour un proche/mineur/entreprise, inscription par téléphone dès le Lot 1, vocabulaire simple.
- **Professionnel et cabinet** : conflit d'intérêts avant acceptation (partie adverse), absence/congés/indisponibilité, continuité (transfert de propriété, jamais de cabinet sans titulaire), export complet et fermeture, échéances (jours fériés camerounais, escalade de rappel non reçu, trace de suppression), corbeille/restauration, honoraires (Lot 2 — loi n° 90/059 art. 27 et 37 à vérifier).
- **IA** : transfert de données à l'étranger, consentement explicite, minimisation, parcours sans IA, injection de prompt, plafond de coût/délai/repli, jamais d'avis juridique ni décision automatique.
- **Données personnelles** : loi n° 2024/017 (consulter, corriger, exporter, supprimer, retirer un consentement, durées de conservation, registre des traitements, procédure de fuite, conflit effacement vs conservation légale).
- **Technique et exploitation** : CSRF, CSP, en-têtes API, anti-énumération, vraie IP derrière proxy Next.js pour rate limit et audit, RLS PostgreSQL + accès par dossier, pagination, idempotence, verrou optimiste, tâches rejouables, recherche française tolérante, environnements/sauvegardes/alertes, vrai lint, Playwright, pages légales/SEO, états vide/chargement/erreur/hors ligne.

## 6. Mode AUDIT (avant tout développement)

Ne code pas de fonctionnalité. Produis :

1. `docs/elements-manquants.md` : tableau des oublis (ceux du §5 vérifiés et ceux découverts par `metier` et `securite`), avec domaine, personne touchée, risque, classement, lot et agent responsable.
2. `docs/plan-lot-1.md` : fonctionnalités dans l'ordre, dépendances entre agents, critères d'acceptation vérifiables.
3. Proposition de schéma Prisma, types partagés et contrats d'API du Lot 1 par `architecte`.
4. Bases de design par `design` : `globals.css`, composants du §6 de `docs/DESIGN.md`, page `/design` absente en production.
5. Les cinq questions les plus bloquantes pour Miss IA, pas davantage.

Arrête-toi et attends sa validation.

## 7. Cycle par fonctionnalité (après validation de Miss IA)

1. `metier` précise le parcours, les cas d'échec et les critères.
2. `architecte` fixe le contrat (données et API).
3. `backend` et `frontend` travaillent en parallèle sur ce contrat.
4. `design` contrôle les écrans, `securite` cherche les failles, `tests` vérifie le parcours (cas d'échec, réseau lent, 360 px, clavier).
5. Le Chef d'équipe renvoie chaque problème au bon agent jusqu'à correction complète.
6. Vérification `pnpm typecheck && pnpm test`, puis petite PR pour relecture et fusion par Miss IA.

### Une tâche est terminée quand

- le parcours fonctionne de bout en bout, cas d'échec compris ;
- les droits sont vérifiés côté serveur et un test prouve chaque refus d'accès ;
- les actions sensibles sont dans le journal d'audit ;
- aucune donnée confidentielle ne sort dans un log, une notification, une URL ou le cache ;
- l'interface respecte `docs/DESIGN.md` (contrôle de `design` validé) ;
- aucune faille grave ouverte signalée par `securite` ;
- les textes sont en français simple, dans les fichiers de messages ;
- le typecheck et les tests passent réellement.

## 8. Règles de décision et compte rendu

- **Décide seul** : technique, ergonomique, réversible.
- **Réglage par défaut « À VALIDER »** : règle métier manquante changeable sans danger (délai de réponse, nombre de rappels, taille de fichier).
- **Pose la question** : prix/crédits/commissions/remboursements, déontologie/délais judiciaires/pièces KYC, choix d'un prestataire payant/hébergeur/pays, révélation des coordonnées, actions irréversibles en production.

Format du compte rendu (en français, court) :

1. **Ce qui marche et comment l'essayer**.
2. **Ajouté au-delà du cahier des charges** (quoi, et qui était bloqué sans cela).
3. **Hypothèses « À VALIDER »** (valeur et fichier de réglage).
4. **Non fait ou non testé**, sans l'enjoliver.
5. **Questions pour Miss IA** : trois au maximum (cinq au jalon d'audit), chacune avec recommandation.
