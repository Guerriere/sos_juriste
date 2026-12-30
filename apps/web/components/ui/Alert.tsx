import type { ReactNode } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";

export type AlertVariant = "info" | "warn" | "danger" | "ok";

export interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}

const VARIANT_CONFIG: Record<
  AlertVariant,
  { classes: string; icon: typeof Info; role: "status" | "alert" }
> = {
  info: {
    classes: "bg-info-bg text-blue border-border",
    icon: Info,
    role: "status",
  },
  warn: {
    classes: "bg-warn-bg text-warn border-border",
    icon: AlertTriangle,
    role: "status",
  },
  danger: {
    classes: "bg-danger-bg text-danger border-border",
    icon: AlertCircle,
    role: "alert",
  },
  ok: {
    classes: "bg-ok-bg text-ok border-border",
    icon: CheckCircle2,
    role: "status",
  },
};

export function Alert({
  variant = "info",
  title,
  children,
  action,
  className = "",
}: AlertProps) {
  const { classes, icon: Icon, role } = VARIANT_CONFIG[variant];

  return (
    <div
      role={role}
      className={[
        "flex items-start gap-3 rounded-[var(--radius-card)] border p-4 text-base leading-6",
        classes,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-1">
        {title ? (
          <p className="m-0 text-base leading-6 font-semibold">{title}</p>
        ) : null}
        <div className="text-sm leading-5 text-text">{children}</div>
        {action ? <div className="pt-2">{action}</div> : null}
      </div>
    </div>
  );
}
