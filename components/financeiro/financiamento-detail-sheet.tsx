"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { EditIcon, M3Spinner } from "@/components/icons";
import { Money } from "@/components/privacy-provider";
import { TextField } from "@/components/text-field";
import { formatFullBR, isValidISODate } from "@/lib/dates";
import {
  resumoFinanciamento,
  valorEfetivoFin,
  type FinFinanciamento,
  type FinLancamento,
} from "@/lib/financeiro";
import { parseMoney, roundMoney } from "@/lib/money";

const INITIAL_VISIBLE_PARCELAS = 36;

function formatMoneyInput(value: number): string {
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function ParcelaCheckCircle({
  checked,
  label,
  onToggle,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className="-ml-2 flex size-12 shrink-0 items-center justify-center rounded-full"
    >
      <span className="state-layer flex size-10 items-center justify-center rounded-full">
        <span
          data-checked={checked ? "true" : "false"}
          className={`m3-check-circle flex size-6 items-center justify-center rounded-full border-2 ${
            checked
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

export function FinanciamentoDetailSheet({
  financiamento,
  lancamentos,
  today,
  modalSuspended = false,
  onTogglePago,
  onEditParcela,
  onEditFinanciamento,
  onQuitar,
  onDelete,
  onClose,
}: {
  financiamento: FinFinanciamento;
  lancamentos: readonly FinLancamento[];
  today: string;
  modalSuspended?: boolean;
  onTogglePago: (item: FinLancamento) => Promise<void> | void;
  onEditParcela: (item: FinLancamento) => void;
  onEditFinanciamento: (fin: FinFinanciamento) => void;
  onQuitar: (
    id: string,
    valorPago: number,
    dataISO: string,
  ) => Promise<boolean>;
  onDelete: (id: string, removerPendentes: boolean) => Promise<void> | void;
  onClose: () => void;
}) {
  const [quitarOpen, setQuitarOpen] = useState(false);
  const [quitarValorText, setQuitarValorText] = useState("");
  const [quitarData, setQuitarData] = useState(today);
  const [quitarBusy, setQuitarBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [filtroParcelas, setFiltroParcelas] = useState<
    "todas" | "pendentes" | "pagas"
  >("todas");
  const [mostrarTodas, setMostrarTodas] = useState(false);

  const resumo = useMemo(
    () => resumoFinanciamento(financiamento, lancamentos),
    [financiamento, lancamentos],
  );

  const parcelas = useMemo(() => {
    return lancamentos
      .filter((item) => item.financiamento_id === financiamento.id)
      .sort((a, b) => {
        const na = a.parcela_numero ?? Number.MAX_SAFE_INTEGER;
        const nb = b.parcela_numero ?? Number.MAX_SAFE_INTEGER;
        if (na !== nb) return na - nb;
        if (a.data !== b.data) return a.data < b.data ? -1 : 1;
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      });
  }, [financiamento.id, lancamentos]);

  const parcelasFiltradas = useMemo(() => {
    if (filtroParcelas === "pendentes") {
      return parcelas.filter((item) => !item.pago);
    }
    if (filtroParcelas === "pagas") {
      return parcelas.filter((item) => item.pago);
    }
    return parcelas;
  }, [parcelas, filtroParcelas]);

  const visiveis = mostrarTodas
    ? parcelasFiltradas
    : parcelasFiltradas.slice(0, INITIAL_VISIBLE_PARCELAS);
  const restantesOcultas = parcelasFiltradas.length - visiveis.length;

  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape" || modalSuspended) return;
      if (confirmDelete) {
        setConfirmDelete(false);
      } else if (quitarOpen) {
        setQuitarOpen(false);
      } else {
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, confirmDelete, quitarOpen, modalSuspended]);

  if (typeof document === "undefined") return null;

  const progressoRatio = resumo.quitado
    ? 1
    : resumo.totalGeradas > 0
      ? Math.min(1, resumo.parcelasPagas / resumo.totalGeradas)
      : 0;
  const progressoPct = Math.round(progressoRatio * 100);

  function openQuitarForm() {
    setQuitarValorText(formatMoneyInput(resumo.valorRestante));
    setQuitarData(today);
    setQuitarOpen(true);
  }

  const quitarParsed =
    quitarValorText.trim() === "" ? null : parseMoney(quitarValorText);
  const quitarValorValido = quitarParsed !== null && quitarParsed >= 0;
  const quitarDataValida = isValidISODate(quitarData);
  const quitarDiferenca =
    quitarValorValido && quitarParsed !== null
      ? roundMoney(resumo.valorRestante - quitarParsed)
      : null;

  async function handleConfirmQuitar(event: React.FormEvent) {
    event.preventDefault();
    if (
      quitarBusy ||
      !quitarValorValido ||
      quitarParsed === null ||
      !quitarDataValida
    ) {
      return;
    }
    setQuitarBusy(true);
    const ok = await onQuitar(financiamento.id, quitarParsed, quitarData);
    setQuitarBusy(false);
    if (ok) {
      setQuitarOpen(false);
    }
  }

  async function handleConfirmDelete(removerPendentes: boolean) {
    setConfirmDelete(false);
    onClose();
    await onDelete(financiamento.id, removerPendentes);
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
        aria-labelledby="fin-detail-title"
        className="animate-sheet-in relative z-[70] max-h-[90dvh] w-full max-w-[640px] overflow-y-auto rounded-t-xl bg-surface-container-low pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-on-surface"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex justify-center py-4">
          <div
            aria-hidden="true"
            className="h-1 w-8 rounded-full bg-outline-variant"
          />
        </div>

        {/* Cabeçalho */}
        <div className="px-6 pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="fin-detail-title"
              className="type-title-large break-words text-on-surface"
            >
              {financiamento.titulo}
            </h2>
            {resumo.quitado && (
              <span className="type-label-medium inline-flex h-6 items-center rounded-full bg-primary-container px-2.5 text-on-primary-container">
                Quitado
              </span>
            )}
          </div>
          <p className="type-body-small mt-1 text-on-surface-variant tabular-nums">
            {financiamento.categoria ?? "Financiamento"} · Todo dia{" "}
            {financiamento.dia_vencimento}
            {financiamento.quitado_em
              ? ` · Quitado em ${formatFullBR(financiamento.quitado_em)}`
              : ""}
          </p>

          {/* Resumo financeiro */}
          <div className="mt-4 space-y-3 rounded-lg bg-surface-container p-4 tabular-nums">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="type-body-small text-on-surface-variant">
                  Valor pago
                </p>
                <p className="type-title-medium text-on-surface">
                  <Money value={resumo.valorPago} />
                </p>
              </div>
              <div>
                <p className="type-body-small text-on-surface-variant">
                  Saldo restante
                </p>
                <p className="type-title-medium text-on-surface">
                  <Money value={resumo.valorRestante} />
                </p>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="type-body-small text-on-surface-variant">
                  {resumo.quitado
                    ? `${financiamento.total_parcelas} de ${financiamento.total_parcelas} concluídas`
                    : `${resumo.parcelasPagas} de ${resumo.totalGeradas} parcelas pagas`}
                </span>
                <span className="type-label-medium text-on-surface-variant">
                  {progressoPct}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-highest">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${progressoPct}%` }}
                />
              </div>
            </div>

            {resumo.economia > 0 && (
              <div className="flex items-center justify-between gap-2 border-t border-outline-variant pt-2.5">
                <span className="type-body-small text-on-surface-variant">
                  Economia em descontos
                </span>
                <span className="type-label-large text-primary">
                  <Money value={resumo.economia} />
                </span>
              </div>
            )}
          </div>

          {/* Botão e sub-formulário inline de Quitação antecipada */}
          {!resumo.quitado && resumo.parcelasPendentes > 0 && (
            <div className="mt-4">
              {!quitarOpen ? (
                <button
                  type="button"
                  onClick={openQuitarForm}
                  className="state-layer type-label-large flex min-h-12 w-full items-center justify-center rounded-full bg-secondary-container px-5 text-on-secondary-container"
                >
                  Quitação antecipada
                </button>
              ) : (
                <form
                  onSubmit={handleConfirmQuitar}
                  noValidate
                  className="space-y-3 rounded-lg bg-surface-container-high p-4"
                >
                  <div>
                    <h3 className="type-title-medium text-on-surface">
                      Quitação antecipada
                    </h3>
                    <p className="type-body-small mt-0.5 text-on-surface-variant tabular-nums">
                      Restam {resumo.parcelasPendentes}{" "}
                      {resumo.parcelasPendentes === 1
                        ? "parcela"
                        : "parcelas"}{" "}
                      somando <Money value={resumo.valorRestante} />.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <TextField
                      id="fin-quitar-valor"
                      label="Valor de quitação"
                      prefix="R$"
                      inputMode="decimal"
                      placeholder="0,00"
                      containerClass="bg-surface-container-high"
                      value={quitarValorText}
                      error={
                        !quitarValorValido
                          ? "Informe um valor válido."
                          : undefined
                      }
                      onChange={(event) =>
                        setQuitarValorText(event.target.value)
                      }
                    />
                    <TextField
                      id="fin-quitar-data"
                      type="date"
                      label="Data da quitação"
                      containerClass="bg-surface-container-high"
                      value={quitarData}
                      error={
                        !quitarDataValida ? "Informe uma data válida." : undefined
                      }
                      onChange={(event) => setQuitarData(event.target.value)}
                    />
                  </div>

                  {quitarDiferenca !== null && (
                    <p
                      aria-live="polite"
                      className={`type-title-small tabular-nums ${
                        quitarDiferenca < 0
                          ? "text-error"
                          : quitarDiferenca > 0
                            ? "text-primary"
                            : "text-on-surface-variant"
                      }`}
                    >
                      {quitarDiferenca > 0 ? (
                        <>
                          Economia estimada:{" "}
                          <Money value={quitarDiferenca} />
                        </>
                      ) : quitarDiferenca < 0 ? (
                        <>
                          Acréscimo sobre o saldo:{" "}
                          <Money value={Math.abs(quitarDiferenca)} />
                        </>
                      ) : (
                        "Sem desconto sobre o saldo restante."
                      )}
                    </p>
                  )}

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={quitarBusy}
                      onClick={() => setQuitarOpen(false)}
                      className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-4 text-primary"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={
                        quitarBusy || !quitarValorValido || !quitarDataValida
                      }
                      className="flex min-h-12 items-center justify-center py-1 disabled:pointer-events-none"
                    >
                      <span
                        className={`state-layer type-label-large flex h-10 items-center justify-center gap-2 rounded-full px-5 ${
                          quitarBusy || !quitarValorValido || !quitarDataValida
                            ? "bg-on-surface/12 text-on-surface/38"
                            : "bg-primary text-on-primary"
                        }`}
                      >
                        {quitarBusy && <M3Spinner size={18} />}
                        <span>Confirmar quitação</span>
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Filtros de parcelas */}
        <div className="flex items-center justify-between gap-2 border-y border-outline-variant px-6 py-2">
          <span className="type-title-small text-on-surface">Parcelas</span>
          <div className="flex gap-1.5" role="group" aria-label="Filtrar parcelas">
            {(
              [
                { id: "todas", label: `Todas (${parcelas.length})` },
                { id: "pendentes", label: `Pendentes (${resumo.parcelasPendentes})` },
                { id: "pagas", label: `Pagas (${resumo.parcelasPagas})` },
              ] as const
            ).map((opt) => {
              const active = filtroParcelas === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setFiltroParcelas(opt.id);
                    setMostrarTodas(false);
                  }}
                  className={`state-layer type-label-medium inline-flex h-8 items-center rounded-sm px-2.5 tabular-nums ${
                    active
                      ? "bg-secondary-container text-on-secondary-container"
                      : "border border-outline-variant text-on-surface-variant"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Lista de parcelas */}
        {financiamento.numero_inicial > 1 && (
          <p className="type-body-small border-b border-outline-variant px-6 py-2 text-on-surface-variant">
            {financiamento.numero_inicial === 2
              ? "A parcela 1 já estava paga antes do cadastro."
              : `As parcelas 1 a ${financiamento.numero_inicial - 1} já estavam pagas antes do cadastro.`}
          </p>
        )}

        {visiveis.length === 0 ? (
          <p className="type-body-medium px-6 py-6 text-center text-on-surface-variant">
            Nenhuma parcela encontrada nesse filtro.
          </p>
        ) : (
          <ul className="divide-y divide-outline-variant">
            {visiveis.map((parcela) => {
              const efetivo = valorEfetivoFin(parcela);
              const temDiferenca =
                parcela.pago &&
                parcela.valor_pago !== null &&
                parcela.valor_pago !== parcela.valor;

              return (
                <li
                  key={parcela.id}
                  className="flex min-h-14 items-center gap-1 px-6 py-1.5"
                >
                  <ParcelaCheckCircle
                    checked={parcela.pago}
                    label={`Marcar “${parcela.titulo}” como ${
                      parcela.pago ? "pendente" : "paga"
                    }`}
                    onToggle={() => void onTogglePago(parcela)}
                  />

                  <div className="min-w-0 flex-1 py-1 pr-2">
                    <p
                      className={`type-body-large truncate ${
                        parcela.pago
                          ? "text-on-surface-variant line-through"
                          : "text-on-surface"
                      }`}
                    >
                      {parcela.titulo}
                    </p>
                    <p className="type-body-small text-on-surface-variant tabular-nums">
                      {formatFullBR(parcela.data)}
                      {parcela.pago && parcela.pago_em
                        ? ` · Pago em ${formatFullBR(parcela.pago_em)}`
                        : ""}
                    </p>
                  </div>

                  <div className="shrink-0 text-right tabular-nums">
                    <span className="type-label-large block text-on-surface">
                      <Money value={efetivo} />
                    </span>
                    {temDiferenca && (
                      <span className="type-body-small block text-on-surface-variant">
                        previsto <Money value={parcela.valor} />
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    aria-label={`Editar “${parcela.titulo}”`}
                    onClick={() => onEditParcela(parcela)}
                    className="state-layer -mr-2 flex size-12 shrink-0 items-center justify-center rounded-full text-on-surface-variant"
                  >
                    <EditIcon size={20} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {restantesOcultas > 0 && (
          <div className="border-t border-outline-variant px-6 py-2 text-center">
            <button
              type="button"
              onClick={() => setMostrarTodas(true)}
              className="state-layer type-label-large inline-flex min-h-12 items-center justify-center rounded-full px-4 text-primary tabular-nums"
            >
              Mostrar todas ({parcelasFiltradas.length})
            </button>
          </div>
        )}

        {/* Rodapé de ações */}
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

            {!resumo.quitado && (
              <button
                type="button"
                onClick={() => onEditFinanciamento(financiamento)}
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

      {/* Diálogo de confirmação de exclusão */}
      {confirmDelete && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <div
            className="animate-fade-in fixed inset-0 bg-scrim/32"
            onClick={() => setConfirmDelete(false)}
          />
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="fin-delete-fin-title"
            aria-describedby="fin-delete-fin-desc"
            className="animate-dialog-in relative z-[90] w-full max-w-[380px] rounded-xl bg-surface-container-high p-6 text-on-surface"
            onClick={(event) => event.stopPropagation()}
          >
            <h3
              id="fin-delete-fin-title"
              className="type-headline-small text-on-surface"
            >
              Excluir financiamento
            </h3>
            <p
              id="fin-delete-fin-desc"
              className="type-body-medium mt-3 text-on-surface-variant"
            >
              Como deseja excluir “{financiamento.titulo}”? Parcelas já pagas
              permanecem no histórico.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => void handleConfirmDelete(false)}
                className="state-layer type-label-large flex min-h-12 w-full items-center justify-center rounded-full border border-outline px-4 text-center text-on-surface"
              >
                Excluir só o financiamento
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete(true)}
                className="state-layer type-label-large flex min-h-12 w-full items-center justify-center rounded-full bg-error-container px-4 text-center text-on-error-container"
              >
                Excluir financiamento e parcelas pendentes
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
