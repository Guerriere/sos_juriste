import {
  KYC_STATUS_META,
  type AvailabilityStatus,
  type ConsultationMode,
  type DirectorySortOption,
  type KycDocumentType,
  type KycStatus,
  type Locale,
  type ProfessionType,
} from "@sos/shared";
import type { VerificationStatus } from "@/components/ui";

export const FR_MESSAGES = {
  brand: {
    sosJuriste: "SOS Juriste",
    cabinetPro: "CabinetPro",
    tagline:
      "Trouvez un professionnel du droit vérifié au Cameroun, en toute simplicité.",
  },
  nav: {
    home: "Accueil",
    directory: "Annuaire",
    proSpace: "Espace pro",
    adminKyc: "Vérifications KYC",
    login: "Connexion",
    mySpace: "Mon espace",
    logout: "Se déconnecter",
  },
  actions: {
    retry: "Réessayer",
    retryLogout: "Réessayer la déconnexion",
  },
  home: {
    hero: {
      accessibleName: "Trouver un professionnel du droit",
      trustLabel: "Annuaire juridique vérifié au Cameroun",
      titleBefore: "Trouvez le ",
      titleEmphasis: "professionnel",
      titleAfter: " du droit qu’il vous faut",
      description:
        "Avocats, notaires, huissiers de justice, experts-comptables, fiscalistes et juristes conseils. Consultation libre et sans inscription préalable.",
      trustPoints: [
        "Professionnels vérifiés",
        "Recherche rapide",
        "Partout au Cameroun",
      ],
      directoryAction: "Explorer l’annuaire",
    },
    search: {
      title: "Rechercher un professionnel",
      description:
        "Recherchez gratuitement par nom, domaine juridique, ville ou profession.",
      fieldLabel: "Nom, spécialité ou ville",
      placeholder: "Ex. droit du travail, Douala, Yaoundé...",
      professionLabel: "Profession",
      allProfessions: "Toutes les professions",
      submit: "Rechercher",
    },
    professions: {
      title: "Quel professionnel consulter selon votre situation ?",
      description:
        "Choisissez une profession pour afficher directement les profils correspondants.",
      action: "Voir les profils",
      descriptions: {
        AVOCAT:
          "Pour vous défendre devant un tribunal, contester un licenciement ou sécuriser un contrat.",
        NOTAIRE:
          "Pour acheter un terrain ou un bien immobilier, rédiger un acte officiel ou régler une succession.",
        HUISSIER:
          "Pour faire constater un fait, signifier un acte officiel ou recouvrer une créance.",
        EXPERT_COMPTABLE:
          "Pour tenir la comptabilité d’une entreprise, certifier les comptes ou préparer un bilan.",
        FISCALISTE:
          "Pour répondre à un contrôle fiscal, déclarer vos impôts ou structurer une activité.",
        JURISTE_CONSEIL:
          "Pour relire un contrat, créer une société ou obtenir un éclairage juridique avant d’agir.",
      },
    },
    steps: {
      title: "Comment ça marche",
      items: [
        {
          number: "1",
          title: "Décrivez votre besoin",
          description:
            "Recherchez gratuitement par ville, profession ou domaine juridique, sans créer de compte.",
        },
        {
          number: "2",
          title: "Consultez les profils vérifiés",
          description:
            "Comparez les spécialités, les langues parlées, les modes de consultation et les honoraires indicatifs.",
        },
        {
          number: "3",
          title: "Échangez en toute confidentialité",
          description:
            "Vos coordonnées restent protégées jusqu’à ce que vous acceptiez de les partager avec le professionnel.",
        },
      ],
    },
    professional: {
      sectionLabel: "Fonctionnement et espace professionnel",
      title:
        "Besoin d’accompagnement ? Vous êtes professionnel du droit ?",
      description:
        "Créez votre fiche publique, déposez vos justificatifs pour obtenir le badge « Vérifié » et gérez vos disponibilités dans votre espace dédié.",
      accessAction: "Accéder à l’espace pro",
      loginAction: "Se connecter",
    },
  },
  glossary: {
    barreau:
      "Ordre professionnel auquel est inscrit l’avocat (ex. Barreau du Cameroun).",
    oath:
      "Prestation de serment : engagement officiel prononcé devant le tribunal avant de pouvoir exercer.",
    indicativeFees:
      "Honoraires indicatifs : fourchette de prix donnée à titre d’information avant l’étude de votre situation. Le montant final est convenu directement avec le professionnel.",
    verifiedBadge:
      "Le badge « Vérifié » atteste uniquement que l’identité et les justificatifs professionnels ont été contrôlés manuellement par l’équipe SOS Juriste. Il ne correspond jamais à un abonnement payant.",
    contactPrivacy:
      "Vos coordonnées et celles du professionnel restent protégées. Les coordonnées directes sont communiquées uniquement après acceptation de votre demande et votre consentement.",
  },
  errors: {
    offlineTitle: "Vous êtes hors ligne",
    offlineDescription:
      "Vérifiez votre connexion internet puis réessayez. Aucune donnée n’a été perdue.",
    generic:
      "Une erreur est survenue lors du chargement. Veuillez réessayer.",
    sessionCheckTitle: "Impossible de vérifier votre session",
    logoutFailedTitle: "Impossible de vous déconnecter",
    unauthenticated:
      "Votre session a expiré ou vous n’êtes pas encore connecté.",
    forbidden:
      "Vous n’avez pas les droits nécessaires pour accéder à cette page.",
    mfaRequired:
      "Une authentification renforcée est requise pour effectuer cette action.",
    optimisticConflict:
      "Ces informations ont été modifiées entre-temps. Rechargez la page avant d’enregistrer vos changements.",
    rateLimited:
      "Trop de tentatives ont été effectuées. Patientez quelques minutes avant de réessayer.",
    notFoundProfessional:
      "Ce profil professionnel est introuvable ou n’est pas affiché publiquement.",
  },
  reviews: {
    none: "Aucun avis pour le moment",
  },
} as const;

