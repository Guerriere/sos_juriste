import Link from "next/link";
import type { MouseEventHandler, ReactNode } from "react";

export interface CardProps {
  children: ReactNode;
  href?: string;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  className?: string;
  as?: "div" | "article" | "section";
  ariaLabel?: string;
}

const BASE_CLASSES =
  "block w-full rounded-[var(--radius-card)] border border-border bg-card p-5 text-left text-text shadow-[var(--shadow-card)]";

const INTERACTIVE_CLASSES =
  "ui-transition hover:border-blue/40";

export function Card({
  children,
  href,
  onClick,
  className = "",
  as = "div",
  ariaLabel,
}: CardProps) {
  const classes = [BASE_CLASSES, href || onClick ? INTERACTIVE_CLASSES : "", className]
    .filter(Boolean)
    .join(" ");

  if (href) {
    return (
      <Link href={href} className={`${classes} no-underline`} aria-label={ariaLabel}>
        {children}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={classes} aria-label={ariaLabel}>
        {children}
      </button>
    );
  }

  const Tag = as;
  return (
    <Tag className={classes} aria-label={ariaLabel}>
      {children}
    </Tag>
  );
}
