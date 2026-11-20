"use client";

import { memo, useState } from "react";
import { DeleteSheet, type DeleteScope } from "@/components/delete-sheet";
import { EditTaskSheet } from "@/components/edit-task-sheet";
import { MoreVertIcon } from "@/components/icons";
import { Money } from "@/components/privacy-provider";
import { TagChip } from "@/components/tag-chip";
import { TagIcon } from "@/components/tag-icons";
import { useTasksState } from "@/components/tasks-provider";
import { hasValue } from "@/lib/plans";
import type { Task } from "@/lib/types";

type Props = {
  task: Task;
  compact?: boolean;
  /** Data curta exibida à direita em body-small (itens atrasados, ex.: "ter 3"). */
  overdueDate?: string;
  /** Metadado opcional (compatibilidade com Agenda). */
  meta?: string;
  /** Tom do cartão pai para ajustar contraste das bordas e textos secundários. */
  tone?: "default" | "primary" | "error";
  showDelete?: boolean;
  seriesCount?: number;
  onToggle: (task: Task) => void;
  onDelete?: (task: Task, scope: DeleteScope) => void;
};

function TaskItemBase({
  task,
  compact = false,
  overdueDate,
  meta,
  tone = "default",
  showDelete,
  seriesCount,
  onToggle,
  onDelete,
}: Props) {
  const { etiquetas } = useTasksState();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  const etiqueta = task.etiqueta_id
    ? etiquetas.find((e) => e.id === task.etiqueta_id)
    : null;

  const showMoney = hasValue(task);
  const moneyClass =
    task.tipo === "entrada" ? "text-primary" : "text-on-surface-variant";
  // Item feito com valor pago diferente do previsto: mostra o real (e o previsto embaixo, se não compacto).
  const paidValue =
    task.feito &&
    task.valor_pago !== null &&
    task.valor_pago !== undefined &&
    task.valor_pago !== task.valor
      ? task.valor_pago
      : null;

  const uncheckedBorderClass =
    tone === "error"
      ? "border-on-error-container"
      : tone === "primary"
        ? "border-on-primary-container"
        : "border-outline";

  const titleClass = task.feito
    ? tone === "error"
      ? "line-through text-on-error-container/75"
      : tone === "primary"
        ? "line-through text-on-primary-container/75"
        : "line-through text-on-surface-variant"
    : tone === "error"
      ? "text-on-error-container"
      : tone === "primary"
        ? "text-on-primary-container"
        : "text-on-surface";

  const secondaryTextClass =
    tone === "error"
      ? "text-on-error-container"
      : tone === "primary"
        ? "text-on-primary-container"
        : "text-on-surface-variant";

  return (
    <li className="relative flex min-h-14 items-center px-4 py-2 after:absolute after:bottom-0 after:left-4 after:right-0 after:h-px after:bg-outline-variant last:after:hidden">
      {/* Alvo de toque de 48x48px, state layer circular de 40px, círculo visual de 24px com contorno de 2px */}
      <button
        type="button"
        role="checkbox"
        aria-checked={task.feito}
        aria-label={`Marcar “${task.titulo}”`}
        onClick={() => onToggle(task)}
        className="-ml-3 flex size-12 shrink-0 items-center justify-center rounded-full"
      >
        <span className="state-layer flex size-10 items-center justify-center rounded-full">
          <span
            data-checked={task.feito ? "true" : "false"}
            className={`m3-check-circle flex size-6 items-center justify-center rounded-full border-2 ${
              task.feito
                ? "border-primary bg-primary text-on-primary"
                : `${uncheckedBorderClass} bg-transparent text-transparent`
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

      <div className="min-w-0 flex-1 py-1 pl-1 pr-2">
        <p
          className={`type-body-large ${
            compact ? "truncate" : "break-words"
          } ${titleClass}`}
        >
          {task.titulo}
        </p>
        {!compact && etiqueta && (
          <div className="mt-1">
            <TagChip etiqueta={etiqueta} />
          </div>
        )}
        {!compact && meta && !overdueDate && (
          <p
            className={`type-body-small mt-0.5 tabular-nums ${secondaryTextClass}`}
          >
            {meta}
          </p>
        )}
      </div>

      {!compact && overdueDate && (
        <span
          className={`type-body-small shrink-0 pr-1 tabular-nums ${
            tone === "default" ? "text-error" : secondaryTextClass
          }`}
        >
          {overdueDate}
        </span>
      )}

      {compact && etiqueta && (
        <span
          className="shrink-0 pr-1.5"
          style={{ color: `var(--md-on-tag-${etiqueta.cor}-container)` }}
          aria-label={etiqueta.nome}
          title={etiqueta.nome}
        >
          <TagIcon name={etiqueta.icone} size={16} />
        </span>
      )}

      {showMoney && (
        <span className="flex shrink-0 flex-col items-end pr-1">
          <span
            className={`${
              compact ? "type-body-small" : "type-label-large"
            } whitespace-nowrap tabular-nums ${moneyClass}`}
          >
            <Money value={paidValue ?? task.valor} tipo={task.tipo} />
          </span>
          {!compact && paidValue !== null && (
            <span
              className={`type-body-small whitespace-nowrap tabular-nums ${secondaryTextClass}`}
            >
              previsto <Money value={task.valor} />
            </span>
          )}
        </span>
      )}

      {showDelete && onDelete && (
        <button
          type="button"
          aria-label={`Mais opções para “${task.titulo}”`}
          onClick={() => setSheetOpen(true)}
          className={`state-layer -mr-3 flex size-12 shrink-0 items-center justify-center rounded-full ${secondaryTextClass}`}
        >
          <MoreVertIcon size={24} />
        </button>
      )}

      {sheetOpen && onDelete && (
        <DeleteSheet
          task={task}
          seriesCount={seriesCount}
          onClose={() => setSheetOpen(false)}
          onEdit={() => {
            setSheetOpen(false);
            setEditOpen(true);
          }}
          onDelete={(scope) => {
            setSheetOpen(false);
            onDelete(task, scope);
          }}
        />
      )}

      {editOpen && (
        <EditTaskSheet task={task} onClose={() => setEditOpen(false)} />
      )}
    </li>
  );
}

export const TaskItem = memo(TaskItemBase);
