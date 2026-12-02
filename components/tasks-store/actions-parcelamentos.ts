import {
  dataMensalDaParcela,
  gerarParcelas,
  tituloDaParcela,
  totalMinimo,
} from "@/lib/installments";
import { roundMoney } from "@/lib/money";
import { mapTaskRow } from "@/lib/plans";
import type { Parcelamento, Task } from "@/lib/types";
import {
  PARCELA_BATCH_SIZE,
  TASK_COLUMNS,
  type StoreRuntime,
} from "./runtime";
import type {
  ActionsValue,
  ParcelamentoEdit,
  ParcelamentoInput,
  TaskEdit,
} from "./types";

const PARCELAMENTO_ADD_ERROR =
  "Não foi possível criar o parcelamento. Nada foi salvo.";
const PARCELAMENTO_EDIT_ERROR =
  "Não foi possível salvar o parcelamento. A alteração foi desfeita.";
const PARCELAMENTO_DELETE_ERROR =
  "Não foi possível excluir o parcelamento. Ele foi restaurado.";
const PARCELAMENTO_QUITAR_ERROR =
  "Não foi possível quitar o parcelamento. Nada foi alterado.";

/** Monta a tarefa (parcela) de um parcelamento, com id novo gerado no navegador. */
function buildParcelaTask(
  parc: Parcelamento,
  numero: number,
  data: string,
  valor: number,
  total: number,
): Task {
  return {
    id: crypto.randomUUID(),
    titulo: tituloDaParcela(parc.titulo, numero, total),
    data,
    feito: false,
    grupo: null,
    serie_id: null,
    criado_em: new Date().toISOString(),
    plano_id: parc.plano_id,
    etiqueta_id: parc.etiqueta_id,
    recorrencia_id: null,
    parcelamento_id: parc.id,
    parcela_numero: numero,
    valor,
    tipo: "saida",
  };
}

/** Linha de public.tarefas para inserir/atualizar uma parcela. */
function parcelaInsertRow(task: Task, userId: string) {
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
    parcelamento_id: task.parcelamento_id ?? null,
    parcela_numero: task.parcela_numero ?? null,
  };
}

export type ParcelamentoActions = Pick<
  ActionsValue,
  | "addParcelamento"
  | "updateParcelamento"
  | "removeParcelamento"
  | "quitarParcelamento"
>;

