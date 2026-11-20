"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ParcelamentoSheet } from "@/components/parcelamento-sheet";
import { Money } from "@/components/privacy-provider";
import { TextField } from "@/components/text-field";
import { useTasks } from "@/components/use-tasks";
import { isValidISODate, todayISO } from "@/lib/dates";
import {
  dataDaParcela,
  formatDataCompleta,
  itensDoParcelamento,
  resumo,
} from "@/lib/installments";
import { parseMoney, roundMoney } from "@/lib/money";
import type { Task } from "@/lib/types";

function formatMoneyInput(valor: number): string {
  return valor.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function ParcelaCheck({ task, label }: { task: Task; label: string }) {
  const { toggle } = useTasks();
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={task.feito}
      aria-label={label}
      onClick={() => toggle(task)}
      className="-ml-3 flex size-12 shrink-0 items-center justify-center rounded-full"
    >
      <span className="state-layer flex size-10 items-center justify-center rounded-full">
        <span
          data-checked={task.feito ? "true" : "false"}
          className={`m3-check-circle flex size-6 items-center justify-center rounded-full border-2 ${
            task.feito
              ? "border-primary bg-primary text-on-primary"
              : "border-outline bg-transparent text-transparent"
          }`}
        >
          <svg
            viewBox="0 0 20 20"
            className="size-3.5"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M4 10.5L8.2 14.5L16 5.5"
              pathLength={1}
              stroke="currentColor"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="m3-check-path"
            />
          </svg>
        </span>
      </span>
    </button>
  );
}

