# CAHIER DES CHARGES GLOBAL — SOS JURISTE + CABINETPRO

*Écosystème numérique de mise en relation juridique et de gestion des cabinets*

- **Porteur du projet** : Loïc EWANE — VELLORA GROUP
- **Périmètre initial** : Cameroun
- **Produits concernés** : SOS Juriste et CabinetPro
- **Version** : 1.0 — document consolidé pour revue et validation
- **Date** : 10 novembre 2026
- **Statut** : Document de travail consolidé. Les points non confirmés sont explicitement signalés.

> **Principe de prudence** : les prix, quotas de crédits, plafonds d'utilisateurs, taux de commission, règles déontologiques, durées de conservation et intégrations externes ne sont pas réputés définitifs tant qu'ils n'ont pas été approuvés par les responsables compétents.

## Conventions

- **DOIT** : exigence obligatoire pour le périmètre concerné.
- **DEVRAIT** : recommandation forte, à arbitrer selon les contraintes.
- **PEUT** : fonction facultative ou évolution possible.
- **MVP** : version minimale utilisable et testable en conditions réelles.
- **À VALIDER** : élément proposé ou évoqué, non confirmé définitivement.

## 1. Présentation générale

- **1.1 SOS Juriste** : découverte et mise en relation entre justiciables (particuliers et entreprises) et professionnels compétents (recherche, comparaison, description du besoin, échanges, RDV, paiements éventuels, suivi).
- **1.2 CabinetPro** : logiciel de gestion pour cabinets juridiques, judiciaires, comptables et fiscaux (clients, dossiers, pièces, tâches, échéances, agendas, honoraires, factures, provisions, fonds de tiers, RBAC).
- **1.3 Complémentarité et règle d'indépendance** : chaque produit DOIT fonctionner sans l'autre. Le raccordement est activé volontairement par le professionnel. Une panne de l'un ne bloque pas l'autre.

## 2. Objectifs, périmètre et principes directeurs

- **2.1 Objectifs** : accès simplifié aux professionnels, visibilité conforme à la déontologie, réduction de la dispersion des dossiers, suivi financier et fonds de tiers, mobile/réseau moyen, bilingue FR/EN, contexte Cameroun/OHADA.
- **2.2 Périmètre cible** : SOS Juriste (portail public responsive, annuaire, profils, espaces justiciable/pro, KYC, demandes, matching, RDV, messagerie, paiements, avis, admin) ; CabinetPro (web/PWA multi-cabinets, rôles, clients, dossiers, tâches, agenda, échéances, documents, communication, facturation, fonds de tiers, tableaux de bord, packs métier, admin plateforme) ; Connexion (lien de compte, transmission consentie demande acceptée, sync RDV/paiements, publication sélective).
- **2.3 Hors périmètre initial** : comptabilité générale/paie complète, conseil automatisé présenté comme avis pro, calcul automatique non validé de délais judiciaires/fiscaux, production autonome d'actes officiels, remplacement des registres obligatoires, app mobile native CabinetPro en V1, forum/réseau social/formation continue/signature électronique.
- **2.4 Principes** : confidentialité par défaut, minimisation, contrôle du pro sur acceptation/partage, abonnement != vérification KYC, le système ne remplace pas le jugement du pro, règles paramétrables/versionnées/datées/validées.

## 3. Utilisateurs, comptes et gestion des accès

- **3.1 Profils SOS Juriste** : Justiciable, Professionnel, Administrateur SOS Juriste.
- **3.2 Profils CabinetPro** : Associé/titulaire, Collaborateur professionnel, Assistant/juriste/clerc, Secrétaire/accueil (pas de notes confidentielles ni montants par défaut), Comptable/caissier (pas de contenu juridique par défaut), Stagiaire (temporaire, limité, journalisation renforcée), Administrateur plateforme VELLORA (aucun accès courant aux dossiers clients).
- **3.3 Identité liée** : compte unique pouvant cumuler plusieurs rôles, espaces/permissions/données strictement séparés ; lien volontaire SOS ↔ CabinetPro.
- **3.4 Permissions** : moindre privilège, contrôle côté serveur sur chaque route API, restriction nominative des dossiers sensibles, départ d'un collaborateur = désactivation + révocation sessions + transfert dossiers/tâches, accès exceptionnels support = rares, justifiés, autorisés, limités dans le temps, audités.

