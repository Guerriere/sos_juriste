import { Eye, Lock } from "lucide-react";

export type VisibilityScope = "internal" | "client";

export interface VisibilityTagProps {
  visibility: VisibilityScope;
  /** Libellé adapté au contexte (ex. "Document interne", "Message interne"). */
  label?: string;
  className?: string;
}

const DEFAULT_LABELS: Record<VisibilityScope, string> = {
  internal: "Note interne",
  client: "Visible par le client",
};

const SCOPE_CLASSES: Record<VisibilityScope, string> = {
  internal: "bg-warn-bg text-warn",
  client: "bg-info-bg text-blue",
};

export function VisibilityTag({
  visibility,
  label,
  className = "",
}: VisibilityTagProps) {
  const Icon = visibility === "internal" ? Lock : Eye;
  const text = label ?? DEFAULT_LABELS[visibility];

  return (
    <span
      className={[
        "inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm leading-5 font-semibold whitespace-nowrap",
        SCOPE_CLASSES[visibility],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}
