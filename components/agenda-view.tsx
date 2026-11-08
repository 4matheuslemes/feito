"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CheckIcon, ExpandMoreIcon, TaskAltIcon } from "@/components/icons";
import { TaskItem } from "@/components/task-item";
import { TaskListSkeleton } from "@/components/task-list-skeleton";
import { useTasks } from "@/components/use-tasks";
import {
  addDaysISO,
  formatLongBR,
  parseISODate,
  todayISO,
} from "@/lib/dates";
import { createClient } from "@/lib/supabase/client";
import type { Task } from "@/lib/types";

type Status = "loading" | "error" | "ready";
type FilterKind = "todos" | "pendentes" | "concluidos";

const PAGE_SIZE = 1000;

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

function compareTasks(a: Task, b: Task): number {
  const byDate = a.data.localeCompare(b.data);
  if (byDate !== 0) return byDate;
  const byTitle = a.titulo.localeCompare(b.titulo, "pt-BR");
  if (byTitle !== 0) return byTitle;
  return a.id.localeCompare(b.id);
}

/** Mescla tarefas por id sem perder atualizações e mantendo a ordenação por data e título. */
function mergeTasksById(existing: Task[], incoming: Task[]): Task[] {
  if (existing.length === 0) return incoming;
  const map = new Map<string, Task>();
  for (const item of existing) {
    map.set(item.id, item);
  }
  const incomingIds = new Set<string>();
  for (const item of incoming) {
    incomingIds.add(item.id);
    map.set(item.id, item);
  }
  return [...map.values()]
    .filter((item) => incomingIds.has(item.id))
    .sort(compareTasks);
}

