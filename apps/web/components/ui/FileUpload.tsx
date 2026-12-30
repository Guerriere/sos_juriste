"use client";

import { useId, useRef, useState, type ChangeEvent } from "react";
import { AlertCircle, Camera, CheckCircle2, RotateCcw, Upload } from "lucide-react";
import { Button } from "./Button";

export type FileUploadStatus = "idle" | "uploading" | "error" | "success";

export interface FileUploadProps {
  id?: string;
  label: string;
  acceptedFormats?: string[];
  acceptAttribute?: string;
  maxSizeMb?: number;
  allowCamera?: boolean;
  status?: FileUploadStatus;
  progress?: number;
  fileName?: string;
  errorMessage?: string;
  onFileSelect?: (file: File) => void;
  onRetry?: () => void;
  onRemove?: () => void;
  disabled?: boolean;
  optional?: boolean;
  className?: string;
}

export function FileUpload({
  id,
  label,
  acceptedFormats = ["PDF", "JPG", "PNG"],
  acceptAttribute = ".pdf,.jpg,.jpeg,.png",
  maxSizeMb = 10,
  allowCamera = true,
  status = "idle",
  progress = 0,
  fileName,
  errorMessage,
  onFileSelect,
  onRetry,
  onRemove,
  disabled = false,
  optional = false,
  className = "",
}: FileUploadProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const helperId = `${inputId}-helper`;
  const errorId = `${inputId}-error`;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [selectedName, setSelectedName] = useState<string | null>(null);

  const displayedError = errorMessage ?? localError;
  const displayedName = fileName ?? selectedName;
  const maxBytes = maxSizeMb * 1024 * 1024;
  const clampedProgress = Math.max(0, Math.min(100, progress));

  const validateAndEmit = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const ext = file.name.split(".").pop()?.toUpperCase() ?? "";
    const normalizedAccepted = acceptedFormats.map((fmt) => fmt.toUpperCase());
    const matchesExt =
      normalizedAccepted.length === 0 ||
      normalizedAccepted.includes(ext) ||
      (ext === "JPEG" && normalizedAccepted.includes("JPG"));

    if (!matchesExt) {
      setLocalError(
        `Ce format n’est pas accepté. Choisissez un fichier ${acceptedFormats.join(", ")}.`,
      );
      return;
    }

    if (file.size > maxBytes) {
      setLocalError(
        `Le fichier dépasse ${maxSizeMb} Mo. Choisissez un fichier plus léger.`,
      );
      return;
    }

    setLocalError(null);
    setSelectedName(file.name);
    onFileSelect?.(file);
  };

  return (
    <div
      className={[
        "flex flex-col gap-2 rounded-[var(--radius-card)] border border-border bg-card p-4",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="flex flex-wrap items-baseline gap-x-2">
        <label
          htmlFor={inputId}
          className="text-sm leading-5 font-semibold text-navy"
        >
          {label}
        </label>
        {optional ? (
          <span className="text-sm leading-5 text-muted">facultatif</span>
        ) : null}
      </div>

      <p id={helperId} className="m-0 text-sm leading-5 text-muted">
        Formats acceptés : {acceptedFormats.join(", ")} — {maxSizeMb} Mo maximum.
      </p>

      <input
        ref={fileInputRef}
        id={inputId}
        type="file"
        accept={acceptAttribute}
        disabled={disabled || status === "uploading"}
        aria-describedby={displayedError ? `${helperId} ${errorId}` : helperId}
        aria-invalid={displayedError ? true : undefined}
        onChange={validateAndEmit}
        className="sr-only"
      />

      {allowCamera ? (
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          disabled={disabled || status === "uploading"}
          tabIndex={-1}
          aria-hidden="true"
          onChange={validateAndEmit}
          className="sr-only"
        />
      ) : null}

      <div className="flex flex-wrap gap-2 pt-1">
        <Button
          variant="secondary"
          icon={Upload}
          disabled={disabled || status === "uploading"}
          onClick={() => fileInputRef.current?.click()}
        >
          Choisir un fichier
        </Button>

        {allowCamera ? (
          <Button
            variant="secondary"
            icon={Camera}
            disabled={disabled || status === "uploading"}
            onClick={() => cameraInputRef.current?.click()}
          >
            Prendre une photo
          </Button>
        ) : null}
      </div>

      {displayedName ? (
        <div className="space-y-2 rounded-[var(--radius-control)] border border-border bg-surface p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 truncate text-sm leading-5 font-semibold text-navy">
              {displayedName}
            </span>

            {status === "uploading" ? (
              <span className="tabular-nums text-sm leading-5 text-blue font-semibold">
                {clampedProgress} %
              </span>
            ) : status === "success" ? (
              <span className="inline-flex items-center gap-1 text-sm leading-5 font-semibold text-ok">
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Envoyé</span>
              </span>
            ) : null}
          </div>

          {status === "uploading" || status === "error" || status === "success" ? (
            <progress
              className="ui-progress"
              value={clampedProgress}
              max={100}
              data-status={status}
              aria-label={`Progression de l’envoi de ${displayedName}`}
            />
          ) : null}

          <div className="flex flex-wrap gap-2">
            {status === "error" && onRetry ? (
              <Button variant="secondary" size="sm" icon={RotateCcw} onClick={onRetry}>
                Reprendre l’envoi
              </Button>
            ) : null}

            {onRemove && status !== "uploading" ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSelectedName(null);
                  setLocalError(null);
                  onRemove();
                }}
              >
                Retirer le fichier
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {displayedError ? (
        <p
          id={errorId}
          role="alert"
          className="m-0 flex items-start gap-2 text-sm leading-5 font-medium text-danger"
        >
          <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{displayedError}</span>
        </p>
      ) : null}
    </div>
  );
}
