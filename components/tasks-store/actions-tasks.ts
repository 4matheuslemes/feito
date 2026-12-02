import { formatShortBR, todayISO } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { hasValue, mapTaskRow } from "@/lib/plans";
import type { Task } from "@/lib/types";
import {
  TASK_COLUMNS,
  isDuplicateKeyError,
  type StoreRuntime,
} from "./runtime";
import type { ActionsValue, TaskEdit, TaskInput } from "./types";

const TOGGLE_ERROR =
  "Não foi possível atualizar a tarefa. A alteração foi desfeita.";
const DELETE_ERROR = "Não foi possível excluir. A tarefa foi restaurada.";
const UNDO_DELETE_ERROR = "Não foi possível desfazer.";
const EDIT_ERROR = "Não foi possível salvar o item. A alteração foi desfeita.";
const DUPLICATE_DATE_ERROR = "Já existe um item dessa conta nessa data.";

/** Linha completa de public.tarefas para reinserir ou atualizar um item mantendo todos os campos. */
function taskFullRow(task: Task, userId: string) {
  return {
    id: task.id,
    user_id: userId,
    titulo: task.titulo,
    data: task.data,
    feito: task.feito,
    valor: task.valor,
    tipo: task.tipo,
    plano_id: task.plano_id,
    etiqueta_id: task.etiqueta_id,
    valor_pago: task.valor_pago ?? null,
    feito_em: task.feito_em ?? null,
    recorrencia_id: task.recorrencia_id ?? null,
    parcelamento_id: task.parcelamento_id ?? null,
    parcela_numero: task.parcela_numero ?? null,
    grupo: task.grupo ?? null,
    serie_id: task.serie_id ?? null,
  };
}

export type TaskActions = Pick<
  ActionsValue,
  | "toggle"
  | "updateTask"
  | "remove"
  | "removeSeries"
  | "postponeTask"
  | "postponeTasksToToday"
  | "addMany"
  | "createTasks"
  | "endCorrection"
>;

