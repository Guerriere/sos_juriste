export type DemandeStatus =
  | "Brouillon"
  | "Envoyée"
  | "Complément demandé"
  | "Acceptée"
  | "Refusée"
  | "Expirée"
  | "Clôturée";

export type VerificationStatus =
  | "Incomplet"
  | "Soumis"
  | "En vérification"
  | "Complément demandé"
  | "Validé"
  | "Rejeté"
  | "Expiré"
  | "Suspendu";

export type TacheStatus =
  | "À faire"
  | "En cours"
  | "Bientôt due"
  | "Terminée"
  | "En retard";

export type StatusValue = DemandeStatus | VerificationStatus | TacheStatus;
export type StatusDomain = "demande" | "verification" | "tache";
export type StatusTone = "neutral" | "info" | "warn" | "ok" | "danger";

export const DEMANDE_STATUS_TONES: Record<DemandeStatus, StatusTone> = {
  Brouillon: "neutral",
  Expirée: "neutral",
  Clôturée: "neutral",
  Envoyée: "info",
  "Complément demandé": "warn",
  Acceptée: "ok",
  Refusée: "danger",
};

export const VERIFICATION_STATUS_TONES: Record<VerificationStatus, StatusTone> = {
  Incomplet: "neutral",
  Soumis: "info",
  "En vérification": "info",
  "Complément demandé": "warn",
  Expiré: "warn",
  Validé: "ok",
  Rejeté: "danger",
  Suspendu: "danger",
};

export const TACHE_STATUS_TONES: Record<TacheStatus, StatusTone> = {
  "À faire": "neutral",
  "En cours": "info",
  "Bientôt due": "warn",
  Terminée: "ok",
  "En retard": "danger",
};

export const STATUS_TONE_MAP: Record<StatusValue, StatusTone> = {
  ...DEMANDE_STATUS_TONES,
  ...VERIFICATION_STATUS_TONES,
  ...TACHE_STATUS_TONES,
};

const TONE_CLASSES: Record<StatusTone, string> = {
  neutral: "bg-neutral-bg text-muted",
  info: "bg-info-bg text-blue",
  warn: "bg-warn-bg text-warn",
  ok: "bg-ok-bg text-ok",
  danger: "bg-danger-bg text-danger",
};

export type StatusBadgeProps =
  | { domain: "demande"; status: DemandeStatus; className?: string }
  | { domain: "verification"; status: VerificationStatus; className?: string }
  | { domain: "tache"; status: TacheStatus; className?: string }
  | { domain?: undefined; status: StatusValue; className?: string };

export function StatusBadge(props: StatusBadgeProps) {
  const { status, className = "" } = props;
  const tone =
    props.domain === "demande"
      ? DEMANDE_STATUS_TONES[props.status]
      : props.domain === "verification"
        ? VERIFICATION_STATUS_TONES[props.status]
        : props.domain === "tache"
          ? TACHE_STATUS_TONES[props.status]
          : STATUS_TONE_MAP[status];

  return (
    <span
      className={[
        "inline-flex items-center rounded-full px-3 py-1 text-sm leading-5 font-semibold whitespace-nowrap",
        TONE_CLASSES[tone],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {status}
    </span>
  );
}
