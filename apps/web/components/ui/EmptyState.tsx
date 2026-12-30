import type { ReactNode } from "react";

export interface EmptyStateProps {
  title?: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

/** État vide sobre : une phrase simple et une action, sans illustration générique ni émoji. */
export function EmptyState({
  title,
  description,
  action,
  className = "",
}: EmptyStateProps) {
  return (
    <div
      className={[
        "flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-border bg-card p-6 text-left",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {title ? <h3 className="type-card-title">{title}</h3> : null}
      <p className="m-0 max-w-prose text-base leading-6 text-muted">
        {description}
      </p>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}
