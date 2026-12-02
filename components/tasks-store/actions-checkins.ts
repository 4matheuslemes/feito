import { mapCheckinRow } from "@/lib/checkin";
import type { Checkin } from "@/lib/types";
import { CHECKIN_COLUMNS, type StoreRuntime } from "./runtime";
import type { ActionsValue, CheckinInput } from "./types";

const CHECKIN_SAVE_ERROR =
  "Não foi possível salvar o check-in. A alteração foi desfeita.";
const CHECKIN_DELETE_ERROR =
  "Não foi possível excluir o check-in. Ele foi restaurado.";

export type CheckinActions = Pick<
  ActionsValue,
  "saveCheckin" | "removeCheckin"
>;

export function createCheckinActions(runtime: StoreRuntime): CheckinActions {
  const saveCheckin = (input: CheckinInput) => {
    const existing = runtime
      .getState()
      .checkins.find(
        (c) =>
          c.plano_id === input.plano_id &&
          c.semana_inicio === input.semana_inicio,
      );
    const id = existing?.id ?? crypto.randomUUID();
    const checkin: Checkin = {
      id,
      criado_em: existing?.criado_em ?? new Date().toISOString(),
      ...input,
    };

    runtime.beginMutation([id]);
    runtime.dispatch({ type: "saveCheckin", checkin });
    runtime.showToast("Check-in salvo");

    void (async () => {
      let ok = false;
      let savedRow: Checkin | null = null;
      try {
        const userId = await runtime.getUserId();
        if (userId) {
          const { data, error } = await runtime
            .getSupabase()
            .from("checkins")
            .upsert(
              {
                id,
                user_id: userId,
                plano_id: input.plano_id,
                semana_inicio: input.semana_inicio,
                saldo_informado: input.saldo_informado,
                saldo_projetado: input.saldo_projetado,
                saldo_realizado: input.saldo_realizado,
                observacao: input.observacao,
              },
              { onConflict: "user_id,plano_id,semana_inicio" },
            )
            .select(CHECKIN_COLUMNS)
            .maybeSingle();
          if (!error && data) {
            ok = true;
            savedRow = mapCheckinRow(data as Record<string, unknown>);
          }
        }
      } catch {
        ok = false;
      }
      runtime.endMutation([id]);
      if (!ok) {
        if (existing) {
          runtime.dispatch({ type: "saveCheckin", checkin: existing });
        } else {
          runtime.dispatch({ type: "removeCheckin", id });
        }
        runtime.showToast(CHECKIN_SAVE_ERROR);
      } else if (savedRow) {
        runtime.touch([savedRow.id]);
        runtime.dispatch({ type: "saveCheckin", checkin: savedRow });
      }
    })();
  };

  const removeCheckin = (id: string) => {
    const existing = runtime.getState().checkins.find((c) => c.id === id);
    if (!existing) return;

    runtime.beginMutation([id]);
    runtime.dispatch({ type: "removeCheckin", id });

    void (async () => {
      let ok = false;
      try {
        const { error } = await runtime
          .getSupabase()
          .from("checkins")
          .delete()
          .eq("id", id);
        ok = !error;
      } catch {
        ok = false;
      }
      runtime.endMutation([id]);
      if (!ok) {
        runtime.dispatch({ type: "saveCheckin", checkin: existing });
        runtime.showToast(CHECKIN_DELETE_ERROR);
      }
    })();
  };

  return { saveCheckin, removeCheckin };
}
