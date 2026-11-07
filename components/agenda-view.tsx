"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { TaskItem } from "@/components/task-item";
import { TaskListSkeleton } from "@/components/task-list-skeleton";
import { useTasks } from "@/components/use-tasks";
import { addDaysISO, formatDayHeading, todayISO } from "@/lib/dates";
import { createClient } from "@/lib/supabase/client";
import type { Task } from "@/lib/types";

type Status = "loading" | "error" | "ready";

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
      <div className="py-16 text-center">
        <p className="mb-4 text-muted">Não foi possível carregar a agenda.</p>
        <button
          type="button"
          onClick={retry}
          className="min-h-11 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-fg active:opacity-80"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {toast}
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-[34px] font-bold leading-tight tracking-tight">Agenda</h1>
          <p className="text-sm text-muted">Próximos 14 dias</p>
        </div>
        <Link
          href="/"
          className="flex min-h-11 items-center gap-0.5 text-sm font-medium text-accent"
        >
          Ir para Home
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      </header>

      {days.length === 0 && (
        <p className="rounded-2xl border border-line bg-surface px-4 py-8 text-center text-sm text-muted">
          Nada agendado nos próximos 14 dias.
        </p>
      )}

      {days.map(([date, items]) => (
        <section key={date} aria-label={formatDayHeading(date, today)}>
          <h2 className="mb-2 px-1 text-lg font-semibold tracking-tight">
            {formatDayHeading(date, today)}
          </h2>
          <ul className="overflow-hidden rounded-2xl border border-line bg-surface pr-1">
            {items.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                showDelete
                onToggle={toggle}
                onDelete={remove}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
