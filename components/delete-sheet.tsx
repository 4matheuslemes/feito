"use client";

import { useEffect } from "react";
import type { Task } from "@/lib/types";

export type DeleteScope = "item" | "serie";

type Props = {
  task: Task;
  onClose: () => void;
  onDelete: (scope: DeleteScope) => void;
};

const actionClass =
  "flex min-h-12 w-full items-center justify-center rounded-xl px-4 text-base font-medium transition-colors active:opacity-70";

export function DeleteSheet({ task, onClose, onDelete }: Props) {
  const isSeries = task.serie_id !== null;

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-title"
        className="animate-sheet-in w-full max-w-[400px] rounded-3xl bg-surface p-4 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="delete-title" className="px-2 pt-1 text-center text-base font-semibold">
          Excluir tarefa
        </h2>
        <p className="mb-4 mt-1 px-2 text-center text-sm text-muted">
          {isSeries
            ? `“${task.titulo}” se repete. O que você quer excluir?`
            : `“${task.titulo}” será excluída.`}
        </p>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => onDelete("item")}
            className={`${actionClass} bg-danger text-white`}
          >
            {isSeries ? "Excluir só esta" : "Excluir"}
          </button>
          {isSeries && (
            <button
              type="button"
              onClick={() => onDelete("serie")}
              className={`${actionClass} bg-subtle text-danger`}
            >
              Excluir toda a série
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className={`${actionClass} bg-subtle text-fg`}
          >
            Cancelar
          </button>
        </div>
        {isSeries && (
          <p className="mt-3 text-center text-xs text-muted">
            Excluir a série remove os itens passados e futuros.
          </p>
        )}
      </div>
    </div>
  );
}

