import { mapLimiteRow } from "@/lib/gastos";
import { roundMoney } from "@/lib/money";
import type { Limite } from "@/lib/types";
import { LIMITE_COLUMNS, type StoreRuntime } from "./runtime";
import type { ActionsValue } from "./types";

const LIMITE_SAVE_ERROR =
  "Não foi possível salvar o limite. A alteração foi desfeita.";
const LIMITE_DELETE_ERROR =
  "Não foi possível remover o limite. Ele foi restaurado.";

export type LimiteActions = Pick<ActionsValue, "setLimite" | "removeLimite">;

export function createLimiteActions(runtime: StoreRuntime): LimiteActions {
  const setLimite = (etiquetaId: string, valor: number) => {
    const valorMensal = roundMoney(valor);
    if (!(valorMensal > 0)) return;
    const existing = runtime
      .getState()
      .limites.find((lim) => lim.etiqueta_id === etiquetaId);
    const id = existing?.id ?? crypto.randomUUID();
    const limite: Limite = {
      id,
      etiqueta_id: etiquetaId,
      valor_mensal: valorMensal,
      criado_em: existing?.criado_em ?? new Date().toISOString(),
    };

    runtime.beginMutation([id]);
    runtime.dispatch({ type: "setLimite", limite });

    runtime.enqueue(`limite:${etiquetaId}`, async () => {
      let ok = false;
      let savedRow: Limite | null = null;
      try {
        const userId = await runtime.getUserId();
        if (userId) {
          const { data, error } = await runtime
            .getSupabase()
            .from("limites")
            .upsert(
              {
                id,
                user_id: userId,
                etiqueta_id: etiquetaId,
                valor_mensal: valorMensal,
              },
              { onConflict: "user_id,etiqueta_id" },
            )
            .select(LIMITE_COLUMNS)
            .maybeSingle();
          if (!error && data) {
            ok = true;
            savedRow = mapLimiteRow(data as Record<string, unknown>);
          }
        }
      } catch {
        ok = false;
      }
      runtime.endMutation([id]);
      if (!ok) {
        if (existing) {
          runtime.dispatch({ type: "setLimite", limite: existing });
        } else {
          runtime.dispatch({ type: "removeLimite", etiquetaId, id });
        }
        runtime.showToast(LIMITE_SAVE_ERROR);
      } else if (savedRow) {
        runtime.touch([savedRow.id]);
        runtime.dispatch({ type: "setLimite", limite: savedRow });
      }
    });
  };

  const removeLimite = (etiquetaId: string) => {
    const existing = runtime
      .getState()
      .limites.find(
        (lim) => lim.etiqueta_id === etiquetaId || lim.id === etiquetaId,
      );
    if (!existing) return;

    runtime.beginMutation([existing.id]);
    runtime.dispatch({
      type: "removeLimite",
      etiquetaId: existing.etiqueta_id,
      id: existing.id,
    });

    runtime.enqueue(`limite:${existing.etiqueta_id}`, async () => {
      let ok = false;
      try {
        const { error } = await runtime
          .getSupabase()
          .from("limites")
          .delete()
          .eq("etiqueta_id", existing.etiqueta_id);
        ok = !error;
      } catch {
        ok = false;
      }
      runtime.endMutation([existing.id]);
      if (!ok) {
        runtime.dispatch({ type: "setLimite", limite: existing });
        runtime.showToast(LIMITE_DELETE_ERROR);
      }
    });
  };

  return { setLimite, removeLimite };
}
