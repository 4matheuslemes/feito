"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { DayCard } from "@/components/day-card";
import { CheckIcon, ExpandMoreIcon, TaskAltIcon } from "@/components/icons";
import { Money } from "@/components/privacy-provider";
import { TaskListSkeleton } from "@/components/task-list-skeleton";
import { useTasks } from "@/components/use-tasks";
import { WeekSummary } from "@/components/week-summary";
import {
  addDaysISO,
  endOfWeekISO,
  formatDateRange,
  formatLongBR,
  parseISODate,
  startOfWeekISO,
} from "@/lib/dates";
import {
  buildLedger,
  projectionsForRange,
  sortPlansForDisplay,
  summarizeTasks,
  type MoneySummary,
  type PlanProjection,
} from "@/lib/plans";
import type { Task } from "@/lib/types";

type FilterKind = "todos" | "pendentes" | "concluidos";

const SHORT_WEEKDAYS = [
  "dom",
  "seg",
  "ter",
  "qua",
  "qui",
  "sex",
  "sáb",
] as const;

const MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
] as const;

const FILTER_OPTIONS: { value: FilterKind; label: string }[] = [
  { value: "todos", label: "Todos" },
  { value: "pendentes", label: "Pendentes" },
  { value: "concluidos", label: "Concluídos" },
];

function formatShortWeekdayDay(iso: string): string {
  const d = parseISODate(iso);
  return `${SHORT_WEEKDAYS[d.getDay()]} ${d.getDate()}`;
}

/** Ex.: "Novembro de 2026" a partir de "2026-11". */
function formatMonthHeading(monthKey: string): string {
  const [year, month] = monthKey.split("-");
  const monthIndex = Number(month) - 1;
  return `${MONTH_NAMES[monthIndex] ?? month} de ${year}`;
}

type DayEntry = {
  date: string;
  items: Task[];
  doneCount: number;
  totalCount: number;
  hasUnfinishedOverdue: boolean;
};

type WeekEntry = {
  weekStart: string;
  weekEnd: string;
  tasks: Task[];
  days: DayEntry[];
  projections: PlanProjection[];
};

type MonthEntry = {
  monthKey: string;
  doneCount: number;
  totalCount: number;
  money: MoneySummary;
  weeks: WeekEntry[];
};

