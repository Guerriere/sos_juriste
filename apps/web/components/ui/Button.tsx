"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Loader2, type LucideIcon } from "lucide-react";

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
export type ButtonSize = "md" | "sm";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: LucideIcon;
  iconPosition?: "left" | "right";
  fullWidth?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-gold text-navy border border-transparent hover:bg-accent-hover disabled:opacity-60",
  secondary:
    "bg-card text-navy border border-border-input hover:bg-neutral-bg disabled:opacity-60",
  danger:
    "bg-card text-danger border border-danger hover:bg-danger-bg disabled:opacity-60",
  ghost:
    "bg-transparent text-navy border border-transparent hover:bg-neutral-bg disabled:opacity-60",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: "min-h-11 px-4 py-2 text-base leading-6",
  sm: "min-h-11 px-3 py-2 text-sm leading-5",
};

export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  icon: Icon,
  iconPosition = "left",
  fullWidth = false,
  disabled = false,
  type = "button",
  className = "",
  children,
  onClick,
  ...props
}: ButtonProps) {
  const isBlocked = disabled || loading;

  return (
    <button
      {...props}
      type={type}
      disabled={isBlocked}
      aria-busy={loading || undefined}
      onClick={loading ? undefined : onClick}
      className={[
        "ui-transition relative inline-flex items-center justify-center rounded-[var(--radius-control)] font-semibold whitespace-nowrap select-none disabled:cursor-not-allowed",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth ? "w-full" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <span
        className={[
          "inline-flex items-center justify-center gap-2",
          loading ? "invisible" : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {Icon && iconPosition === "left" ? (
          <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
        ) : null}
        <span>{children}</span>
        {Icon && iconPosition === "right" ? (
          <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
        ) : null}
      </span>

      {loading ? (
        <span className="absolute inset-0 inline-flex items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          <span className="sr-only">Chargement en cours</span>
        </span>
      ) : null}
    </button>
  );
}
