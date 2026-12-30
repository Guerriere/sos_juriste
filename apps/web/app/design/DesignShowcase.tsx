"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Lock,
  Plus,
  Search,
  Send,
  Trash2,
  WifiOff,
} from "lucide-react";
import {
  Alert,
  Button,
  Card,
  DataList,
  Dialog,
  EmptyState,
  FileUpload,
  SelectField,
  Skeleton,
  StatusBadge,
  Tabs,
  TextAreaField,
  TextField,
  Toast,
  VerifiedBadge,
  VisibilityTag,
  type DataListColumn,
  type DemandeStatus,
  type FileUploadStatus,
  type TabItem,
  type TacheStatus,
  type VerificationStatus,
} from "@/components/ui";

interface ColorSwatch {
  token: string;
  label: string;
  usage: string;
  bgClass: string;
  borderClass?: string;
}

const COLOR_SWATCHES: ColorSwatch[] = [
  {
    token: "--navy",
    label: "Marine",
    usage: "En-tête, navigation, titres",
    bgClass: "bg-navy",
  },
  {
    token: "--gold",
    label: "Or",
    usage: "Fond du bouton principal uniquement (texte marine)",
    bgClass: "bg-gold",
  },
  {
    token: "--blue",
    label: "Bleu",
    usage: "Liens, onglet actif, focus sur fond clair",
    bgClass: "bg-blue",
  },
  {
    token: "--surface",
    label: "Surface",
    usage: "Fond de page",
    bgClass: "bg-surface",
    borderClass: "border border-border",
  },
  {
    token: "--card",
    label: "Carte",
    usage: "Cartes, champs, tableaux",
    bgClass: "bg-card",
    borderClass: "border border-border",
  },
  {
    token: "--text",
    label: "Texte",
    usage: "Texte principal",
    bgClass: "bg-text",
  },
  {
    token: "--muted",
    label: "Secondaire",
    usage: "Texte secondaire et statut neutre",
    bgClass: "bg-muted",
  },
  {
    token: "--border",
    label: "Bordure",
    usage: "Séparateurs uniquement",
    bgClass: "bg-border",
  },
  {
    token: "--border-input",
    label: "Bordure champ",
    usage: "Contour des champs et boutons secondaires",
    bgClass: "bg-border-input",
  },
  {
    token: "--ok",
    label: "Réussi",
    usage: "Validé, accepté, badge Vérifié",
    bgClass: "bg-ok",
  },
  {
    token: "--ok-bg",
    label: "Fond réussi",
    usage: "Pastille verte, alerte de succès",
    bgClass: "bg-ok-bg",
    borderClass: "border border-border",
  },
  {
    token: "--warn",
    label: "Attention",
    usage: "À surveiller, note interne",
    bgClass: "bg-warn",
  },
  {
    token: "--warn-bg",
    label: "Fond attention",
    usage: "Pastille attention, note interne",
    bgClass: "bg-warn-bg",
    borderClass: "border border-border",
  },
  {
    token: "--danger",
    label: "Erreur",
    usage: "Erreur, retard, suppression",
    bgClass: "bg-danger",
  },
  {
    token: "--danger-bg",
    label: "Fond erreur",
    usage: "Pastille rouge, alerte d’erreur",
    bgClass: "bg-danger-bg",
    borderClass: "border border-border",
  },
  {
    token: "--info-bg",
    label: "Fond info",
    usage: "Information, visible par le client",
    bgClass: "bg-info-bg",
    borderClass: "border border-border",
  },
  {
    token: "--neutral-bg",
    label: "Fond neutre",
    usage: "Statut neutre avec texte secondaire",
    bgClass: "bg-neutral-bg",
    borderClass: "border border-border",
  },
];

const DEMANDE_STATUSES: DemandeStatus[] = [
  "Brouillon",
  "Envoyée",
  "Complément demandé",
  "Acceptée",
  "Refusée",
  "Expirée",
  "Clôturée",
];

