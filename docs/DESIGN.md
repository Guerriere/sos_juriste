# Charte de design : SOS Juriste + CabinetPro

Ce fichier fait autorité pour tout ce qui s'affiche. Tout agent le lit avant de créer ou de modifier un écran.

**Règle de cohérence :** réutilise d'abord, étends ensuite, crée en dernier. Si un cas n'est pas prévu, l'agent design l'ajoute ici avant qu'il soit codé. Deux écrans qui font la même chose se présentent de la même façon.

## 1. Caractère

**Un cabinet sérieux qui parle simplement.** Calme, net, digne de confiance.

| | SOS Juriste | CabinetPro |
| --- | --- | --- |
| Personne | Justiciable stressé, sur téléphone | Professionnel pressé, sur ordinateur et téléphone |
| Sensation | Je suis guidé | Je maîtrise ma journée |
| Densité | Aérée, une question à la fois | Compacte, listes et tableaux |
| Largeur du contenu | 720 px (formulaires), 1360 px (accueil, annuaire et vues larges avec marges fluides) | 1360 px |

Les couleurs, polices, composants et mots sont identiques dans les deux espaces. Seules la densité et la navigation changent.

À bannir : dégradés, effets de verre, ombres épaisses, balances et marteaux en décoration, illustrations génériques, émojis dans l'interface, animations décoratives, cartes imbriquées dans des cartes.

## 2. Couleurs

Toujours par variable CSS de `globals.css`, jamais un code couleur dans un composant.

| Variable | Valeur | Usage |
| --- | --- | --- |
| `--navy` | `#0b1f3a` | Couleur principale : barre latérale, en-têtes, bannières, titres |
| `--gold` / `--accent` | `#f29100` | Orange : boutons d'action principale, accents importants (texte marine dessus) |
| `--blue` | `#1d5fd1` | Bleu royal : interactions, navigation active, liens, focus |
| `--surface` | `#f3f6fb` | Gris clair : fond de page |
| `--card` | `#ffffff` | Blanc : cartes, champs, tableaux |
| `--text` | `#1b2433` | Texte |
| `--muted` | `#5b6677` | Texte secondaire |
| `--border` | `#dde2ea` | Séparateurs seulement |
| `--border-input` | `#7c8798` | Contour des champs |
| `--ok` / `--ok-bg` | `#157f3b` / `#e7f5ec` | Réussi, validé |
| `--warn` / `--warn-bg` | `#6b4e00` / `#fff4d6` | À surveiller, note interne |
| `--danger` / `--danger-bg` | `#b42318` / `#fdecea` | Erreur, retard, suppression |
| `--info-bg` | `#e8f0fb` | Fond d'information, texte bleu |
| `--neutral-bg` | `#eef1f5` | Fond neutre, texte `--muted` |

- L'or ne sert jamais de texte ni d'icône sur fond clair : son contraste n'est que de 2,4 pour 1.
- Un seul bouton or par écran.
- Le focus est un contour bleu de 3 px sur fond clair, or sur fond marine.
- Une couleur est toujours accompagnée d'un texte.
- Pas de mode sombre dans la première version.

## 3. Texte, espaces et formes

Police système, sans téléchargement, pour les connexions lentes. Une police serif système (`Georgia, "Times New Roman", serif`) peut être utilisée uniquement pour l'accent éditorial du titre d'accueil et le mot « Juriste » de la marque.

| Style | Taille / interligne | Graisse |
| --- | --- | --- |
| Titre de page (un seul par écran) | 24 / 32 px, 28 / 36 sur ordinateur | 700 |
| Titre de section | 20 / 28 px | 700 |
| Titre de carte | 16 / 24 px | 600 |
| Texte et champs | 16 / 24 px | 400 |
| Tableaux CabinetPro, texte secondaire | 14 / 20 px | 400 |

Rien sous 14 px. Tailles en `rem`. Les nombres en colonne sont alignés à droite, en chiffres de même largeur.

