"use client";

import { useEffect, useState } from "react";

export type SkeletonVariant = "text" | "title" | "card" | "row" | "avatar";

export interface SkeletonProps {
  variant?: SkeletonVariant;
  lines?: number;
  /** Délai avant affichage afin d'éviter le clignotement sur connexion rapide. */
  delayMs?: number;
  label?: string;
  className?: string;
}

export function Skeleton({
  variant = "text",
  lines = 3,
  delayMs = 300,
  label = "Chargement en cours",
  className = "",
}: SkeletonProps) {
  const [visible, setVisible] = useState(delayMs <= 0);

  useEffect(() => {
    if (delayMs <= 0) return;

    const timer = window.setTimeout(() => {
      setVisible(true);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [delayMs]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={["w-full", className].filter(Boolean).join(" ")}
    >
      <span className="sr-only">{label}</span>

      {variant === "avatar" ? (
        <div className="ui-skeleton h-12 w-12 rounded-full" aria-hidden="true" />
      ) : variant === "title" ? (
        <div className="ui-skeleton h-7 w-2/3" aria-hidden="true" />
      ) : variant === "row" ? (
        <div
          className="grid grid-cols-1 gap-3 border-b border-border py-3 sm:grid-cols-4"
          aria-hidden="true"
        >
          <div className="ui-skeleton h-5 w-3/4" />
          <div className="ui-skeleton h-5 w-full" />
          <div className="ui-skeleton h-5 w-1/2" />
          <div className="ui-skeleton h-5 w-2/3" />
        </div>
      ) : variant === "card" ? (
        <div
          className="space-y-3 rounded-[var(--radius-card)] border border-border bg-card p-4"
          aria-hidden="true"
        >
          <div className="ui-skeleton h-5 w-1/2" />
          <div className="ui-skeleton h-4 w-full" />
          <div className="ui-skeleton h-4 w-5/6" />
        </div>
      ) : (
        <div className="space-y-2" aria-hidden="true">
          {Array.from({ length: lines }, (_, index) => (
            <div
              key={index}
              className={[
                "ui-skeleton h-4",
                index === lines - 1 && lines > 1 ? "w-2/3" : "w-full",
              ].join(" ")}
            />
          ))}
        </div>
      )}
    </div>
  );
}
