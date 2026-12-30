"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "./Button";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: "md" | "lg";
  variant?: "default" | "destructive";
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm?: () => void;
  confirmLoading?: boolean;
  closeLabel?: string;
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  variant = "default",
  confirmLabel,
  cancelLabel = "Annuler",
  onConfirm,
  confirmLoading = false,
  closeLabel = "Fermer",
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      dialog.returnValue = "";
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
      dialog.returnValue = "";
    }

    return () => {
      if (dialog.open) {
        dialog.close();
        dialog.returnValue = "";
      }
    };
  }, [open]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = "";
    }
    onClose();
  };

  const hasBuiltInActions = Boolean(onConfirm && confirmLabel);

  return (
    <dialog
      ref={dialogRef}
      data-size={size}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      className="ui-dialog"
      onCancel={(event) => {
        event.preventDefault();
        handleClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          handleClose();
        }
      }}
    >
      <div className="flex items-start justify-between gap-4 border-b border-border p-4">
        <div className="min-w-0 space-y-1">
          <h2 id={titleId} className="type-section-title">
            {title}
          </h2>
          {description ? (
            <p id={descriptionId} className="m-0 type-secondary">
              {description}
            </p>
          ) : null}
        </div>

        <button
          type="button"
          onClick={handleClose}
          aria-label={closeLabel}
          className="ui-transition inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-transparent text-navy hover:bg-neutral-bg"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">{children}</div>

      {footer ? (
        <div className="flex flex-col-reverse gap-2 border-t border-border p-4 sm:flex-row sm:justify-end">
          {footer}
        </div>
      ) : hasBuiltInActions ? (
        <div className="flex flex-col-reverse gap-2 border-t border-border p-4 sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            onClick={handleClose}
            autoFocus={variant === "destructive"}
            disabled={confirmLoading}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={variant === "destructive" ? "danger" : "primary"}
            onClick={onConfirm}
            loading={confirmLoading}
          >
            {confirmLabel}
          </Button>
        </div>
      ) : null}
    </dialog>
  );
}