- Espaces autorisés : 4, 8, 12, 16, 24, 32, 48 px.
- Rayons : 8 px pour boutons et champs, 12 px pour cartes et fenêtres, arrondi complet pour les statuts.
- Ombre uniquement pour ce qui flotte (menu, fenêtre). Les cartes ont une bordure.
- Icônes : une seule bibliothèque, au trait, 20 px, toujours avec un libellé sauf fermer, rechercher et menu, qui ont un nom accessible.
- Animations : 150 ms, utiles seulement, coupées si l'appareil demande moins de mouvement.
- Points de rupture : 640 px et 1024 px. On conçoit d'abord à 360 px.

## 4. Navigation

- **Public** : en-tête marine avec logo, recherche, connexion.
- **Justiciable, téléphone** : barre du bas à 4 entrées : Accueil, Mes demandes, Messages, Compte.
- **Cabinet, téléphone** : barre du bas à 5 entrées : Aujourd'hui, Dossiers, Agenda, Demandes, Plus.
- **Cabinet, ordinateur** : menu latéral marine de 240 px : Aujourd'hui, Demandes, Dossiers, Clients, Agenda, Tâches, Documents, puis Équipe et Paramètres.
- La recherche globale du cabinet est toujours en haut, au même endroit.
- L'espace actif (« Mon espace » ou nom du cabinet) est toujours visible, avec un sélecteur si la personne en a plusieurs.

## 5. Quatre modèles d'écran

Tout écran suit un de ces modèles.

1. **Liste** : titre et action principale, recherche et filtres, résultats, pagination. Tableau sur ordinateur, lignes empilées sur téléphone. Les filtres restent dans l'URL.
2. **Fiche** : retour, titre, statut, action principale, puis onglets. Ordre des onglets d'un dossier : Résumé, Chronologie, Parties, Tâches, Documents, Agenda, Messages, Notes internes.
3. **Formulaire** : une colonne. Au-delà de 6 champs, découpage en étapes avec « Étape 2 sur 4 ». Boutons en bas, collés à l'écran sur téléphone.
4. **Tableau de bord** : ce qui demande une action d'abord, les chiffres ensuite. Chaque chiffre ouvre sa liste.

## 6. Composants

