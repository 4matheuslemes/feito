"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CircleAlert, ListPlus } from "lucide-react";
import { TaskItem } from "@/components/task-item";
import { TaskListSkeleton } from "@/components/task-list-skeleton";
import { useTasks } from "@/components/use-tasks";
import {
  addDaysISO,
  formatDayHeading,
  formatLongBR,
  todayISO,
} from "@/lib/dates";
import { createClient } from "@/lib/supabase/client";
import type { Task } from "@/lib/types";

type Status = "loading" | "error" | "ready";

const WEEK_DAYS = 7;

export function HomeView() {
  const { tasks, setTasks, toggle, remove, toast } = useTasks();
  const [today, setToday] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("loading");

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
    for (const task of upcoming) {
      groups.set(task.data, [...(groups.get(task.data) ?? []), task]);
    }
    // Hoje sempre aparece; os demais dias só quando têm tarefas.
    if (!groups.has(today)) groups.set(today, []);
    const sorted = [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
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
      <div className="py-16 text-center">
        <p className="mb-4 text-muted">Não foi possível carregar as tarefas.</p>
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

  const percent = total === 0 ? 0 : Math.round((done / total) * 100);

  return (
    <div className="space-y-6">
      {toast}

      <header>
        <h1 className="text-[34px] font-bold leading-tight tracking-tight">Home</h1>
        <p className="text-sm text-muted">{formatLongBR(today)}</p>
        {total > 0 && (
          <div className="mt-3">
            <p className="mb-1.5 text-sm text-muted">
              {done} de {total} {total === 1 ? "concluída" : "concluídas"} nesta semana
            </p>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={done}
              aria-label="Progresso da semana"
              className="h-1.5 w-full overflow-hidden rounded-full bg-subtle"
            >
              <div
                className="h-full rounded-full bg-accent transition-all duration-300"
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>
        )}
      </header>

      {overdue.length > 0 && (
        <section aria-labelledby="overdue-title">
          <h2
            id="overdue-title"
            className="mb-2 flex items-center gap-1.5 px-1 text-sm font-semibold text-danger"
          >
            <CircleAlert className="size-4" aria-hidden="true" />
            Atrasadas
            <span className="font-normal text-muted">· {overdue.length}</span>
          </h2>
          <ul className="overflow-hidden rounded-2xl border border-danger/30 bg-surface pr-1">
            {overdue.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                meta={formatDayHeading(task.data, today)}
                showDelete
                onToggle={toggle}
                onDelete={remove}
              />
            ))}
          </ul>
        </section>
      )}

      {days.map(([date, items]) => {
        const isToday = date === today;
        const doneInDay = items.filter((task) => task.feito).length;
        return (
          <section key={date} aria-label={formatDayHeading(date, today)}>
            <h2 className="mb-2 flex items-baseline justify-between px-1">
              <span
                className={`text-lg font-semibold tracking-tight ${
                  isToday ? "text-accent" : "text-fg"
                }`}
              >
                {formatDayHeading(date, today)}
              </span>
              {items.length > 0 && (
                <span className="text-xs text-muted">
                  {doneInDay}/{items.length}
                </span>
              )}
            </h2>
            {items.length === 0 ? (
              <p className="rounded-2xl border border-line bg-surface px-4 py-5 text-center text-sm text-muted">
                Nada para hoje.
              </p>
            ) : (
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
            )}
          </section>
        );
      })}

      {total === 0 && overdue.length === 0 && (
        <Link
          href="/criar"
          className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-accent px-4 text-base font-semibold text-accent-fg active:opacity-80"
        >
          <ListPlus className="size-5" aria-hidden="true" />
          Criar tarefas
        </Link>
      )}
    </div>
  );
}

