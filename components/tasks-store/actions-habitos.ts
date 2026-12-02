import type { Habito, RegistroHabito } from "@/lib/types";
import { isDuplicateKeyError, type StoreRuntime } from "./runtime";
import type { ActionsValue, HabitoEdit, HabitoInput } from "./types";

const HABITO_ADD_ERROR = "Não foi possível criar o hábito. Tente de novo.";
const HABITO_EDIT_ERROR =
  "Não foi possível salvar o hábito. A alteração foi desfeita.";
const HABITO_DELETE_ERROR =
  "Não foi possível excluir o hábito. Ele foi restaurado.";
const REGISTRO_TOGGLE_ERROR =
  "Não foi possível registrar o hábito. A alteração foi desfeita.";

export type HabitoActions = Pick<
  ActionsValue,
  "addHabito" | "updateHabito" | "removeHabito" | "toggleRegistro"
>;

export function createHabitoActions(runtime: StoreRuntime): HabitoActions {
  const addHabito = (input: HabitoInput) => {
    const id = crypto.randomUUID();
    const criado_em = new Date().toISOString();
    const habito: Habito = { id, criado_em, ...input };
    runtime.beginMutation([id]);
    runtime.dispatch({ type: "addHabito", habito });

    void (async () => {
      let ok = false;
      try {
        const supabase = runtime.getSupabase();
        const userId = await runtime.getUserId();
        if (userId) {
          const { error } = await supabase
            .from("habitos")
            .insert({ id, user_id: userId, ...input });
          ok = !error;
        }
      } catch {
        ok = false;
      }
      runtime.endMutation([id]);
      if (!ok) {
        runtime.dispatch({ type: "removeHabito", id });
        runtime.showToast(HABITO_ADD_ERROR);
      }
    })();
  };

  const updateHabito = (id: string, changes: HabitoEdit) => {
    const current = runtime.getState().habitos.find((item) => item.id === id);
    if (!current) return;
    const keys = Object.keys(changes) as (keyof HabitoEdit)[];
    if (keys.length === 0) return;
    const previous = Object.fromEntries(
      keys.map((key) => [key, current[key]]),
    ) as HabitoEdit;

    runtime.beginMutation([id]);
    runtime.dispatch({ type: "updateHabito", id, changes });

    runtime.enqueue(id, async () => {
      let ok = false;
      try {
        const { data, error } = await runtime
          .getSupabase()
          .from("habitos")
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
          type: "updateHabito",
          id,
          changes: previous,
          guard: changes,
        });
        runtime.showToast(HABITO_EDIT_ERROR);
      }
    });
  };

  const removeHabito = (id: string) => {
    const state = runtime.getState();
    const habito = state.habitos.find((item) => item.id === id);
    if (!habito) return;
    const removedRegistros = state.registros.filter(
      (reg) => reg.habito_id === id,
    );
    const regIds = removedRegistros.map((reg) => reg.id);

    runtime.beginMutation([id, ...regIds]);
    runtime.dispatch({ type: "removeHabito", id });

    void (async () => {
      let ok = false;
      let partialWrite = false;
      try {
        const supabase = runtime.getSupabase();
        const { error: regError } = await supabase
          .from("habito_registros")
          .delete()
          .eq("habito_id", id);
        if (!regError) {
          partialWrite = true;
          const { error } = await supabase
            .from("habitos")
            .delete()
            .eq("id", id);
          ok = !error;
        }
      } catch {
        ok = false;
      }
      runtime.endMutation([id, ...regIds]);
      if (!ok) {
        runtime.dispatch({
          type: "restoreHabito",
          habito,
          registros: removedRegistros,
        });
        runtime.showToast(HABITO_DELETE_ERROR);
        if (partialWrite) {
          // Registros já podem ter sido removidos no banco: sincroniza com o servidor.
          void runtime.revalidate();
        }
      }
    })();
  };

  const toggleRegistro = (habitoId: string, dataISO: string) => {
    const toggleKey = `${habitoId}:${dataISO}`;
    if (runtime.pendingToggleRegistrosRef.current.has(toggleKey)) return;

    const existing = runtime
      .getState()
      .registros.filter(
        (reg) => reg.habito_id === habitoId && reg.data === dataISO,
      );

    runtime.pendingToggleRegistrosRef.current.add(toggleKey);

    if (existing.length > 0) {
      const ids = existing.map((reg) => reg.id);
      runtime.beginMutation(ids);
      runtime.dispatch({ type: "removeRegistrosDia", habitoId, dataISO });

      void (async () => {
        let ok = false;
        try {
          const { error } = await runtime
            .getSupabase()
            .from("habito_registros")
            .delete()
            .eq("habito_id", habitoId)
            .eq("data", dataISO);
          ok = !error;
        } catch {
          ok = false;
        } finally {
          runtime.pendingToggleRegistrosRef.current.delete(toggleKey);
          runtime.endMutation(ids);
        }
        if (!ok) {
          runtime.dispatch({ type: "restoreRegistros", registros: existing });
          runtime.showToast(REGISTRO_TOGGLE_ERROR);
        }
      })();
    } else {
      const id = crypto.randomUUID();
      const optimistic: RegistroHabito = {
        id,
        habito_id: habitoId,
        data: dataISO,
      };
      runtime.beginMutation([id]);
      runtime.dispatch({ type: "addRegistro", registro: optimistic });

      void (async () => {
        let ok = false;
        try {
          const supabase = runtime.getSupabase();
          const userId = await runtime.getUserId();
          if (userId) {
            const { error } = await supabase.from("habito_registros").insert({
              id,
              user_id: userId,
              habito_id: habitoId,
              data: dataISO,
            });
            ok = !error || isDuplicateKeyError(error);
          }
        } catch {
          ok = false;
        } finally {
          runtime.pendingToggleRegistrosRef.current.delete(toggleKey);
          runtime.endMutation([id]);
        }
        if (!ok) {
          runtime.dispatch({ type: "removeRegistrosDia", habitoId, dataISO });
          runtime.showToast(REGISTRO_TOGGLE_ERROR);
        }
      })();
    }
  };

  return { addHabito, updateHabito, removeHabito, toggleRegistro };
}
