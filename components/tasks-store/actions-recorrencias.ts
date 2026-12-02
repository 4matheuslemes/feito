import { addDaysISO, todayISO } from "@/lib/dates";
import type { Recorrencia } from "@/lib/types";
import type { StoreRuntime } from "./runtime";
import type {
  ActionsValue,
  RecorrenciaEdit,
  RecorrenciaInput,
  TaskEdit,
} from "./types";

const RECORRENCIA_ADD_ERROR =
  "Não foi possível criar a conta mensal. Tente de novo.";
const RECORRENCIA_EDIT_ERROR =
  "Não foi possível salvar a conta mensal. A alteração foi desfeita.";
const RECORRENCIA_DELETE_ERROR =
  "Não foi possível excluir a conta mensal. Ela foi restaurada.";

export type RecorrenciaActions = Pick<
  ActionsValue,
  | "addRecorrencia"
  | "updateRecorrencia"
  | "removeRecorrencia"
  | "toggleRecorrencia"
>;

export function createRecorrenciaActions(
  runtime: StoreRuntime,
): RecorrenciaActions {
  const addRecorrencia = (input: RecorrenciaInput) => {
    const id = crypto.randomUUID();
    const criado_em = new Date().toISOString();
    const recorrencia: Recorrencia = {
      id,
      criado_em,
      gerado_ate: null,
      ...input,
    };
    runtime.beginMutation([id]);
    runtime.dispatch({ type: "addRecorrencia", recorrencia });

    void (async () => {
      let ok = false;
      try {
        const supabase = runtime.getSupabase();
        const userId = await runtime.getUserId();
        if (userId) {
          const { error } = await supabase
            .from("recorrencias")
            .insert({ id, user_id: userId, gerado_ate: null, ...input });
          ok = !error;
        }
      } catch {
        ok = false;
      }
      runtime.endMutation([id]);
      if (!ok) {
        runtime.dispatch({ type: "removeRecorrencia", id });
        runtime.showToast(RECORRENCIA_ADD_ERROR);
      } else if (recorrencia.ativo) {
        void runtime.generateRecorrencias();
      }
    })();
  };

  const updateRecorrencia = (id: string, changes: RecorrenciaEdit) => {
    const state = runtime.getState();
    const current = state.recorrencias.find((item) => item.id === id);
    if (!current) return;
    const keys = Object.keys(changes) as (keyof RecorrenciaEdit)[];
    if (keys.length === 0) return;

    const today = state.today || todayISO();
    const scheduleChanged =
      (changes.dia_do_mes !== undefined &&
        changes.dia_do_mes !== current.dia_do_mes) ||
      (changes.data_inicio !== undefined &&
        changes.data_inicio !== current.data_inicio) ||
      (changes.data_fim !== undefined &&
        changes.data_fim !== current.data_fim);

    const metaChanges: TaskEdit = {};
    if (changes.titulo !== undefined && changes.titulo !== current.titulo) {
      metaChanges.titulo = changes.titulo;
    }
    if (changes.valor !== undefined && changes.valor !== current.valor) {
      metaChanges.valor = changes.valor;
    }
    if (changes.tipo !== undefined && changes.tipo !== current.tipo) {
      metaChanges.tipo = changes.tipo;
    }
    if (
      changes.plano_id !== undefined &&
      changes.plano_id !== current.plano_id
    ) {
      metaChanges.plano_id = changes.plano_id;
    }
    if (
      changes.etiqueta_id !== undefined &&
      changes.etiqueta_id !== current.etiqueta_id
    ) {
      metaChanges.etiqueta_id = changes.etiqueta_id;
    }

    const futurePendingTasks = state.tasks.filter(
      (t) => t.recorrencia_id === id && !t.feito && t.data >= today,
    );
    const futureTaskIds = futurePendingTasks.map((t) => t.id);

    if (scheduleChanged) {
      const nextDataInicio = changes.data_inicio ?? current.data_inicio;
      const baseDate = nextDataInicio > today ? nextDataInicio : today;
      const resetGeradoAte = addDaysISO(baseDate, -1);
      const fullChanges: RecorrenciaEdit = {
        ...changes,
        gerado_ate: resetGeradoAte,
      };
      const fullKeys = Object.keys(fullChanges) as (keyof RecorrenciaEdit)[];
      const previous = Object.fromEntries(
        fullKeys.map((key) => [key, current[key]]),
      ) as RecorrenciaEdit;

      runtime.beginMutation([id, ...futureTaskIds]);
      runtime.dispatch({
        type: "updateRecorrencia",
        id,
        changes: fullChanges,
      });
      if (futureTaskIds.length > 0) {
        runtime.dispatch({ type: "remove", ids: new Set(futureTaskIds) });
      }

      runtime.enqueue(id, async () => {
        let ok = false;
        let partialWrite = false;
        try {
          const supabase = runtime.getSupabase();
          const { error: delError } = await supabase
            .from("tarefas")
            .delete()
            .eq("recorrencia_id", id)
            .eq("feito", false)
            .gte("data", today);
          if (!delError) {
            partialWrite = true;
            const { data, error: recError } = await supabase
              .from("recorrencias")
              .update(fullChanges)
              .eq("id", id)
              .select("id");
            ok = !recError && !!data && data.length > 0;
          }
        } catch {
          ok = false;
        }
        runtime.endMutation([id, ...futureTaskIds]);
        if (!ok) {
          runtime.dispatch({
            type: "updateRecorrencia",
            id,
            changes: previous,
            guard: fullChanges,
          });
          if (futurePendingTasks.length > 0) {
            runtime.dispatch({ type: "add", tasks: futurePendingTasks });
          }
          runtime.showToast(RECORRENCIA_EDIT_ERROR);
          if (partialWrite) {
            // O banco já pode ter removido as tarefas futuras: sincroniza com o servidor.
            void runtime.revalidate();
          }
        } else if (changes.ativo ?? current.ativo) {
          void runtime.generateRecorrencias();
        }
      });
    } else {
      const previous = Object.fromEntries(
        keys.map((key) => [key, current[key]]),
      ) as RecorrenciaEdit;
      const hasMetaChanges = Object.keys(metaChanges).length > 0;
      const affectedIds = hasMetaChanges ? [id, ...futureTaskIds] : [id];

      runtime.beginMutation(affectedIds);
      runtime.dispatch({ type: "updateRecorrencia", id, changes });
      if (hasMetaChanges) {
        for (const task of futurePendingTasks) {
          runtime.dispatch({ type: "update", id: task.id, changes: metaChanges });
        }
      }

      runtime.enqueue(id, async () => {
        let ok = false;
        let partialWrite = false;
        try {
          const supabase = runtime.getSupabase();
          const { data, error: recError } = await supabase
            .from("recorrencias")
            .update(changes)
            .eq("id", id)
            .select("id");
          ok = !recError && !!data && data.length > 0;
          if (ok && hasMetaChanges) {
            partialWrite = true;
            const { error: taskError } = await supabase
              .from("tarefas")
              .update(metaChanges)
              .eq("recorrencia_id", id)
              .eq("feito", false)
              .gte("data", today);
            ok = !taskError;
          }
        } catch {
          ok = false;
        }
        runtime.endMutation(affectedIds);
        if (!ok) {
          runtime.dispatch({
            type: "updateRecorrencia",
            id,
            changes: previous,
            guard: changes,
          });
          if (hasMetaChanges) {
            const metaKeys = Object.keys(metaChanges) as (keyof TaskEdit)[];
            for (const task of futurePendingTasks) {
              const prevTaskMeta = Object.fromEntries(
                metaKeys.map((k) => [k, task[k]]),
              ) as TaskEdit;
              runtime.dispatch({
                type: "update",
                id: task.id,
                changes: prevTaskMeta,
                guard: metaChanges,
              });
            }
          }
          runtime.showToast(RECORRENCIA_EDIT_ERROR);
          if (partialWrite) {
            void runtime.revalidate();
          }
        } else if (changes.ativo ?? current.ativo) {
          void runtime.generateRecorrencias();
        }
      });
    }
  };

  const removeRecorrencia = (
    id: string,
    options?: { removeFutureTasks?: boolean },
  ) => {
    const state = runtime.getState();
    const recorrencia = state.recorrencias.find((item) => item.id === id);
    if (!recorrencia) return;
    const removeFutureTasks = options?.removeFutureTasks ?? false;
    const today = state.today || todayISO();

    const allLinkedTasks = state.tasks.filter((t) => t.recorrencia_id === id);
    const futurePendingTasks = removeFutureTasks
      ? allLinkedTasks.filter((t) => !t.feito && t.data >= today)
      : [];
    const removedTaskIds = new Set(futurePendingTasks.map((t) => t.id));
    const detachedTaskIds = allLinkedTasks
      .filter((t) => !removedTaskIds.has(t.id))
      .map((t) => t.id);
    const allAffectedIds = [id, ...allLinkedTasks.map((t) => t.id)];

    runtime.beginMutation(allAffectedIds);
    runtime.dispatch({
      type: "removeRecorrencia",
      id,
      removeFutureFrom: removeFutureTasks ? today : undefined,
    });

    void (async () => {
      let ok = false;
      let partialWrite = false;
      try {
        const supabase = runtime.getSupabase();
        let tasksOk = true;
        if (removeFutureTasks) {
          const { error: tasksError } = await supabase
            .from("tarefas")
            .delete()
            .eq("recorrencia_id", id)
            .eq("feito", false)
            .gte("data", today);
          tasksOk = !tasksError;
          if (tasksOk) partialWrite = true;
        }
        if (tasksOk) {
          const { error } = await supabase
            .from("recorrencias")
            .delete()
            .eq("id", id);
          ok = !error;
        }
      } catch {
        ok = false;
      }
      runtime.endMutation(allAffectedIds);
      if (!ok) {
        runtime.dispatch({
          type: "restoreRecorrencia",
          recorrencia,
          linkedTaskIds: new Set(detachedTaskIds),
          restoredTasks: futurePendingTasks,
        });
        runtime.showToast(RECORRENCIA_DELETE_ERROR);
        if (partialWrite) {
          // As tarefas futuras já podem ter sido removidas no banco: sincroniza com o servidor.
          void runtime.revalidate();
        }
      }
    })();
  };

  const toggleRecorrencia = (id: string) => {
    const current = runtime
      .getState()
      .recorrencias.find((item) => item.id === id);
    if (!current) return;
    updateRecorrencia(id, { ativo: !current.ativo });
  };

  return {
    addRecorrencia,
    updateRecorrencia,
    removeRecorrencia,
    toggleRecorrencia,
  };
}
