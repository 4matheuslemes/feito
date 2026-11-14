"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { EtiquetaSelectField } from "@/components/etiqueta-select-field";
import { useTasks } from "@/components/use-tasks";
import { TextField } from "@/components/text-field";
import { isValidISODate, todayISO } from "@/lib/dates";
import type { Habito } from "@/lib/types";

export function HabitoSheet({
  habito,
  onClose,
}: {
  /** Se informado, edita o hábito existente; caso contrário, cria um novo. */
  habito?: Habito;
  onClose: () => void;
}) {
  const { etiquetas, today, addHabito, updateHabito, removeHabito } =
    useTasks();

  const isEditing = Boolean(habito);
  const [titulo, setTitulo] = useState(habito?.titulo ?? "");
  const [metaSemanal, setMetaSemanal] = useState(habito?.meta_semanal ?? 3);
  const [dataInicio, setDataInicio] = useState(
    () => habito?.data_inicio ?? today ?? todayISO(),
  );
  const [dataFim, setDataFim] = useState(habito?.data_fim ?? "");
  const [etiquetaId, setEtiquetaId] = useState(habito?.etiqueta_id ?? "");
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
  const validInicio = isValidISODate(dataInicio);
  const validFim = dataFim === "" || isValidISODate(dataFim);
  const validOrder =
    !validInicio || !validFim || dataFim === "" || dataFim >= dataInicio;

  const canSave =
    trimmedTitulo !== "" &&
    metaSemanal >= 1 &&
    metaSemanal <= 7 &&
    validInicio &&
    validFim &&
    validOrder;

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!canSave) return;

    const payload = {
      titulo: trimmedTitulo,
      meta_semanal: metaSemanal,
      data_inicio: dataInicio,
      data_fim: dataFim === "" ? null : dataFim,
      etiqueta_id: etiquetaId === "" ? null : etiquetaId,
      ativo: habito ? habito.ativo : true,
    };

    if (habito) {
      updateHabito(habito.id, payload);
    } else {
      addHabito(payload);
    }
    onClose();
  }

  function handleToggleArchive() {
    if (!habito) return;
    updateHabito(habito.id, { ativo: !habito.ativo });
    onClose();
  }

  function handleConfirmDelete() {
    if (!habito) return;
    removeHabito(habito.id);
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
        aria-labelledby="habito-sheet-title"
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
          id="habito-sheet-title"
          className="type-title-large pb-3 text-on-surface"
        >
          {habito ? "Editar hábito" : "Novo hábito"}
        </h2>

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <TextField
            id="habito-titulo"
            label="Título"
            placeholder="Ex.: Treinar musculação"
            value={titulo}
            maxLength={120}
            error={
              (submitted || titulo.length > 0) && trimmedTitulo === ""
                ? "Informe o título do hábito."
                : undefined
            }
            onChange={(event) => setTitulo(event.target.value)}
          />

          {/* Meta por semana (seletor − e + de 1 a 7) */}
          <div>
            <p className="type-title-small pb-1.5 text-on-surface-variant">
              Meta por semana
            </p>
            <div className="flex h-14 items-center justify-between rounded-xs border border-outline px-2">
              <button
                type="button"
                aria-label="Diminuir meta semanal"
                disabled={metaSemanal <= 1}
                onClick={() => setMetaSemanal((m) => Math.max(1, m - 1))}
                className="state-layer type-title-large flex size-12 items-center justify-center rounded-full text-primary disabled:pointer-events-none disabled:text-on-surface/38"
              >
                −
              </button>
              <span
                aria-live="polite"
                className="type-title-medium text-on-surface tabular-nums"
              >
                {metaSemanal}x por semana
              </span>
              <button
                type="button"
                aria-label="Aumentar meta semanal"
                disabled={metaSemanal >= 7}
                onClick={() => setMetaSemanal((m) => Math.min(7, m + 1))}
                className="state-layer type-title-large flex size-12 items-center justify-center rounded-full text-primary disabled:pointer-events-none disabled:text-on-surface/38"
              >
                +
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextField
              id="habito-inicio"
              type="date"
              label="Data inicial"
              value={dataInicio}
              error={!validInicio ? "Informe uma data inicial válida." : undefined}
              onChange={(event) => setDataInicio(event.target.value)}
            />

            <TextField
              id="habito-fim"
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

          <EtiquetaSelectField
            id="habito-etiqueta"
            value={etiquetaId}
            onChange={setEtiquetaId}
            etiquetas={etiquetas}
          />

          {isEditing && habito && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant pt-3">
              <button
                type="button"
                onClick={handleToggleArchive}
                className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-4 text-primary"
              >
                {habito.ativo ? "Arquivar" : "Reativar"}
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

      {showDeleteConfirm && habito && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <div
            className="animate-fade-in fixed inset-0 bg-scrim/32"
            onClick={() => setShowDeleteConfirm(false)}
          />
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-habito-title"
            aria-describedby="delete-habito-desc"
            className="animate-dialog-in relative z-[90] w-full max-w-[360px] rounded-xl bg-surface-container-high p-6 text-on-surface"
            onClick={(event) => event.stopPropagation()}
          >
            <h3
              id="delete-habito-title"
              className="type-headline-small text-on-surface"
            >
              Excluir hábito?
            </h3>
            <p
              id="delete-habito-desc"
              className="type-body-medium mt-3 text-on-surface-variant"
            >
              O hábito “{habito.titulo}” e todos os seus registros serão
              apagados. Essa ação não pode ser desfeita.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-4 text-primary"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-4 text-error"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
