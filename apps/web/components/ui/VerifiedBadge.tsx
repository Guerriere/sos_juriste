import { ShieldCheck } from "lucide-react";

export interface VerifiedBadgeProps {
  /** Explication claire de ce qui a été contrôlé manuellement. */
  explanation?: string;
  /** Date ou référence de vérification affichée dans le détail. */
  checkedAt?: string;
  /**
   * "expandable" : bouton/accordéon natif (<details>) accessible.
   * "inline" : affiche directement l'explication sous le badge.
   * "compact" : pastille seule avec explication pour lecteurs d'écran.
   */
  mode?: "expandable" | "inline" | "compact";
  className?: string;
}

const DEFAULT_EXPLANATION =
  "Justificatifs d’exercice et d’identité contrôlés manuellement par l’équipe. Ce badge ne correspond jamais à un abonnement payant.";

export function VerifiedBadge({
  explanation = DEFAULT_EXPLANATION,
  checkedAt,
  mode = "expandable",
  className = "",
}: VerifiedBadgeProps) {
  const fullExplanation = checkedAt
    ? `${explanation} Dernière vérification : ${checkedAt}.`
    : explanation;

  if (mode === "compact") {
    return (
      <span
        className={[
          "inline-flex items-center gap-1 rounded-full bg-ok-bg px-3 py-1 text-sm leading-5 font-semibold text-ok whitespace-nowrap",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        title={fullExplanation}
      >
        <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>Vérifié</span>
        <span className="sr-only"> — {fullExplanation}</span>
      </span>
    );
  }

  if (mode === "inline") {
    return (
      <div className={["flex flex-col items-start gap-1", className].filter(Boolean).join(" ")}>
        <span className="inline-flex items-center gap-1 rounded-full bg-ok-bg px-3 py-1 text-sm leading-5 font-semibold text-ok whitespace-nowrap">
          <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>Vérifié</span>
        </span>
        <p className="m-0 text-sm leading-5 text-muted">{fullExplanation}</p>
      </div>
    );
  }

  return (
    <details className={["inline-block max-w-full", className].filter(Boolean).join(" ")}>
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-full bg-ok-bg px-3 py-1 text-sm leading-5 font-semibold text-ok whitespace-nowrap marker:content-none">
        <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>Vérifié</span>
        <span className="sr-only"> — Afficher ce qui a été contrôlé</span>
      </summary>
      <p className="mt-2 max-w-md rounded-[var(--radius-control)] border border-border bg-card p-3 text-sm leading-5 text-text">
        {fullExplanation}
      </p>
    </details>
  );
}
