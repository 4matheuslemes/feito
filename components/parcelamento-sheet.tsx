"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { PlanSelectField } from "@/components/edit-task-sheet";
import { EtiquetaSelectField } from "@/components/etiqueta-select-field";
import { Money } from "@/components/privacy-provider";
import { TextField } from "@/components/text-field";
import { useTasks } from "@/components/use-tasks";
import { isValidISODate, todayISO } from "@/lib/dates";
import {
  formatDataCompleta,
  gerarParcelas,
  totalMinimo,
} from "@/lib/installments";
import { parseMoney, roundMoney } from "@/lib/money";
import type { Parcelamento } from "@/lib/types";

function formatInitialMoney(valor: number): string {
  if (!Number.isFinite(valor) || valor <= 0) return "";
  return valor.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function Stepper({
  label,
  text,
  min,
  max,
  value,
  onChange,
  decreaseLabel,
  increaseLabel,
  supportingText,
}: {
  label: string;
  text: string;
  min: number;
  max: number;
  value: number;
  onChange: (next: number) => void;
  decreaseLabel: string;
  increaseLabel: string;
  supportingText?: string;
}) {
  return (
    <div>
      <p className="type-title-small pb-1.5 text-on-surface-variant">{label}</p>
      <div className="flex h-14 items-center justify-between rounded-xs border border-outline px-2">
        <button
          type="button"
          aria-label={decreaseLabel}
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
          className="state-layer type-title-large flex size-12 items-center justify-center rounded-full text-primary disabled:pointer-events-none disabled:text-on-surface/38"
        >
          −
        </button>
        <span
          aria-live="polite"
          className="type-title-medium text-on-surface tabular-nums"
        >
          {text}
        </span>
        <button
          type="button"
          aria-label={increaseLabel}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
          className="state-layer type-title-large flex size-12 items-center justify-center rounded-full text-primary disabled:pointer-events-none disabled:text-on-surface/38"
        >
          +
        </button>
      </div>
      {supportingText && (
        <p className="type-body-small mt-1 px-4 text-on-surface-variant">
          {supportingText}
        </p>
      )}
    </div>
  );
}

export function ParcelamentoSheet({
  parcelamento,
  onClose,
}: {
  /** Se informado, edita o parcelamento existente; caso contrário, cria um novo. */
  parcelamento?: Parcelamento;
  onClose: () => void;
}) {
  const { plans, etiquetas, tasks, today, addParcelamento, updateParcelamento } =
    useTasks();

  const isEditing = Boolean(parcelamento);
  const defaultToday = today ?? todayISO();

  const [titulo, setTitulo] = useState(parcelamento?.titulo ?? "");
  const [valorText, setValorText] = useState(() =>
    parcelamento ? formatInitialMoney(parcelamento.valor_parcela) : "",
  );
  const [total, setTotal] = useState(parcelamento?.total_parcelas ?? 1);
  const [numeroInicial, setNumeroInicial] = useState(1);
  const [dataInicial, setDataInicial] = useState(defaultToday);
  const [diaDoMes, setDiaDoMes] = useState(parcelamento?.dia_do_mes ?? 1);
  const [planoId, setPlanoId] = useState(parcelamento?.plano_id ?? "");
  const [etiquetaId, setEtiquetaId] = useState(parcelamento?.etiqueta_id ?? "");
  const [submitted, setSubmitted] = useState(false);

  const minTotal = useMemo(
    () => (parcelamento ? totalMinimo(parcelamento, tasks) : 1),
    [parcelamento, tasks],
  );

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
  const parsedValor = valorText.trim() === "" ? null : parseMoney(valorText);
  const validValor = parsedValor !== null && parsedValor > 0;
  const validData = isEditing || isValidISODate(dataInicial);
  const canSave = trimmedTitulo !== "" && validValor && validData;

  // Prévia (criação): parcelas geradas a partir da data da próxima parcela.
  const preview = (() => {
    if (isEditing || !validValor || !isValidISODate(dataInicial)) return null;
    const dia = Number(dataInicial.slice(8, 10));
    const lista = gerarParcelas({
      valor_parcela: parsedValor,
      total_parcelas: total,
      numero_inicial: numeroInicial,
      data_inicial: dataInicial,
      dia_do_mes: dia,
    });
    if (lista.length === 0) return null;
    return {
      quantidade: lista.length,
      primeira: lista[0].data,
      ultima: lista[lista.length - 1].data,
      totalValor: roundMoney(lista.reduce((soma, p) => soma + p.valor, 0)),
    };
  })();

  function changeTotal(next: number) {
    setTotal(next);
    setNumeroInicial((n) => Math.min(n, next));
  }

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!canSave || parsedValor === null) return;

    if (parcelamento) {
      updateParcelamento(parcelamento.id, {
        titulo: trimmedTitulo,
        valor_parcela: parsedValor,
        total_parcelas: total,
        dia_do_mes: diaDoMes,
        plano_id: planoId === "" ? null : planoId,
        etiqueta_id: etiquetaId === "" ? null : etiquetaId,
      });
    } else {
      addParcelamento({
        titulo: trimmedTitulo,
        valor_parcela: parsedValor,
        total_parcelas: total,
        numero_inicial: numeroInicial,
        data_inicial: dataInicial,
        dia_do_mes: Number(dataInicial.slice(8, 10)),
        plano_id: planoId === "" ? null : planoId,
        etiqueta_id: etiquetaId === "" ? null : etiquetaId,
        ativo: true,
      });
    }
    onClose();
  }

  const editDelta = parcelamento ? total - parcelamento.total_parcelas : 0;

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center">
      <div
        className="animate-fade-in fixed inset-0 z-[60] bg-scrim/32"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="parcelamento-sheet-title"
        className="animate-sheet-in relative z-[70] max-h-[90dvh] w-full max-w-[600px] overflow-y-auto rounded-t-xl bg-surface-container-low px-6 pb-[calc(1rem+env(safe-area-inset-bottom))] text-on-surface"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex justify-center py-4">
          <div
            aria-hidden="true"
            className="h-1 w-8 rounded-full bg-outline-variant"
          />
        </div>

        <h2
          id="parcelamento-sheet-title"
          className="type-title-large pb-3 text-on-surface"
        >
          {isEditing ? "Editar parcelamento" : "Novo parcelamento"}
        </h2>

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <TextField
            id="parcelamento-titulo"
            label="Título"
            placeholder="Ex.: Lava-louças"
            value={titulo}
            maxLength={120}
            error={
              (submitted || titulo.length > 0) && trimmedTitulo === ""
                ? "Informe o título."
                : undefined
            }
            onChange={(event) => setTitulo(event.target.value)}
          />

          <TextField
            id="parcelamento-valor"
            label="Valor da parcela"
            prefix="R$"
            inputMode="decimal"
            placeholder="0,00"
            value={valorText}
            error={
              (submitted || valorText.trim() !== "") && !validValor
                ? "Informe um valor válido."
                : undefined
            }
            onChange={(event) => setValorText(event.target.value)}
          />

          <Stepper
            label="Total de parcelas"
            text={total === 1 ? "1 parcela" : `${total} parcelas`}
            min={minTotal}
            max={120}
            value={total}
            onChange={changeTotal}
            decreaseLabel="Diminuir total de parcelas"
            increaseLabel="Aumentar total de parcelas"
            supportingText="Para uma dívida de uma vez só, use 1 parcela"
          />

          {isEditing ? (
            <Stepper
              label="Dia do mês"
              text={`Todo dia ${diaDoMes}`}
              min={1}
              max={31}
              value={diaDoMes}
              onChange={setDiaDoMes}
              decreaseLabel="Diminuir dia do mês"
              increaseLabel="Aumentar dia do mês"
            />
          ) : (
            <>
              <Stepper
                label="Próxima parcela a pagar"
                text={`Parcela ${numeroInicial} de ${total}`}
                min={1}
                max={total}
                value={numeroInicial}
                onChange={setNumeroInicial}
                decreaseLabel="Diminuir número da próxima parcela"
                increaseLabel="Aumentar número da próxima parcela"
              />

              <TextField
                id="parcelamento-data"
                type="date"
                label="Data da próxima parcela"
                value={dataInicial}
                error={!validData ? "Informe uma data válida." : undefined}
                onChange={(event) => setDataInicial(event.target.value)}
              />
            </>
          )}

          <PlanSelectField
            id="parcelamento-plano"
            value={planoId}
            onChange={setPlanoId}
            plans={plans}
          />

          <EtiquetaSelectField
            id="parcelamento-etiqueta"
            value={etiquetaId}
            onChange={setEtiquetaId}
            etiquetas={etiquetas}
          />

          {preview && (
            <p className="type-body-medium text-on-surface-variant tabular-nums">
              {preview.quantidade === 1
                ? `Será criada 1 parcela, em ${formatDataCompleta(preview.primeira)}, total `
                : `Serão criadas ${preview.quantidade} parcelas, de ${formatDataCompleta(preview.primeira)} a ${formatDataCompleta(preview.ultima)}, total `}
              <Money value={preview.totalValor} />
            </p>
          )}

          {isEditing && editDelta > 0 && (
            <p className="type-body-medium text-on-surface-variant">
              {editDelta === 1
                ? "Será criada 1 parcela nova."
                : `Serão criadas ${editDelta} parcelas novas.`}
            </p>
          )}
          {isEditing && editDelta < 0 && (
            <p className="type-body-medium text-on-surface-variant">
              {editDelta === -1
                ? "Será apagada 1 parcela pendente."
                : `Serão apagadas ${-editDelta} parcelas pendentes.`}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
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