const VERIFICATION_STATUSES: VerificationStatus[] = [
  "Incomplet",
  "Soumis",
  "En vérification",
  "Complément demandé",
  "Validé",
  "Rejeté",
  "Expiré",
  "Suspendu",
];

const TACHE_STATUSES: TacheStatus[] = [
  "À faire",
  "En cours",
  "Bientôt due",
  "Terminée",
  "En retard",
];

interface DossierRow {
  reference: string;
  objet: string;
  client: string;
  echeance: string;
  montant: string;
  statut: TacheStatus;
}

const SAMPLE_DOSSIERS: DossierRow[] = [
  {
    reference: "DOS-2026-041",
    objet: "Litige locatif Akwa",
    client: "Mme Kamga",
    echeance: "08 janv. 2027",
    montant: "150 000 FCFA",
    statut: "Bientôt due",
  },
  {
    reference: "DOS-2026-038",
    objet: "Succession famille Atangana",
    client: "M. Atangana",
    echeance: "22 déc. 2026",
    montant: "320 000 FCFA",
    statut: "En retard",
  },
  {
    reference: "DOS-2026-034",
    objet: "Constitution SARL Horizon",
    client: "Société Horizon",
    echeance: "19 janv. 2027",
    montant: "450 000 FCFA",
    statut: "En cours",
  },
  {
    reference: "DOS-2026-029",
    objet: "Relecture bail commercial",
    client: "Librairie Bonanjo",
    echeance: "15 déc. 2026",
    montant: "95 000 FCFA",
    statut: "Terminée",
  },
];

interface VocabularyRow {
  good: string;
  avoid: string;
}

const VOCABULARY_ROWS: VocabularyRow[] = [
  { good: "Demande (côté SOS Juriste)", avoid: "Ticket, requête, lead" },
  { good: "Dossier (côté CabinetPro)", avoid: "Affaire, projet, matter" },
  { good: "Professionnel, ou sa profession exacte", avoid: "Prestataire, expert" },
  { good: "Client (dans CabinetPro)", avoid: "Usager, contact" },
  { good: "Échéance", avoid: "Deadline" },
  { good: "Vérifié", avoid: "Certifié, premium" },
];