Dans `apps/web/components/ui` (actuellement `components/ui` tant que le monorepo n'est pas créé), un fichier chacun. Aucun écran ne recrée le sien.

| Composant | Règles |
| --- | --- |
| `Button` | `primary` (or), `secondary` (contour), `danger` (contour rouge), `ghost`. Hauteur minimale 44 px. En attente, il garde sa largeur et bloque le double clic. |
| `Field` | Libellé au-dessus, aide dessous, erreur sous le champ avec icône. Le texte indicatif ne remplace jamais le libellé. Les champs facultatifs sont marqués « facultatif ». |
| `Card` | Bordure, 16 px d'espace intérieur. Entièrement cliquable ou pas du tout. |
| `StatusBadge` | Prend un statut, jamais une couleur. Table du §7. |
| `VerifiedBadge` | Icône et mot « Vérifié », avec l'explication de ce qui a été contrôlé. Jamais or, jamais semblable à une offre payante. |
| `DataList` | Tableau sur ordinateur, lignes sur téléphone. |
| `Tabs` | Défilement horizontal sur téléphone, onglet actif dans l'URL. |
| `Dialog` | Confirmation ou tâche courte. Plein écran sur téléphone. Échap et retour ferment. |
| `Toast` | Succès seulement, avec « Annuler » quand c'est possible. Une erreur reste dans la page. |
| `Alert` | Information, attention ou erreur, dans la page. |
| `EmptyState` | Une phrase et une action. |
| `Skeleton` | Reprend la forme du contenu, après 300 ms. |
| `FileUpload` | Formats et taille affichés avant, progression, reprise, photo sur téléphone. |
| `VisibilityTag` | « Note interne » (cadenas, fond `--warn-bg`) ou « Visible par le client » (œil, fond `--info-bg`). Obligatoire sur chaque note, document et message d'un dossier. |

## 7. Statuts

Mêmes mots et mêmes couleurs partout.

| Ton | Demande | Vérification | Tâche ou échéance |
| --- | --- | --- | --- |
| Neutre | Brouillon, Expirée, Clôturée | Incomplet | À faire |
| Bleu | Envoyée | Soumis, En vérification | En cours |
| Attention | Complément demandé | Complément demandé, Expiré | Bientôt due |
| Vert | Acceptée | Validé | Terminée |
| Rouge | Refusée | Rejeté, Suspendu | En retard |

Neutre : texte `--muted` sur `#eef1f5`, déclaré comme `--neutral-bg`.

## 8. Mots

- Vouvoiement, phrases courtes, aucun jargon technique.
- Un bouton dit ce qu'il fait : « Envoyer la demande », jamais « OK » ni « Valider ».
- Une erreur dit quoi faire : « Le fichier dépasse 10 Mo. Choisissez un fichier plus léger. »
- Un terme juridique est expliqué au justiciable dès sa première apparition.
- Une notification ne révèle rien : « Vous avez un nouveau message », sans nom ni sujet.

| On écrit | On n'écrit pas |
| --- | --- |
| Demande (côté SOS Juriste) | Ticket, requête, lead |
| Dossier (côté CabinetPro) | Affaire, projet, matter |
| Professionnel, ou sa profession exacte | Prestataire, expert |
| Client (dans CabinetPro) | Usager, contact |
| Échéance | Deadline |
| Vérifié | Certifié, premium |

## 9. Contrôle avant chaque PR

- [ ] L'écran suit un des quatre modèles et n'utilise que les composants communs.
- [ ] Aucune couleur, taille ou espace écrit en dur, aucun `style={{…}}` de mise en forme.
- [ ] Un seul bouton or, un seul titre de page.
- [ ] États vide, chargement, erreur, hors ligne et accès refusé présents.
- [ ] Vérifié à 360 px et 1280 px, au clavier, et avec le texte à 200 %.
- [ ] Contraste d'au moins 4,5 pour 1 pour le texte, 3 pour 1 pour les contours utiles.
- [ ] Mots du §8, statuts du §7, visibilité indiquée dans les dossiers.
- [ ] Captures mobile et ordinateur jointes, comparées à un écran déjà validé du même modèle.

## 10. Journal

| Date | Changement | Raison |
| --- | --- | --- |
| 2026-12-28 | Initialisation de la charte v1.0 et ajout des variables `--border-input`, `--ok-bg`, `--warn-bg`, `--danger-bg`, `--info-bg`, `--neutral-bg`. Remplacement de la référence « agent 7 » par « agent `design` ». | Alignement avec la nouvelle équipe spécialisée de 7 agents et mise en place des bases CSS. |
| 2026-12-29 | Ajout de la police serif éditoriale système (`Georgia, serif`) pour l'accent de titre et la marque, et structuration visuelle de l'accueil (pilule de confiance, carte de recherche unifiée, cartes contrastées, grille des professions, étapes 1-2-3, pied de page). | Améliorer la hiérarchie visuelle et l'attractivité de l'accueil sans téléchargement de police ni changement de palette. |
| 2026-12-29 | Passage des conteneurs larges à `1360 px` fluides (`px-4 sm:px-6 lg:px-10`), ajout de `.type-hero-title` (`32 px` à `50 px`), héro 2 colonnes sur grand écran et barre latérale de filtres dans l'annuaire sur ordinateur. | Éviter l'effet « colonne étroite centrée » sur grands écrans tout en gardant le mobile-first à 360 px. |
| 2026-12-29 | Refonte direction artistique SaaS unifiée validée par Miss IA : bleu marine (`#0b1f3a`), bleu royal (`#1d5fd1`), orange (`#f29100`), fond `#f3f6fb`, barre latérale fixe sur ordinateur + barre supérieure de recherche globale, ombres maîtrisées sur les cartes. | Cohérence visuelle complète sur toutes les pages selon la maquette de référence. |
