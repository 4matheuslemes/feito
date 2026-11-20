"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CloseIcon } from "@/components/icons";
import { Money } from "@/components/privacy-provider";
import { TagChip } from "@/components/tag-chip";
import { TaskItem } from "@/components/task-item";
import { TextField } from "@/components/text-field";
import { useTasks } from "@/components/use-tasks";
import { formatMonthLabelBR, gastosDoMes } from "@/lib/gastos";
import { formatMoney, parseMoney } from "@/lib/money";

export type GastoEtiquetaSheetProps = {
  etiquetaId: string | null;
  mesISO: string;
  onClose: () => void;
};

export function GastoEtiquetaSheet({
  etiquetaId,
  mesISO,
  onClose,
}: GastoEtiquetaSheetProps) {
  const titleId = useId();
  const {
    tasks,
    etiquetas,
    limites,
    toggle,
    remove,
    setLimite,
    removeLimite,
  } = useTasks();

  const linha = useMemo(() => {
    const todas = gastosDoMes(tasks, etiquetas, mesISO);
    return todas.find((l) => l.etiquetaId === etiquetaId) ?? null;
  }, [tasks, etiquetas, mesISO, etiquetaId]);

  const etiqueta = useMemo(
    () =>
      etiquetaId
        ? (etiquetas.find((e) => e.id === etiquetaId) ?? null)
        : null,
    [etiquetas, etiquetaId],
  );

  const limiteAtual = useMemo(
    () =>
      etiquetaId
        ? (limites.find((l) => l.etiqueta_id === etiquetaId) ?? null)
        : null,
    [limites, etiquetaId],
  );

  const [valorInput, setValorInput] = useState(() =>
    limiteAtual
      ? formatMoney(limiteAtual.valor_mensal).replace(/^R\$\s*/, "")
      : "",
  );
  const [error, setError] = useState<string | null>(null);

  // Conta ocorrências por série para o menu de exclusão do TaskItem
  const seriesCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const task of tasks) {
      if (task.serie_id) {
        counts.set(task.serie_id, (counts.get(task.serie_id) ?? 0) + 1);
      }
    }
    return counts;
  }, [tasks]);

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

  function handleSaveLimite(event: React.FormEvent) {
    event.preventDefault();
    if (!etiquetaId) return;
    const parsed = parseMoney(valorInput);
    if (parsed === null || !(parsed > 0)) {
      setError("Informe um valor maior que zero.");
      return;
    }
    setError(null);
    setLimite(etiquetaId, parsed);
  }

  function handleRemoveLimite() {
    if (!etiquetaId) return;
    removeLimite(etiquetaId);
    setValorInput("");
    setError(null);
  }

  const itens = linha?.itens ?? [];
  const pago = linha?.pago ?? 0;
  const previsto = linha?.previsto ?? 0;
  const total = linha?.total ?? 0;

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center">
      <div
        className="animate-fade-in fixed inset-0 z-[60] bg-scrim/32"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="animate-sheet-in relative z-[70] max-h-[90dvh] w-full max-w-[600px] overflow-y-auto rounded-t-xl bg-surface-container-low pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex justify-center pt-4 pb-2">
          <div
            aria-hidden="true"
            className="h-1 w-8 rounded-full bg-outline-variant"
          />
        </div>

        {/* Cabeçalho da folha */}
        <div className="flex items-center justify-between gap-3 px-6 pb-3">
          <div className="min-w-0">
            <div id={titleId} className="flex items-center gap-2">
              {etiqueta ? (
                <TagChip etiqueta={etiqueta} size="lg" />
              ) : (
                <span className="type-title-medium text-on-surface">
                  Sem etiqueta
                </span>
              )}
            </div>
            <p className="type-body-small mt-1 text-on-surface-variant">
              {formatMonthLabelBR(mesISO)} · Total{" "}
              <Money value={total} className="tabular-nums" /> (Pago{" "}
              <Money value={pago} className="tabular-nums" />, previsto{" "}
              <Money value={previsto} className="tabular-nums" />)
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar"
            onClick={onClose}
            className="state-layer -mr-2 flex size-12 shrink-0 items-center justify-center rounded-full text-on-surface-variant"
          >
            <CloseIcon size={24} />
          </button>
        </div>

        {/* Definir limite mensal (somente quando há etiqueta) */}
        {etiquetaId !== null && (
          <form
            onSubmit={handleSaveLimite}
            className="mx-4 mb-4 rounded-lg bg-surface-container p-4"
          >
            <p className="type-title-small mb-3 text-on-surface">
              Definir limite mensal
            </p>
            <TextField
              label="Limite mensal"
              prefix="R$"
              inputMode="decimal"
              placeholder="0,00"
              value={valorInput}
              onChange={(event) => {
                setValorInput(event.target.value);
                if (error) setError(null);
              }}
              error={error}
              containerClass="bg-surface-container"
            />
            <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
              {limiteAtual && (
                <button
                  type="button"
                  onClick={handleRemoveLimite}
                  className="state-layer inline-flex h-12 items-center justify-center rounded-full px-4 type-label-large text-error"
                >
                  Remover limite
                </button>
              )}
              <button
                type="submit"
                className="state-layer inline-flex h-12 items-center justify-center rounded-full bg-primary px-6 type-label-large text-on-primary"
              >
                Salvar limite
              </button>
            </div>
          </form>
        )}

        {/* Lista dos itens daquela etiqueta no mês */}
        <div className="px-4">
          <p className="type-title-small px-2 pb-2 text-on-surface-variant">
            Itens no mês ({itens.length})
          </p>
          {itens.length === 0 ? (
            <p className="type-body-medium px-2 py-4 text-on-surface-variant">
              Nenhum item nesta etiqueta neste mês.
            </p>
          ) : (
            <ul className="overflow-hidden rounded-lg bg-surface-container">
              {itens.map((task) => {
                const dataCurta = `${task.data.slice(8, 10)}/${task.data.slice(5, 7)}`;
                return (
                  <TaskItem
                    key={task.id}
                    task={task}
                    compact
                    meta={dataCurta}
                    showDelete
                    seriesCount={
                      task.serie_id
                        ? (seriesCounts.get(task.serie_id) ?? 1)
                        : 1
                    }
                    onToggle={toggle}
                    onDelete={remove}
                  />
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
