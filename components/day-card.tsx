"use client";

import { useId } from "react";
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
  onToggle: () => void;
  onTaskToggle: (task: Task) => void;
  onTaskDelete: (task: Task, scope: DeleteScope) => void;
  overdueDate?: (date: string) => string;
  className?: string;
  style?: React.CSSProperties;
};

export function DayCard({
  id,
  title,
  dateLabel,
  tone = "default",
  headingDateClass,
  items,
  expanded,
  onToggle,
  onTaskToggle,
  onTaskDelete,
  overdueDate,
  className,
  style,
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
      style={style}
    >
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={contentId}
        onClick={onToggle}
        className="state-layer flex h-14 w-full items-center justify-between px-4 text-left"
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

