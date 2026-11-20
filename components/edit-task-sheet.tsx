"use client";

import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { EtiquetaSelectField } from "@/components/etiqueta-select-field";
import { CheckIcon, ExpandMoreIcon } from "@/components/icons";
import { Money, usePrivacy } from "@/components/privacy-provider";
import { useTasksActions, useTasksState } from "@/components/tasks-provider";
import { TextField } from "@/components/text-field";
import { isValidISODate } from "@/lib/dates";
import { parseMoney } from "@/lib/money";
import { hasValue } from "@/lib/plans";
import type { Plan, Task, TipoValor } from "@/lib/types";

const VALUE_TYPES: { value: TipoValor; label: string }[] = [
  { value: "saida", label: "Saída" },
  { value: "entrada", label: "Entrada" },
];

export function ValueTypeSegmented({
  value,
  onChange,
  disabled = false,
  className = "",
}: {
  value: TipoValor;
  onChange: (next: TipoValor) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label="Tipo do valor"
      className={`py-1 ${disabled ? " opacity-38" : ""} ${className}`}
    >
      <div className="grid h-10 grid-cols-2 overflow-hidden rounded-full border border-outline">
        {VALUE_TYPES.map((option) => {
          const active = !disabled && value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => onChange(option.value)}
              className={`state-layer type-label-large flex h-10 items-center justify-center gap-2 border-r border-outline last:border-r-0 disabled:pointer-events-none ${
                active
                  ? "bg-secondary-container text-on-secondary-container"
                  : "bg-transparent text-on-surface"
              }`}
            >
              {active && <CheckIcon size={18} />}
              <span>{option.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function PlanSelectField({
  id,
  value,
  onChange,
  plans,
  containerClass = "bg-surface-container-low",
  className = "",
}: {
  id?: string;
  value: string;
  onChange: (nextPlanId: string) => void;
  plans: readonly Plan[];
  containerClass?: string;
  className?: string;
}) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const [focused, setFocused] = useState(false);

  const borderStateClass = focused
    ? "border-primary shadow-[inset_0_0_0_1px_var(--md-primary)]"
    : "border-outline hover:border-on-surface";

  const labelColorClass = focused ? "text-primary" : "text-on-surface-variant";

  return (
    <div className={className}>
      <div className="relative mt-1">
        <select
          id={selectId}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className={`m3-field-input type-body-large h-14 w-full cursor-pointer appearance-none rounded-xs border bg-transparent pr-11 pl-4 text-on-surface transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none focus:outline-none focus-visible:outline-none ${borderStateClass}`}
        >
          <option value="" className="bg-surface-container-low text-on-surface">
            Sem plano
          </option>
          {plans.map((plan) => (
            <option
              key={plan.id}
              value={plan.id}
              className="bg-surface-container-low text-on-surface"
            >
              {plan.nome}
            </option>
          ))}
        </select>

        <label
          htmlFor={selectId}
          className={`type-body-large pointer-events-none absolute top-0 left-3 origin-left -translate-y-1/2 scale-75 px-1 transition-[transform,color,background-color] duration-150 motion-reduce:transition-none ${containerClass} ${labelColorClass}`}
        >
          Plano
        </label>

        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 flex size-6 -translate-y-1/2 items-center justify-center text-on-surface-variant"
        >
          <ExpandMoreIcon size={24} />
        </span>
      </div>
    </div>
  );
}

function formatInitialMoney(valor: number | null): string {
  if (valor === null || !Number.isFinite(valor)) return "";
  return valor.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function EditTaskSheet({
  task,
  onClose,
  focusPaid = false,
}: {
  task: Task;
  onClose: () => void;
  /** Abre já com o foco no campo "Valor pago" (usado pelo aviso "Corrigir"). */
  focusPaid?: boolean;
}) {
  const { plans, etiquetas } = useTasksState();
  const { updateTask } = useTasksActions();
  const { discreet } = usePrivacy();

  const [titulo, setTitulo] = useState(task.titulo);
  const [data, setData] = useState(task.data);
  const [valorText, setValorText] = useState(() => formatInitialMoney(task.valor));
  const [tipo, setTipo] = useState<TipoValor>(task.tipo ?? "saida");
  const [planoId, setPlanoId] = useState(task.plano_id ?? "");
  const [etiquetaId, setEtiquetaId] = useState(task.etiqueta_id ?? "");
  const [submitted, setSubmitted] = useState(false);

  // "Valor pago" só existe para item feito e com valor.
  const showPaid = task.feito && hasValue(task);
  const [paidText, setPaidText] = useState(() =>
    formatInitialMoney(task.valor_pago ?? task.valor),
  );
  const [paidTouched, setPaidTouched] = useState(false);

  useEffect(() => {
    if (!focusPaid || !showPaid) return;
    const input = document.getElementById("edit-valor-pago");
    if (input instanceof HTMLInputElement) {
      input.focus();
      input.select();
    }
  }, [focusPaid, showPaid]);

  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  if (typeof document === "undefined") return null;

  const trimmedTitulo = titulo.trim();
  const validData = isValidISODate(data);
  const trimmedValor = valorText.trim();
  const hasValor = trimmedValor !== "";
  const parsedValor = hasValor ? parseMoney(trimmedValor) : null;
  const invalidValor = hasValor && (parsedValor === null || parsedValor <= 0);

  // Valor pago: vazio volta ao previsto (nulo); aceita 0; não aceita negativo.
  const trimmedPaid = paidText.trim();
  const paidParsed = trimmedPaid === "" ? null : parseMoney(trimmedPaid);
  const invalidPaid =
    showPaid &&
    paidTouched &&
    trimmedPaid !== "" &&
    (paidParsed === null || paidParsed < 0);
  const previstoShown =
    parsedValor !== null && parsedValor > 0 ? parsedValor : (task.valor ?? 0);

  const canSave = trimmedTitulo !== "" && validData && !invalidValor && !invalidPaid;

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!canSave) return;

    const nextValor =
      parsedValor !== null && parsedValor > 0 ? parsedValor : null;
    const nextTipo: TipoValor | null = nextValor !== null ? tipo : null;
    const nextPlanoId = planoId || null;
    const nextEtiquetaId = etiquetaId || null;

    updateTask(task.id, {
      titulo: trimmedTitulo,
      data,
      valor: nextValor,
      tipo: nextTipo,
      plano_id: nextPlanoId,
      etiqueta_id: nextEtiquetaId,
      // Editar só o previsto NÃO mexe no valor pago; ele muda apenas se o campo foi tocado.
      ...(showPaid && paidTouched ? { valor_pago: paidParsed } : {}),
    });
    onClose();
  }

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center">
      <div
        className="animate-fade-in fixed inset-0 z-[60] bg-scrim/32"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-task-title"
        className="animate-sheet-in relative z-[70] max-h-[90dvh] w-full max-w-[600px] overflow-y-auto rounded-t-xl bg-surface-container-low px-6 pb-[calc(1rem+env(safe-area-inset-bottom))] text-on-surface"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex justify-center py-4">
          <div
            aria-hidden="true"
            className="h-1 w-8 rounded-full bg-outline-variant"
          />
        </div>

        <h2 id="edit-task-title" className="type-title-large pb-3 text-on-surface">
          Editar item
        </h2>

        <form onSubmit={onSubmit} className="space-y-3" noValidate>
          <TextField
            id="edit-titulo"
            label="Título"
            value={titulo}
            maxLength={200}
            error={
              (submitted || titulo.length > 0) && trimmedTitulo === ""
                ? "Informe o título."
                : undefined
            }
            onChange={(event) => setTitulo(event.target.value)}
          />

          <TextField
            id="edit-data"
            type="date"
            label="Data"
            value={data}
            error={!validData ? "Informe uma data válida." : undefined}
            onChange={(event) => setData(event.target.value)}
          />

          <TextField
            id="edit-valor"
            label="Valor"
            prefix="R$"
            inputMode="decimal"
            placeholder="0,00"
            value={valorText}
            supportingText={
              discreet ? "Valores escondidos na tela" : undefined
            }
            error={invalidValor ? "Informe um valor válido." : undefined}
            onChange={(event) => setValorText(event.target.value)}
          />

          <ValueTypeSegmented
            value={tipo}
            onChange={setTipo}
            disabled={!hasValor}
          />

          {showPaid && (
            <TextField
              id="edit-valor-pago"
              label={task.tipo === "entrada" ? "Valor recebido" : "Valor pago"}
              prefix="R$"
              inputMode="decimal"
              placeholder="0,00"
              value={paidText}
              supportingText={
                <>
                  Previsto: <Money value={previstoShown} />
                </>
              }
              error={invalidPaid ? "Informe um valor válido." : undefined}
              onChange={(event) => {
                setPaidText(event.target.value);
                setPaidTouched(true);
              }}
            />
          )}

          <PlanSelectField
            id="edit-plano"
            value={planoId}
            onChange={setPlanoId}
            plans={plans}
          />

          <EtiquetaSelectField
            id="edit-etiqueta"
            value={etiquetaId}
            onChange={setEtiquetaId}
            etiquetas={etiquetas}
          />

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-4 text-primary"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!canSave}
              className="flex min-h-12 items-center justify-center py-1 disabled:pointer-events-none"
            >
              <span
                className={`state-layer type-label-large flex h-10 items-center justify-center rounded-full px-6 ${
                  !canSave
                    ? "bg-on-surface/12 text-on-surface/38"
                    : "bg-primary text-on-primary"
                }`}
              >
                Salvar
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

