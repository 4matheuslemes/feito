"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  PlanSelectField,
  ValueTypeSegmented,
} from "@/components/edit-task-sheet";
import { EtiquetaSelectField } from "@/components/etiqueta-select-field";
import { usePrivacy } from "@/components/privacy-provider";
import { TextField } from "@/components/text-field";
import { useTasks } from "@/components/use-tasks";
import { isValidISODate, parseISODate, todayISO } from "@/lib/dates";
import { parseMoney } from "@/lib/money";
import type { Recorrencia, TipoValor } from "@/lib/types";

function formatInitialMoney(valor: number | null): string {
  if (valor === null || !Number.isFinite(valor)) return "";
  return valor.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function ContaSheet({
  recorrencia,
  onClose,
}: {
  /** Se informada, edita a conta mensal existente; caso contrário, cria uma nova. */
  recorrencia?: Recorrencia;
  onClose: () => void;
}) {
  const {
    plans,
    etiquetas,
    today,
    addRecorrencia,
    updateRecorrencia,
    removeRecorrencia,
    toggleRecorrencia,
  } = useTasks();
  const { discreet } = usePrivacy();

  const isEditing = Boolean(recorrencia);
  const defaultToday = today || todayISO();

  const [titulo, setTitulo] = useState(recorrencia?.titulo ?? "");
  const [diaDoMes, setDiaDoMes] = useState(
    () => recorrencia?.dia_do_mes ?? parseISODate(defaultToday).getDate(),
  );
  const [valorText, setValorText] = useState(() =>
    formatInitialMoney(recorrencia?.valor ?? null),
  );
  const [tipo, setTipo] = useState<TipoValor>(recorrencia?.tipo ?? "saida");
  const [planoId, setPlanoId] = useState(recorrencia?.plano_id ?? "");
  const [etiquetaId, setEtiquetaId] = useState(recorrencia?.etiqueta_id ?? "");
  const [dataInicio, setDataInicio] = useState(
    () => recorrencia?.data_inicio ?? defaultToday,
  );
  const [dataFim, setDataFim] = useState(recorrencia?.data_fim ?? "");
  const [submitted, setSubmitted] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (showDeleteConfirm) {
          setShowDeleteConfirm(false);
        } else {
          onClose();
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, showDeleteConfirm]);

  if (typeof document === "undefined") return null;

  const trimmedTitulo = titulo.trim();
  const validDia = diaDoMes >= 1 && diaDoMes <= 31;
  const trimmedValor = valorText.trim();
  const hasValor = trimmedValor !== "";
  const parsedValor = hasValor ? parseMoney(trimmedValor) : null;
  const invalidValor = hasValor && (parsedValor === null || parsedValor <= 0);
  const validInicio = isValidISODate(dataInicio);
  const validFim = dataFim === "" || isValidISODate(dataFim);
  const validOrder =
    !validInicio || !validFim || dataFim === "" || dataFim >= dataInicio;

  const canSave =
    trimmedTitulo !== "" &&
    validDia &&
    !invalidValor &&
    validInicio &&
    validFim &&
    validOrder;

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!canSave) return;

    const nextValor =
      parsedValor !== null && parsedValor > 0 ? parsedValor : null;
    const nextTipo: TipoValor | null = nextValor !== null ? tipo : null;
    const nextPlanoId = planoId === "" ? null : planoId;
    const nextEtiquetaId = etiquetaId === "" ? null : etiquetaId;
    const nextDataFim = dataFim === "" ? null : dataFim;

    if (recorrencia) {
      updateRecorrencia(recorrencia.id, {
        titulo: trimmedTitulo,
        dia_do_mes: diaDoMes,
        valor: nextValor,
        tipo: nextTipo,
        plano_id: nextPlanoId,
        etiqueta_id: nextEtiquetaId,
        data_inicio: dataInicio,
        data_fim: nextDataFim,
      });
    } else {
      addRecorrencia({
        titulo: trimmedTitulo,
        dia_do_mes: diaDoMes,
        valor: nextValor,
        tipo: nextTipo,
        plano_id: nextPlanoId,
        etiqueta_id: nextEtiquetaId,
        data_inicio: dataInicio,
        data_fim: nextDataFim,
        ativo: true,
      });
    }
    onClose();
  }

  function handleToggleActive() {
    if (!recorrencia) return;
    toggleRecorrencia(recorrencia.id);
    onClose();
  }

  function handleConfirmDelete(removeFutureTasks: boolean) {
    if (!recorrencia) return;
    removeRecorrencia(recorrencia.id, { removeFutureTasks });
    setShowDeleteConfirm(false);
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
        aria-labelledby="conta-sheet-title"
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
          id="conta-sheet-title"
          className="type-title-large pb-3 text-on-surface"
        >
          {recorrencia ? "Editar conta mensal" : "Nova conta mensal"}
        </h2>

        <form onSubmit={onSubmit} className="space-y-3" noValidate>
          <TextField
            id="conta-titulo"
            label="Título"
            placeholder="Ex.: Aluguel, Internet, Salário"
            value={titulo}
            maxLength={120}
            error={
              (submitted || titulo.length > 0) && trimmedTitulo === ""
                ? "Informe o título da conta mensal."
                : undefined
            }
            onChange={(event) => setTitulo(event.target.value)}
          />

          {/* Dia do mês (seletor − e + de 1 a 31) */}
          <div>
            <p className="type-title-small pb-1.5 text-on-surface-variant">
              Dia do mês
            </p>
            <div className="flex h-14 items-center justify-between rounded-xs border border-outline px-2">
              <button
                type="button"
                aria-label="Diminuir dia do mês"
                disabled={diaDoMes <= 1}
                onClick={() => setDiaDoMes((d) => Math.max(1, d - 1))}
                className="state-layer type-title-large flex size-12 items-center justify-center rounded-full text-primary disabled:pointer-events-none disabled:text-on-surface/38"
              >
                −
              </button>
              <span
                aria-live="polite"
                className="type-title-medium text-on-surface tabular-nums"
              >
                Todo dia {diaDoMes}
              </span>
              <button
                type="button"
                aria-label="Aumentar dia do mês"
                disabled={diaDoMes >= 31}
                onClick={() => setDiaDoMes((d) => Math.min(31, d + 1))}
                className="state-layer type-title-large flex size-12 items-center justify-center rounded-full text-primary disabled:pointer-events-none disabled:text-on-surface/38"
              >
                +
              </button>
            </div>
          </div>

          <TextField
            id="conta-valor"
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

          <PlanSelectField
            id="conta-plano"
            value={planoId}
            onChange={setPlanoId}
            plans={plans}
          />

          <EtiquetaSelectField
            id="conta-etiqueta"
            value={etiquetaId}
            onChange={setEtiquetaId}
            etiquetas={etiquetas}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextField
              id="conta-inicio"
              type="date"
              label="Data inicial"
              value={dataInicio}
              error={
                !validInicio ? "Informe uma data inicial válida." : undefined
              }
              onChange={(event) => setDataInicio(event.target.value)}
            />

            <TextField
              id="conta-fim"
              type="date"
              label="Data final (opcional)"
              value={dataFim}
              error={
                !validFim
                  ? "Data final inválida."
                  : !validOrder
                    ? "Deve ser igual ou posterior à inicial."
                    : undefined
              }
              onChange={(event) => setDataFim(event.target.value)}
            />
          </div>

          {isEditing && recorrencia && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant pt-3">
              <button
                type="button"
                onClick={handleToggleActive}
                className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-4 text-primary"
              >
                {recorrencia.ativo ? "Pausar" : "Ativar"}
              </button>

              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-4 text-error"
              >
                Excluir
              </button>
            </div>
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

      {showDeleteConfirm && recorrencia && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <div
            className="animate-fade-in fixed inset-0 bg-scrim/32"
            onClick={() => setShowDeleteConfirm(false)}
          />
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-conta-title"
            aria-describedby="delete-conta-desc"
            className="animate-dialog-in relative z-[90] w-full max-w-[380px] rounded-xl bg-surface-container-high p-6 text-on-surface"
            onClick={(event) => event.stopPropagation()}
          >
            <h3
              id="delete-conta-title"
              className="type-headline-small text-on-surface"
            >
              Excluir conta mensal?
            </h3>
            <p
              id="delete-conta-desc"
              className="type-body-medium mt-3 text-on-surface-variant"
            >
              Como deseja excluir “{recorrencia.titulo}”?
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => handleConfirmDelete(false)}
                className="state-layer type-label-large flex min-h-12 w-full items-center justify-center rounded-full border border-outline px-4 text-center text-on-surface"
              >
                Excluir só a regra
              </button>
              <button
                type="button"
                onClick={() => handleConfirmDelete(true)}
                className="state-layer type-label-large flex min-h-12 w-full items-center justify-center rounded-full bg-error-container px-4 text-center text-on-error-container"
              >
                Excluir a regra e os itens futuros pendentes
              </button>
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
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
