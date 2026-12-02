import type { Plan } from "@/lib/types";
import type { StoreRuntime } from "./runtime";
import type { ActionsValue, PlanEdit, PlanInput } from "./types";

const PLAN_ADD_ERROR = "Não foi possível criar o plano. Tente de novo.";
const PLAN_EDIT_ERROR =
  "Não foi possível salvar o plano. A alteração foi desfeita.";
const PLAN_DELETE_ERROR =
  "Não foi possível excluir o plano. Ele foi restaurado.";

export type PlanActions = Pick<
  ActionsValue,
  "addPlan" | "updatePlan" | "removePlan"
>;

export function createPlanActions(runtime: StoreRuntime): PlanActions {
  const addPlan = (input: PlanInput) => {
    const id = crypto.randomUUID();
    const plan: Plan = { id, ...input };
    runtime.beginMutation([id]);
    runtime.dispatch({ type: "addPlan", plan });

    void (async () => {
      let ok = false;
      try {
        const supabase = runtime.getSupabase();
        const userId = await runtime.getUserId();
        if (userId) {
          const { error } = await supabase
            .from("planos")
            .insert({ id, user_id: userId, ...input });
          ok = !error;
        }
      } catch {
        ok = false;
      }
      runtime.endMutation([id]);
      if (!ok) {
        runtime.dispatch({ type: "removePlan", id });
        runtime.showToast(PLAN_ADD_ERROR);
      }
    })();
  };

  const updatePlan = (id: string, changes: PlanEdit) => {
    const current = runtime.getState().plans.find((item) => item.id === id);
    if (!current) return;
    const keys = Object.keys(changes) as (keyof PlanEdit)[];
    if (keys.length === 0) return;
    const previous = Object.fromEntries(
      keys.map((key) => [key, current[key]]),
    ) as PlanEdit;

    runtime.beginMutation([id]);
    runtime.dispatch({ type: "updatePlan", id, changes });

    runtime.enqueue(id, async () => {
      let ok = false;
      try {
        const { data, error } = await runtime
          .getSupabase()
          .from("planos")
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
          type: "updatePlan",
          id,
          changes: previous,
          guard: changes,
        });
        runtime.showToast(PLAN_EDIT_ERROR);
      }
    });
  };

  const removePlan = (id: string) => {
    const state = runtime.getState();
    const plan = state.plans.find((item) => item.id === id);
    if (!plan) return;
    const taskIds = state.tasks
      .filter((task) => task.plano_id === id)
      .map((task) => task.id);
    const recorrenciaIds = state.recorrencias
      .filter((rec) => rec.plano_id === id)
      .map((rec) => rec.id);
    const parcelamentoIds = state.parcelamentos
      .filter((parc) => parc.plano_id === id)
      .map((parc) => parc.id);
    const removedCheckins = state.checkins.filter(
      (checkin) => checkin.plano_id === id,
    );
    const checkinIds = removedCheckins.map((checkin) => checkin.id);
    const allIds = [
      id,
      ...taskIds,
      ...recorrenciaIds,
      ...parcelamentoIds,
      ...checkinIds,
    ];

    runtime.beginMutation(allIds);
    runtime.dispatch({ type: "removePlan", id });

    void (async () => {
      let ok = false;
      try {
        const { error } = await runtime
          .getSupabase()
          .from("planos")
          .delete()
          .eq("id", id);
        ok = !error;
      } catch {
        ok = false;
      }
      runtime.endMutation(allIds);
      if (!ok) {
        runtime.dispatch({
          type: "restorePlan",
          plan,
          taskIds: new Set(taskIds),
          recorrenciaIds: new Set(recorrenciaIds),
          parcelamentoIds: new Set(parcelamentoIds),
          restoredCheckins: removedCheckins,
        });
        runtime.showToast(PLAN_DELETE_ERROR);
      }
    })();
  };

  return { addPlan, updatePlan, removePlan };
}
