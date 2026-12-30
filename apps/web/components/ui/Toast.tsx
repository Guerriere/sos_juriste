"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, X } from "lucide-react";

export interface ToastProps {
  message: string;
  open: boolean;
  onClose: () => void;
  onUndo?: () => void;
  undoLabel?: string;
  durationMs?: number | null;
  className?: string;
}

/**
 * Notification de succès uniquement.
 * Une erreur ne passe jamais par Toast : elle reste visible dans la page via Alert ou Field.
 */
export function Toast({
  message,
  open,
  onClose,
  onUndo,
  undoLabel = "Annuler",
  durationMs = 5000,
  className = "",
}: ToastProps) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!open || durationMs === null || paused) return;

    const timer = window.setTimeout(() => {
      onClose();
    }, durationMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [durationMs, onClose, open, paused]);

  if (!open) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={[
        "fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-lg items-center gap-3 rounded-[var(--radius-card)] border border-border bg-card p-3 text-text shadow-[var(--shadow-floating)] sm:inset-x-auto sm:right-6 sm:bottom-6 sm:mx-0",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <CheckCircle2 className="h-5 w-5 shrink-0 text-ok" aria-hidden="true" />
      <p className="m-0 min-w-0 flex-1 text-sm leading-5 font-medium text-text">
        {message}
      </p>

      {onUndo ? (
        <button
          type="button"
          onClick={() => {
            onUndo();
            onClose();
          }}
          className="ui-transition inline-flex min-h-11 shrink-0 items-center rounded-[var(--radius-control)] px-3 text-sm leading-5 font-semibold text-blue hover:bg-info-bg"
        >
          {undoLabel}
        </button>
      ) : null}

      <button
        type="button"
        onClick={onClose}
        aria-label="Fermer la notification"
        className="ui-transition inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-muted hover:bg-neutral-bg hover:text-navy"
      >
        <X className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );
}
