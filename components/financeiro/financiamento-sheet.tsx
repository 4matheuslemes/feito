"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CheckIcon } from "@/components/icons";
import { Money, usePrivacy } from "@/components/privacy-provider";
import { TextField } from "@/components/text-field";
import { formatFullBR, isValidISODate, parseISODate } from "@/lib/dates";
import {
  FIN_CATEGORIAS_SUGERIDAS,
  FIN_MAX_PARCELAS,
  dataParcelaFin,
  totalMinimoFinanciamento,
  type FinFinanciamento,
  type FinFinanciamentoEdit,
  type FinFinanciamentoInput,
  type FinLancamento,
} from "@/lib/financeiro";
import { parseMoney, roundMoney } from "@/lib/money";

const PRESETS_PARCELAS = [6, 12, 24, 36, 48, 60, 120, 360] as const;

function formatInitialMoney(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "";
  }
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function parsePositiveInt(text: string): number | null {
  const cleaned = text.trim();
  if (!/^\d+$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isSafeInteger(num) ? num : null;
}

export function FinanciamentoSheet({
  financiamento,
  lancamentos,
  defaultDate,
  onSave,
  onClose,
}: {
  financiamento?: FinFinanciamento;
  lancamentos: readonly FinLancamento[];
  defaultDate: string;
  onSave: (
    payload: FinFinanciamentoInput | FinFinanciamentoEdit,
    existingId?: string,
  ) => Promise<void> | void;
  onClose: () => void;
}) {
  const { discreet } = usePrivacy();
  const isEditing = Boolean(financiamento);

  const minTotal = useMemo(
    () =>
      financiamento
        ? totalMinimoFinanciamento(financiamento, lancamentos)
        : 1,
    [financiamento, lancamentos],
  );

  const [titulo, setTitulo] = useState(financiamento?.titulo ?? "");
  const [categoria, setCategoria] = useState(
    financiamento?.categoria ?? "Financiamento",
  );
  const [valorText, setValorText] = useState(() =>
    financiamento ? formatInitialMoney(financiamento.valor_parcela) : "",
  );
  const [totalText, setTotalText] = useState(() =>
    String(financiamento?.total_parcelas ?? 12),
  );
  const [inicioText, setInicioText] = useState(() =>
    String(financiamento?.numero_inicial ?? 1),
  );
  const [diaVencimento, setDiaVencimento] = useState(
    () =>
      financiamento?.dia_vencimento ?? parseISODate(defaultDate).getDate(),
  );
  const [diaManual, setDiaManual] = useState(isEditing);
  const [dataInicial, setDataInicial] = useState(
    () => financiamento?.data_inicial ?? defaultDate,
  );
  const [submitted, setSubmitted] = useState(false);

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
  const parsedValor = parseMoney(valorText);
  const validValor = parsedValor !== null && parsedValor > 0;

  const parsedTotal = parsePositiveInt(totalText);
  const validTotal =
    parsedTotal !== null &&
    parsedTotal >= minTotal &&
    parsedTotal <= FIN_MAX_PARCELAS;

  const parsedInicio = isEditing
    ? (financiamento?.numero_inicial ?? 1)
    : parsePositiveInt(inicioText);
  const validInicio =
    parsedInicio !== null &&
    parsedInicio >= 1 &&
    (parsedTotal === null || parsedInicio <= parsedTotal);

  const validDia = diaVencimento >= 1 && diaVencimento <= 31;
  const validData = isEditing || isValidISODate(dataInicial);

  const canSave =
    trimmedTitulo !== "" &&
    validValor &&
    validTotal &&
    validInicio &&
    validDia &&
    validData;

  const preview = (() => {
    if (
      !validValor ||
      parsedValor === null ||
      !validTotal ||
      parsedTotal === null ||
      !validInicio ||
      parsedInicio === null ||
      !isValidISODate(dataInicial)
    ) {
      return null;
    }
    const quantidade = parsedTotal - parsedInicio + 1;
    const totalEstimado = roundMoney(parsedValor * quantidade);
    const base = {
      data_inicial: dataInicial,
      numero_inicial: parsedInicio,
      dia_vencimento: diaVencimento,
    };
    const primeiraData = dataParcelaFin(base, parsedInicio);
    const ultimaData = dataParcelaFin(base, parsedTotal);
    return { quantidade, totalEstimado, primeiraData, ultimaData };
  })();

  const editDelta =
    financiamento && parsedTotal !== null
      ? parsedTotal - financiamento.total_parcelas
      : 0;

  function handleDateChange(nextDate: string) {
    setDataInicial(nextDate);
    if (!diaManual && isValidISODate(nextDate)) {
      setDiaVencimento(Number(nextDate.slice(8, 10)));
    }
  }

  function handleSelectPreset(preset: number) {
    setTotalText(String(preset));
    if (!isEditing) {
      const atualInicio = parsePositiveInt(inicioText);
      if (atualInicio !== null && atualInicio > preset) {
        setInicioText(String(preset));
      }
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (
      !canSave ||
      parsedValor === null ||
      parsedTotal === null ||
      parsedInicio === null
    ) {
      return;
    }

    const resolvedCategoria = categoria.trim() || "Financiamento";

    if (financiamento) {
      const editPayload: FinFinanciamentoEdit = {
        titulo: trimmedTitulo,
        categoria: resolvedCategoria,
        valor_parcela: parsedValor,
        total_parcelas: parsedTotal,
        dia_vencimento: diaVencimento,
      };
      await onSave(editPayload, financiamento.id);
    } else {
      const createPayload: FinFinanciamentoInput = {
        titulo: trimmedTitulo,
        categoria: resolvedCategoria,
        valor_parcela: parsedValor,
        total_parcelas: parsedTotal,
        numero_inicial: parsedInicio,
        dia_vencimento: diaVencimento,
        data_inicial: dataInicial,
        ativo: true,
      };
      await onSave(createPayload);
    }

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
        aria-labelledby="financiamento-sheet-title"
        className="animate-sheet-in relative z-[70] max-h-[90dvh] w-full max-w-[600px] overflow-y-auto rounded-t-xl bg-surface-container-low px-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-on-surface"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex justify-center py-4">
          <div
            aria-hidden="true"
            className="h-1 w-8 rounded-full bg-outline-variant"
          />
        </div>

        <h2
          id="financiamento-sheet-title"
          className="type-title-large pb-3 text-on-surface"
        >
          {isEditing ? "Editar financiamento" : "Novo financiamento"}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <TextField
            id="fin-fin-titulo"
            label="Título"
            placeholder="Ex.: Financiamento do carro, Notebook"
            value={titulo}
            maxLength={120}
            required
            error={
              (submitted || titulo.length > 0) && trimmedTitulo === ""
                ? "Informe o título."
                : undefined
            }
            onChange={(event) => setTitulo(event.target.value)}
          />

          <TextField
            id="fin-fin-valor"
            label="Valor da parcela"
            prefix="R$"
            inputMode="decimal"
            placeholder="0,00"
            value={valorText}
            required
            supportingText={
              discreet ? "Valores escondidos na tela." : undefined
            }
            error={
              (submitted || valorText.trim() !== "") && !validValor
                ? "Informe um valor maior que zero."
                : undefined
            }
            onChange={(event) => setValorText(event.target.value)}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              id="fin-fin-total"
              label="Total de parcelas"
              inputMode="numeric"
              placeholder="Ex.: 48"
              value={totalText}
              required
              supportingText={`De ${minTotal} a ${FIN_MAX_PARCELAS} parcelas.`}
              error={
                (submitted || totalText.trim() !== "") && !validTotal
                  ? `Informe entre ${minTotal} e ${FIN_MAX_PARCELAS}.`
                  : undefined
              }
              onChange={(event) =>
                setTotalText(event.target.value.replace(/[^\d]/g, ""))
              }
            />

            <TextField
              id="fin-fin-inicio"
              label="Parcela inicial"
              inputMode="numeric"
              placeholder="1"
              value={inicioText}
              disabled={isEditing}
              supportingText={
                isEditing
                  ? "Fixo após a criação."
                  : "Use > 1 se já pagou parcelas antes."
              }
              error={
                !isEditing &&
                (submitted || inicioText.trim() !== "") &&
                !validInicio
                  ? `Informe entre 1 e ${parsedTotal ?? FIN_MAX_PARCELAS}.`
                  : undefined
              }
              onChange={(event) =>
                setInicioText(event.target.value.replace(/[^\d]/g, ""))
              }
            />
          </div>

          {!isEditing && (
            <div className="flex flex-wrap gap-1.5">
              {PRESETS_PARCELAS.map((preset) => {
                const selected = parsedTotal === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleSelectPreset(preset)}
                    className={`state-layer type-label-medium inline-flex h-8 items-center rounded-sm px-3 tabular-nums ${
                      selected
                        ? "bg-secondary-container text-on-secondary-container"
                        : "border border-outline-variant text-on-surface-variant"
                    }`}
                  >
                    {preset}x
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              id="fin-fin-data-inicial"
              type="date"
              label="Data da primeira parcela"
              value={dataInicial}
              disabled={isEditing}
              supportingText={
                isEditing ? "Fixa após a criação." : undefined
              }
              error={!validData ? "Informe uma data válida." : undefined}
              onChange={(event) => handleDateChange(event.target.value)}
            />

            <div>
              <p className="type-body-small pb-1 text-on-surface-variant">
                Dia do vencimento
              </p>
              <div className="flex h-14 items-center justify-between rounded-xs border border-outline px-2">
                <button
                  type="button"
                  aria-label="Diminuir dia do vencimento"
                  disabled={diaVencimento <= 1}
                  onClick={() => {
                    setDiaManual(true);
                    setDiaVencimento((d) => Math.max(1, d - 1));
                  }}
                  className="state-layer type-title-large flex size-12 items-center justify-center rounded-full text-primary disabled:pointer-events-none disabled:text-on-surface/38"
                >
                  −
                </button>
                <span
                  aria-live="polite"
                  className="type-title-medium text-on-surface tabular-nums"
                >
                  Dia {diaVencimento}
                </span>
                <button
                  type="button"
                  aria-label="Aumentar dia do vencimento"
                  disabled={diaVencimento >= 31}
                  onClick={() => {
                    setDiaManual(true);
                    setDiaVencimento((d) => Math.min(31, d + 1));
                  }}
                  className="state-layer type-title-large flex size-12 items-center justify-center rounded-full text-primary disabled:pointer-events-none disabled:text-on-surface/38"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          {/* Categoria */}
          <div className="space-y-2">
            <TextField
              id="fin-fin-categoria"
              label="Categoria"
              placeholder="Financiamento"
              maxLength={60}
              value={categoria}
              onChange={(event) => setCategoria(event.target.value)}
            />

            <div className="flex flex-wrap gap-2">
              {FIN_CATEGORIAS_SUGERIDAS.map((sug) => {
                const selected =
                  categoria.trim().toLowerCase() === sug.toLowerCase();
                return (
                  <button
                    key={sug}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setCategoria(sug)}
                    className={`state-layer type-label-medium inline-flex h-8 items-center gap-1 rounded-sm px-3 ${
                      selected
                        ? "bg-secondary-container text-on-secondary-container"
                        : "border border-outline-variant text-on-surface-variant"
                    }`}
                  >
                    {selected && <CheckIcon size={16} />}
                    <span>{sug}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Prévia ao vivo */}
          {preview && (
            <div className="rounded-lg bg-surface-container p-4 tabular-nums">
              <div className="flex items-baseline justify-between gap-3">
                <span className="type-body-medium text-on-surface-variant">
                  {isEditing ? "Total estimado das parcelas" : "Total a gerar"}
                </span>
                <span className="type-title-medium text-on-surface">
                  <Money value={preview.totalEstimado} />
                </span>
              </div>
              <p className="type-body-small mt-1 text-on-surface-variant">
                {preview.quantidade === 1
                  ? `1 parcela em ${formatFullBR(preview.primeiraData)}.`
                  : `${preview.quantidade} parcelas (${parsedInicio} a ${parsedTotal}), de ${formatFullBR(preview.primeiraData)} até ${formatFullBR(preview.ultimaData)}.`}
              </p>
              {isEditing && editDelta > 0 && (
                <p className="type-body-small mt-1 text-primary">
                  {editDelta === 1
                    ? "Será adicionada 1 nova parcela pendente."
                    : `Serão adicionadas ${editDelta} novas parcelas pendentes.`}
                </p>
              )}
              {isEditing && editDelta < 0 && (
                <p className="type-body-small mt-1 text-error">
                  {editDelta === -1
                    ? "Será removida 1 parcela pendente."
                    : `Serão removidas ${-editDelta} parcelas pendentes.`}
                </p>
              )}
            </div>
          )}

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
