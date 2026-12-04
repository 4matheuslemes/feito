"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CheckIcon } from "@/components/icons";
import { TextField } from "@/components/text-field";
import { isValidISODate } from "@/lib/dates";
import {
  FIN_CATEGORIAS_SUGERIDAS,
  type FinLancamento,
  type FinLancamentoEdit,
  type FinLancamentoInput,
  type FinTipo,
} from "@/lib/financeiro";
import { parseMoney } from "@/lib/money";

function formatInitialMoney(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "";
  }
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function LancamentoSheet({
  lancamento,
  defaultDate,
  onSave,
  onClose,
}: {
  lancamento?: FinLancamento;
  defaultDate: string;
  onSave: (
    payload: FinLancamentoInput | FinLancamentoEdit,
    existingId?: string,
  ) => Promise<void> | void;
  onClose: () => void;
}) {
  const isEditing = Boolean(lancamento);

  const [tipo, setTipo] = useState<FinTipo>(lancamento?.tipo ?? "saida");
  const [titulo, setTitulo] = useState(lancamento?.titulo ?? "");
  const [valorText, setValorText] = useState(() =>
    lancamento ? formatInitialMoney(lancamento.valor) : "",
  );
  const [data, setData] = useState(lancamento?.data ?? defaultDate);
  const [categoria, setCategoria] = useState(lancamento?.categoria ?? "");
  const [observacao, setObservacao] = useState(lancamento?.observacao ?? "");
  const [pago, setPago] = useState(lancamento?.pago ?? false);
  const [valorPagoText, setValorPagoText] = useState(() => {
    if (!lancamento?.pago || lancamento.valor_pago === null) return "";
    return formatInitialMoney(lancamento.valor_pago);
  });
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
  const validData = isValidISODate(data);

  const valorPagoTrimmed = valorPagoText.trim();
  const parsedValorPago =
    valorPagoTrimmed === "" ? null : parseMoney(valorPagoTrimmed);
  const validValorPago =
    !pago ||
    valorPagoTrimmed === "" ||
    (parsedValorPago !== null && parsedValorPago >= 0);

  const canSave =
    trimmedTitulo !== "" && validValor && validData && validValorPago;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!canSave || parsedValor === null) return;

    const trimmedCat = categoria.trim();
    const trimmedObs = observacao.trim();
    const resolvedValorPago = pago
      ? parsedValorPago !== null
        ? parsedValorPago
        : parsedValor
      : null;

    const payload: FinLancamentoInput = {
      titulo: trimmedTitulo,
      tipo,
      valor: parsedValor,
      data,
      categoria: trimmedCat === "" ? null : trimmedCat,
      observacao: trimmedObs === "" ? null : trimmedObs,
      competencia:
        lancamento?.conta_fixa_id || lancamento?.financiamento_id
          ? lancamento.competencia
          : data.slice(0, 7),
      pago,
      pago_em: pago ? (lancamento?.pago_em ?? defaultDate) : null,
      valor_pago: resolvedValorPago,
    };

    await onSave(payload, lancamento?.id);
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
        aria-labelledby="lancamento-sheet-title"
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
          id="lancamento-sheet-title"
          className="type-title-large pb-3 text-on-surface"
        >
          {isEditing ? "Editar lançamento" : "Novo lançamento"}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {/* Botão segmentado M3: Saída | Entrada */}
          <div
            role="group"
            aria-label="Tipo do lançamento"
            className="grid h-12 grid-cols-2 overflow-hidden rounded-full border border-outline"
          >
            {(
              [
                { value: "saida", label: "Saída" },
                { value: "entrada", label: "Entrada" },
              ] as const
            ).map((option) => {
              const active = tipo === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTipo(option.value)}
                  className={`state-layer type-label-large flex items-center justify-center gap-2 transition-colors ${
                    option.value === "saida" ? "border-r border-outline" : ""
                  } ${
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

          <TextField
            id="fin-lanc-titulo"
            label="Título"
            placeholder={
              tipo === "entrada" ? "Ex.: Salário" : "Ex.: Supermercado"
            }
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              id="fin-lanc-valor"
              label="Valor"
              prefix="R$"
              inputMode="decimal"
              placeholder="0,00"
              value={valorText}
              required
              error={
                (submitted || valorText.trim() !== "") && !validValor
                  ? "Informe um valor maior que zero."
                  : undefined
              }
              onChange={(event) => setValorText(event.target.value)}
            />

            <TextField
              id="fin-lanc-data"
              type="date"
              label="Data"
              value={data}
              required
              error={!validData ? "Informe uma data válida." : undefined}
              onChange={(event) => setData(event.target.value)}
            />
          </div>

          {/* Categoria com chips sugeridos + campo livre */}
          <div className="space-y-2">
            <TextField
              id="fin-lanc-categoria"
              label="Categoria (opcional)"
              placeholder="Ex.: Moradia"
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
                    onClick={() => setCategoria(selected ? "" : sug)}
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

          <TextField
            id="fin-lanc-obs"
            label="Observação (opcional)"
            placeholder="Detalhes adicionais"
            multiline
            rows={2}
            maxLength={300}
            showCount
            value={observacao}
            onChange={(event) => setObservacao(event.target.value)}
          />

          {/* Toggle Já pago / Já recebido */}
          <div className="rounded-lg bg-surface-container px-4 py-2">
            <button
              type="button"
              role="switch"
              aria-checked={pago}
              onClick={() => setPago((prev) => !prev)}
              className="flex min-h-12 w-full items-center justify-between gap-4 text-left"
            >
              <span className="type-body-large text-on-surface">
                {tipo === "entrada" ? "Já recebido" : "Já pago"}
              </span>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border-2 transition-colors ${
                  pago
                    ? "border-primary bg-primary"
                    : "border-outline bg-surface-container-highest"
                }`}
              >
                <span
                  className={`inline-block rounded-full transition-transform ${
                    pago
                      ? "size-6 translate-x-6 bg-on-primary"
                      : "size-4 translate-x-1.5 bg-outline"
                  }`}
                />
              </span>
            </button>

            {pago && (
              <div className="pt-2 pb-1">
                <TextField
                  id="fin-lanc-valor-pago"
                  label={
                    tipo === "entrada"
                      ? "Valor recebido (opcional)"
                      : "Valor pago (opcional)"
                  }
                  prefix="R$"
                  inputMode="decimal"
                  placeholder={valorText || "0,00"}
                  containerClass="bg-surface-container"
                  supportingText="Deixe vazio para usar o valor previsto."
                  value={valorPagoText}
                  error={
                    (submitted || valorPagoTrimmed !== "") && !validValorPago
                      ? "Informe um valor válido."
                      : undefined
                  }
                  onChange={(event) => setValorPagoText(event.target.value)}
                />
              </div>
            )}
          </div>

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