export function createParcelamentoActions(
  runtime: StoreRuntime,
): ParcelamentoActions {
  const addParcelamento = (input: ParcelamentoInput) => {
    const id = crypto.randomUUID();
    const parcelamento: Parcelamento = {
      id,
      criado_em: new Date().toISOString(),
      ...input,
    };
    const tasks = gerarParcelas(parcelamento).map((parcela) =>
      buildParcelaTask(
        parcelamento,
        parcela.numero,
        parcela.data,
        parcela.valor,
        input.total_parcelas,
      ),
    );
    const ids = [id, ...tasks.map((task) => task.id)];

    runtime.beginMutation(ids);
    runtime.dispatch({ type: "addParcelamento", parcelamento, tasks });

    void (async () => {
      let ok = false;
      const supabase = runtime.getSupabase();
      try {
        const userId = await runtime.getUserId();
        if (userId) {
          const { error } = await supabase
            .from("parcelamentos")
            .insert({ id, user_id: userId, ...input });
          if (!error) {
            ok = true;
            for (let i = 0; i < tasks.length; i += PARCELA_BATCH_SIZE) {
              const batch = tasks
                .slice(i, i + PARCELA_BATCH_SIZE)
                .map((task) => parcelaInsertRow(task, userId));
              const { error: batchError } = await supabase
                .from("tarefas")
                .upsert(batch, {
                  onConflict: "parcelamento_id,parcela_numero",
                  ignoreDuplicates: true,
                });
              if (batchError) {
                ok = false;
                break;
              }
            }
          }
        }
      } catch {
        ok = false;
      }
      if (!ok) {
        // Reversão: apaga as parcelas já inseridas e o parcelamento (melhor esforço).
        try {
          await supabase.from("tarefas").delete().eq("parcelamento_id", id);
          await supabase.from("parcelamentos").delete().eq("id", id);
        } catch {
          // Sem rede: a próxima carga reconcilia o estado.
        }
      }
      runtime.endMutation(ids);
      if (!ok) {
        runtime.dispatch({
          type: "removeParcelamento",
          id,
          removedTaskIds: new Set(tasks.map((task) => task.id)),
        });
        runtime.showToast(PARCELAMENTO_ADD_ERROR);
      }
    })();
  };

  const updateParcelamento = (id: string, changes: ParcelamentoEdit) => {
    const state = runtime.getState();
    const current = state.parcelamentos.find((item) => item.id === id);
    if (!current) return;
    const allTasks = state.tasks;
    const linked = allTasks.filter(
      (task) => task.parcelamento_id === id && task.parcela_numero != null,
    );

    // O total nunca fica abaixo da maior parcela já paga (nem acima de 120).
    const nextChanges: ParcelamentoEdit = { ...changes };
    if (changes.total_parcelas !== undefined) {
      nextChanges.total_parcelas = Math.max(
        totalMinimo(current, allTasks),
        Math.min(120, Math.round(changes.total_parcelas)),
      );
    }
    const keys = (Object.keys(nextChanges) as (keyof ParcelamentoEdit)[]).filter(
      (key) =>
        nextChanges[key] !== undefined && nextChanges[key] !== current[key],
    );
    if (keys.length === 0) return;
    const effective = Object.fromEntries(
      keys.map((key) => [key, nextChanges[key]]),
    ) as ParcelamentoEdit;
    const previous = Object.fromEntries(
      keys.map((key) => [key, current[key]]),
    ) as ParcelamentoEdit;
    const next: Parcelamento = { ...current, ...effective };
    const nextTotal = next.total_parcelas;

    const titleChanged =
      effective.titulo !== undefined || effective.total_parcelas !== undefined;
    const valorChanged = effective.valor_parcela !== undefined;
    const diaChanged = effective.dia_do_mes !== undefined;
    const planoChanged =
      effective.plano_id !== undefined || "plano_id" in effective;
    const etiquetaChanged =
      effective.etiqueta_id !== undefined || "etiqueta_id" in effective;

    // Só as parcelas pendentes mudam; as pagas e o histórico ficam como estão.
    const patches = new Map<string, { task: Task; patch: TaskEdit }>();
    const removed: Task[] = [];
    for (const task of linked) {
      if (task.feito) continue;
      const numero = task.parcela_numero as number;
      if (numero > nextTotal) {
        removed.push(task);
        continue;
      }
      const patch: TaskEdit = {};
      if (titleChanged) {
        patch.titulo = tituloDaParcela(next.titulo, numero, nextTotal);
      }
      if (
        valorChanged &&
        task.valor !== null &&
        roundMoney(task.valor) === roundMoney(current.valor_parcela)
      ) {
        patch.valor = next.valor_parcela;
      }
      if (planoChanged) patch.plano_id = next.plano_id;
      if (etiquetaChanged) patch.etiqueta_id = next.etiqueta_id;
      if (diaChanged) {
        patch.data = dataMensalDaParcela(next, numero, next.dia_do_mes);
      }
      const patchKeys = (Object.keys(patch) as (keyof TaskEdit)[]).filter(
        (key) => patch[key] !== task[key],
      );
      if (patchKeys.length === 0) continue;
      patches.set(task.id, {
        task,
        patch: Object.fromEntries(
          patchKeys.map((key) => [key, patch[key]]),
        ) as TaskEdit,
      });
    }

    const added: Task[] =
      nextTotal > current.total_parcelas
        ? gerarParcelas(next)
            .filter((parcela) => parcela.numero > current.total_parcelas)
            .map((parcela) =>
              buildParcelaTask(
                next,
                parcela.numero,
                parcela.data,
                parcela.valor,
                nextTotal,
              ),
            )
        : [];

    const touchedIds = [
      id,
      ...patches.keys(),
      ...removed.map((task) => task.id),
      ...added.map((task) => task.id),
    ];
    runtime.beginMutation(touchedIds);
    runtime.dispatch({ type: "updateParcelamento", id, changes: effective });
    for (const [taskId, { patch }] of patches) {
      runtime.dispatch({ type: "update", id: taskId, changes: patch });
    }
    if (removed.length > 0) {
      runtime.dispatch({
        type: "remove",
        ids: new Set(removed.map((task) => task.id)),
      });
    }
    if (added.length > 0) runtime.dispatch({ type: "add", tasks: added });

    runtime.enqueue(id, async () => {
      let ok = false;
      try {
        const supabase = runtime.getSupabase();
        const userId = await runtime.getUserId();
        if (!userId) throw new Error("sem usuário");

        const { data, error } = await supabase
          .from("parcelamentos")
          .update(effective)
          .eq("id", id)
          .select("id");
        if (error || !data || data.length === 0) {
          throw new Error("parcelamento");
        }

        if (removed.length > 0) {
          const { error: delError } = await supabase
            .from("tarefas")
            .delete()
            .eq("parcelamento_id", id)
            .eq("feito", false)
            .gt("parcela_numero", nextTotal);
          if (delError) throw new Error("remover");
        }

        const patchRows = [...patches.values()].map(({ task, patch }) =>
          parcelaInsertRow({ ...task, ...patch }, userId),
        );
        for (let i = 0; i < patchRows.length; i += PARCELA_BATCH_SIZE) {
          const { error: upError } = await supabase
            .from("tarefas")
            .upsert(patchRows.slice(i, i + PARCELA_BATCH_SIZE), {
              onConflict: "id",
            });
          if (upError) throw new Error("atualizar");
        }

        if (added.length > 0) {
          for (let i = 0; i < added.length; i += PARCELA_BATCH_SIZE) {
            const batch = added
              .slice(i, i + PARCELA_BATCH_SIZE)
              .map((task) => parcelaInsertRow(task, userId));
            const { error: addError } = await supabase
              .from("tarefas")
              .upsert(batch, {
                onConflict: "parcelamento_id,parcela_numero",
                ignoreDuplicates: true,
              });
            if (addError) throw new Error("criar");
          }
          // Reconcilia com o que existe no banco (idempotência em reenvios).
          const { data: rows } = await supabase
            .from("tarefas")
            .select(TASK_COLUMNS)
            .eq("parcelamento_id", id)
            .gt("parcela_numero", current.total_parcelas);
          if (rows) {
            const mapped = (rows as Record<string, unknown>[]).map(mapTaskRow);
            const mappedIds = new Set(mapped.map((task) => task.id));
            const stale = added.filter((task) => !mappedIds.has(task.id));
            runtime.touch(mapped.map((task) => task.id));
            if (stale.length > 0) {
              runtime.dispatch({
                type: "remove",
                ids: new Set(stale.map((task) => task.id)),
              });
            }
            runtime.dispatch({ type: "add", tasks: mapped });
          }
        }
        ok = true;
      } catch {
        ok = false;
      }
      runtime.endMutation(touchedIds);
      if (!ok) {
        runtime.dispatch({
          type: "updateParcelamento",
          id,
          changes: previous,
          guard: effective,
        });
        for (const [taskId, { task, patch }] of patches) {
          const prevPatch = Object.fromEntries(
            (Object.keys(patch) as (keyof TaskEdit)[]).map((key) => [
              key,
              task[key],
            ]),
          ) as TaskEdit;
          runtime.dispatch({
            type: "update",
            id: taskId,
            changes: prevPatch,
            guard: patch,
          });
        }
        if (added.length > 0) {
          runtime.dispatch({
            type: "remove",
            ids: new Set(added.map((task) => task.id)),
          });
        }
        if (removed.length > 0) {
          runtime.dispatch({ type: "add", tasks: removed });
        }
        runtime.showToast(PARCELAMENTO_EDIT_ERROR);
        // O banco pode ter aplicado parte das mudanças: sincroniza com a verdade do servidor.
        void runtime.revalidate();
      }
    });
  };

  const removeParcelamento = (
    id: string,
    options?: { removePending?: boolean },
  ) => {
    const state = runtime.getState();
    const parcelamento = state.parcelamentos.find((item) => item.id === id);
    if (!parcelamento) return;
    const removePending = options?.removePending ?? false;
    const linked = state.tasks.filter((task) => task.parcelamento_id === id);
    const removedTasks = removePending
      ? linked.filter((task) => !task.feito)
      : [];
    const removedIds = new Set(removedTasks.map((task) => task.id));
    const detachedIds = linked
      .filter((task) => !removedIds.has(task.id))
      .map((task) => task.id);
    const ids = [id, ...linked.map((task) => task.id)];

    runtime.beginMutation(ids);
    runtime.dispatch({
      type: "removeParcelamento",
      id,
      removedTaskIds: removedIds,
    });

    void (async () => {
      let ok = false;
      try {
        const supabase = runtime.getSupabase();
        let pendingOk = true;
        if (removePending) {
          const { error } = await supabase
            .from("tarefas")
            .delete()
            .eq("parcelamento_id", id)
            .eq("feito", false);
          pendingOk = !error;
        }
        if (pendingOk) {
          const { error } = await supabase
            .from("parcelamentos")
            .delete()
            .eq("id", id);
          ok = !error;
        }
      } catch {
        ok = false;
      }
      runtime.endMutation(ids);
      if (!ok) {
        runtime.dispatch({
          type: "restoreParcelamento",
          parcelamento,
          removedTasks,
          linkedTaskIds: new Set(detachedIds),
        });
        runtime.showToast(PARCELAMENTO_DELETE_ERROR);
        void runtime.revalidate();
      }
    })();
  };

  const quitarParcelamento = (
    id: string,
    valorPago: number,
    dataISO: string,
  ) => {
    const state = runtime.getState();
    const parc = state.parcelamentos.find((item) => item.id === id);
    if (!parc || parc.quitado_em) return;
    const pendentes = state.tasks
      .filter(
        (task) =>
          task.parcelamento_id === id &&
          task.parcela_numero != null &&
          !task.feito,
      )
      .sort((a, b) => (a.parcela_numero ?? 0) - (b.parcela_numero ?? 0));
    if (pendentes.length === 0) return;

    const [primeira, ...demais] = pendentes;
    const soma = roundMoney(
      pendentes.reduce(
        (acc, task) => acc + (task.valor ?? parc.valor_parcela),
        0,
      ),
    );
    const changes: Partial<Task> = {
      titulo: `${parc.titulo} (quitação)`,
      feito: true,
      feito_em: dataISO,
      valor: soma,
      tipo: "saida",
      valor_pago: valorPago,
    };
    const previousFirst: Partial<Task> = {
      titulo: primeira.titulo,
      feito: false,
      feito_em: primeira.feito_em ?? null,
      valor: primeira.valor,
      tipo: primeira.tipo,
      valor_pago: primeira.valor_pago ?? null,
    };
    const ids = [id, ...pendentes.map((task) => task.id)];

    runtime.beginMutation(ids);
    runtime.dispatch({ type: "update", id: primeira.id, changes });
    if (demais.length > 0) {
      runtime.dispatch({
        type: "remove",
        ids: new Set(demais.map((task) => task.id)),
      });
    }
    runtime.dispatch({
      type: "updateParcelamento",
      id,
      changes: { quitado_em: dataISO, valor_quitacao: valorPago },
    });

    void (async () => {
      let ok = false;
      try {
        const { error } = await runtime.getSupabase().rpc("quitar_parcelamento", {
          p_id: id,
          p_valor: valorPago,
          p_data: dataISO,
        });
        ok = !error;
      } catch {
        ok = false;
      }
      runtime.endMutation(ids);
      if (!ok) {
        runtime.dispatch({
          type: "updateParcelamento",
          id,
          changes: { quitado_em: null, valor_quitacao: null },
        });
        runtime.dispatch({
          type: "update",
          id: primeira.id,
          changes: previousFirst,
        });
        if (demais.length > 0) {
          runtime.dispatch({ type: "add", tasks: demais });
        }
        runtime.showToast(PARCELAMENTO_QUITAR_ERROR);
      } else {
        // Reconcilia com o que a função SQL gravou de fato.
        void runtime.revalidate();
      }
    })();
  };

  return {
    addParcelamento,
    updateParcelamento,
    removeParcelamento,
    quitarParcelamento,
  };
}
