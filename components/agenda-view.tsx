"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { TaskAltIcon } from "@/components/icons";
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

export function AgendaView() {
  const { tasks, setTasks, toggle, remove, toast } = useTasks();
  const [today, setToday] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("loading");

  const fetchData = useCallback(async () => {
    const start = todayISO();
    const { data, error } = await createClient()
      .from("tarefas")
      .select("*")
      .gte("data", start)
      .lte("data", addDaysISO(start, 13))
      .order("data", { ascending: true })
      .order("criado_em", { ascending: true });
    return error ? null : { start, tasks: data as Task[] };
  }, []);

  const refresh = useCallback(() => {
    void fetchData().then((result) => {
      if (!result) {
        setStatus("error");
        return;
      }
      setToday(result.start);
      setTasks(result.tasks);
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

  const days = useMemo(() => {
    const groups = new Map<string, Task[]>();
    for (const task of tasks) {
      groups.set(task.data, [...(groups.get(task.data) ?? []), task]);
    }
    return [...groups.entries()];
  }, [tasks]);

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

  return (
    <div className="space-y-3">
      {toast}
      <header className="pb-2">
        <h1 className="type-headline-medium text-on-surface">Agenda</h1>
        <p className="type-body-medium mt-0.5 text-on-surface-variant">
          Próximos 14 dias
        </p>
      </header>

      {days.length === 0 && (
        <section className="flex flex-col items-center rounded-lg bg-surface-container-low px-6 py-8 text-center">
          <TaskAltIcon size={48} className="text-outline" />
          <h2 className="type-title-medium mt-3 text-on-surface">
            Agenda livre
          </h2>
          <p className="type-body-medium mt-1 text-on-surface-variant">
            Nada agendado nos próximos 14 dias.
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

      <div className="space-y-3">
        {days.map(([date, items]) => {
          const isToday = date === today;
          const isTomorrow = date === tomorrow;
          const doneInDay = items.filter((task) => task.feito).length;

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

          return (
            <section
              key={date}
              aria-label={dayHeading}
              className={`${cardClass} py-2`}
            >
              <div className="flex items-center justify-between gap-3 px-4 py-2">
                <h2 className="type-title-medium">{dayHeading}</h2>
                <div
                  className={`type-body-small flex shrink-0 items-center gap-2 tabular-nums ${countClass}`}
                >
                  {shortDateLabel && <span>{shortDateLabel}</span>}
                  <span>
                    {doneInDay} de {items.length}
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
        })}
      </div>
    </div>
  );
}
