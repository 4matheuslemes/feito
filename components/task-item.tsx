"use client";

import { memo, useState } from "react";
import { Check, Repeat, Trash2 } from "lucide-react";
import { DeleteSheet, type DeleteScope } from "@/components/delete-sheet";
import type { Task } from "@/lib/types";

type Props = {
  task: Task;
  /** Texto secundário abaixo do título (ex.: data de uma tarefa atrasada). */
  meta?: string;
  showDelete?: boolean;
  onToggle: (task: Task) => void;
  onDelete?: (task: Task, scope: DeleteScope) => void;
};

function TaskItemBase({ task, meta, showDelete, onToggle, onDelete }: Props) {
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <li className="flex items-center border-b border-line last:border-b-0">
      {/* Área de toque de 44x44px; o desenho do check é menor. */}
      <button
        type="button"
        role="checkbox"
        aria-checked={task.feito}
        aria-label={`Marcar “${task.titulo}”`}
        onClick={() => onToggle(task)}
        className="group flex size-11 shrink-0 items-center justify-center"
      >
        <span
          className={`flex size-6 items-center justify-center rounded-full border-2 transition-all duration-150 group-active:scale-90 ${
            task.feito
              ? "border-accent bg-accent text-accent-fg"
              : "border-muted/60 bg-transparent text-transparent"
          }`}
        >
          <Check className="size-3.5" strokeWidth={3.5} aria-hidden="true" />
        </span>
      </button>

      <div className="min-w-0 flex-1 py-3">
        <p
          className={`break-words text-[17px] leading-snug transition-colors duration-150 ${
            task.feito ? "text-muted line-through" : "text-fg"
          }`}
        >
          {task.titulo}
        </p>
        {(meta || task.serie_id) && (
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
            {task.serie_id && <Repeat className="size-3" aria-label="Repete" />}
            {meta && <span>{meta}</span>}
          </p>
        )}
      </div>

      {showDelete && onDelete && (
        <button
          type="button"
          aria-label={`Excluir “${task.titulo}”`}
          onClick={() => setSheetOpen(true)}
          className="flex size-11 shrink-0 items-center justify-center text-muted/60 transition-colors hover:text-danger focus-visible:text-danger active:text-danger"
        >
          <Trash2 className="size-[18px]" aria-hidden="true" />
        </button>
      )}

      {sheetOpen && onDelete && (
        <DeleteSheet
          task={task}
          onClose={() => setSheetOpen(false)}
          onDelete={(scope) => {
            setSheetOpen(false);
            onDelete(task, scope);
          }}
        />
      )}
    </li>
  );
}

export const TaskItem = memo(TaskItemBase);
