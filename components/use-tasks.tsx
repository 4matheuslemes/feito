"use client";

import { useCallback, useOptimistic, useState, useTransition } from "react";
import { useToast } from "@/components/toast";
import { deleteTaskAction, toggleTaskAction } from "@/lib/actions";
import type { DeleteScope } from "@/components/delete-sheet";
import type { Task } from "@/lib/types";

type OptimisticAction =
  | { type: "toggle"; id: string; feito: boolean }
  | { type: "remove"; ids: string[] };

function reducer(state: Task[], action: OptimisticAction): Task[] {
  if (action.type === "toggle") {
    return state.map((task) =>
      task.id === action.id ? { ...task, feito: action.feito } : task,
    );
  }
  return state.filter((task) => !action.ids.includes(task.id));
}

/**
 * Lista de tarefas com atualização otimista (useOptimistic).
 * A UI reage na hora; a Server Action roda em segundo plano. Se falhar, a
 * alteração é revertida automaticamente e um aviso é exibido.
 */
export function useTasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [optimisticTasks, dispatch] = useOptimistic(tasks, reducer);
  const [, startTransition] = useTransition();
  const { toast, showToast } = useToast();

  const toggle = useCallback(
    (task: Task) => {
      const feito = !task.feito;
      startTransition(async () => {
        dispatch({ type: "toggle", id: task.id, feito });
        let ok = false;
        try {
          ok = (await toggleTaskAction(task.id, feito)).ok;
        } catch {
          ok = false;
        }
        if (!ok) {
          showToast("Não foi possível atualizar a tarefa. A alteração foi desfeita.");
          return;
        }
        startTransition(() =>
          setTasks((list) =>
            list.map((item) => (item.id === task.id ? { ...item, feito } : item)),
          ),
        );
      });
    },
    [dispatch, showToast],
  );

  const remove = useCallback(
    (task: Task, scope: DeleteScope) => {
      const bySeries = scope === "serie" && task.serie_id !== null;
      startTransition(async () => {
        const ids = (list: Task[]) =>
          bySeries
            ? list.filter((item) => item.serie_id === task.serie_id).map((item) => item.id)
            : [task.id];
        dispatch({ type: "remove", ids: ids(optimisticTasks) });
        let ok = false;
        try {
          ok = (
            await deleteTaskAction(
              task.id,
              bySeries ? "serie" : "item",
              task.serie_id,
            )
          ).ok;
        } catch {
          ok = false;
        }
        if (!ok) {
          showToast("Não foi possível excluir. A tarefa foi restaurada.");
          return;
        }
        startTransition(() =>
          setTasks((list) => {
            const removed = ids(list);
            return list.filter((item) => !removed.includes(item.id));
          }),
        );
      });
    },
    [dispatch, optimisticTasks, showToast],
  );

  return { tasks: optimisticTasks, setTasks, toggle, remove, toast, showToast };
}

