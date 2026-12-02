"use client";

import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { CloseIcon, DownloadIcon } from "@/components/icons";
import { useTasksState } from "@/components/tasks-provider";
import { useToast } from "@/components/toast";
import { todayISO } from "@/lib/dates";
import {
  buildExportJson,
  buildTasksCsv,
  deliverExportFile,
} from "@/lib/export";

export type ExportSheetProps = {
  onClose: () => void;
};

export function ExportSheet({ onClose }: ExportSheetProps) {
  const titleId = useId();
  const {
    tasks,
    plans,
    etiquetas,
    habitos,
    registros,
    recorrencias,
    parcelamentos,
    checkins,
    limites,
    sonhos,
    today,
  } = useTasksState();
  const { toast, showToast } = useToast();
  const [busy, setBusy] = useState(false);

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

  async function handleExportJson() {
    if (busy) return;
    setBusy(true);
    try {
      const dateStr = today ?? todayISO();
      const filename = `feito-${dateStr}.json`;
      const content = buildExportJson({
        tarefas: tasks,
        planos: plans,
        etiquetas,
        habitos,
        habito_registros: registros,
        recorrencias,
        parcelamentos,
        checkins,
        limites,
        sonhos,
      });
      const result = await deliverExportFile(
        content,
        filename,
        "application/json;charset=utf-8",
      );
      if (result !== "aborted") {
        showToast("Arquivo gerado");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleExportCsv() {
    if (busy) return;
    setBusy(true);
    try {
      const dateStr = today ?? todayISO();
      const filename = `feito-${dateStr}.csv`;
      const content = buildTasksCsv(tasks, plans, etiquetas, parcelamentos);
      const result = await deliverExportFile(
        content,
        filename,
        "text/csv;charset=utf-8",
      );
      if (result !== "aborted") {
        showToast("Arquivo gerado");
      }
    } finally {
      setBusy(false);
    }
  }

  if (typeof document === "undefined") return null;

  return createPortal(
    <>
      <div className="fixed inset-0 z-[60] flex items-end justify-center">
        <div
          className="animate-fade-in fixed inset-0 z-[60] bg-scrim/32"
          onClick={onClose}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className="animate-sheet-in relative z-[70] w-full max-w-[600px] rounded-t-xl bg-surface-container-high pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex justify-center pt-4 pb-2">
            <div
              aria-hidden="true"
              className="h-1 w-8 rounded-full bg-outline-variant"
            />
          </div>

          <div className="flex items-center justify-between gap-3 px-6 pb-2">
            <h2 id={titleId} className="type-title-large text-on-surface">
              Exportar dados
            </h2>
            <button
              type="button"
              aria-label="Fechar"
              onClick={onClose}
              className="state-layer -mr-2 flex size-12 items-center justify-center rounded-full text-on-surface-variant"
            >
              <CloseIcon size={24} />
            </button>
          </div>

          <p className="type-body-medium px-6 pb-4 text-on-surface-variant">
            O arquivo contém todos os seus dados, inclusive valores. Guarde em
            local seguro.
          </p>

          <div className="flex flex-col gap-3 px-6">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleExportJson()}
              className="state-layer type-label-large inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-on-primary disabled:opacity-38"
            >
              <DownloadIcon size={24} />
              <span>Exportar tudo (JSON)</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleExportCsv()}
              className="state-layer type-label-large inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-secondary-container px-6 text-on-secondary-container disabled:opacity-38"
            >
              <DownloadIcon size={24} />
              <span>Exportar itens (CSV)</span>
            </button>
          </div>
        </div>
      </div>
      {toast}
    </>,
    document.body,
  );
}
