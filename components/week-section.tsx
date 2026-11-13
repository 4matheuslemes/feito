"use client";

import { memo, useId } from "react";
import type { DeleteScope } from "@/components/delete-sheet";
import { DayCard } from "@/components/day-card";
import { ExpandMoreIcon } from "@/components/icons";
import { Money } from "@/components/privacy-provider";
import { WeekSummary } from "@/components/week-summary";
import { formatDateRange, formatLongBR, parseISODate } from "@/lib/dates";
import type { MoneySummary, PlanProjection } from "@/lib/plans";
import type { Task } from "@/lib/types";

const SHORT_WEEKDAYS = [
  "dom",
  "seg",
  "ter",
  "qua",
  "qui",
  "sex",
  "sáb",
] as const;

function formatShortWeekdayDay(iso: string): string {
  const d = parseISODate(iso);
  return `${SHORT_WEEKDAYS[d.getDay()]} ${d.getDate()}`;
}

export type DayEntry = {
  date: string;
  items: Task[];
  doneCount: number;
  totalCount: number;
  hasUnfinishedOverdue: boolean;
};

export type WeekSectionProps = {
  id?: string;
  weekStart: string;
  weekEnd: string;
  tasks: Task[];
  days: DayEntry[];
  projections: PlanProjection[];
  doneCount: number;
  totalCount: number;
  money: MoneySummary;
  expanded: boolean;
  onToggle: (weekStart: string) => void;
  dayOverrides: Record<string, boolean>;
  onDayToggle: (date: string) => void;
  onTaskToggle: (task: Task) => void;
  onTaskDelete: (task: Task, scope: DeleteScope) => void;
  today?: string;
  tomorrow?: string;
};

function WeekSectionBase({
  id,
  weekStart,
  weekEnd,
  tasks,
  days,
  projections,
  doneCount,
  totalCount,
  money,
  expanded,
  onToggle,
  dayOverrides,
  onDayToggle,
  onTaskToggle,
  onTaskDelete,
  today,
  tomorrow,
}: WeekSectionProps) {
  const contentId = useId();
  const rangeLabel = formatDateRange(weekStart, weekEnd);
  const doneLabel = `${doneCount} de ${totalCount} ${
    doneCount === 1 && totalCount === 1 ? "concluído" : "concluídos"
  }`;

  return (
    <section
      id={id}
      aria-label={rangeLabel}
      className="scroll-mt-20 space-y-2.5"
      style={{
        contentVisibility: "auto",
        containIntrinsicSize: `auto ${expanded ? 56 + days.length * 60 : 56}px`,
      }}
    >
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={contentId}
        onClick={() => onToggle(weekStart)}
        className="state-layer flex h-14 w-full items-center justify-between rounded-lg px-2 text-left"
      >
        <div className="flex flex-col items-start justify-center">
          <span className="type-title-medium text-on-surface">
            {rangeLabel}
          </span>
          <span className="type-body-small text-on-surface-variant tabular-nums">
            {doneLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {money.comValor > 0 && (
            <span
              className={`type-label-medium tabular-nums ${
                money.saldo < 0 ? "text-error" : "text-on-surface"
              }`}
            >
              <Money value={money.saldo} signed />
            </span>
          )}
          <ExpandMoreIcon
            size={24}
            className={`shrink-0 text-on-surface-variant transition-transform duration-200 motion-reduce:transition-none ${
              expanded ? "rotate-180" : ""
            }`}
          />
        </div>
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
          {expanded && (
            <div className="space-y-3 pt-1">
              <WeekSummary tasks={tasks} planProjections={projections} />

              <div className="space-y-3">
                {days.map(({ date, items, hasUnfinishedOverdue }) => {
                  const isToday = date === today;
                  const isTomorrow = date === tomorrow;

                  const dayHeading = isToday
                    ? "Hoje"
                    : isTomorrow
                      ? "Amanhã"
                      : formatLongBR(date);

                  const shortDateLabel =
                    isToday || isTomorrow || hasUnfinishedOverdue
                      ? formatShortWeekdayDay(date)
                      : null;

                  const headingDateClass = hasUnfinishedOverdue
                    ? "text-error"
                    : undefined;

                  const isDayExpanded = dayOverrides[date] ?? true;

                  return (
                    <DayCard
                      key={date}
                      id={`agenda-day-${date}`}
                      title={dayHeading}
                      dateLabel={shortDateLabel}
                      tone={isToday ? "primary" : "default"}
                      headingDateClass={headingDateClass}
                      items={items}
                      expanded={isDayExpanded}
                      toggleKey={date}
                      onToggle={onDayToggle}
                      onTaskToggle={onTaskToggle}
                      onTaskDelete={onTaskDelete}
                      className="scroll-mt-20"
                      deferRender
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export const WeekSection = memo(WeekSectionBase);

