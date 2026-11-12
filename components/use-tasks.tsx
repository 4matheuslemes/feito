"use client";

import { useCallback, useMemo } from "react";
import { useTasksActions, useTasksState } from "@/components/tasks-provider";
import type { DeleteScope } from "@/components/delete-sheet";
import type { Task } from "@/lib/types";

/**
 * Lê e age sobre o store único de tarefas (TasksProvider, montado no layout).
 * Não busca nada por conta própria: Home e Agenda só filtram o que exibem.
 * As ações são otimistas e falam direto com o Supabase pelo navegador.
 */
export function useTasks() {
  const { tasks, status, today } = useTasksState();
  const { toggle, remove: removeItem, removeSeries, refetch } = useTasksActions();

  const remove = useCallback(
    (task: Task, scope: DeleteScope) => {
      if (scope === "serie" && task.serie_id !== null) removeSeries(task);
      else removeItem(task);
    },
    [removeItem, removeSeries],
  );

  return useMemo(
    () => ({ tasks, status, today, toggle, remove, refetch }),
    [tasks, status, today, toggle, remove, refetch],
  );
}
