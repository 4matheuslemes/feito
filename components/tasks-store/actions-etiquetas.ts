import type { Etiqueta } from "@/lib/types";
import type { StoreRuntime } from "./runtime";
import type { ActionsValue, EtiquetaEdit, EtiquetaInput } from "./types";

const ETIQUETA_ADD_ERROR = "Não foi possível criar a etiqueta. Tente de novo.";
const ETIQUETA_EDIT_ERROR =
  "Não foi possível salvar a etiqueta. A alteração foi desfeita.";
const ETIQUETA_DELETE_ERROR =
  "Não foi possível excluir a etiqueta. Ela foi restaurada.";

export type EtiquetaActions = Pick<
  ActionsValue,
  "addEtiqueta" | "updateEtiqueta" | "removeEtiqueta"
>;

export function createEtiquetaActions(runtime: StoreRuntime): EtiquetaActions {
  const addEtiqueta = (input: EtiquetaInput) => {
    const id = crypto.randomUUID();
    const etiqueta: Etiqueta = { id, ...input };
    runtime.beginMutation([id]);
    runtime.dispatch({ type: "addEtiqueta", etiqueta });

    void (async () => {
      let ok = false;
      try {
        const supabase = runtime.getSupabase();
        const userId = await runtime.getUserId();
        if (userId) {
          const { error } = await supabase
            .from("etiquetas")
            .insert({ id, user_id: userId, ...input });
          ok = !error;
        }
      } catch {
        ok = false;
      }
      runtime.endMutation([id]);
      if (!ok) {
        runtime.dispatch({ type: "removeEtiqueta", id });
        runtime.showToast(ETIQUETA_ADD_ERROR);
      }
    })();
  };

  const updateEtiqueta = (id: string, changes: EtiquetaEdit) => {
    const current = runtime.getState().etiquetas.find((item) => item.id === id);
    if (!current) return;
    const keys = Object.keys(changes) as (keyof EtiquetaEdit)[];
    if (keys.length === 0) return;
    const previous = Object.fromEntries(
      keys.map((key) => [key, current[key]]),
    ) as EtiquetaEdit;

    runtime.beginMutation([id]);
    runtime.dispatch({ type: "updateEtiqueta", id, changes });

    runtime.enqueue(id, async () => {
      let ok = false;
      try {
        const { data, error } = await runtime
          .getSupabase()
          .from("etiquetas")
          .update(changes)
          .eq("id", id)
          .select("id");
        ok = !error && !!data && data.length > 0;
      } catch {
        ok = false;
      }
      runtime.endMutation([id]);
      if (!ok) {
        runtime.dispatch({
          type: "updateEtiqueta",
          id,
          changes: previous,
          guard: changes,
        });
        runtime.showToast(ETIQUETA_EDIT_ERROR);
      }
    });
  };

  const removeEtiqueta = (id: string) => {
    const state = runtime.getState();
    const etiqueta = state.etiquetas.find((item) => item.id === id);
    if (!etiqueta) return;
    const taskIds = state.tasks
      .filter((task) => task.etiqueta_id === id)
      .map((task) => task.id);
    const habitoIds = state.habitos
      .filter((habito) => habito.etiqueta_id === id)
      .map((habito) => habito.id);
    const recorrenciaIds = state.recorrencias
      .filter((rec) => rec.etiqueta_id === id)
      .map((rec) => rec.id);
    const parcelamentoIds = state.parcelamentos
      .filter((parc) => parc.etiqueta_id === id)
      .map((parc) => parc.id);
    const sonhoIds = state.sonhos
      .filter((sonho) => sonho.etiqueta_id === id)
      .map((sonho) => sonho.id);
    const removedLimites = state.limites.filter(
      (lim) => lim.etiqueta_id === id,
    );
    const limiteIds = removedLimites.map((lim) => lim.id);
    const allIds = [
      id,
      ...taskIds,
      ...habitoIds,
      ...recorrenciaIds,
      ...parcelamentoIds,
      ...sonhoIds,
      ...limiteIds,
    ];

    runtime.beginMutation(allIds);
    runtime.dispatch({ type: "removeEtiqueta", id });

    void (async () => {
      let ok = false;
      try {
        const { error } = await runtime
          .getSupabase()
          .from("etiquetas")
          .delete()
          .eq("id", id);
        ok = !error;
      } catch {
        ok = false;
      }
      runtime.endMutation(allIds);
      if (!ok) {
        runtime.dispatch({
          type: "restoreEtiqueta",
          etiqueta,
          taskIds: new Set(taskIds),
          habitoIds: new Set(habitoIds),
          recorrenciaIds: new Set(recorrenciaIds),
          parcelamentoIds: new Set(parcelamentoIds),
          sonhoIds: new Set(sonhoIds),
          restoredLimites: removedLimites,
        });
        runtime.showToast(ETIQUETA_DELETE_ERROR);
      }
    })();
  };

  return { addEtiqueta, updateEtiqueta, removeEtiqueta };
}