## 4. SOS Juriste — spécifications fonctionnelles

- **4.1 Inscription et authentification** : téléphone et/ou e-mail avec OTP, OAuth optionnel, récupération, gestion des sessions/appareils, consentement explicite CGU/confidentialité versionné, MFA/2FA pour pros et admins.
- **4.2 Description du besoin** : formulaire dynamique par domaine (ex. famille : divorce, garde, succession), minimisation, pièces justificatives avec sensibilité, information sur les données transmises, brouillon et reprise.
- **4.3 Recherche et profils** : filtres (profession, spécialité, ville/zone, langue, disponibilité, tarif indicatif), profils comparables, distinction absence d'avis vs mauvaise évaluation, badge vérification uniquement après KYC validé, contact / RDV / demande.
- **4.4 Matching intelligent** : score explicable et administrable (spécialité, habilitation/KYC, zone, langue, disponibilité, expérience/avis sans pénaliser nouveaux profils, visibilité payante séparée et signalée). Top 5 à valider.
- **4.5 Espace pro et KYC** : profil complet, dépôt pièces (ID, carte pro, attestation d'ordre, prestation de serment), OCR optionnel + validation humaine, états (`incomplet`, `soumis`, `en vérification`, `complément demandé`, `validé`, `expiré`, `suspendu`, `rejeté`), alertes d'expiration, articles modérés.
- **4.6 Traitement des demandes** : reçue → acceptation (création dossier si lié) / refus (motif facultatif) / complément / en cours (statut simplifié client) / clôture (invitation avis).
- **4.7 Rendez-vous et visioconférence** : disponibilités récurrentes/ponctuelles, réservation/confirmation/annulation/reprogrammation, sync Google/Outlook facultative, visio (Jitsi/WebRTC/Meet), rappels, anti double réservation, fuseaux horaires (`Africa/Douala`).
- **4.8 Messagerie et documents** : interne, formats autorisés, antivirus, taille max, lu/non lu, chiffrement en transit et au repos (E2EE à valider avant toute promesse), partage explicite par le pro.
- **4.9 Paiements, factures et retraits** : MTN MoMo, Orange Money, carte/agrégateur (Lot 2+), référence unique, confirmation prestataire + webhooks idempotents, justificatif fiscal, montants bruts/commissions/frais/nets, retraits/réconciliation, annulation/remboursement/contestation.
- **4.10 Admin SOS Juriste** : utilisateurs, KYC + journal décisions, modération profils/avis/signalements, litiges (décision humaine motivée), config commissions/crédits/abonnements/textes légaux/langues, rapports, audit exportable.
- **4.11 Notifications et automatisations** : push, e-mail, SMS ; sans données sensibles sur écran verrouillé ; relance litige 48h et rapport humain à 72h (pas de décision auto).
- **4.12 Futures** : forum, multi-pro, RDV physiques/carte, hors ligne demande, générateur docs simples, fidélité, tickets, réseau social/formation.

## 5. CabinetPro — spécifications fonctionnelles communes

- **5.1 Création cabinet** : identité, profession(s), adresse, ID pro/fiscal, titulaire, pack commercial + pack métier, invitations/rôles, import Excel/CSV avec aperçu et doublons, lien SOS volontaire.
- **5.2 Tableau de bord** : indicateurs selon rôle, échéances en retard/à venir/traitées, finances réservées aux habilités, demandes SOS acceptées en attente de conversion, charge équipe.
- **5.3 Clients et tiers** : personne physique/morale, coordonnées, langue, source, consentements, multi-dossiers/multi-parties, détection doublons, import/export selon droits, tiers (partie adverse, administration, confrère, mandant, témoin…).
- **5.4 Dossiers** : assistant guidé, référence unique configurable, statut, priorité, confidentialité, responsable, membres autorisés, onglets (résumé, chronologie, parties, tâches, documents, agenda, facturation, messages, notes internes), recherche multi-critères.
- **5.5 Agenda, tâches et échéances** : vues jour/semaine/mois, filtres, tâches assignées/priorité/récurrence/sous-tâches, échéances avec date départ/règle/date butoir/source/valideur, rappels (J-15, J-7, J-2…), escalades, conflits d'horaires, export PDF/ICS, jamais présenté comme avis juridique auto.
- **5.6 Documents et GED** : import PDF/Word/images + photo mobile, classement, versions + auteur + historique, liens de partage temporaires/révocables/journalisés, modèles validés, WhatsApp vers CabinetPro si possible.
- **5.7 Communication** : fil interne, canal client explicite uniquement, archivage, e-mail contextuel optionnel, jamais d'exposition auto des notes internes.
- **5.8 Facturation, honoraires, provisions (Lot 2)** : devis, conventions, factures, avoirs, forfait/temps passé/étape, provisions/dépenses/débours/encaissements/impayés, espèces/virement/MoMo, relances, exports.
- **5.9 Fonds clients / comptes de tiers (Lot 3 — sécurité financière critique)** : séparés des fonds propres, écritures immuables (correction par contrepassation), pas de décaissement > solde disponible, rapprochement, alertes fonds non reversés.
- **5.10 Rapports et paramètres** : drill-down vers listes détaillées, paramétrage membres/rôles/packs/numérotation/modèles/notifications/visibilité client, admin VELLORA sans accès courant aux contenus dossiers.

## 6. CabinetPro — packs métier par profession

Socle commun + packs configurables et versionnés (source, date de vérification, valideur, entrée en vigueur) :

- **6.1 Avocats** (Lot 1 prioritaire) : fiche contentieuse (juridiction, chambre, RG, juge, parties, conseils, objet, montant, date intro), audiences/renvois/délibérés/décisions, registre actes & significations, échéances recours validées, contrôle conflits d'intérêts, conventions/provisions/temps, modèles validés.
- **6.2 Huissiers** (Lot 2/3) : missions, tournées par zone, mode terrain mobile/photos/tentatives, sync hors ligne + conflits, remise/échéances, provisions/recouvrement.
- **6.3 Notaires** (Lot 2) : dossiers d'actes (titre foncier, superficie, valeur), checklists pièces, formalités post-signature, versions projet/verrouillage, comptes de tiers, signature/procurations.
- **6.4 Experts-comptables** (Lot 2) : fiche entreprise (NIU, RCCM, régime fiscal, exercice), missions récurrentes, calendrier obligations validé, collecte pièces/périodes, tableau portefeuille, temps vs honoraires, livrables (balance, états financiers, DSF).
- **6.5 Fiscalistes** (Lot 2) : missions fiscales, chronologie administration, échéances courtes/escalades, notes d'analyse versionnées sourcées, attestations/expirations.
- **6.6 Référentiels** : paramétrables, versionnés, datés, sourcés, validés par des praticiens.

## 7. Abonnements, crédits, visibilité et modèle économique

- **7.1 Formules CabinetPro (indicatives)** : Solo 15 000 FCFA/mois, Business 30 000 FCFA/mois, Premium 60 000 FCFA/mois. Essai 30 j vs gratuit limité à arbitrer.
- **7.2 Limites packs** : utilisateurs inclus (titulaire inclus ou non à préciser), sites, stockage, quotas, comportement dépassement, pack métier distinct du pack commercial.
- **7.3 Crédits SOS Juriste (deux portefeuilles distincts)** :
  - **Portefeuille justiciable** : achat crédits, coût affiché avant confirmation, débit à l'envoi, restitution automatique si refus ou absence de réponse après délai.
  - **Portefeuille professionnel** : débit uniquement après acceptation (mise en relation qualifiée), indépendant des crédits client.
  - Découverte/recherche/consultation de profils publics = **gratuite**.
  - Journalisation séparée, opérations atomiques, idempotence, aucune double facturation, distinction mise en relation vs prise en charge effective du dossier.
- **7.4 Visibilité et matching** : classement organique séparé des placements sponsorisés signalés, exposition équitable des nouveaux profils.
- **7.5 Certification vs Premium** : badge « Vérifié » uniquement après validation KYC, jamais déclenché par un abonnement payant.
- **7.6 / 7.7 Autres revenus et précaution déontologique** : avis juridique indispensable avant toute commission sur honoraires ou apport d'affaires.

## 8. Interconnexion et circulation des données

- **8.1 Parcours nominal** : demande SOS → acceptation → « Créer dans CabinetPro » → recherche client existant (anti-doublon) → création dossier prérempli (données autorisées uniquement) → travail interne → publication sélective statut/messages/documents → clôture + invitation avis.
- **8.2 Règles de circulation** : coordonnées seulement après acceptation + consentement ; notes internes et documents internes **jamais** exposés automatiquement.
- **8.3 Règles techniques** : identifiant externe stable + corrélation, échanges authentifiés/chiffrés/journalisés, webhooks/reprises idempotents, statuts de sync (`en attente`, `livré`, `échoué`, `à réessayer`, `annulé`, `conflit`), file de reprise, révocation de consentement.
- **8.4 Source de vérité** : profil/KYC/crédits/demande → SOS Juriste ; dossier/notes internes/agenda interne/factures cabinet → CabinetPro ; RDV SOS → SOS puis sync CabinetPro ; transactions SOS → SOS/PSP puis rapprochement CabinetPro.

## 9. Sécurité, confidentialité et conformité

- **9.1 Sécurité** : HTTPS obligatoire, chiffrement au repos/transit, 2FA rôles sensibles/pros/admins, isolation multi-tenant vérifiée par tests auto, RBAC serveur, journal d'audit non modifiable, sauvegardes + restauration testée, gestion secrets, antivirus et validation fichiers.
- **9.2 Confidentialité** : notes internes jamais auto-partagées, liens partage temporaires/révocables/journalisés, notifications écran verrouillé neutres, exports restreints, accès support exceptionnels audités.
- **9.3 Données personnelles** : revue juridique au regard de la **loi camerounaise n° 2024/017 du 23 décembre 2024**, textes d'application, règles professionnelles, cadre OHADA/CEMAC et RGPD si pertinent (rôles responsables/sous-traitants, finalités/bases/durées, transferts internationaux, contrats sous-traitants). Ne pas revendiquer une conformité totale avant audit validé.
- **9.4 Responsabilité échéances** : outil d'organisation et de rappel, jamais conseil juridique ou fiscal.
- **9.5 Continuité et réseau faible** : PWA, cache limité au non sensible, sync différée avec gestion explicite des conflits, tests Android courants/réseau dégradé.

## 10. Architecture fonctionnelle et données principales

- **10.1 Domaines logiques** : identité/auth, SOS Juriste, CabinetPro, abonnements/crédits, paiements, notifications, documents, audit, interconnexion.
- **10.2 Entités** : Utilisateur/profil/rôle/session/justificatif/KYC/consentement ; Cabinet/site/membre/pack métier/abonnement/siège/permission ; Client/tiers/dossier/partie/événement/tâche/échéance/chronologie ; Document/version/catégorie/lien partage/accès ; Devis/convention/facture/ligne/paiement/provision/dépense/compte tiers/écriture/rapprochement ; Demande/réponse/RDV/conversation/avis/signalement ; Pack commercial/abonnement/crédit/opération/mise en avant/commission ; ID externe/webhook/livraison/corrélation ; Audit/accès exceptionnel/incident/règle conservation.
- **10.3 Qualité** : UUID stables, horodatage UTC (affichage `Africa/Douala`), traçabilité auteur/modifications, versionning règles et docs sensibles, suppression logique/archivage (jamais supprimer écriture financière auditée), dédoublonnage.

## 11. UX, langues et accessibilité

- FR au lancement, architecture prête pour EN (i18n).
- FCFA/XAF sans décimales, dates `JJ/MM/AAAA`, fuseau `Africa/Douala`.
- Charte commune marine/or/bleu/surfaces claires (voir `docs/DESIGN.md`).
- Une action principale par écran, formulaires courts et progressifs, lisibilité smartphone Android/réseau moyen, messages compréhensibles, accessibilité (contrastes, tailles, clavier, libellés).

## 12. Priorisation, MVP et feuille de route

- Phase 0 (cadrage/terrain), MVP SOS Juriste, MVP CabinetPro, Bêta 5-10 cabinets pilotes, Lancement commercial, V2, V3. (Détaillé dans `docs/PROMPT_AGENTS.md` §4.)

## 13. Tests, recette et critères d'acceptation

- Tests unitaires, intégration, API, parcours, non-régression, autorisation/inter-cabinets/dossier confidentiel, charge, paiements/idempotence, sync/reprise/conflits, sauvegarde/restauration, sécurité, terrain Android/réseau faible.
- Critères : **REC-01** (droits par rôle/périmètre), **REC-02** (isolation inter-cabinets), **REC-03** (SOS accepté → client/dossier sans doublon), **REC-04** (notes/docs internes jamais exposés), **REC-05** (webhook paiement idempotent), **REC-06** (crédits historisés et solde vérifiable), **REC-07** (badge vérifié = KYC seul), **REC-08** (fonds de tiers immuables + blocage découvert), **REC-09** (échéance = source + validation pro), **REC-10** (échecs sync visibles et rejouables sans doublon).

## 14. Décisions en attente (D-01 à D-20)

- **D-01** : Gratuit permanent limité vs essai 30 j CabinetPro.
- **D-02** : Prix finaux Solo 15k / Business 30k / Premium 60k FCFA.
- **D-03** : Utilisateurs inclus par formule (titulaire inclus ou non).
- **D-04** : Sites, stockage, quotas, limites techniques par formule.
- **D-05** : Volume/fréquence crédits gratuits par cabinet.
- **D-06** : Crédits Business/Premium et expiration.
- **D-07** : Usage exact des crédits.
- **D-08** : Règles visibilité sponsorisée vs pertinence.
- **D-09** : Certification pro (pièces, contrôles, durée validité, renouvellement).
- **D-10** : Commissions SOS Juriste (avis juridique requis).
- **D-11** : Prestataires (paiement, visio, stockage, SMS, agenda).
- **D-12** : App native SOS vs web/PWA en V1.
- **D-13** : Priorité de lancement par profession.
- **D-14** : Durées conservation, hébergement, transferts données, effacement (avis juridique requis).
- **D-15** : Remboursements, litiges paiement, fonds tiers.
- **D-16** : Prix crédits client, lots, coût par demande.
- **D-17** : Crédits pro débités après acceptation et règle solde insuffisant.
- **D-18** : Délai max réponse pro, relances, remboursement auto client.
- **D-19** : Annulation, remboursement, doublons/fraude/incident technique.
- **D-20** : Consentement précis client et moment d'échange des coordonnées après acceptation.

## 15. Scénarios de référence

1. Demande SOS Juriste → acceptation → création/liaison dossier CabinetPro sans doublon → publication sélective → clôture + avis.
2. CabinetPro autonome sans SOS Juriste.
3. CabinetPro Premium avec avantages SOS mais sans badge « Vérifié » tant que KYC non validé.
4. Échéance métier saisie/validée avec historique des changements.
5. Fonds de tiers : entrée, sortie avec preuve, recalcul solde, écriture immuable.
