import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { AlertCircle } from "lucide-react";

export interface FieldProps {
  id?: string;
  label: string;
  helperText?: string;
  error?: string;
  required?: boolean;
  optional?: boolean;
  className?: string;
  children: (controlProps: {
    id: string;
    "aria-describedby"?: string;
    "aria-invalid"?: true;
    required?: boolean;
  }) => ReactNode;
}

const CONTROL_BASE_CLASS =
  "ui-transition w-full rounded-[var(--radius-control)] border bg-card px-3 py-2 text-base leading-6 text-text placeholder:text-muted disabled:bg-neutral-bg disabled:text-muted disabled:cursor-not-allowed";

export function Field({
  id,
  label,
  helperText,
  error,
  required = false,
  optional = false,
  className = "",
  children,
}: FieldProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const helperId = helperText ? `${fieldId}-helper` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [helperId, errorId].filter(Boolean).join(" ") || undefined;
  const showOptional = optional || !required;

  return (
    <div className={["flex flex-col gap-1", className].filter(Boolean).join(" ")}>
      <label
        htmlFor={fieldId}
        className="flex flex-wrap items-baseline gap-x-2 text-sm leading-5 font-semibold text-navy"
      >
        <span>{label}</span>
        {showOptional ? (
          <span className="font-normal text-muted">facultatif</span>
        ) : null}
      </label>

      {children({
        id: fieldId,
        "aria-describedby": describedBy,
        "aria-invalid": error ? true : undefined,
        required: required || undefined,
      })}

      {helperText ? (
        <p id={helperId} className="m-0 text-sm leading-5 text-muted">
          {helperText}
        </p>
      ) : null}

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="m-0 flex items-start gap-2 text-sm leading-5 font-medium text-danger"
        >
          <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

export interface TextFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  id?: string;
  label: string;
  helperText?: string;
  error?: string;
  optional?: boolean;
  containerClassName?: string;
}

export function TextField({
  id,
  label,
  helperText,
  error,
  required = false,
  optional = false,
  containerClassName,
  className = "",
  ...inputProps
}: TextFieldProps) {
  return (
    <Field
      id={id}
      label={label}
      helperText={helperText}
      error={error}
      required={required}
      optional={optional}
      className={containerClassName}
    >
      {(controlProps) => (
        <input
          {...inputProps}
          {...controlProps}
          className={[
            CONTROL_BASE_CLASS,
            "min-h-11",
            error ? "border-danger" : "border-border-input",
            className,
          ]
            .filter(Boolean)
            .join(" ")}
        />
      )}
    </Field>
  );
}

export interface TextAreaFieldProps
  extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> {
  id?: string;
  label: string;
  helperText?: string;
  error?: string;
  optional?: boolean;
  containerClassName?: string;
}

export function TextAreaField({
  id,
  label,
  helperText,
  error,
  required = false,
  optional = false,
  rows = 4,
  containerClassName,
  className = "",
  ...textareaProps
}: TextAreaFieldProps) {
  return (
    <Field
      id={id}
      label={label}
      helperText={helperText}
      error={error}
      required={required}
      optional={optional}
      className={containerClassName}
    >
      {(controlProps) => (
        <textarea
          {...textareaProps}
          {...controlProps}
          rows={rows}
          className={[
            CONTROL_BASE_CLASS,
            "min-h-24 resize-y",
            error ? "border-danger" : "border-border-input",
            className,
          ]
            .filter(Boolean)
            .join(" ")}
        />
      )}
    </Field>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectFieldProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "id"> {
  id?: string;
  label: string;
  helperText?: string;
  error?: string;
  optional?: boolean;
  options: SelectOption[];
  placeholderOption?: string;
  containerClassName?: string;
}

export function SelectField({
  id,
  label,
  helperText,
  error,
  required = false,
  optional = false,
  options,
  placeholderOption,
  containerClassName,
  className = "",
  ...selectProps
}: SelectFieldProps) {
  return (
    <Field
      id={id}
      label={label}
      helperText={helperText}
      error={error}
      required={required}
      optional={optional}
      className={containerClassName}
    >
      {(controlProps) => (
        <select
          {...selectProps}
          {...controlProps}
          className={[
            CONTROL_BASE_CLASS,
            "min-h-11",
            error ? "border-danger" : "border-border-input",
            className,
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {placeholderOption ? (
            <option value="">{placeholderOption}</option>
          ) : null}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value} disabled={opt.disabled}>
              {opt.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