export function createTaskActions(runtime: StoreRuntime): TaskActions {
  const toggle = (task: Task) => {
    const current =
      runtime.getState().tasks.find((item) => item.id === task.id) ?? task;
    const previous = current.feito;
    const next = !previous;
    const hoje = runtime.getState().today ?? todayISO();
    const comValor = hasValue(current);

    // Na MESMA gravação: feito, feito_em e (se houver valor e valor_pago nulo) valor_pago = valor.
    const setsPaid =
      next &&
      comValor &&
      (current.valor_pago === null || current.valor_pago === undefined);
    const changes: Partial<Task> = next
      ? {
          feito: true,
          feito_em: hoje,
          ...(setsPaid ? { valor_pago: current.valor } : {}),
        }
      : { feito: false, feito_em: null, valor_pago: null };
    const previousValues: Partial<Task> = {
      feito: previous,
      feito_em: current.feito_em ?? null,
      valor_pago: current.valor_pago ?? null,
    };

    runtime.beginMutation([task.id]);
    runtime.dispatch({ type: "update", id: task.id, changes });

    if (next && comValor) {
      const pago = setsPaid
        ? (current.valor ?? 0)
        : (current.valor_pago ?? current.valor ?? 0);
      const verbo = current.tipo === "entrada" ? "Recebido" : "Pago";
      runtime.showToast(
        `${verbo} ${formatMoney(pago, { discreet: runtime.isDiscreet() })}`,
        {
          action: {
            label: "Corrigir",
            onAction: () => runtime.startCorrection(task.id),
          },
          durationMs: 6000,
        },
      );
    }

    runtime.enqueue(task.id, async () => {
      let ok = false;
      try {
        const { data, error } = await runtime
          .getSupabase()
          .from("tarefas")
          .update(changes)
          .eq("id", task.id)
          .select("id");
        ok = !error && !!data && data.length > 0;
      } catch {
        ok = false;
      }
      runtime.endMutation([task.id]);
      if (!ok) {
        // Só reverte se a tela ainda mostra o valor que este toque aplicou.
        runtime.dispatch({
          type: "update",
          id: task.id,
          changes: previousValues,
          guard: { feito: next },
        });
        runtime.showToast(TOGGLE_ERROR);
      }
    });
  };

  const updateTask = (id: string, changes: TaskEdit) => {
    const current = runtime.getState().tasks.find((item) => item.id === id);
    if (!current) return;
    const keys = Object.keys(changes) as (keyof TaskEdit)[];
    if (keys.length === 0) return;
    const previous = Object.fromEntries(
      keys.map((key) => [key, current[key]]),
    ) as TaskEdit;

    runtime.beginMutation([id]);
    runtime.dispatch({ type: "update", id, changes });

    runtime.enqueue(id, async () => {
      let ok = false;
      let isDuplicate = false;
      try {
        const { data, error } = await runtime
          .getSupabase()
          .from("tarefas")
          .update(changes)
          .eq("id", id)
          .select("id");
        if (error) {
          isDuplicate = isDuplicateKeyError(error);
        }
        ok = !error && !!data && data.length > 0;
      } catch {
        ok = false;
      }
      runtime.endMutation([id]);
      if (!ok) {
        runtime.dispatch({ type: "update", id, changes: previous, guard: changes });
        runtime.showToast(isDuplicate ? DUPLICATE_DATE_ERROR : EDIT_ERROR);
      }
    });
  };

  const removeMany = (
    items: Task[],
    request: () => PromiseLike<{ error: unknown }>,
  ) => {
    if (items.length === 0) return;
    const ids = items.map((item) => item.id);
    runtime.beginMutation(ids);
    runtime.dispatch({ type: "remove", ids: new Set(ids) });

    void (async () => {
      let ok = false;
      try {
        const { error } = await request();
        ok = !error;
      } catch {
        ok = false;
      }
      runtime.endMutation(ids);
      if (!ok) {
        runtime.dispatch({ type: "add", tasks: items });
        runtime.showToast(DELETE_ERROR);
      }
    })();
  };

  const remove = (task: Task) => {
    const target =
      runtime.getState().tasks.find((item) => item.id === task.id) ?? task;
    const snapshot: Task = { ...target };
    runtime.lastDeletedTaskRef.current = snapshot;

    runtime.beginMutation([snapshot.id]);
    runtime.dispatch({ type: "remove", ids: new Set([snapshot.id]) });

    runtime.showToast("Item excluído", {
      durationMs: 6000,
      action: {
        label: "Desfazer",
        onAction: () => {
          const toRestore = runtime.lastDeletedTaskRef.current;
          if (!toRestore || toRestore.id !== snapshot.id) return;
          runtime.lastDeletedTaskRef.current = null;

          runtime.beginMutation([toRestore.id]);
          runtime.dispatch({ type: "add", tasks: [toRestore] });

          runtime.enqueue(toRestore.id, async () => {
            let ok = false;
            try {
              const supabase = runtime.getSupabase();
              const userId = await runtime.getUserId();
              if (userId) {
                const { error } = await supabase
                  .from("tarefas")
                  .insert(taskFullRow(toRestore, userId));
                ok = !error;
              }
            } catch {
              ok = false;
            }
            runtime.endMutation([toRestore.id]);
            if (!ok) {
              runtime.dispatch({ type: "remove", ids: new Set([toRestore.id]) });
              runtime.showToast(UNDO_DELETE_ERROR);
            }
          });
        },
      },
    });

    runtime.enqueue(snapshot.id, async () => {
      let ok = false;
      try {
        const { error } = await runtime
          .getSupabase()
          .from("tarefas")
          .delete()
          .eq("id", snapshot.id);
        ok = !error;
      } catch {
        ok = false;
      }
      runtime.endMutation([snapshot.id]);
      if (!ok) {
        if (runtime.lastDeletedTaskRef.current?.id === snapshot.id) {
          runtime.lastDeletedTaskRef.current = null;
        }
        runtime.dispatch({ type: "add", tasks: [snapshot] });
        runtime.showToast(DELETE_ERROR);
      }
    });
  };

  const postponeTask = (id: string, newDateISO: string) => {
    const current = runtime.getState().tasks.find((item) => item.id === id);
    if (!current) return;
    const previousDate = current.data;
    if (previousDate === newDateISO) return;

    runtime.beginMutation([id]);
    runtime.dispatch({ type: "update", id, changes: { data: newDateISO } });

    runtime.showToast(`Item adiado para ${formatShortBR(newDateISO)}`, {
      durationMs: 6000,
      action: {
        label: "Desfazer",
        onAction: () => {
          runtime.beginMutation([id]);
          runtime.dispatch({
            type: "update",
            id,
            changes: { data: previousDate },
          });
          runtime.enqueue(id, async () => {
            let ok = false;
            try {
              const { data, error } = await runtime
                .getSupabase()
                .from("tarefas")
                .update({ data: previousDate })
                .eq("id", id)
                .select("id");
              ok = !error && !!data && data.length > 0;
            } catch {
              ok = false;
            }
            runtime.endMutation([id]);
            if (!ok) {
              runtime.dispatch({
                type: "update",
                id,
                changes: { data: newDateISO },
                guard: { data: previousDate },
              });
              runtime.showToast(EDIT_ERROR);
            }
          });
        },
      },
    });

    runtime.enqueue(id, async () => {
      let ok = false;
      let isDuplicate = false;
      try {
        const { data, error } = await runtime
          .getSupabase()
          .from("tarefas")
          .update({ data: newDateISO })
          .eq("id", id)
          .select("id");
        if (error) {
          isDuplicate = isDuplicateKeyError(error);
        }
        ok = !error && !!data && data.length > 0;
      } catch {
        ok = false;
      }
      runtime.endMutation([id]);
      if (!ok) {
        runtime.dispatch({
          type: "update",
          id,
          changes: { data: previousDate },
          guard: { data: newDateISO },
        });
        runtime.showToast(isDuplicate ? DUPLICATE_DATE_ERROR : EDIT_ERROR);
      }
    });
  };

  const postponeTasksToToday = (tasksToMove: Task[]) => {
    const today = runtime.getState().today ?? todayISO();
    const targets = tasksToMove
      .map(
        (t) => runtime.getState().tasks.find((item) => item.id === t.id) ?? t,
      )
      .filter((t) => !t.feito && t.data < today);
    if (targets.length === 0) return;

    const snapshots = targets.map((t) => ({ ...t }));
    const ids = snapshots.map((t) => t.id);
    const originalDates = new Map(snapshots.map((t) => [t.id, t.data]));
    const todayDates = new Map(snapshots.map((t) => [t.id, today]));

    runtime.beginMutation(ids);
    runtime.dispatch({ type: "updateManyDates", datesById: todayDates });

    const count = snapshots.length;
    const toastMsg =
      count === 1
        ? "1 item movido para hoje"
        : `${count} itens movidos para hoje`;

    runtime.showToast(toastMsg, {
      durationMs: 6000,
      action: {
        label: "Desfazer",
        onAction: () => {
          runtime.beginMutation(ids);
          runtime.dispatch({
            type: "updateManyDates",
            datesById: originalDates,
          });

          void (async () => {
            let ok = false;
            try {
              const supabase = runtime.getSupabase();
              const uniqueOriginalDates = new Set(originalDates.values());
              if (uniqueOriginalDates.size === 1) {
                const [onlyDate] = uniqueOriginalDates;
                const { error } = await supabase
                  .from("tarefas")
                  .update({ data: onlyDate })
                  .in("id", ids);
                ok = !error;
              } else {
                const userId = await runtime.getUserId();
                if (userId) {
                  const currentTasks = snapshots.map((snap) => {
                    const live =
                      runtime.getState().tasks.find((t) => t.id === snap.id) ??
                      snap;
                    return taskFullRow({ ...live, data: snap.data }, userId);
                  });
                  const { error } = await supabase
                    .from("tarefas")
                    .upsert(currentTasks, { onConflict: "id" });
                  ok = !error;
                }
              }
            } catch {
              ok = false;
            }
            runtime.endMutation(ids);
            if (!ok) {
              runtime.dispatch({
                type: "updateManyDates",
                datesById: todayDates,
              });
              runtime.showToast(EDIT_ERROR);
            }
          })();
        },
      },
    });

    void (async () => {
      let ok = false;
      let isDuplicate = false;
      try {
        const { data, error } = await runtime
          .getSupabase()
          .from("tarefas")
          .update({ data: today })
          .in("id", ids)
          .select("id");
        if (error) {
          isDuplicate = isDuplicateKeyError(error);
        }
        ok = !error && !!data && data.length > 0;
      } catch {
        ok = false;
      }
      runtime.endMutation(ids);
      if (!ok) {
        runtime.dispatch({
          type: "updateManyDates",
          datesById: originalDates,
        });
        runtime.showToast(isDuplicate ? DUPLICATE_DATE_ERROR : EDIT_ERROR);
      }
    })();
  };

  const removeSeries = (task: Task) => {
    const serieId = task.serie_id;
    if (serieId === null) {
      remove(task);
      return;
    }
    const items = runtime
      .getState()
      .tasks.filter((item) => item.serie_id === serieId);
    removeMany(items, () =>
      runtime.getSupabase().from("tarefas").delete().eq("serie_id", serieId),
    );
  };

  const addMany = (tasks: Task[]) => {
    if (tasks.length === 0) return;
    runtime.touch(tasks.map((task) => task.id));
    runtime.dispatch({ type: "add", tasks });
  };

  const createTasks = async (inputs: TaskInput[]): Promise<Task[] | null> => {
    if (inputs.length === 0) return [];
    const ids = inputs.map(() => crypto.randomUUID());
    runtime.beginMutation(ids);

    try {
      const userId = await runtime.getUserId();
      if (!userId) return null;

      const rows = inputs.map((item, index) => ({
        id: ids[index],
        user_id: userId,
        titulo: item.titulo,
        data: item.data,
        feito: item.feito ?? false,
        serie_id: item.serie_id,
        valor: item.valor,
        tipo: item.tipo,
        plano_id: item.plano_id,
        etiqueta_id: item.etiqueta_id,
      }));

      const { data, error } = await runtime
        .getSupabase()
        .from("tarefas")
        .insert(rows)
        .select(TASK_COLUMNS);

      if (error || !data) return null;

      const created = (data as Record<string, unknown>[]).map(mapTaskRow);
      if (created.length > 0) {
        runtime.touch(created.map((task) => task.id));
        runtime.dispatch({ type: "add", tasks: created });
      }
      if (created.length < rows.length) {
        void runtime.revalidate();
      }
      return created;
    } catch {
      return null;
    } finally {
      runtime.endMutation(ids);
    }
  };

  const endCorrection = () => runtime.endCorrection();

  return {
    toggle,
    updateTask,
    remove,
    removeSeries,
    postponeTask,
    postponeTasksToToday,
    addMany,
    createTasks,
    endCorrection,
  };
}