export function DesignShowcase() {
  const [primaryLoading, setPrimaryLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [destructiveOpen, setDestructiveOpen] = useState(false);
  const [toastOpen, setToastOpen] = useState(false);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [skeletonKey, setSkeletonKey] = useState(0);

  const [uploadStatus, setUploadStatus] = useState<FileUploadStatus>("idle");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadName, setUploadName] = useState<string | undefined>(undefined);
  const [uploadError, setUploadError] = useState<string | undefined>(undefined);

  const [subjectValue, setSubjectValue] = useState("");
  const [lastAction, setLastAction] = useState("Aucune action récente.");

  const simulatePrimarySend = () => {
    setPrimaryLoading(true);
    setLastAction("Envoi simulé en cours…");
    window.setTimeout(() => {
      setPrimaryLoading(false);
      setToastOpen(true);
      setLastAction("Demande enregistrée (simulation locale).");
    }, 1000);
  };

  const handleSimulatedFileSelect = (file: File) => {
    setUploadName(file.name);
    setUploadError(undefined);
    setUploadStatus("uploading");
    setUploadProgress(45);
    window.setTimeout(() => {
      setUploadProgress(100);
      setUploadStatus("success");
    }, 700);
  };

  const dossierColumns: DataListColumn<DossierRow>[] = [
    {
      key: "reference",
      label: "Référence",
      isRowHeader: true,
      render: (row) => <span className="tabular-nums">{row.reference}</span>,
    },
    {
      key: "objet",
      label: "Objet",
      render: (row) => row.objet,
    },
    {
      key: "client",
      label: "Client",
      render: (row) => row.client,
    },
    {
      key: "echeance",
      label: "Échéance",
      align: "right",
      render: (row) => row.echeance,
    },
    {
      key: "montant",
      label: "Provision",
      align: "right",
      render: (row) => row.montant,
    },
    {
      key: "statut",
      label: "Statut",
      render: (row) => <StatusBadge domain="tache" status={row.statut} />,
    },
  ];

  const vocabularyColumns: DataListColumn<VocabularyRow>[] = [
    {
      key: "good",
      label: "On écrit",
      isRowHeader: true,
      render: (row) => row.good,
    },
    {
      key: "avoid",
      label: "On n’écrit pas",
      render: (row) => <span className="text-muted">{row.avoid}</span>,
    },
  ];

  const dossierTabs: TabItem[] = [
    {
      id: "resume",
      label: "Résumé",
      content: (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge domain="tache" status="En cours" />
            <VisibilityTag visibility="client" label="Visible par le client" />
          </div>
          <p className="m-0 max-w-prose text-base leading-6 text-text">
            Synthèse factuelle du dossier et prochaines étapes convenues avec le client.
          </p>
        </div>
      ),
    },
    {
      id: "chronologie",
      label: "Chronologie",
      count: 3,
      content: (
        <p className="m-0 text-base leading-6 text-text">
          Historique daté des échanges, audiences et décisions validées par le cabinet.
        </p>
      ),
    },
    {
      id: "parties",
      label: "Parties",
      count: 2,
      content: (
        <p className="m-0 text-base leading-6 text-text">
          Liste des parties représentées, des parties adverses et de leurs conseils.
        </p>
      ),
    },
    {
      id: "taches",
      label: "Tâches",
      count: 4,
      content: (
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge domain="tache" status="À faire" />
          <StatusBadge domain="tache" status="Bientôt due" />
          <StatusBadge domain="tache" status="En retard" />
        </div>
      ),
    },
    {
      id: "documents",
      label: "Documents",
      count: 5,
      content: (
        <div className="flex flex-wrap items-center gap-2">
          <VisibilityTag visibility="internal" label="Document interne" />
          <VisibilityTag visibility="client" label="Visible par le client" />
        </div>
      ),
    },
    {
      id: "agenda",
      label: "Agenda",
      content: (
        <p className="m-0 text-base leading-6 text-text">
          Prochaine audience et rendez-vous confirmés dans le fil du dossier.
        </p>
      ),
    },
    {
      id: "messages",
      label: "Messages",
      count: 2,
      content: (
        <div className="flex flex-wrap items-center gap-2">
          <VisibilityTag visibility="client" label="Visible par le client" />
          <span className="type-secondary">
            Les notifications externes ne révèlent ni nom ni sujet.
          </span>
        </div>
      ),
    },
    {
      id: "notes-internes",
      label: "Notes internes",
      content: (
        <div className="space-y-2">
          <VisibilityTag visibility="internal" />
          <p className="m-0 max-w-prose text-base leading-6 text-text">
            Ces notes restent strictement réservées aux membres autorisés du cabinet.
          </p>
        </div>
      ),
    },
  ];

  return (
    <div className="min-h-full bg-surface text-text">
      <header
        data-surface="navy"
        className="on-navy border-b border-border bg-navy text-card"
      >
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="min-w-0 space-y-1">
            <p className="m-0 text-sm leading-5 font-semibold text-card">
              SOS Juriste &amp; CabinetPro — Espace interne
            </p>
            <p className="m-0 text-sm leading-5 text-neutral-bg">
              Page de démonstration absente en production
            </p>
          </div>

          <nav aria-label="Navigation de la charte" className="flex flex-wrap gap-2">
            <a
              href="#couleurs"
              className="inline-flex min-h-11 items-center rounded-[var(--radius-control)] px-3 text-sm leading-5 font-semibold text-card no-underline hover:underline"
            >
              Couleurs
            </a>
            <a
              href="#composants"
              className="inline-flex min-h-11 items-center rounded-[var(--radius-control)] px-3 text-sm leading-5 font-semibold text-card no-underline hover:underline"
            >
              Composants
            </a>
            <a
              href="#statuts"
              className="inline-flex min-h-11 items-center rounded-[var(--radius-control)] px-3 text-sm leading-5 font-semibold text-card no-underline hover:underline"
            >
              Statuts
            </a>
            <a
              href="#vocabulaire"
              className="inline-flex min-h-11 items-center rounded-[var(--radius-control)] px-3 text-sm leading-5 font-semibold text-card no-underline hover:underline"
            >
              Mots
            </a>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] space-y-12 px-4 py-8 sm:px-6">
        {/* En-tête de page — un seul h1 */}
        <section className="space-y-4">
          <h1 className="type-page-title">Charte et composants</h1>
          <p className="m-0 max-w-prose text-base leading-6 text-muted">
            Un cabinet sérieux qui parle simplement. Tous les composants utilisent
            exclusivement les variables CSS de la charte, sans couleur en dur ni
            police téléchargée.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              icon={Send}
              loading={primaryLoading}
              onClick={simulatePrimarySend}
            >
              Envoyer la demande
            </Button>
            <Button
              variant="secondary"
              onClick={() => setPrimaryLoading((value) => !value)}
            >
              {primaryLoading ? "Arrêter l’attente" : "Tester l’état d’attente"}
            </Button>
            <span className="type-secondary">{lastAction}</span>
          </div>
          <p className="m-0 type-secondary">
            Règle appliquée : cette page affiche un seul bouton or. Utilisez la
            touche Tab pour vérifier le contour bleu de 3 px sur fond clair et or
            de 3 px dans l’en-tête marine.
          </p>
        </section>

        {/* Couleurs */}
        <section id="couleurs" className="space-y-4">
          <h2 className="type-section-title">Palette de couleurs</h2>
          <p className="m-0 max-w-prose type-secondary">
            L’or ne sert jamais de texte ni d’icône sur fond clair. Chaque couleur
            est toujours accompagnée d’un libellé texte.
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {COLOR_SWATCHES.map((swatch) => (
              <Card key={swatch.token} as="article" className="flex items-start gap-3">
                <div
                  className={[
                    "h-12 w-12 shrink-0 rounded-[var(--radius-control)]",
                    swatch.bgClass,
                    swatch.borderClass ?? "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  aria-hidden="true"
                />
                <div className="min-w-0 space-y-1">
                  <p className="m-0 text-base leading-6 font-semibold text-navy">
                    {swatch.label}
                  </p>
                  <p className="m-0 font-mono text-sm leading-5 text-muted">
                    {swatch.token}
                  </p>
                  <p className="m-0 type-secondary">{swatch.usage}</p>
                </div>
              </Card>
            ))}
          </div>
        </section>

        {/* Typographie, espaces et rayons */}
        <section className="space-y-4">
          <h2 className="type-section-title">Typographie, espaces et formes</h2>
          <Card className="space-y-4">
            <div className="space-y-1 border-b border-border pb-3">
              <p className="m-0 text-2xl leading-8 font-bold text-navy sm:text-[1.75rem] sm:leading-9">
                Titre de page — 24/32 px mobile, 28/36 px ordinateur
              </p>
              <p className="m-0 type-secondary">Un seul titre de page par écran, graisse 700.</p>
            </div>
            <div className="space-y-1 border-b border-border pb-3">
              <p className="m-0 type-section-title">Titre de section — 20/28 px</p>
              <p className="m-0 type-secondary">Graisse 700.</p>
            </div>
            <div className="space-y-1 border-b border-border pb-3">
              <p className="m-0 type-card-title">Titre de carte — 16/24 px</p>
              <p className="m-0 type-secondary">Graisse 600.</p>
            </div>
            <div className="space-y-1 border-b border-border pb-3">
              <p className="m-0 text-base leading-6 text-text">
                Texte courant et champs — 16/24 px, graisse 400.
              </p>
              <p className="m-0 type-secondary">
                Tableaux CabinetPro et texte secondaire — 14/20 px (taille minimale absolue).
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <p className="m-0 type-secondary">
                Espaces autorisés : 4, 8, 12, 16, 24, 32, 48 px.
              </p>
              <p className="m-0 type-secondary">
                Rayons : 8 px (boutons, champs), 12 px (cartes, fenêtres), pilule (statuts).
              </p>
            </div>
          </Card>
        </section>

        {/* Boutons */}
        <section id="composants" className="space-y-4">
          <h2 className="type-section-title">Boutons</h2>
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="secondary" icon={Plus}>
                Nouveau dossier
              </Button>
              <Button variant="secondary" icon={Search}>
                Rechercher
              </Button>
              <Button variant="danger" icon={Trash2}>
                Supprimer le brouillon
              </Button>
              <Button variant="ghost" icon={ArrowRight} iconPosition="right">
                Voir le détail
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
              <Button variant="secondary" loading>
                Enregistrement en cours
              </Button>
              <Button variant="secondary" disabled>
                Action indisponible
              </Button>
            </div>
          </Card>
        </section>

        {/* Formulaire */}
        <section className="space-y-4">
          <h2 className="type-section-title">Champs de formulaire</h2>
          <Card className="max-w-[640px] space-y-4">
            <TextField
              label="Objet de la demande"
              required
              value={subjectValue}
              onChange={(event) => setSubjectValue(event.target.value)}
              placeholder="Ex. Contestation de congé locatif"
              helperText="Résumez votre besoin en une phrase courte."
            />
            <TextField
              label="Téléphone de rappel"
              optional
              type="tel"
              placeholder="Ex. 6 99 00 00 00"
              helperText="Nous ne partageons jamais votre numéro sans votre accord."
            />
            <SelectField
              label="Domaine juridique"
              required
              placeholderOption="Choisissez un domaine"
              options={[
                { value: "famille", label: "Droit de la famille" },
                { value: "travail", label: "Droit du travail" },
                { value: "immobilier", label: "Immobilier et baux" },
                { value: "affaires", label: "Droit des affaires" },
              ]}
            />
            <TextAreaField
              label="Description de la situation"
              required
              placeholder="Indiquez les faits et les dates utiles."
              error="Décrivez votre situation en quelques mots avant d’envoyer la demande."
            />
          </Card>
        </section>

        {/* Statuts §7 */}
        <section id="statuts" className="space-y-4">
          <h2 className="type-section-title">Statuts normalisés (§7)</h2>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="space-y-3">
              <h3 className="type-card-title">Demande</h3>
              <div className="flex flex-wrap gap-2">
                {DEMANDE_STATUSES.map((status) => (
                  <StatusBadge key={status} domain="demande" status={status} />
                ))}
              </div>
            </Card>
            <Card className="space-y-3">
              <h3 className="type-card-title">Vérification</h3>
              <div className="flex flex-wrap gap-2">
                {VERIFICATION_STATUSES.map((status) => (
                  <StatusBadge
                    key={status}
                    domain="verification"
                    status={status}
                  />
                ))}
              </div>
            </Card>
            <Card className="space-y-3">
              <h3 className="type-card-title">Tâche ou échéance</h3>
              <div className="flex flex-wrap gap-2">
                {TACHE_STATUSES.map((status) => (
                  <StatusBadge key={status} domain="tache" status={status} />
                ))}
              </div>
            </Card>
          </div>
        </section>

        {/* Badge Vérifié & Visibilité */}
        <section className="space-y-4">
          <h2 className="type-section-title">
            Badge « Vérifié » et balises de visibilité
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="space-y-4">
              <h3 className="type-card-title">VerifiedBadge (jamais or)</h3>
              <div className="space-y-3">
                <VerifiedBadge checkedAt="12 déc. 2026" mode="expandable" />
                <VerifiedBadge checkedAt="12 déc. 2026" mode="inline" />
                <div>
                  <VerifiedBadge mode="compact" />
                </div>
              </div>
            </Card>
            <Card className="space-y-4">
              <h3 className="type-card-title">VisibilityTag (obligatoire en dossier)</h3>
              <div className="flex flex-wrap gap-2">
                <VisibilityTag visibility="internal" />
                <VisibilityTag visibility="internal" label="Document interne" />
                <VisibilityTag visibility="client" />
              </div>
              <p className="m-0 type-secondary">
                Chaque note, document et message d’un dossier affiche clairement sa
                visibilité.
              </p>
            </Card>
          </div>
        </section>

        {/* Cartes */}
        <section className="space-y-4">
          <h2 className="type-section-title">Cartes (sans imbrication)</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Card as="article" className="space-y-2">
              <h3 className="type-card-title">Carte informative</h3>
              <p className="m-0 type-secondary">
                Bordure simple, 16 px d’espace intérieur, sans ombre épaisse ni
                dégradé.
              </p>
            </Card>
            <Card
              onClick={() => setLastAction("Carte dossier ouverte.")}
              ariaLabel="Ouvrir le dossier Succession famille Atangana"
              className="space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="type-card-title">
                  Succession famille Atangana
                </span>
                <StatusBadge domain="tache" status="En retard" />
              </div>
              <p className="m-0 type-secondary">
                Carte entièrement cliquable — échéance dépassée le 22 déc. 2026.
              </p>
            </Card>
          </div>
        </section>

        {/* DataList */}
        <section className="space-y-4">
          <h2 className="type-section-title">Liste de dossiers (DataList)</h2>
          <p className="m-0 type-secondary">
            Tableau avec en-tête collant et chiffres alignés à droite sur ordinateur,
            lignes empilées avec libellés sous 600 px grâce à la requête de conteneur.
          </p>
          <DataList
            caption="Dossiers en cours du cabinet"
            columns={dossierColumns}
            rows={SAMPLE_DOSSIERS}
            getRowKey={(row) => row.reference}
          />
        </section>

        {/* Tabs */}
        <section className="space-y-4">
          <h2 className="type-section-title">Onglets d’un dossier (Tabs)</h2>
          <p className="m-0 type-secondary">
            Défilement horizontal sur une ligne, navigation clavier
            (flèches, Début, Fin) et synchronisation avec l’URL (?tab=).
          </p>
          <Card>
            <Tabs
              ariaLabel="Sections du dossier"
              tabs={dossierTabs}
              syncUrlParam="tab"
              defaultTabId="resume"
            />
          </Card>
        </section>

        {/* FileUpload */}
        <section className="space-y-4">
          <h2 className="type-section-title">Dépôt de pièce (FileUpload)</h2>
          <div className="max-w-[640px] space-y-3">
            <Alert variant="info" title="Simulation locale de démonstration">
              Aucun fichier n’est envoyé vers un serveur depuis cette page de charte.
            </Alert>
            <FileUpload
              label="Pièce justificative"
              status={uploadStatus}
              progress={uploadProgress}
              fileName={uploadName}
              errorMessage={uploadError}
              onFileSelect={handleSimulatedFileSelect}
              onRetry={() => {
                setUploadError(undefined);
                setUploadStatus("uploading");
                setUploadProgress(65);
                window.setTimeout(() => {
                  setUploadProgress(100);
                  setUploadStatus("success");
                }, 600);
              }}
              onRemove={() => {
                setUploadName(undefined);
                setUploadStatus("idle");
                setUploadProgress(0);
                setUploadError(undefined);
              }}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setUploadName("bail-signe.pdf");
                  setUploadStatus("error");
                  setUploadProgress(38);
                  setUploadError(
                    "La connexion a été interrompue. Reprenez l’envoi quand le réseau revient.",
                  );
                }}
              >
                Simuler une interruption
              </Button>
            </div>
          </div>
        </section>

        {/* Alertes et états obligatoires */}
        <section className="space-y-4">
          <h2 className="type-section-title">Alertes et états de page</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <Alert variant="info" title="Information">
              Vos réponses sont enregistrées automatiquement en brouillon.
            </Alert>
            <Alert variant="warn" title="Complément demandé">
              Ajoutez la copie de votre pièce d’identité avant le 12 janvier 2027.
            </Alert>
            <Alert variant="danger" title="Accès refusé">
              <span className="inline-flex items-center gap-1">
                <Lock className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>
                  Vous n’avez pas l’autorisation d’ouvrir ce dossier confidentiel.
                </span>
              </span>
            </Alert>
            <Alert variant="ok" title="Vérification validée">
              Votre profil professionnel porte désormais le badge Vérifié.
            </Alert>
          </div>

          <Alert
            variant="warn"
            title="Mode hors ligne"
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setLastAction("Nouvelle tentative de connexion.")}
              >
                Réessayer la connexion
              </Button>
            }
          >
            <span className="inline-flex items-center gap-2">
              <WifiOff className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>
                La connexion semble coupée. Vos brouillons restent conservés sur
                cet appareil.
              </span>
            </span>
          </Alert>

          <EmptyState
            title="Aucune demande en cours"
            description="Vous n’avez pas encore envoyé de demande à un professionnel."
            action={
              <Button
                variant="secondary"
                onClick={() => setDialogOpen(true)}
              >
                Ouvrir un exemple de dialogue
              </Button>
            }
          />

          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="type-card-title">Chargement différé (Skeleton, 300 ms)</h3>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSkeletonKey((value) => value + 1);
                  setShowSkeleton((value) => !value);
                }}
              >
                {showSkeleton ? "Masquer l’aperçu" : "Tester le délai de 300 ms"}
              </Button>
            </div>
            {showSkeleton ? (
              <div key={skeletonKey} className="space-y-4">
                <Skeleton variant="title" />
                <Skeleton variant="text" lines={3} />
                <Skeleton variant="row" />
              </div>
            ) : (
              <p className="m-0 type-secondary">
                Le squelette n’apparaît qu’après 300 ms afin d’éviter tout
                clignotement sur connexion rapide.
              </p>
            )}
          </Card>
        </section>

        {/* Dialog & Toast */}
        <section className="space-y-4">
          <h2 className="type-section-title">Fenêtres et notifications</h2>
          <Card className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => setDialogOpen(true)}>
              Ouvrir un dialogue standard
            </Button>
            <Button
              variant="danger"
              icon={AlertTriangle}
              onClick={() => setDestructiveOpen(true)}
            >
              Tester une confirmation sensible
            </Button>
            <Button variant="secondary" onClick={() => setToastOpen(true)}>
              Afficher un message de succès
            </Button>
          </Card>
        </section>

        {/* Vocabulaire §8 */}
        <section id="vocabulaire" className="space-y-4">
          <h2 className="type-section-title">Vocabulaire de référence (§8)</h2>
          <DataList
            caption="Correspondance des termes autorisés et interdits"
            columns={vocabularyColumns}
            rows={VOCABULARY_ROWS}
            getRowKey={(row) => row.good}
          />
        </section>
      </main>

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title="Proposer un rendez-vous"
        description="Choisissez un créneau indicatif à confirmer avec le client."
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialogOpen(false)}>
              Annuler
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setDialogOpen(false);
                setToastOpen(true);
                setLastAction("Créneau proposé (simulation locale).");
              }}
            >
              Proposer ce créneau
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <TextField
            label="Date souhaitée"
            type="date"
            required
          />
          <TextField
            label="Lieu ou lien de rendez-vous"
            optional
            placeholder="Ex. Cabinet principal, Yaoundé"
          />
        </div>
      </Dialog>

      <Dialog
        open={destructiveOpen}
        onClose={() => setDestructiveOpen(false)}
        title="Supprimer ce brouillon ?"
        description="Le focus initial se place volontairement sur le bouton Annuler."
        variant="destructive"
        confirmLabel="Supprimer définitivement"
        onConfirm={() => {
          setDestructiveOpen(false);
          setToastOpen(true);
          setLastAction("Brouillon supprimé (simulation locale).");
        }}
      >
        <p className="m-0 text-base leading-6 text-text">
          Cette action retire le brouillon de votre liste. Vous pouvez annuler
          sans rien modifier.
        </p>
      </Dialog>

      <Toast
        open={toastOpen}
        message="La modification a bien été enregistrée."
        onUndo={() => setLastAction("Dernière action annulée.")}
        onClose={() => setToastOpen(false)}
      />
    </div>
  );
}