export const PROFESSION_LABELS_FR: Record<ProfessionType, string> = {
  AVOCAT: "Avocat",
  HUISSIER: "Huissier de justice",
  NOTAIRE: "Notaire",
  EXPERT_COMPTABLE: "Expert-comptable",
  FISCALISTE: "Fiscaliste",
  JURISTE_CONSEIL: "Juriste conseil",
};

export const CONSULTATION_MODE_LABELS_FR: Record<ConsultationMode, string> = {
  IN_PERSON: "Au cabinet",
  PHONE: "Par téléphone",
  VIDEO: "En visioconférence",
};

export const AVAILABILITY_LABELS_FR: Record<AvailabilityStatus, string> = {
  AVAILABLE: "Disponible",
  LIMITED: "Disponibilité limitée",
  ON_LEAVE: "En congé",
  NOT_ACCEPTING: "N’accepte pas de nouvelles demandes",
};

export const LOCALE_LABELS_FR: Record<Locale, string> = {
  FR: "Français",
  EN: "Anglais",
};

export const DIRECTORY_SORT_LABELS_FR: Record<DirectorySortOption, string> = {
  VERIFIED_FIRST: "Profils vérifiés d’abord",
  RELEVANCE: "Pertinence",
  AVAILABILITY: "Disponibilité",
  RATING_DESC: "Avis publiés",
  FEE_ASC: "Honoraires indicatifs croissants",
  RECENT: "Ajoutés récemment",
};

export const KYC_DOC_TYPE_LABELS_FR: Record<KycDocumentType, string> = {
  IDENTITY_CARD: "Pièce d’identité officielle (CNI ou passeport)",
  PROFESSIONAL_CARD: "Carte professionnelle",
  ORDER_ATTESTATION: "Attestation d’inscription à l’ordre / au barreau",
  OATH_CERTIFICATE: "Procès-verbal de prestation de serment",
  TAX_ATTESTATION: "Attestation de situation fiscale",
  OTHER: "Autre justificatif",
};

export function getKycStatusLabel(status: KycStatus): VerificationStatus {
  return KYC_STATUS_META[status].labelFr as VerificationStatus;
}

export function formatFcfa(amount: number): string {
  const rounded = Math.round(amount);
  return `${new Intl.NumberFormat("fr-FR").format(rounded)} FCFA`;
}

export function formatFeeRange(
  minXaf: number | null,
  maxXaf: number | null,
): string {
  if (minXaf !== null && maxXaf !== null) {
    if (minXaf === maxXaf) return formatFcfa(minXaf);
    return `De ${formatFcfa(minXaf)} à ${formatFcfa(maxXaf)}`;
  }
  if (minXaf !== null) return `À partir de ${formatFcfa(minXaf)}`;
  if (maxXaf !== null) return `Jusqu’à ${formatFcfa(maxXaf)}`;
  return "Honoraires indicatifs non renseignés";
}

export function formatDateDouala(
  isoDate: string,
  includeTime = false,
): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Douala",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(includeTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(date);
}