export function AgendaView() {
  // Tudo vem do store único (ordenado por data e título); a Agenda só filtra e agrupa.
  const { tasks, plans, status, today, toggle, remove, refetch } = useTasks();
  const [filter, setFilter] = useState<FilterKind>("todos");
  const [monthOverrides, setMonthOverrides] = useState<Record<string, boolean>>(
    {},
  );
  const [dayOverrides, setDayOverrides] = useState<Record<string, boolean>>({});
  const didInitialScroll = useRef(false);

  const toggleDay = useCallback((date: string) => {
    setDayOverrides((prev) => ({
      ...prev,
      [date]: !(prev[date] ?? true),
    }));
  }, []);

  // Contagens globais do cabeçalho
  const { totalCount, pendingCount } = useMemo(() => {
    const total = tasks.length;
    const pending = tasks.filter((task) => !task.feito).length;
    return { totalCount: total, pendingCount: pending };
  }, [tasks]);

  // Agrupamento por mês -> semana (segunda a domingo) -> dia, respeitando o filtro ativo
  const { months, anchorDate } = useMemo(() => {
    const sortedPlans = today ? sortPlansForDisplay(plans, today) : plans;
    const ledger = buildLedger(sortedPlans, tasks);

    const allTasksByMonth = new Map<string, Task[]>();
    const totalByMonth = new Map<string, { done: number; total: number }>();
    const totalByDay = new Map<
      string,
      { done: number; total: number; hasUnfinishedOverdue: boolean }
    >();

    for (const task of tasks) {
      const monthKey = task.data.slice(0, 7);
      const mList = allTasksByMonth.get(monthKey);
      if (mList) mList.push(task);
      else allTasksByMonth.set(monthKey, [task]);

      const mStat = totalByMonth.get(monthKey) ?? { done: 0, total: 0 };
      mStat.total += 1;
      if (task.feito) mStat.done += 1;
      totalByMonth.set(monthKey, mStat);

      const dStat = totalByDay.get(task.data) ?? {
        done: 0,
        total: 0,
        hasUnfinishedOverdue: false,
      };
      dStat.total += 1;
      if (task.feito) {
        dStat.done += 1;
      } else if (today && task.data < today) {
        dStat.hasUnfinishedOverdue = true;
      }
      totalByDay.set(task.data, dStat);
    }

    const filteredTasks = tasks.filter((task) => {
      if (filter === "pendentes") return !task.feito;
      if (filter === "concluidos") return task.feito;
      return true;
    });

    const monthGroups = new Map<string, Map<string, Task[]>>();
    for (const task of filteredTasks) {
      const monthKey = task.data.slice(0, 7);
      let dayMap = monthGroups.get(monthKey);
      if (!dayMap) {
        dayMap = new Map<string, Task[]>();
        monthGroups.set(monthKey, dayMap);
      }
      const list = dayMap.get(task.data) ?? [];
      list.push(task);
      dayMap.set(task.data, list);
    }

    const visibleDates: string[] = [];
    const resultMonths: MonthEntry[] = [...monthGroups.entries()].map(
      ([monthKey, dayMap]) => {
        const mStat = totalByMonth.get(monthKey) ?? { done: 0, total: 0 };
        const monthMoney = summarizeTasks(allTasksByMonth.get(monthKey) ?? []);

        const weeksMap = new Map<string, WeekEntry>();
        for (const [date, items] of dayMap.entries()) {
          visibleDates.push(date);
          const dStat = totalByDay.get(date) ?? {
            done: 0,
            total: items.length,
            hasUnfinishedOverdue: false,
          };
          const dayEntry: DayEntry = {
            date,
            items,
            doneCount: dStat.done,
            totalCount: dStat.total,
            hasUnfinishedOverdue: dStat.hasUnfinishedOverdue,
          };

          const weekStart = startOfWeekISO(date);
          let week = weeksMap.get(weekStart);
          if (!week) {
            week = {
              weekStart,
              weekEnd: endOfWeekISO(date),
              tasks: [],
              days: [],
              projections: [],
            };
            weeksMap.set(weekStart, week);
          }
          week.tasks.push(...items);
          week.days.push(dayEntry);
        }

        const weeks = [...weeksMap.values()].map((week) => ({
          ...week,
          projections: projectionsForRange(
            sortedPlans,
            ledger,
            week.tasks,
            week.weekEnd,
          ),
        }));

        return {
          monthKey,
          doneCount: mStat.done,
          totalCount: mStat.total,
          money: monthMoney,
          weeks,
        };
      },
    );

    let targetDate: string | null = null;
    if (today && visibleDates.length > 0) {
      targetDate =
        visibleDates.find((d) => d >= today) ??
        visibleDates[visibleDates.length - 1] ??
        null;
    }

    return { months: resultMonths, anchorDate: targetDate };
  }, [tasks, plans, filter, today]);

  const scrollToDate = useCallback(
    (targetDate: string | null) => {
      if (!targetDate) return;
      const monthKey = targetDate.slice(0, 7);
      const currentMonthKey = today ? today.slice(0, 7) : "";
      const isExpanded =
        monthOverrides[monthKey] ?? monthKey >= currentMonthKey;

      if (!isExpanded) {
        setMonthOverrides((prev) => ({ ...prev, [monthKey]: true }));
      }

      setDayOverrides((prev) => ({ ...prev, [targetDate]: true }));

      requestAnimationFrame(() => {
        const el = document.getElementById(`agenda-day-${targetDate}`);
        el?.scrollIntoView({ behavior: "instant", block: "start" });
      });
    },
    [monthOverrides, today],
  );

  // Ao abrir a Agenda, rola (sem animação) até hoje ou até o próximo dia com itens
  useEffect(() => {
    if (status !== "ready" || !today || didInitialScroll.current) return;
    didInitialScroll.current = true;
    if (!anchorDate) return;
    requestAnimationFrame(() => {
      const el = document.getElementById(`agenda-day-${anchorDate}`);
      el?.scrollIntoView({ behavior: "instant", block: "start" });
    });
  }, [status, today, anchorDate]);

  // Esqueleto só na primeiríssima abertura (sem cópia local).
  if (status === "loading" || !today) return <TaskListSkeleton />;

  if (status === "error") {
    return (
      <div className="rounded-lg bg-surface-container-low p-6 text-center">
        <p className="type-body-medium mb-4 text-on-surface-variant">
          Não foi possível carregar a agenda. Verifique a conexão e tente de
          novo.
        </p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="state-layer type-label-large inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-6 text-on-primary"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  const tomorrow = addDaysISO(today, 1);
  const currentMonthKey = today.slice(0, 7);

  function toggleMonth(monthKey: string, currentlyExpanded: boolean) {
    setMonthOverrides((prev) => ({
      ...prev,
      [monthKey]: !currentlyExpanded,
    }));
  }

  return (
    <div className="space-y-3">
      {/* Cabeçalho da página igual ao da Home + botão tonal "Hoje" */}
      <header className="flex items-start justify-between gap-3 pb-1">
        <div>
          <h1 className="type-headline-medium text-on-surface">Agenda</h1>
          <p className="type-body-medium mt-0.5 text-on-surface-variant tabular-nums">
            {totalCount} {totalCount === 1 ? "compromisso" : "compromissos"},{" "}
            {pendingCount} {pendingCount === 1 ? "pendente" : "pendentes"}
          </p>
        </div>

        {tasks.length > 0 && (
          <button
            type="button"
            onClick={() => scrollToDate(anchorDate)}
            className="flex min-h-12 shrink-0 items-center justify-center py-1"
          >
            <span className="state-layer type-label-large flex h-10 items-center justify-center rounded-full bg-secondary-container px-4 text-on-secondary-container">
              Hoje
            </span>
          </button>
        )}
      </header>

      {/* Filtro segmentado de 3 opções: Todos | Pendentes | Concluídos */}
      {tasks.length > 0 && (
        <div className="py-1" role="group" aria-label="Filtrar compromissos">
          <div className="grid h-10 grid-cols-3 overflow-hidden rounded-full border border-outline">
            {FILTER_OPTIONS.map((option) => {
              const active = filter === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(option.value)}
                  className={`state-layer type-label-large flex h-10 items-center justify-center gap-1.5 border-r border-outline px-2 last:border-r-0 ${
                    active
                      ? "bg-secondary-container text-on-secondary-container"
                      : "bg-transparent text-on-surface"
                  }`}
                >
                  {active && <CheckIcon size={18} className="shrink-0" />}
                  <span className="truncate">{option.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Estado vazio geral (sem compromissos cadastrados) */}
      {tasks.length === 0 && (
        <section className="flex flex-col items-center rounded-lg bg-surface-container-low px-6 py-8 text-center">
          <TaskAltIcon size={48} className="text-outline" />
          <h2 className="type-title-medium mt-3 text-on-surface">
            Agenda livre
          </h2>
          <p className="type-body-medium mt-1 text-on-surface-variant">
            Nenhum compromisso cadastrado ainda.
          </p>
          <div className="mt-4">
            <Link
              href="/criar"
              className="state-layer type-label-large inline-flex min-h-12 items-center justify-center rounded-full bg-secondary-container px-6 text-on-secondary-container"
            >
              Criar itens
            </Link>
          </div>
        </section>
      )}

      {/* Estado vazio para o filtro selecionado */}
      {tasks.length > 0 && months.length === 0 && (
        <section className="rounded-lg bg-surface-container-low p-6 text-center">
          <p className="type-body-medium text-on-surface-variant">
            {filter === "pendentes"
              ? "Nenhum compromisso pendente."
              : "Nenhum compromisso concluído."}
          </p>
        </section>
      )}

      {/* Seções por mês */}
      <div className="space-y-4">
        {months.map(
          ({
            monthKey,
            doneCount,
            totalCount: monthTotal,
            money,
            weeks,
          }) => {
            const isExpanded =
              monthOverrides[monthKey] ?? monthKey >= currentMonthKey;
            const monthTitle = formatMonthHeading(monthKey);

            return (
              <section
                key={monthKey}
                aria-label={monthTitle}
                className="space-y-2"
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => toggleMonth(monthKey, isExpanded)}
                  className="state-layer flex min-h-12 w-full flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-on-surface"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="type-title-medium">{monthTitle}</span>
                    <ExpandMoreIcon
                      size={20}
                      className={`text-on-surface-variant transition-transform duration-200 ${
                        isExpanded ? "rotate-180" : ""
                      }`}
                    />
                  </span>

                  <span className="type-body-small flex flex-wrap items-center gap-x-3 gap-y-0.5 text-on-surface-variant tabular-nums">
                    {money.comValor > 0 && (
                      <>
                        {money.entradas > 0 && (
                          <span className="text-primary">
                            <Money value={money.entradas} signed />
                          </span>
                        )}
                        {money.saidas > 0 && (
                          <span className="text-on-surface-variant">
                            <Money value={-money.saidas} />
                          </span>
                        )}
                      </>
                    )}
                    <span>
                      {doneCount} de {monthTotal}
                    </span>
                  </span>
                </button>

                {isExpanded && (
                  <div className="space-y-4">
                    {weeks.map((week) => {
                      const weekHeading = formatDateRange(
                        week.weekStart,
                        week.weekEnd,
                      );
                      return (
                        <div key={week.weekStart} className="space-y-2.5">
                          <p className="type-title-small px-1 text-on-surface-variant">
                            {weekHeading}
                          </p>

                          <WeekSummary
                            tasks={week.tasks}
                            planProjections={week.projections}
                          />

                          <div className="space-y-3">
                            {week.days.map(
                              ({ date, items, hasUnfinishedOverdue }) => {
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

                                const isDayExpanded =
                                  dayOverrides[date] ?? true;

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
                                    onToggle={toggleDay}
                                    onTaskToggle={toggle}
                                    onTaskDelete={remove}
                                    className="scroll-mt-20"
                                    deferRender
                                  />
                                );
                              },
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          },
        )}
      </div>
    </div>
  );
}
