"use client";

import { memo, useId } from "react";
import type { DeleteScope } from "@/components/delete-sheet";
import { CheckIcon, ExpandMoreIcon } from "@/components/icons";
import { TaskItem } from "@/components/task-item";
import {
  DAY_NAMES,
  formatDateRange,
  parseISODate,
} from "@/lib/dates";
import type { Task } from "@/lib/types";

export type DayGroup = {
  date: string;
  items: Task[];
};

export type AgendaWeekProps = {
  id?: string;
  weekStart: string;
  weekEnd: string;
  days: DayGroup[];
  allTasks: Task[];
  expanded: boolean;
  onToggle: (weekStart: string) => void;
  onTaskToggle: (task: Task) => void;
  onTaskDelete: (task: Task, scope: DeleteScope) => void;
  today?: string;
  tomorrow?: string;
};

function AgendaWeekBase({
  id,
  weekStart,
  weekEnd,
  days,
  allTasks,
  expanded,
  onToggle,
  onTaskToggle,
  onTaskDelete,
  today,
  tomorrow,
}: AgendaWeekProps) {
  const generatedId = useId();
  const weekId = id ?? `agenda-week-${weekStart}-${generatedId}`;
  const contentId = `${weekId}-content`;

  const isCurrentWeek = Boolean(
    today && weekStart <= today && today <= weekEnd,
  );

  const pendingCount = allTasks.filter((t) => !t.feito).length;
  const weekRange = formatDateRange(weekStart, weekEnd);

  return (
    <section
      id={weekId}
      className="overflow-hidden rounded-xl bg-surface-container-low text-on-surface"
    >
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={contentId}
        onClick={() => onToggle(weekStart)}
        className="state-layer flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2.5 text-left"
      >
        <div className="min-w-0 flex-1">
          <h3
            className={`type-title-small truncate ${
              isCurrentWeek ? "text-primary" : "text-on-surface"
            }`}
          >
            {weekRange}
          </h3>
          <div className="mt-0.5 flex items-center gap-1">
            {pendingCount === 0 ? (
              <>
                <CheckIcon size={16} className="shrink-0 text-primary" />
                <span className="type-body-small text-primary">Tudo feito</span>
              </>
            ) : (
              <span className="type-body-small text-on-surface-variant tabular-nums">
                {pendingCount === 1 ? "1 pendente" : `${pendingCount} pendentes`}
              </span>
            )}
          </div>
        </div>

        <ExpandMoreIcon
          size={24}
          className={`shrink-0 text-on-surface-variant transition-transform duration-200 motion-reduce:transition-none ${
            expanded ? "rotate-180" : ""
          }`}
        />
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
          <div className="space-y-4 px-2 pb-3 pt-1">
            {days.map(({ date, items }) => {
              if (items.length === 0) return null;
              const isToday = date === today;
              const isTomorrow = date === tomorrow;
              const d = parseISODate(date);
              const weekdayName = DAY_NAMES[d.getDay()].split("-")[0];
              const dayLabel = `${weekdayName}, ${d.getDate()}`;

              return (
                <div key={date} id={`agenda-day-${date}`} className="space-y-1">
                  <div className="flex items-center gap-2 px-3 pt-1">
                    <span className="type-body-medium font-medium text-on-surface-variant">
                      {dayLabel}
                    </span>
                    {isToday && (
                      <span className="rounded-full bg-primary-container px-2 py-0.5 type-label-small font-medium text-on-primary-container">
                        Hoje
                      </span>
                    )}
                    {isTomorrow && (
                      <span className="type-body-small text-on-surface-variant/80">
                        Amanhã
                      </span>
                    )}
                  </div>

                  <ul className="divide-y divide-outline-variant/40">
                    {items.map((task) => (
                      <TaskItem
                        key={task.id}
                        task={task}
                        compact
                        onToggle={onTaskToggle}
                        onDelete={onTaskDelete}
                        showDelete
                      />
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

export const AgendaWeek = memo(AgendaWeekBase);

