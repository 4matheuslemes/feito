"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AddIcon, CheckIcon, CloseIcon } from "@/components/icons";
import { Money } from "@/components/privacy-provider";
import { SonhoSheet } from "@/components/sonho-sheet";
import { TagChip } from "@/components/tag-chip";
import { TextField } from "@/components/text-field";
import { useTasks } from "@/components/use-tasks";
import { formatFullBR } from "@/lib/dates";
import { progressoSonho } from "@/lib/sonhos";

function EtapaCheck({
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
      className="-ml-3 flex size-12 shrink-0 items-center justify-center rounded-full"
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

export function SonhoDetailSheet({
  sonhoId,
  onClose,
}: {
  sonhoId: string;
  onClose: () => void;
}) {
  const {
    sonhos,
    etiquetas,
    removeSonho,
    toggleSonhoRealizado,
    toggleSonhoEtapa,
    addSonhoEtapa,
    removeSonhoEtapa,
  } = useTasks();

  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newStepText, setNewStepText] = useState("");

  const sonho = sonhos.find((item) => item.id === sonhoId);

  useEffect(() => {
    if (!sonho) onClose();
  }, [sonho, onClose]);

  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape" || editing) return;
      if (confirmDelete) setConfirmDelete(false);
      else onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, editing, confirmDelete]);

  if (typeof document === "undefined" || !sonho) return null;

  const etiqueta = sonho.etiqueta_id
    ? (etiquetas.find((e) => e.id === sonho.etiqueta_id) ?? null)
    : null;
  const progresso = progressoSonho(sonho);
  const allStepsDone =
    !sonho.realizado && progresso.total > 0 && progresso.feitas === progresso.total;

  function handleAddStep(event: React.FormEvent) {
    event.preventDefault();
    if (!sonho) return;
    const trimmed = newStepText.trim();
    if (!trimmed) return;
    addSonhoEtapa(sonho, trimmed);
    setNewStepText("");
  }

  function handleDelete() {
    if (!sonho) return;
    removeSonho(sonho.id);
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
        aria-labelledby="sonho-detail-title"
        className="animate-sheet-in relative z-[70] max-h-[90dvh] w-full max-w-[600px] overflow-y-auto rounded-t-xl bg-surface-container-low pb-[calc(1rem+env(safe-area-inset-bottom))] text-on-surface"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex justify-center py-4">
          <div
            aria-hidden="true"
            className="h-1 w-8 rounded-full bg-outline-variant"
          />
        </div>

        {/* Cabeçalho e metadados */}
        <div className="px-6 pb-3">
          <h2
            id="sonho-detail-title"
            className="type-title-large break-words text-on-surface"
          >
            {sonho.titulo}
          </h2>

          {(etiqueta ||
            sonho.prazo ||
            sonho.valor_estimado !== null ||
            sonho.realizado) && (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
              {etiqueta && <TagChip etiqueta={etiqueta} />}
              {sonho.prazo && (
                <span className="type-body-medium text-on-surface-variant tabular-nums">
                  Prazo: {formatFullBR(sonho.prazo)}
                </span>
              )}
              {sonho.valor_estimado !== null && (
                <span className="type-label-large text-on-surface tabular-nums">
                  <Money value={sonho.valor_estimado} />
                </span>
              )}
            </div>
          )}

          {sonho.realizado && (
            <p className="type-body-medium mt-2 inline-flex items-center gap-1.5 text-primary tabular-nums">
              <CheckIcon size={18} className="shrink-0" />
              <span>
                {sonho.realizado_em
                  ? `Realizado em ${formatFullBR(sonho.realizado_em)}`
                  : "Realizado"}
              </span>
            </p>
          )}

          {sonho.descricao && (
            <p className="type-body-medium mt-3 whitespace-pre-wrap break-words text-on-surface-variant">
              {sonho.descricao}
            </p>
          )}

          {progresso.total > 0 && (
            <div className="mt-4">
              <div className="flex items-baseline justify-between gap-2">
                <span className="type-label-large text-on-surface-variant tabular-nums">
                  {progresso.feitas} de {progresso.total}{" "}
                  {progresso.total === 1 ? "passo" : "passos"}
                </span>
                <span className="type-body-small text-on-surface-variant tabular-nums">
                  {progresso.percentual}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={progresso.total}
                aria-valuenow={progresso.feitas}
                aria-label={`Progresso de ${sonho.titulo}`}
                className="mt-2 h-1 w-full overflow-hidden rounded-full bg-surface-container-highest"
              >
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-250 motion-reduce:transition-none"
                  style={{ width: `${progresso.percentual}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Checklist de passos */}
        <section aria-label="Passos" className="border-t border-outline-variant/60 pt-3">
          <h3 className="type-title-small px-6 pb-1 text-on-surface-variant">
            Passos
          </h3>

          {sonho.etapas.length > 0 ? (
            <ul>
              {sonho.etapas.map((etapa) => (
                <li
                  key={etapa.id}
                  className="relative flex min-h-14 items-center pl-6 pr-3 py-1 after:absolute after:bottom-0 after:left-6 after:right-0 after:h-px after:bg-outline-variant last:after:hidden"
                >
                  <EtapaCheck
                    checked={etapa.feito}
                    label={
                      etapa.feito
                        ? `Desmarcar passo ${etapa.titulo}`
                        : `Concluir passo ${etapa.titulo}`
                    }
                    onToggle={() => toggleSonhoEtapa(sonho, etapa.id)}
                  />
                  <button
                    type="button"
                    onClick={() => toggleSonhoEtapa(sonho, etapa.id)}
                    className="min-w-0 flex-1 py-2 pl-1 pr-2 text-left"
                  >
                    <span
                      className={`type-body-large break-words ${
                        etapa.feito
                          ? "text-on-surface-variant line-through"
                          : "text-on-surface"
                      }`}
                    >
                      {etapa.titulo}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Remover passo ${etapa.titulo}`}
                    onClick={() => removeSonhoEtapa(sonho, etapa.id)}
                    className="state-layer flex size-12 shrink-0 items-center justify-center rounded-full text-on-surface-variant"
                  >
                    <CloseIcon size={20} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="type-body-medium px-6 py-2 text-on-surface-variant">
              Nenhum passo cadastrado.
            </p>
          )}

          {/* Adicionar passo inline */}
          <form
            onSubmit={handleAddStep}
            className="flex items-start gap-2 px-6 pt-3 pb-4"
          >
            <TextField
              id="sonho-detail-add-step"
              label="Adicionar passo"
              placeholder="Ex.: Definir roteiro"
              maxLength={140}
              value={newStepText}
              onChange={(event) => setNewStepText(event.target.value)}
              className="min-w-0 flex-1"
            />
            <button
              type="submit"
              disabled={newStepText.trim() === ""}
              className="mt-1 flex min-h-14 shrink-0 items-center justify-center disabled:pointer-events-none"
            >
              <span
                className={`state-layer type-label-large flex h-10 items-center justify-center gap-1 rounded-full px-4 ${
                  newStepText.trim() === ""
                    ? "bg-on-surface/12 text-on-surface/38"
                    : "bg-secondary-container text-on-secondary-container"
                }`}
              >
                <AddIcon size={18} />
                <span>Adicionar</span>
              </span>
            </button>
          </form>
        </section>

        {/* Ação principal de realização / reabertura */}
        <div className="px-6 pb-4">
          {!sonho.realizado ? (
            allStepsDone ? (
              <div className="rounded-lg bg-primary-container p-4 text-on-primary-container">
                <p className="type-body-medium">
                  Todos os passos foram concluídos.
                </p>
                <button
                  type="button"
                  onClick={() => toggleSonhoRealizado(sonho)}
                  className="mt-3 flex min-h-12 w-full items-center justify-center"
                >
                  <span className="state-layer type-label-large flex h-10 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-on-primary">
                    <CheckIcon size={20} />
                    <span>Marcar como realizado</span>
                  </span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => toggleSonhoRealizado(sonho)}
                className="flex min-h-12 w-full items-center justify-center"
              >
                <span
                  className={`state-layer type-label-large flex h-10 w-full items-center justify-center gap-2 rounded-full px-6 ${
                    progresso.total === 0
                      ? "bg-primary text-on-primary"
                      : "bg-secondary-container text-on-secondary-container"
                  }`}
                >
                  <CheckIcon size={20} />
                  <span>Marcar como realizado</span>
                </span>
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={() => toggleSonhoRealizado(sonho)}
              className="flex min-h-12 w-full items-center justify-center"
            >
              <span className="state-layer type-label-large flex h-10 w-full items-center justify-center rounded-full border border-outline px-6 text-primary">
                Reabrir sonho
              </span>
            </button>
          )}
        </div>

        {/* Rodapé: Excluir, Fechar, Editar */}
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
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="flex min-h-12 items-center justify-center py-1"
            >
              <span className="state-layer type-label-large flex h-10 items-center justify-center rounded-full bg-secondary-container px-6 text-on-secondary-container">
                Editar
              </span>
            </button>
          </div>
        </div>
      </div>

      {editing && (
        <SonhoSheet sonho={sonho} onClose={() => setEditing(false)} />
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
            aria-labelledby="delete-sonho-title"
            aria-describedby="delete-sonho-desc"
            className="animate-dialog-in relative z-[90] w-full max-w-[360px] rounded-xl bg-surface-container-high p-6 text-on-surface"
            onClick={(event) => event.stopPropagation()}
          >
            <h3
              id="delete-sonho-title"
              className="type-headline-small text-on-surface"
            >
              Excluir sonho?
            </h3>
            <p
              id="delete-sonho-desc"
              className="type-body-medium mt-4 text-on-surface-variant"
            >
              “{sonho.titulo}” e seus passos serão removidos.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-3 text-primary"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-3 text-error"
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