export function AgendaView() {
  const { tasks, setTasks, toggle, remove, toast } = useTasks();
  const [today, setToday] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [filter, setFilter] = useState<FilterKind>("todos");
  const [monthOverrides, setMonthOverrides] = useState<Record<string, boolean>>(
    {},
  );
  const didInitialScroll = useRef(false);

  const fetchData = useCallback(async () => {
    const start = todayISO();
    const supabase = createClient();
    const all: Task[] = [];
    let from = 0;

    while (true) {
      const { data, error } = await supabase
        .from("tarefas")
        .select("id, titulo, data, feito, serie_id")
        .order("data", { ascending: true })
        .order("titulo", { ascending: true })
        .order("id", { ascending: true })
        .range(from, from + PAGE_SIZE - 1);

      if (error || !data) return null;

      all.push(...(data as Task[]));
      if (data.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }

    all.sort(compareTasks);
    return { start, tasks: all };
  }, []);

  const refresh = useCallback(() => {
    void fetchData().then((result) => {
      if (!result) {
        setStatus("error");
        return;
      }
      setToday(result.start);
      setTasks((prev) => mergeTasksById(prev, result.tasks));
      setStatus("ready");
    });
  }, [fetchData, setTasks]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  function retry() {
    setStatus("loading");
    refresh();
  }

  // Contagens globais do cabeçalho
  const { totalCount, pendingCount } = useMemo(() => {
    const total = tasks.length;
    const pending = tasks.filter((task) => !task.feito).length;
    return { totalCount: total, pendingCount: pending };
  }, [tasks]);

  // Agrupamento por mês e por dia, respeitando o filtro ativo
  const { months, anchorDate } = useMemo(() => {
    const totalByMonth = new Map<string, { done: number; total: number }>();
    const totalByDay = new Map<
      string,
      { done: number; total: number; hasUnfinishedOverdue: boolean }
    >();

    for (const task of tasks) {
      const monthKey = task.data.slice(0, 7);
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
    const resultMonths = [...monthGroups.entries()].map(([monthKey, dayMap]) => {
      const mStat = totalByMonth.get(monthKey) ?? { done: 0, total: 0 };
      const days = [...dayMap.entries()].map(([date, items]) => {
        visibleDates.push(date);
        const dStat = totalByDay.get(date) ?? {
          done: 0,
          total: items.length,
          hasUnfinishedOverdue: false,
        };
        return {
          date,
          items,
          doneCount: dStat.done,
          totalCount: dStat.total,
          hasUnfinishedOverdue: dStat.hasUnfinishedOverdue,
        };
      });
      return {
        monthKey,
        doneCount: mStat.done,
        totalCount: mStat.total,
        days,
      };
    });

    let targetDate: string | null = null;
    if (today && visibleDates.length > 0) {
      targetDate =
        visibleDates.find((d) => d >= today) ??
        visibleDates[visibleDates.length - 1] ??
        null;
    }

    return { months: resultMonths, anchorDate: targetDate };
  }, [tasks, filter, today]);

  const scrollToDate = useCallback(
    (targetDate: string | null) => {
      if (!targetDate) return;
      const monthKey = targetDate.slice(0, 7);
      const currentMonthKey = today ? today.slice(0, 7) : "";
      const isExpanded =
        monthOverrides[monthKey] ?? monthKey >= currentMonthKey;

      if (!isExpanded) {
        setMonthOverrides((prev) => ({ ...prev, [monthKey]: true }));
        requestAnimationFrame(() => {
          const el = document.getElementById(`agenda-day-${targetDate}`);
          el?.scrollIntoView({ behavior: "instant", block: "start" });
        });
        return;
      }

      const el = document.getElementById(`agenda-day-${targetDate}`);
      el?.scrollIntoView({ behavior: "instant", block: "start" });
    },
    [monthOverrides, today],
  );

  // Ao abrir a Agenda, rola (sem animação) até hoje ou até o próximo dia com itens
  useEffect(() => {
    if (status !== "ready" || didInitialScroll.current) return;
    didInitialScroll.current = true;
    if (!anchorDate) return;
    requestAnimationFrame(() => {
      const el = document.getElementById(`agenda-day-${anchorDate}`);
      el?.scrollIntoView({ behavior: "instant", block: "start" });
    });
  }, [status, anchorDate]);

  if (status === "loading") return <TaskListSkeleton />;

  if (status === "error" || !today) {
    return (
      <div className="rounded-lg bg-surface-container-low p-6 text-center">
        <p className="type-body-medium mb-4 text-on-surface-variant">
          Não foi possível carregar a agenda. Verifique a conexão e tente de novo.
        </p>
        <button
          type="button"
          onClick={retry}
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
      {toast}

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
        {months.map(({ monthKey, doneCount, totalCount: monthTotal, days }) => {
          const isExpanded =
            monthOverrides[monthKey] ?? monthKey >= currentMonthKey;
          const monthTitle = formatMonthHeading(monthKey);

          return (
            <section key={monthKey} aria-label={monthTitle} className="space-y-2">
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => toggleMonth(monthKey, isExpanded)}
                className="state-layer flex min-h-12 w-full items-center justify-between rounded-lg px-2 text-left text-on-surface"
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
                <span className="type-body-small text-on-surface-variant tabular-nums">
                  {doneCount} de {monthTotal}
                </span>
              </button>

              {isExpanded && (
                <div className="space-y-3">
                  {days.map(
                    ({
                      date,
                      items,
                      doneCount: dayDone,
                      totalCount: dayTotal,
                      hasUnfinishedOverdue,
                    }) => {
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

                      const cardClass = isToday
                        ? "rounded-lg bg-primary-container text-on-primary-container"
                        : "rounded-lg bg-surface-container-low text-on-surface";

                      const countClass = isToday
                        ? "text-on-primary-container/80"
                        : "text-on-surface-variant";

                      const headingDateClass = hasUnfinishedOverdue
                        ? "text-error"
                        : "";

                      const intrinsicHeight = 52 + items.length * 56;

                      return (
                        <section
                          key={date}
                          id={`agenda-day-${date}`}
                          data-day={date}
                          aria-label={dayHeading}
                          className={`${cardClass} scroll-mt-20 py-2`}
                          style={{
                            contentVisibility: "auto",
                            containIntrinsicSize: `auto ${intrinsicHeight}px`,
                          }}
                        >
                          <div className="flex items-center justify-between gap-3 px-4 py-2">
                            <h3
                              className={`type-title-medium ${headingDateClass}`}
                            >
                              {dayHeading}
                            </h3>
                            <div
                              className={`type-body-small flex shrink-0 items-center gap-2 tabular-nums ${countClass}`}
                            >
                              {shortDateLabel && (
                                <span className={headingDateClass}>
                                  {shortDateLabel}
                                </span>
                              )}
                              <span>
                                {dayDone} de {dayTotal}
                              </span>
                            </div>
                          </div>

                          <ul>
                            {items.map((task) => (
                              <TaskItem
                                key={task.id}
                                task={task}
                                tone={isToday ? "primary" : "default"}
                                showDelete
                                onToggle={toggle}
                                onDelete={remove}
                              />
                            ))}
                          </ul>
                        </section>
                      );
                    },
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
