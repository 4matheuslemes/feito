"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  DeleteIcon,
  DeleteSweepIcon,
  EditIcon,
  ScheduleIcon,
} from "@/components/icons";
import { useTasksActions, useTasksState } from "@/components/tasks-provider";
import { TextField } from "@/components/text-field";
import {
  addDaysISO,
  formatShortBR,
  isValidISODate,
  nextMondayISO,
  todayISO,
} from "@/lib/dates";
import { createClient } from "@/lib/supabase/client";
import type { Task } from "@/lib/types";

export type DeleteScope = "item" | "serie";

type Props = {
  task: Task;
  seriesCount?: number;
  onClose: () => void;
  onEdit?: () => void;
  onDelete: (scope: DeleteScope) => void;
};

export function DeleteSheet({
  task,
  seriesCount,
  onClose,
  onEdit,
  onDelete,
}: Props) {
  const { today } = useTasksState();
  const { postponeTask } = useTasksActions();
  const isSeries = task.serie_id !== null;
  const [totalInSeries, setTotalInSeries] = useState<number | null>(
    seriesCount ?? null,
  );
  const [confirmingSeries, setConfirmingSeries] = useState(false);
  const [postponing, setPostponing] = useState(false);

  const baseToday = today ?? todayISO();
  const amanhaISO = addDaysISO(baseToday, 1);
  const proximaSegundaISO = nextMondayISO(baseToday);

  const [customDate, setCustomDate] = useState<string>(task.data);
  const [dateError, setDateError] = useState<string | null>(null);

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

  useEffect(() => {
    if (!task.serie_id) return;
    let active = true;
    void createClient()
      .from("tarefas")
      .select("id", { count: "exact", head: true })
      .eq("serie_id", task.serie_id)
      .then(({ count }) => {
        if (active && typeof count === "number") {
          setTotalInSeries(count);
        }
      });
    return () => {
      active = false;
    };
  }, [task.serie_id]);

  function handlePostponeTo(targetISO: string) {
    if (!isValidISODate(targetISO)) {
      setDateError("Informe uma data válida.");
      return;
    }
    postponeTask(task.id, targetISO);
    onClose();
  }

  if (typeof document === "undefined") return null;

  if (confirmingSeries) {
    return createPortal(
      <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
        <div
          className="animate-fade-in fixed inset-0 z-[60] bg-scrim/32"
          onClick={onClose}
        />
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-series-title"
          aria-describedby="confirm-series-desc"
          className="animate-dialog-in relative z-[70] w-full max-w-[360px] rounded-xl bg-surface-container-high p-6 text-on-surface"
          onClick={(event) => event.stopPropagation()}
        >
          <h2 id="confirm-series-title" className="type-headline-small">
            Excluir toda a série?
          </h2>
          <p
            id="confirm-series-desc"
            className="type-body-medium mt-4 text-on-surface-variant"
          >
            Todos os itens da série “{task.titulo}”
            {totalInSeries !== null && totalInSeries > 0
              ? ` (${totalInSeries} ${totalInSeries === 1 ? "item" : "itens"})`
              : ""}{" "}
            serão removidos.
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-3 text-primary"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => onDelete("serie")}
              className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-3 text-error"
            >
              Excluir
            </button>
          </div>
        </div>
      </div>,
      document.body,
    );
  }

  if (postponing) {
    return createPortal(
      <div className="fixed inset-0 z-[60] flex items-end justify-center">
        <div
          className="animate-fade-in fixed inset-0 z-[60] bg-scrim/32"
          onClick={onClose}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Adiar ${task.titulo}`}
          className="animate-sheet-in relative z-[70] w-full max-w-[600px] rounded-t-xl bg-surface-container-low pb-[calc(1rem+env(safe-area-inset-bottom))]"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex justify-center py-4">
            <div
              aria-hidden="true"
              className="h-1 w-8 rounded-full bg-outline-variant"
            />
          </div>

          <div className="px-6 pb-2">
            <p className="type-title-small truncate text-on-surface-variant">
              Adiar “{task.titulo}”
            </p>
          </div>

          <button
            type="button"
            onClick={() => handlePostponeTo(amanhaISO)}
            className="state-layer flex h-14 w-full items-center justify-between gap-4 px-6 text-left text-on-surface"
          >
            <span className="type-body-large">Amanhã</span>
            <span className="type-body-small text-on-surface-variant tabular-nums">
              {formatShortBR(amanhaISO)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handlePostponeTo(proximaSegundaISO)}
            className="state-layer flex h-14 w-full items-center justify-between gap-4 px-6 text-left text-on-surface"
          >
            <span className="type-body-large">Próxima segunda</span>
            <span className="type-body-small text-on-surface-variant tabular-nums">
              {formatShortBR(proximaSegundaISO)}
            </span>
          </button>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              handlePostponeTo(customDate);
            }}
            className="mt-2 border-t border-outline-variant px-6 pt-4"
          >
            <TextField
              label="Escolher data"
              type="date"
              value={customDate}
              onChange={(event) => {
                setCustomDate(event.target.value);
                if (dateError) setDateError(null);
              }}
              error={dateError}
              containerClass="bg-surface-container-low"
            />
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="state-layer type-label-large inline-flex min-h-12 items-center justify-center rounded-full px-4 text-primary"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="state-layer type-label-large inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-6 text-on-primary"
              >
                Adiar
              </button>
            </div>
          </form>
        </div>
      </div>,
      document.body,
    );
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
        aria-label={`Opções de ${task.titulo}`}
        className="animate-sheet-in relative z-[70] w-full max-w-[600px] rounded-t-xl bg-surface-container-low pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex justify-center py-4">
          <div
            aria-hidden="true"
            className="h-1 w-8 rounded-full bg-outline-variant"
          />
        </div>

        <div className="px-6 pb-2">
          <p className="type-title-small truncate text-on-surface-variant">
            {task.titulo}
          </p>
        </div>

        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            className="state-layer flex h-14 w-full items-center gap-4 px-6 text-left text-on-surface"
          >
            <EditIcon size={24} className="shrink-0 text-on-surface" />
            <span className="type-body-large">Editar</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setPostponing(true)}
          className="state-layer flex h-14 w-full items-center gap-4 px-6 text-left text-on-surface"
        >
          <ScheduleIcon size={24} className="shrink-0 text-on-surface" />
          <span className="type-body-large">Adiar</span>
        </button>

        <button
          type="button"
          onClick={() => onDelete("item")}
          className="state-layer flex h-14 w-full items-center gap-4 px-6 text-left text-on-surface"
        >
          <DeleteIcon size={24} className="shrink-0 text-on-surface" />
          <span className="type-body-large">
            {isSeries ? "Excluir só esta" : "Excluir este item"}
          </span>
        </button>

        {isSeries && (
          <button
            type="button"
            onClick={() => setConfirmingSeries(true)}
            className="state-layer flex h-14 w-full items-center justify-between gap-4 px-6 text-left text-error"
          >
            <span className="flex items-center gap-4">
              <DeleteSweepIcon size={24} className="shrink-0 text-error" />
              <span className="type-body-large">Excluir toda a série</span>
            </span>
            {totalInSeries !== null && totalInSeries > 0 && (
              <span className="type-body-small text-error tabular-nums">
                {totalInSeries} {totalInSeries === 1 ? "item" : "itens"}
              </span>
            )}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
