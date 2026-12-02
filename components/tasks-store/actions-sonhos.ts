import { todayISO } from "@/lib/dates";
import type { Sonho, SonhoEtapa } from "@/lib/types";
import type { StoreRuntime } from "./runtime";
import type { ActionsValue, SonhoEdit, SonhoInput } from "./types";

const SONHO_ADD_ERROR = "Não foi possível criar o sonho. Tente de novo.";
const SONHO_EDIT_ERROR =
  "Não foi possível salvar o sonho. A alteração foi desfeita.";
const SONHO_DELETE_ERROR =
  "Não foi possível excluir o sonho. Ele foi restaurado.";
const SONHO_TOGGLE_ERROR =
  "Não foi possível atualizar o sonho. A alteração foi desfeita.";
const SONHO_ETAPA_ERROR =
  "Não foi possível atualizar o passo. A alteração foi desfeita.";

export type SonhoActions = Pick<
  ActionsValue,
  | "addSonho"
  | "updateSonho"
  | "removeSonho"
  | "toggleSonhoRealizado"
  | "toggleSonhoEtapa"
  | "addSonhoEtapa"
  | "removeSonhoEtapa"
>;

export function createSonhoActions(runtime: StoreRuntime): SonhoActions {
  const applySonhoUpdate = (
    id: string,
    rawChanges: SonhoEdit,
    errorMessage: string,
  ) => {
    const current = runtime.getState().sonhos.find((item) => item.id === id);
    if (!current) return;

    const changes: SonhoEdit = { ...rawChanges };
    if (changes.realizado === false) {
      changes.realizado_em = null;
    }

    const keys = Object.keys(changes) as (keyof SonhoEdit)[];
    if (keys.length === 0) return;

    const previous = Object.fromEntries(
      keys.map((key) => [key, current[key]]),
    ) as SonhoEdit;

    runtime.beginMutation([id]);
    runtime.dispatch({ type: "updateSonho", id, changes });

    runtime.enqueue(id, async () => {
      let ok = false;
      try {
        const { data, error } = await runtime
          .getSupabase()
          .from("sonhos")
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
          type: "updateSonho",
          id,
          changes: previous,
          guard: changes,
        });
        runtime.showToast(errorMessage);
      }
    });
  };

  const addSonho = (input: SonhoInput) => {
    const id = crypto.randomUUID();
    const criado_em = new Date().toISOString();
    const sonho: Sonho = {
      id,
      titulo: input.titulo,
      descricao: input.descricao,
      valor_estimado: input.valor_estimado,
      prazo: input.prazo,
      etiqueta_id: input.etiqueta_id,
      etapas: input.etapas,
      realizado: false,
      realizado_em: null,
      criado_em,
    };

    runtime.beginMutation([id]);
    runtime.dispatch({ type: "addSonho", sonho });

    runtime.enqueue(id, async () => {
      let ok = false;
      try {
        const supabase = runtime.getSupabase();
        const userId = await runtime.getUserId();
        if (userId) {
          const { error } = await supabase.from("sonhos").insert({
            id,
            user_id: userId,
            titulo: sonho.titulo,
            descricao: sonho.descricao,
            valor_estimado: sonho.valor_estimado,
            prazo: sonho.prazo,
            etiqueta_id: sonho.etiqueta_id,
            etapas: sonho.etapas,
            realizado: false,
            realizado_em: null,
          });
          ok = !error;
        }
      } catch {
        ok = false;
      }
      runtime.endMutation([id]);
      if (!ok) {
        runtime.dispatch({ type: "removeSonho", id });
        runtime.showToast(SONHO_ADD_ERROR);
      }
    });
  };

  const updateSonho = (id: string, edit: SonhoEdit) => {
    applySonhoUpdate(id, edit, SONHO_EDIT_ERROR);
  };

  const removeSonho = (id: string) => {
    const sonho = runtime.getState().sonhos.find((item) => item.id === id);
    if (!sonho) return;

    runtime.beginMutation([id]);
    runtime.dispatch({ type: "removeSonho", id });

    runtime.enqueue(id, async () => {
      let ok = false;
      try {
        const { error } = await runtime
          .getSupabase()
          .from("sonhos")
          .delete()
          .eq("id", id);
        ok = !error;
      } catch {
        ok = false;
      }
      runtime.endMutation([id]);
      if (!ok) {
        runtime.dispatch({ type: "restoreSonho", sonho });
        runtime.showToast(SONHO_DELETE_ERROR);
      }
    });
  };

  const toggleSonhoRealizado = (sonho: Sonho) => {
    const current =
      runtime.getState().sonhos.find((item) => item.id === sonho.id) ?? sonho;
    const next = !current.realizado;
    const today = runtime.getState().today ?? todayISO();
    const changes: SonhoEdit = next
      ? { realizado: true, realizado_em: today }
      : { realizado: false, realizado_em: null };
    applySonhoUpdate(current.id, changes, SONHO_TOGGLE_ERROR);
  };

  const toggleSonhoEtapa = (sonho: Sonho, etapaId: string) => {
    const current =
      runtime.getState().sonhos.find((item) => item.id === sonho.id) ?? sonho;
    if (!current.etapas.some((etapa) => etapa.id === etapaId)) return;
    const nextEtapas: SonhoEtapa[] = current.etapas.map((etapa) =>
      etapa.id === etapaId ? { ...etapa, feito: !etapa.feito } : etapa,
    );
    applySonhoUpdate(current.id, { etapas: nextEtapas }, SONHO_ETAPA_ERROR);
  };

  const addSonhoEtapa = (sonho: Sonho, titulo: string) => {
    const trimmed = titulo.trim();
    if (!trimmed) return;
    const current =
      runtime.getState().sonhos.find((item) => item.id === sonho.id) ?? sonho;
    const nextEtapa: SonhoEtapa = {
      id: crypto.randomUUID(),
      titulo: trimmed,
      feito: false,
    };
    const nextEtapas: SonhoEtapa[] = [...current.etapas, nextEtapa];
    applySonhoUpdate(current.id, { etapas: nextEtapas }, SONHO_ETAPA_ERROR);
  };

  const removeSonhoEtapa = (sonho: Sonho, etapaId: string) => {
    const current =
      runtime.getState().sonhos.find((item) => item.id === sonho.id) ?? sonho;
    const nextEtapas = current.etapas.filter((etapa) => etapa.id !== etapaId);
    if (nextEtapas.length === current.etapas.length) return;
    applySonhoUpdate(current.id, { etapas: nextEtapas }, SONHO_ETAPA_ERROR);
  };

  return {
    addSonho,
    updateSonho,
    removeSonho,
    toggleSonhoRealizado,
    toggleSonhoEtapa,
    addSonhoEtapa,
    removeSonhoEtapa,
  };
}
