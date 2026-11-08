"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ExpandMoreIcon, TaskAltIcon } from "@/components/icons";
import { TaskItem } from "@/components/task-item";
import { TaskListSkeleton } from "@/components/task-list-skeleton";
import { useTasks } from "@/components/use-tasks";
import {
  addDaysISO,
  formatLongBR,
  formatShortBR,
  parseISODate,
  todayISO,
} from "@/lib/dates";
import { createClient } from "@/lib/supabase/client";
import type { Task } from "@/lib/types";

type Status = "loading" | "error" | "ready";

const WEEK_DAYS = 7;
const SHORT_WEEKDAYS = [
  "dom",
  "seg",
  "ter",
  "qua",
  "qui",
  "sex",
  "sáb",
] as const;

/** Ex.: "sáb 7", "dom 8", "ter 3". */
function formatShortWeekdayDay(iso: string): string {
  const d = parseISODate(iso);
  return `${SHORT_WEEKDAYS[d.getDay()]} ${d.getDate()}`;
}

export function HomeView() {
  const { tasks, setTasks, toggle, remove, toast } = useTasks();
  const [today, setToday] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [expandedDays, setExpandedDays] = useState<Record<string, boolean>>({});

  const fetchData = useCallback(async () => {
    const date = todayISO();
    const end = addDaysISO(date, WEEK_DAYS - 1);
    // Uma única consulta: atrasadas (não feitas) + próximos 7 dias.
    const { data, error } = await createClient()
      .from("tarefas")
      .select("*")
      .or(
        `and(data.lt.${date},feito.eq.false),and(data.gte.${date},data.lte.${end})`,
      )
      .order("data", { ascending: true })
      .order("criado_em", { ascending: true });
    return error ? null : { date, tasks: data as Task[] };
  }, []);

  const refresh = useCallback(() => {
    void fetchData().then((result) => {
      if (!result) {
        setStatus("error");
        return;
      }
      setToday(result.date);
      setTasks(result.tasks);
      setStatus("ready");
    });
  }, [fetchData, setTasks]);

  // Recarrega ao montar, ao reexibir a tela e ao voltar para o app (o dia pode ter mudado).
  useEffect(() => {
    refresh();
    function onVisible() {
      if (document.visibilityState === "visible") refresh();
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  function retry() {
    setStatus("loading");
    refresh();
  }

  function toggleDayExpanded(date: string) {
    setExpandedDays((prev) => ({ ...prev, [date]: !prev[date] }));
  }

  const { overdue, days, done, total } = useMemo(() => {
    if (!today) return { overdue: [], days: [], done: 0, total: 0 };
    const late = tasks.filter((task) => task.data < today);
    const upcoming = tasks.filter((task) => task.data >= today);
    const groups = new Map<string, Task[]>();
    for (let offset = 0; offset < WEEK_DAYS; offset += 1) {
      groups.set(addDaysISO(today, offset), []);
    }
    for (const task of upcoming) {
      groups.set(task.data, [...(groups.get(task.data) ?? []), task]);
    }
    const sorted = [...groups.entries()].sort(([a], [b]) =>
      a.localeCompare(b),
    );
    return {
      overdue: late,
      days: sorted,
      done: upcoming.filter((task) => task.feito).length,
      total: upcoming.length,
    };
  }, [tasks, today]);

  if (status === "loading") {
    return <TaskListSkeleton />;
  }

  if (status === "error" || !today) {
    return (
      <div className="rounded-lg bg-surface-container-low p-6 text-center">
        <p className="type-body-medium mb-4 text-on-surface-variant">
          Não foi possível carregar os itens. Verifique a conexão e tente de novo.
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
  const weekEnd = addDaysISO(today, WEEK_DAYS - 1);
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);

  return (
    <div className="space-y-3">
      {toast}

      {/* Cabeçalho da Home (item 7) */}
      <section aria-label="Progresso da semana" className="pb-2">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <h1 className="type-headline-medium text-on-surface">
              Esta semana
            </h1>
            <p className="type-body-medium mt-0.5 text-on-surface-variant tabular-nums">
              {formatShortBR(today)} a {formatShortBR(weekEnd)}
            </p>
          </div>
          <span className="type-label-large shrink-0 text-on-surface-variant tabular-nums">
            {done} de {total}
          </span>
        </div>

        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
          aria-label="Progresso da semana"
          className="mt-3 h-1 w-full overflow-hidden rounded-full bg-surface-container-highest"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-250"
            style={{ width: `${percent}%` }}
          />
        </div>
      </section>

      {/* Estado vazio da semana (item 7) */}
      {total === 0 && overdue.length === 0 && (
        <section className="flex flex-col items-center rounded-lg bg-surface-container-low px-6 py-8 text-center">
          <TaskAltIcon size={48} className="text-outline" />
          <h2 className="type-title-medium mt-3 text-on-surface">
            Semana livre
          </h2>
          <p className="type-body-medium mt-1 text-on-surface-variant">
            Nenhum item agendado para os próximos 7 dias.
          </p>
          <div className="mt-4">
            <Link
              href="/criar"
              className="state-layer type-label-large inline-flex min-h-12 items-center justify-center rounded-full bg-secondary-container px-6 text-on-secondary-container"
            >
              Criar itens para a semana
            </Link>
          </div>
        </section>
      )}

      {/* Atrasadas no topo em error-container (item 7 e 8) */}
      {overdue.length > 0 && (
        <section
          aria-labelledby="overdue-title"
          className="rounded-lg bg-error-container py-2 text-on-error-container"
        >
          <div className="flex items-center justify-between px-4 py-2">
            <h2 id="overdue-title" className="type-title-medium">
              Atrasadas
            </h2>
            <span className="type-body-small tabular-nums">
              {overdue.length} {overdue.length === 1 ? "item" : "itens"}
            </span>
          </div>
          <ul>
            {overdue.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                overdueDate={formatShortWeekdayDay(task.data)}
                tone="error"
                showDelete
                onToggle={toggle}
                onDelete={remove}
              />
            ))}
          </ul>
        </section>
      )}

      {/* Cartões de grupo por dia: hoje em primary-container, demais em surface-container-low (item 7 e 8) */}
      <div className="space-y-3">
        {days.map(([date, items]) => {
          const isToday = date === today;
          const isTomorrow = date === tomorrow;
          const doneInDay = items.filter((task) => task.feito).length;
          const allDone = items.length > 0 && doneInDay === items.length;
          const isCollapsed = allDone && !expandedDays[date];

          const dayHeading = isToday
            ? "Hoje"
            : isTomorrow
              ? "Amanhã"
              : formatLongBR(date);

          const shortDateLabel =
            isToday || isTomorrow ? formatShortWeekdayDay(date) : null;

          const cardClass = isToday
            ? "rounded-lg bg-primary-container text-on-primary-container"
            : "rounded-lg bg-surface-container-low text-on-surface";

          const countClass = isToday
            ? "text-on-primary-container/80"
            : "text-on-surface-variant";

          if (isCollapsed) {
            return (
              <section key={date} aria-label={dayHeading} className={cardClass}>
                <button
                  type="button"
                  aria-expanded={false}
                  onClick={() => toggleDayExpanded(date)}
                  className="state-layer flex min-h-14 w-full items-center justify-between rounded-lg px-4 py-3 text-left"
                >
                  <span className="type-title-medium">{dayHeading}</span>
                  <span
                    className={`type-body-small flex items-center gap-1 tabular-nums ${countClass}`}
                  >
                    <span>
                      {doneInDay} de {items.length}{" "}
                      {items.length === 1 ? "concluído" : "concluídos"}
                    </span>
                    <ExpandMoreIcon size={20} />
                  </span>
                </button>
              </section>
            );
          }

          return (
            <section
              key={date}
              aria-label={dayHeading}
              className={`${cardClass} py-2`}
            >
              <div className="flex items-center justify-between gap-3 px-4 py-2">
                {allDone ? (
                  <button
                    type="button"
                    aria-expanded={true}
                    onClick={() => toggleDayExpanded(date)}
                    className="state-layer -ml-2 flex min-h-12 items-center gap-1 rounded-full px-2 text-left"
                  >
                    <span className="type-title-medium">{dayHeading}</span>
                    <ExpandMoreIcon size={20} className="rotate-180" />
                  </button>
                ) : (
                  <h2 className="type-title-medium">{dayHeading}</h2>
                )}

                <div
                  className={`type-body-small flex shrink-0 items-center gap-2 tabular-nums ${countClass}`}
                >
                  {shortDateLabel && <span>{shortDateLabel}</span>}
                  {items.length > 0 && (
                    <span>
                      {doneInDay} de {items.length}
                    </span>
                  )}
                </div>
              </div>

              {items.length === 0 ? (
                <p className={`type-body-medium px-4 pb-2 pt-1 ${countClass}`}>
                  Sem itens
                </p>
              ) : (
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
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
