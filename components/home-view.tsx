"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { DayCard } from "@/components/day-card";
import { TaskAltIcon } from "@/components/icons";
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
  const [openOverrides, setOpenOverrides] = useState<Record<string, boolean>>({});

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
    const nonEmptyDays = sorted.filter(([, items]) => items.length > 0);
    return {
      overdue: late,
      days: nonEmptyDays,
      done: upcoming.filter((task) => task.feito).length,
      total: upcoming.length,
    };
  }, [tasks, today]);

  const allKeys = useMemo(() => {
    const keys: string[] = [];
    if (overdue.length > 0) keys.push("overdue");
    for (const [date] of days) {
      keys.push(date);
    }
    return keys;
  }, [overdue.length, days]);

  function isDayOpen(key: string, isTodayOrOverdue: boolean): boolean {
    if (key in openOverrides) return openOverrides[key];
    return isTodayOrOverdue;
  }

  function toggleDay(key: string, currentOpen: boolean) {
    setOpenOverrides((prev) => ({ ...prev, [key]: !currentOpen }));
  }

  const allOpen =
    allKeys.length > 0 &&
    allKeys.every((key) => {
      const isTodayOrOverdue = key === "overdue" || key === today;
      return isDayOpen(key, isTodayOrOverdue);
    });

  function toggleAll() {
    const nextState = !allOpen;
    const nextOverrides: Record<string, boolean> = {};
    for (const key of allKeys) {
      nextOverrides[key] = nextState;
    }
    setOpenOverrides(nextOverrides);
  }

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

        {allKeys.length > 0 && (
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              onClick={toggleAll}
              className="state-layer type-label-large -mr-2 rounded-full px-3 py-1 text-primary"
            >
              {allOpen ? "Recolher tudo" : "Expandir tudo"}
            </button>
          </div>
        )}
      </section>

      {/* Estado vazio da semana (item 7) */}
      {total === 0 && overdue.length === 0 && (
        <section className="flex flex-col items-center rounded-lg bg-surface-container-low px-6 py-8 text-center">
          <TaskAltIcon size={48} className="text-outline" />
          <h2 className="type-title-medium mt-3 text-on-surface">
            Nada para esta semana
          </h2>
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

      {/* Atrasadas no topo em error-container (item 7 e 8) */}
      {overdue.length > 0 && (
        <DayCard
          title="Atrasadas"
          tone="error"
          items={overdue}
          expanded={isDayOpen("overdue", true)}
          onToggle={() => toggleDay("overdue", isDayOpen("overdue", true))}
          onTaskToggle={toggle}
          onTaskDelete={remove}
          overdueDate={formatShortWeekdayDay}
        />
      )}

      {/* Cartões de grupo por dia (somente dias com itens) */}
      <div className="space-y-3">
        {days.map(([date, items]) => {
          const isToday = date === today;
          const isTomorrow = date === tomorrow;
          const dayHeading = isToday
            ? "Hoje"
            : isTomorrow
              ? "Amanhã"
              : formatLongBR(date);

          const shortDateLabel =
            isToday || isTomorrow ? formatShortWeekdayDay(date) : null;

          const isOpen = isDayOpen(date, isToday);

          return (
            <DayCard
              key={date}
              title={dayHeading}
              dateLabel={shortDateLabel}
              tone={isToday ? "primary" : "default"}
              items={items}
              expanded={isOpen}
              onToggle={() => toggleDay(date, isOpen)}
              onTaskToggle={toggle}
              onTaskDelete={remove}
            />
          );
        })}
      </div>
    </div>
  );
}
