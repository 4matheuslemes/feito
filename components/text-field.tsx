"use client";

import { useId, useRef, useState } from "react";
import { CalendarIcon, type IconProps } from "@/components/icons";

export function MailIcon({ size = 24, className }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 -960 960 960"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h640q33 0 56.5 23.5T880-720v480q0 33-23.5 56.5T800-160H160Zm320-287q5 0 10.5-1.5T501-453l283-177q8-5 12-12.5t4-16.5q0-14-11-23t-25-1L480-500 196-683q-14-8-25 1t-11 23q0 9 4 16.5t12 12.5l283 177q5 3 10.5 4.5T480-447Z" />
    </svg>
  );
}

export type TextFieldProps = {
  id?: string;
  label: string;
  value: string;
  onChange: (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => void;
  type?: "text" | "email" | "date" | "password" | "tel" | "url" | "search";
  multiline?: boolean;
  rows?: number;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  autoComplete?: string;
  inputMode?: "text" | "decimal" | "numeric" | "email" | "search";
  maxLength?: number;
  showCount?: boolean;
  supportingText?: React.ReactNode;
  error?: boolean | string | null;
  leadingIcon?: React.ReactNode;
  /** Elemento opcional à direita dentro do campo (ex.: botão limpar). */
  trailingSlot?: React.ReactNode;
  /** Foco automático ao montar. */
  autoFocus?: boolean;
  /** Prefixo curto exibido dentro do campo quando o rótulo flutua (ex.: "R$"). */
  prefix?: string;
  /** Classe de fundo do contêiner pai para "cortar" a borda superior sob o rótulo flutuante (padrão: bg-surface-container-low). */
  containerClass?: string;
  className?: string;
};

export function TextField({
  id,
  label,
  value,
  onChange,
  type = "text",
  multiline = false,
  rows = 5,
  placeholder,
  required,
  disabled = false,
  autoComplete,
  inputMode,
  maxLength,
  showCount = false,
  supportingText,
  error,
  leadingIcon,
  trailingSlot,
  autoFocus,
  prefix,
  containerClass = "bg-surface-container-low",
  className,
}: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const helperId = `${inputId}-helper`;

  const inputRef = useRef<HTMLInputElement | null>(null);
  const [focused, setFocused] = useState(false);

  const isDate = !multiline && type === "date";
  const hasValue = value.length > 0;
  const isFloated = focused || hasValue || isDate;
  const hasError = Boolean(error);

  const errorMessage = typeof error === "string" && error.length > 0 ? error : null;
  const helperContent = errorMessage ?? supportingText;
  const showFooter = Boolean(helperContent) || (showCount && typeof maxLength === "number");

  function openDatePicker() {
    const el = inputRef.current;
    if (!el || disabled) return;
    el.focus();
    if (typeof el.showPicker === "function") {
      try {
        el.showPicker();
      } catch {
        // Ignora caso o navegador já esteja exibindo o seletor
      }
    }
  }

  // Borda de 1px outline; hover: on-surface; foco: 2px primary com box-shadow inset (sem pular); erro: 2px error; desabilitado: on-surface/12.
  const borderStateClass = disabled
    ? "border-on-surface/12"
    : hasError
      ? "border-error shadow-[inset_0_0_0_1px_var(--md-error)]"
      : focused
        ? "border-primary shadow-[inset_0_0_0_1px_var(--md-primary)]"
        : "border-outline hover:border-on-surface";

  // Cor do rótulo flutuante
  const labelColorClass = disabled
    ? "text-on-surface/38"
    : hasError
      ? "text-error"
      : focused
        ? "text-primary"
        : "text-on-surface-variant";

  // Posição e escala do rótulo (150ms, apenas transform e cor)
  const labelTransformClass = isFloated
    ? `-translate-y-1/2 translate-x-0 scale-75 ${containerClass}`
    : leadingIcon
      ? "translate-y-4 translate-x-8 scale-100 bg-transparent"
      : "translate-y-4 translate-x-0 scale-100 bg-transparent";

  // Recuos horizontais do controle
  const hasRightControl = isDate || Boolean(trailingSlot);
  const horizontalPaddingClass = leadingIcon
    ? hasRightControl
      ? "pl-12 pr-12"
      : "pl-12 pr-4"
    : prefix
      ? hasRightControl
        ? "pl-11 pr-12"
        : "pl-11 pr-4"
      : hasRightControl
        ? "pl-4 pr-12"
        : "px-4";

  // Placeholder visível apenas quando o rótulo está flutuando
  const placeholderClass = isFloated
    ? "placeholder:text-on-surface-variant/60"
    : "placeholder:text-transparent";

  const sharedInputClass = `m3-field-input type-body-large w-full rounded-xs border bg-transparent text-on-surface caret-primary transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none focus:outline-none focus-visible:outline-none disabled:cursor-not-allowed disabled:text-on-surface/38 ${borderStateClass} ${horizontalPaddingClass} ${placeholderClass}`;

  return (
    <div className={className}>
      <div
        className={`relative mt-1 ${
          disabled ? "pointer-events-none" : ""
        }`}
        onClick={isDate ? openDatePicker : undefined}
      >
        {leadingIcon && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute top-4 left-3 flex size-6 items-center justify-center ${
              disabled
                ? "text-on-surface/38"
                : hasError
                  ? "text-error"
                  : "text-on-surface-variant"
            }`}
          >
            {leadingIcon}
          </span>
        )}

        {!leadingIcon && prefix && (
          <span
            aria-hidden="true"
            className={`type-body-large pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 select-none transition-opacity duration-150 motion-reduce:transition-none ${
              isFloated ? "opacity-100" : "opacity-0"
            } ${disabled ? "text-on-surface/38" : "text-on-surface-variant"}`}
          >
            {prefix}
          </span>
        )}

        {multiline ? (
          <textarea
            id={inputId}
            value={value}
            onChange={onChange}
            rows={rows}
            placeholder={placeholder}
            required={required}
            disabled={disabled}
            maxLength={maxLength}
            aria-invalid={hasError ? true : undefined}
            aria-describedby={showFooter ? helperId : undefined}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            className={`${sharedInputClass} min-h-[120px] resize-none py-4`}
          />
        ) : (
          <input
            ref={inputRef}
            id={inputId}
            type={type}
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            required={required}
            disabled={disabled}
            autoComplete={autoComplete}
            autoFocus={autoFocus}
            inputMode={inputMode}
            maxLength={maxLength}
            aria-invalid={hasError ? true : undefined}
            aria-describedby={showFooter ? helperId : undefined}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            className={`${sharedInputClass} h-14 ${
              isDate ? "m3-date-input cursor-pointer tabular-nums" : ""
            }`}
          />
        )}

        <label
          htmlFor={inputId}
          className={`type-body-large pointer-events-none absolute top-0 left-3 origin-left px-1 transition-[transform,color,background-color] duration-150 motion-reduce:transition-none ${labelColorClass} ${labelTransformClass}`}
        >
          {label}
        </label>

        {!isDate && trailingSlot && (
          <div className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center">
            {trailingSlot}
          </div>
        )}

        {isDate && (
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            disabled={disabled}
            onClick={(event) => {
              event.stopPropagation();
              openDatePicker();
            }}
            className={` absolute top-1/2 right-3 flex size-6 -translate-y-1/2 items-center justify-center ${
              disabled ? "text-on-surface/38" : "text-on-surface-variant"
            }`}
          >
            <CalendarIcon size={24} />
          </button>
        )}
      </div>

      {showFooter && (
        <div
          id={helperId}
          className="mt-1 flex items-start justify-between gap-4 px-4"
        >
          <p
            className={`type-body-small ${
              disabled
                ? "text-on-surface/38"
                : hasError
                  ? "text-error"
                  : "text-on-surface-variant"
            }`}
          >
            {helperContent}
          </p>
          {showCount && typeof maxLength === "number" && (
            <span
              className={`type-body-small shrink-0 tabular-nums ${
                disabled
                  ? "text-on-surface/38"
                  : hasError
                    ? "text-error"
                    : "text-on-surface-variant"
              }`}
            >
              {value.length}/{maxLength}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