export function ParcelamentoDetailSheet({
  parcelamentoId,
  onClose,
}: {
  parcelamentoId: string;
  onClose: () => void;
}) {
  const { parcelamentos, tasks, today, removeParcelamento, quitarParcelamento } =
    useTasks();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [quitarOpen, setQuitarOpen] = useState(false);
  const [quitarValorText, setQuitarValorText] = useState("");
  const [quitarData, setQuitarData] = useState("");

  const parc = parcelamentos.find((item) => item.id === parcelamentoId);

  const linked = useMemo(
    () => itensDoParcelamento(parcelamentoId, tasks),
    [parcelamentoId, tasks],
  );
  const summary = useMemo(
    () => (parc ? resumo(parc, tasks) : null),
    [parc, tasks],
  );
  const rows = useMemo(() => {
    if (!parc) return [];
    const byNumber = new Map<number, Task>();
    for (const item of linked) {
      if (item.parcela_numero == null) continue;
      const atual = byNumber.get(item.parcela_numero);
      if (!atual || (!atual.feito && item.feito)) {
        byNumber.set(item.parcela_numero, item);
      }
    }
    const lista: { numero: number; data: string; valor: number; task: Task | null }[] = [];
    for (let numero = parc.numero_inicial; numero <= parc.total_parcelas; numero += 1) {
      const task = byNumber.get(numero) ?? null;
      lista.push({
        numero,
        data: task?.data || dataDaParcela(parc, numero),
        valor: task?.valor ?? parc.valor_parcela,
        task,
      });
    }
    return parc.quitado_em ? lista.filter((row) => row.task) : lista;
  }, [parc, linked]);

  // Parcelas pendentes (itens ainda não pagos): base da quitação antecipada.
  const pendingRows = useMemo(() => rows.filter((row) => row.task && !row.task.feito), [rows]);
  const pendingSum = useMemo(
    () => roundMoney(pendingRows.reduce((acc, row) => acc + row.valor, 0)),
    [pendingRows],
  );

  useEffect(() => {
    if (!parc) onClose();
  }, [parc, onClose]);

  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape" || editing) return;
      if (quitarOpen) setQuitarOpen(false);
      else if (confirmDelete) setConfirmDelete(false);
      else onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, editing, confirmDelete, quitarOpen]);

  if (typeof document === "undefined" || !parc || !summary) return null;

  function openQuitar() {
    setQuitarValorText(formatMoneyInput(pendingSum));
    setQuitarData(today ?? todayISO());
    setQuitarOpen(true);
  }

  const quitarParsed = quitarValorText.trim() === "" ? null : parseMoney(quitarValorText);
  const quitarValorValido = quitarParsed !== null && quitarParsed >= 0;
  const quitarDataValida = isValidISODate(quitarData);
  const quitarDiferenca =
    quitarParsed !== null && quitarParsed >= 0 ? roundMoney(pendingSum - quitarParsed) : null;

  function handleQuitar(event: React.FormEvent) {
    event.preventDefault();
    if (!parc || !quitarValorValido || quitarParsed === null || !quitarDataValida) return;
    quitarParcelamento(parc.id, quitarParsed, quitarData);
    setQuitarOpen(false);
  }

  function handleDelete(removePending: boolean) {
    if (!parc) return;
    removeParcelamento(parc.id, { removePending });
    setConfirmDelete(false);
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
        aria-labelledby="parcelamento-detail-title"
        className="animate-sheet-in relative z-[70] max-h-[90dvh] w-full max-w-[600px] overflow-y-auto rounded-t-xl bg-surface-container-low pb-[calc(1rem+env(safe-area-inset-bottom))] text-on-surface"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex justify-center py-4">
          <div
            aria-hidden="true"
            className="h-1 w-8 rounded-full bg-outline-variant"
          />
        </div>

        <div className="px-6 pb-2">
          <h2
            id="parcelamento-detail-title"
            className="type-title-large break-words text-on-surface"
          >
            {parc.titulo}
          </h2>
          <p className="type-body-medium mt-1 text-on-surface-variant tabular-nums">
            {summary.pagas} de {parc.total_parcelas}{" "}
            {summary.pagas === 1 ? "paga" : "pagas"}
            {summary.quitado ? " · Quitado" : null}
          </p>
          {!summary.quitado && (
            <p className="type-body-medium text-on-surface-variant tabular-nums">
              {summary.restantes === 1
                ? "Resta 1 parcela, "
                : `Restam ${summary.restantes} parcelas, `}
              <Money value={summary.valorRestante} />
            </p>
          )}
        </div>

        <ul className="mt-2">
          {parc.numero_inicial > 1 && (
            <li className="type-body-small px-6 py-2 text-on-surface-variant">
              {parc.numero_inicial === 2
                ? "A parcela 1 já estava paga."
                : `As parcelas 1 a ${parc.numero_inicial - 1} já estavam pagas.`}
            </li>
          )}
          {rows.map((row) => (
            <li
              key={row.numero}
              className="relative flex min-h-14 items-center px-6 py-2 after:absolute after:bottom-0 after:left-6 after:right-0 after:h-px after:bg-outline-variant last:after:hidden"
            >
              {row.task ? (
                <ParcelaCheck
                  task={row.task}
                  label={`Marcar parcela ${row.numero} de ${parc.total_parcelas}`}
                />
              ) : (
                <span aria-hidden="true" className="-ml-3 size-12 shrink-0" />
              )}
              <div className="min-w-0 flex-1 py-1 pl-1 pr-2">
                <p
                  className={`type-body-large ${
                    row.task?.feito
                      ? "text-on-surface-variant line-through"
                      : row.task
                        ? "text-on-surface"
                        : "text-on-surface-variant"
                  }`}
                >
                  Parcela {row.numero}
                </p>
                <p className="type-body-small text-on-surface-variant tabular-nums">
                  {row.task ? formatDataCompleta(row.data) : "Sem item na agenda"}
                </p>
              </div>
              <span className="type-label-large shrink-0 whitespace-nowrap text-on-surface-variant tabular-nums">
                <Money value={row.valor} />
              </span>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant px-6 pt-3">
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-4 text-error"
          >
            Excluir
          </button>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-4 text-primary"
            >
              Fechar
            </button>
            {!summary.quitado && pendingRows.length > 0 && (
              <button
                type="button"
                onClick={openQuitar}
                className="flex min-h-12 items-center justify-center py-1"
              >
                <span className="state-layer type-label-large flex h-10 items-center justify-center rounded-full bg-secondary-container px-4 text-on-secondary-container">
                  Quitar o restante
                </span>
              </button>
            )}
            {!summary.quitado && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="flex min-h-12 items-center justify-center py-1"
              >
                <span className="state-layer type-label-large flex h-10 items-center justify-center rounded-full bg-primary px-6 text-on-primary">
                  Editar
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {editing && (
        <ParcelamentoSheet parcelamento={parc} onClose={() => setEditing(false)} />
      )}

      {quitarOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <div
            className="animate-fade-in fixed inset-0 bg-scrim/32"
            onClick={() => setQuitarOpen(false)}
          />
          <form
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="quitar-title"
            aria-describedby="quitar-desc"
            noValidate
            onSubmit={handleQuitar}
            className="animate-dialog-in relative z-[90] max-h-[90dvh] w-full max-w-[380px] overflow-y-auto rounded-xl bg-surface-container-high p-6 text-on-surface"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 id="quitar-title" className="type-headline-small text-on-surface">
              Quitar o restante
            </h3>
            <p
              id="quitar-desc"
              className="type-body-medium mt-3 text-on-surface-variant tabular-nums"
            >
              Você deve <Money value={pendingSum} /> em {pendingRows.length}{" "}
              {pendingRows.length === 1 ? "parcela" : "parcelas"}.
            </p>

            <div className="mt-4 space-y-4">
              <TextField
                id="quitar-valor"
                label="Valor total pago"
                prefix="R$"
                inputMode="decimal"
                placeholder="0,00"
                containerClass="bg-surface-container-high"
                value={quitarValorText}
                error={!quitarValorValido ? "Informe um valor válido." : undefined}
                onChange={(event) => setQuitarValorText(event.target.value)}
              />
              <TextField
                id="quitar-data"
                type="date"
                label="Data do pagamento"
                containerClass="bg-surface-container-high"
                value={quitarData}
                error={!quitarDataValida ? "Informe uma data válida." : undefined}
                onChange={(event) => setQuitarData(event.target.value)}
              />
            </div>

            {quitarDiferenca !== null && (
              <p
                aria-live="polite"
                className={`type-title-small mt-4 tabular-nums ${
                  quitarDiferenca < 0 ? "text-error" : "text-primary"
                }`}
              >
                {quitarDiferenca < 0 ? "Acréscimo: " : "Economia: "}
                <Money value={Math.abs(quitarDiferenca)} />
              </p>
            )}

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setQuitarOpen(false)}
                className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-4 text-primary"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!quitarValorValido || !quitarDataValida}
                className="flex min-h-12 items-center justify-center py-1 disabled:pointer-events-none"
              >
                <span
                  className={`state-layer type-label-large flex h-10 items-center justify-center rounded-full px-6 ${
                    !quitarValorValido || !quitarDataValida
                      ? "bg-on-surface/12 text-on-surface/38"
                      : "bg-primary text-on-primary"
                  }`}
                >
                  Quitar
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <div
            className="animate-fade-in fixed inset-0 bg-scrim/32"
            onClick={() => setConfirmDelete(false)}
          />
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-parcelamento-title"
            aria-describedby="delete-parcelamento-desc"
            className="animate-dialog-in relative z-[90] w-full max-w-[380px] rounded-xl bg-surface-container-high p-6 text-on-surface"
            onClick={(event) => event.stopPropagation()}
          >
            <h3
              id="delete-parcelamento-title"
              className="type-headline-small text-on-surface"
            >
              Excluir parcelamento?
            </h3>
            <p
              id="delete-parcelamento-desc"
              className="type-body-medium mt-3 text-on-surface-variant"
            >
              Como deseja excluir “{parc.titulo}”?
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => handleDelete(false)}
                className="state-layer type-label-large flex min-h-12 w-full items-center justify-center rounded-full border border-outline px-4 text-center text-on-surface"
              >
                Excluir só o parcelamento
              </button>
              <button
                type="button"
                onClick={() => handleDelete(true)}
                className="state-layer type-label-large flex min-h-12 w-full items-center justify-center rounded-full bg-error-container px-4 text-center text-on-error-container"
              >
                Excluir o parcelamento e as parcelas pendentes
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="state-layer type-label-large mt-1 flex min-h-12 w-full items-center justify-center rounded-full px-4 text-primary"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
