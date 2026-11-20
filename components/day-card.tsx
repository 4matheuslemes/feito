"use client";

import { memo, useId } from "react";
import { CheckIcon, ExpandMoreIcon } from "@/components/icons";
import { TaskItem } from "@/components/task-item";
import type { DeleteScope } from "@/components/delete-sheet";
import type { Task } from "@/lib/types";

export type DayCardProps = {
  id?: string;
  title: string;
  dateLabel?: string | null;
  tone?: "default" | "primary" | "error";
  headingDateClass?: string;
  items: Task[];
  expanded: boolean;
  /** Chave devolvida em onToggle (permite um único callback estável por tela). */
  toggleKey: string;
  onToggle: (key: string) => void;
  onTaskToggle: (task: Task) => void;
  onTaskDelete: (task: Task, scope: DeleteScope) => void;
  overdueDate?: (date: string) => string;
  /** Botão de texto opcional no cabeçalho do cartão (ex.: "Adiar para hoje" em Atrasadas). */
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
  /** Pula a renderização do cartão fora da tela (content-visibility) em listas longas. */
  deferRender?: boolean;
};

function DayCardBase({
  id,
  title,
  dateLabel,
  tone = "default",
  headingDateClass,
  items,
  expanded,
  toggleKey,
  onToggle,
  onTaskToggle,
  onTaskDelete,
  overdueDate,
  actionLabel,
  onAction,
  className,
  deferRender,
}: DayCardProps) {
  const contentId = useId();

  const isToday = tone === "primary";
  const isError = tone === "error";

  const cardClass = isToday
    ? "bg-primary-container text-on-primary-container"
    : isError
      ? "bg-error-container text-on-error-container"
      : "bg-surface-container-low text-on-surface";

  const countClass = isToday
    ? "text-on-primary-container/80"
    : isError
      ? "text-on-error-container/80"
      : "text-on-surface-variant";

  const doneCount = items.filter((task) => task.feito).length;
  const totalCount = items.length;
  const allDone = totalCount > 0 && doneCount === totalCount;

  const countLabel =
    isError && doneCount === 0
      ? `${totalCount} ${totalCount === 1 ? "item" : "itens"}`
      : `${doneCount} de ${totalCount}`;

  return (
    <section
      id={id}
      aria-label={title}
      className={`rounded-lg ${cardClass} overflow-hidden ${className ?? ""}`}
      style={
        deferRender
          ? {
              contentVisibility: "auto",
              containIntrinsicSize: `auto ${expanded ? 56 + items.length * 56 : 56}px`,
            }
          : undefined
      }
    >
      <div className="flex min-h-14 items-center justify-between">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={() => onToggle(toggleKey)}
          className="state-layer flex min-h-14 min-w-0 flex-1 items-center justify-between px-4 text-left"
        >
          <span
            className={`type-title-medium flex items-center gap-2 ${
              headingDateClass ?? ""
            }`}
          >
            <span>{title}</span>
            {allDone && <CheckIcon size={18} className="shrink-0 text-primary" />}
          </span>

          <span
            className={`type-body-small flex shrink-0 items-center gap-2 tabular-nums ${countClass}`}
          >
            {dateLabel && <span>{dateLabel}</span>}
            <span>{countLabel}</span>
            <ExpandMoreIcon
              size={24}
              className={`shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                expanded ? "rotate-180" : ""
              }`}
            />
          </span>
        </button>

        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className={`state-layer type-label-large mr-1 inline-flex min-h-12 shrink-0 items-center justify-center rounded-full px-3 ${
              isError ? "text-on-error-container" : "text-primary"
            }`}
          >
            {actionLabel}
          </button>
        )}
      </div>

      <div
        id={contentId}
        aria-hidden={!expanded}
        inert={!expanded ? true : undefined}
        className={`grid transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none ${
          expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
        style={{
          transitionTimingFunction: "var(--md-ease-standard)",
        }}
      >
        <div className="overflow-hidden">
          <ul className="pb-1">
            {items.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                overdueDate={overdueDate ? overdueDate(task.data) : undefined}
                tone={tone}
                showDelete
                onToggle={onTaskToggle}
                onDelete={onTaskDelete}
              />
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function sameItems(a: Task[], b: Task[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/** Só re-renderiza quando algo do cartão muda de fato (itens comparados por identidade). */
function propsEqual(prev: DayCardProps, next: DayCardProps): boolean {
  return (
    prev.id === next.id &&
    prev.title === next.title &&
    prev.dateLabel === next.dateLabel &&
    prev.tone === next.tone &&
    prev.headingDateClass === next.headingDateClass &&
    prev.expanded === next.expanded &&
    prev.toggleKey === next.toggleKey &&
    prev.onToggle === next.onToggle &&
    prev.onTaskToggle === next.onTaskToggle &&
    prev.onTaskDelete === next.onTaskDelete &&
    prev.overdueDate === next.overdueDate &&
    prev.actionLabel === next.actionLabel &&
    prev.onAction === next.onAction &&
    prev.className === next.className &&
    prev.deferRender === next.deferRender &&
    sameItems(prev.items, next.items)
  );
}

export const DayCard = memo(DayCardBase, propsEqual);
