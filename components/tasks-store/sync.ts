import type { SupabaseClient } from "@supabase/supabase-js";
import { mapCheckinRow } from "@/lib/checkin";
import { addDaysISO, todayISO } from "@/lib/dates";
import { mapLimiteRow } from "@/lib/gastos";
import { mapHabitoRow, mapRegistroHabitoRow } from "@/lib/habits";
import { mapParcelamentoRow } from "@/lib/installments";
import { mapEtiquetaRow, mapPlanRow, mapTaskRow } from "@/lib/plans";
import { horizonte, mapRecorrenciaRow, ocorrenciasMensais } from "@/lib/recurrence";
import { mapSonhoRow } from "@/lib/sonhos";
import type {
  Checkin,
  Etiqueta,
  Habito,
  Limite,
  Parcelamento,
  Plan,
  Recorrencia,
  RegistroHabito,
  Sonho,
  Task,
} from "@/lib/types";
import {
  CHECKIN_COLUMNS,
  ETIQUETA_COLUMNS,
  HABITO_COLUMNS,
  LIMITE_COLUMNS,
  PARCELAMENTO_COLUMNS,
  PLAN_COLUMNS,
  RECORRENCIA_COLUMNS,
  REGISTRO_COLUMNS,
  SONHO_COLUMNS,
  TASK_COLUMNS,
  fetchAllPaginated,
  type StoreRuntime,
} from "./runtime";
import {
  LAST_USER_KEY,
  clearSnapshots,
  readSnapshot,
  storageGet,
  storageRemove,
  storageSet,
  writeSnapshot,
} from "./snapshot";
import type { Snapshot, State } from "./types";

/* ------------------------------- Rede -------------------------------- */

/** Busca TODAS as tarefas do usuário (RLS) em blocos de 1000. */
async function fetchAllTasks(supabase: SupabaseClient): Promise<Task[] | null> {
  return fetchAllPaginated(
    (from, to) =>
      supabase
        .from("tarefas")
        .select(TASK_COLUMNS)
        .order("data", { ascending: true })
        .order("titulo", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    mapTaskRow,
  );
}

/** Consulta única com todos os planos do usuário. */
async function fetchAllPlans(supabase: SupabaseClient): Promise<Plan[] | null> {
  const { data, error } = await supabase.from("planos").select(PLAN_COLUMNS);
  if (error || !data) return null;
  return (data as Record<string, unknown>[]).map(mapPlanRow);
}

/** Consulta única com todas as etiquetas do usuário. */
async function fetchAllEtiquetas(
  supabase: SupabaseClient,
): Promise<Etiqueta[] | null> {
  const { data, error } = await supabase
    .from("etiquetas")
    .select(ETIQUETA_COLUMNS)
    .order("nome", { ascending: true });
  if (error || !data) return null;
  return (data as Record<string, unknown>[]).map(mapEtiquetaRow);
}

/** Consulta única com todos os hábitos do usuário. */
async function fetchAllHabitos(
  supabase: SupabaseClient,
): Promise<Habito[] | null> {
  const { data, error } = await supabase
    .from("habitos")
    .select(HABITO_COLUMNS)
    .order("criado_em", { ascending: true });
  if (error || !data) return null;
  return (data as Record<string, unknown>[]).map(mapHabitoRow);
}

/** Busca TODOS os registros de hábito do usuário (RLS) em blocos de 1000. */
async function fetchAllRegistrosHabito(
  supabase: SupabaseClient,
): Promise<RegistroHabito[] | null> {
  return fetchAllPaginated(
    (from, to) =>
      supabase
        .from("habito_registros")
        .select(REGISTRO_COLUMNS)
        .order("data", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    mapRegistroHabitoRow,
  );
}

/** Consulta única com todas as contas mensais (recorrências) do usuário. */
async function fetchAllRecorrencias(
  supabase: SupabaseClient,
): Promise<Recorrencia[] | null> {
  const { data, error } = await supabase
    .from("recorrencias")
    .select(RECORRENCIA_COLUMNS)
    .order("dia_do_mes", { ascending: true });
  if (error || !data) return null;
  return (data as Record<string, unknown>[]).map(mapRecorrenciaRow);
}

/** Consulta única com todos os parcelamentos do usuário. */
async function fetchAllParcelamentos(
  supabase: SupabaseClient,
): Promise<Parcelamento[] | null> {
  const { data, error } = await supabase
    .from("parcelamentos")
    .select(PARCELAMENTO_COLUMNS)
    .order("data_inicial", { ascending: true });
  if (error || !data) return null;
  return (data as Record<string, unknown>[]).map(mapParcelamentoRow);
}

/** Consulta única com todos os check-ins semanais do usuário. */
async function fetchAllCheckins(
  supabase: SupabaseClient,
): Promise<Checkin[] | null> {
  const { data, error } = await supabase
    .from("checkins")
    .select(CHECKIN_COLUMNS)
    .order("semana_inicio", { ascending: false });
  if (error || !data) return null;
  return (data as Record<string, unknown>[]).map(mapCheckinRow);
}

/** Consulta única com todos os limites mensais por etiqueta do usuário. */
async function fetchAllLimites(
  supabase: SupabaseClient,
): Promise<Limite[] | null> {
  const { data, error } = await supabase
    .from("limites")
    .select(LIMITE_COLUMNS)
    .order("etiqueta_id", { ascending: true });
  if (error || !data) return null;
  return (data as Record<string, unknown>[]).map(mapLimiteRow);
}

/** Consulta única com todos os sonhos do usuário. */
async function fetchAllSonhos(
  supabase: SupabaseClient,
): Promise<Sonho[] | null> {
  const { data, error } = await supabase
    .from("sonhos")
    .select(SONHO_COLUMNS)
    .order("criado_em", { ascending: false });
  if (error || !data) return null;
  return (data as Record<string, unknown>[]).map(mapSonhoRow);
}

export type SyncController = {
  generateRecorrencias: () => Promise<void>;
  revalidate: () => Promise<boolean>;
  refetch: () => Promise<boolean>;
  resetStore: () => void;
  hydrateInitial: () => void;
  applyUser: (id: string) => void;
  signedOut: () => void;
  persistSnapshot: (snapshotState?: State) => void;
};

export function createSyncController(runtime: StoreRuntime): SyncController {
  let inFlight: Promise<boolean> | null = null;
  let generatingPromise: Promise<void> | null = null;
  let rerunGeneration = false;

  /* ---- Geração de contas mensais (idempotente, trava única) ---- */

  const generateRecorrencias = (): Promise<void> => {
    if (generatingPromise) {
      rerunGeneration = true;
      return generatingPromise;
    }

    const runPass = async () => {
      try {
        const forUser = runtime.getUserIdSync();
        const today = runtime.getState().today || todayISO();
        const limitISO = horizonte(today);
        const candidates = runtime
          .getState()
          .recorrencias.filter(
            (r) =>
              r.ativo &&
              !runtime.pendingRef.current.has(r.id) &&
              (r.gerado_ate === null || r.gerado_ate < limitISO),
          );
        if (candidates.length === 0) return;

        const supabase = runtime.getSupabase();
        let userId = forUser;
        if (!userId) {
          const { data } = await supabase.auth.getSession();
          userId = data.session?.user?.id ?? null;
        }
        if (!userId) return;

        for (const candidate of candidates) {
          const currentUserId = runtime.getUserIdSync();
          if (currentUserId && currentUserId !== forUser) return;
          if (runtime.pendingRef.current.has(candidate.id)) continue;
          const regra = runtime
            .getState()
            .recorrencias.find((r) => r.id === candidate.id);
          if (!regra || !regra.ativo) continue;
          if (regra.gerado_ate !== null && regra.gerado_ate >= limitISO) continue;

          const desdeISO = regra.gerado_ate
            ? addDaysISO(regra.gerado_ate, 1)
            : regra.data_inicio;

          const datas =
            desdeISO <= limitISO
              ? ocorrenciasMensais(regra, desdeISO, limitISO)
              : [];

          if (datas.length > 0) {
            const rowsToInsert = datas.map((data) => ({
              user_id: userId,
              titulo: regra.titulo,
              data,
              feito: false,
              valor: regra.valor,
              tipo: regra.tipo,
              plano_id: regra.plano_id,
              etiqueta_id: regra.etiqueta_id,
              recorrencia_id: regra.id,
            }));

            const { error: upsertError } = await supabase
              .from("tarefas")
              .upsert(rowsToInsert, {
                onConflict: "recorrencia_id,data",
                ignoreDuplicates: true,
              });
            if (upsertError) continue;

            const { data: fetchedRows, error: fetchError } = await supabase
              .from("tarefas")
              .select(TASK_COLUMNS)
              .eq("recorrencia_id", regra.id)
              .gte("data", desdeISO)
              .lte("data", limitISO);
            if (fetchError) continue;

            if (fetchedRows && fetchedRows.length > 0) {
              const mapped = fetchedRows.map((row) =>
                mapTaskRow(row as Record<string, unknown>),
              );
              runtime.touch(mapped.map((t) => t.id));
              runtime.dispatch({ type: "add", tasks: mapped });
            }
          }

          const { error: updateError } = await supabase
            .from("recorrencias")
            .update({ gerado_ate: limitISO })
            .eq("id", regra.id);
          if (!updateError) {
            runtime.touch([regra.id]);
            runtime.dispatch({
              type: "updateRecorrencia",
              id: regra.id,
              changes: { gerado_ate: limitISO },
            });
          }
        }
      } catch {
        // Silencioso em erro de rede: tenta na próxima abertura.
      }
    };

    const run = (async () => {
      do {
        rerunGeneration = false;
        await runPass();
      } while (rerunGeneration);
    })().finally(() => {
      if (generatingPromise === run) {
        generatingPromise = null;
      }
    });

    generatingPromise = run;
    return run;
  };

  /* ---- Carga e revalidação ---- */

  const revalidate = (): Promise<boolean> => {
    if (inFlight) return inFlight;
    const startedAt = Date.now();
    const forUser = runtime.getUserIdSync();

    const run = (async () => {
      let tasks: Task[] | null = null;
      let plans: Plan[] | null = null;
      let etiquetas: Etiqueta[] | null = null;
      let habitos: Habito[] | null = null;
      let registros: RegistroHabito[] | null = null;
      let recorrencias: Recorrencia[] | null = null;
      let parcelamentos: Parcelamento[] | null = null;
      let checkins: Checkin[] | null = null;
      let limites: Limite[] | null = null;
      let sonhos: Sonho[] | null = null;
      try {
        const supabase = runtime.getSupabase();
        [
          tasks,
          plans,
          etiquetas,
          habitos,
          registros,
          recorrencias,
          parcelamentos,
          checkins,
          limites,
          sonhos,
        ] = await Promise.all([
          fetchAllTasks(supabase),
          fetchAllPlans(supabase),
          fetchAllEtiquetas(supabase),
          fetchAllHabitos(supabase),
          fetchAllRegistrosHabito(supabase),
          fetchAllRecorrencias(supabase),
          fetchAllParcelamentos(supabase),
          fetchAllCheckins(supabase),
          fetchAllLimites(supabase),
          fetchAllSonhos(supabase),
        ]);
      } catch {
        tasks = null;
        plans = null;
        etiquetas = null;
        habitos = null;
        registros = null;
        recorrencias = null;
        parcelamentos = null;
        checkins = null;
        limites = null;
        sonhos = null;
      }
      // O usuário mudou (ou saiu) durante a busca: descarta o resultado.
      if (runtime.getUserIdSync() !== forUser) return false;
      if (
        !tasks ||
        !plans ||
        !etiquetas ||
        !habitos ||
        !registros ||
        !recorrencias ||
        !parcelamentos ||
        !checkins ||
        !limites ||
        !sonhos
      ) {
        runtime.dispatch({ type: "failed" });
        return false;
      }
      runtime.setLastFetch(Date.now());

      const locked = new Set<string>(runtime.pendingRef.current.keys());
      for (const [id, at] of runtime.touchedRef.current) {
        if (at >= startedAt) locked.add(id);
        else runtime.touchedRef.current.delete(id);
      }
      runtime.dispatch({
        type: "merge",
        tasks,
        plans,
        etiquetas,
        habitos,
        registros,
        recorrencias,
        parcelamentos,
        checkins,
        limites,
        sonhos,
        locked,
      });
      setTimeout(() => {
        void generateRecorrencias();
      }, 0);
      return true;
    })().finally(() => {
      if (inFlight === run) inFlight = null;
    });

    inFlight = run;
    return run;
  };

  const refetch = (): Promise<boolean> => {
    runtime.dispatch({ type: "loading" });
    return revalidate();
  };

  /* ---- Ciclo de vida do usuário e snapshots ---- */

  const resetStore = () => {
    inFlight = null;
    generatingPromise = null;
    rerunGeneration = false;
    runtime.pendingRef.current.clear();
    runtime.pendingToggleRegistrosRef.current.clear();
    runtime.touchedRef.current.clear();
    runtime.clearQueues();
    runtime.setLastFetch(0);
    runtime.setLastWritten(null);
    runtime.lastDeletedTaskRef.current = null;
    runtime.dispatch({ type: "reset" });
  };

  const hydrateInitial = () => {
    // A data de hoje só existe no navegador (evita erro de hidratação/prerender).
    runtime.dispatch({ type: "today", today: todayISO() });
    clearSnapshots({ onlyLegacy: true });
    const lastUser = storageGet(LAST_USER_KEY);
    if (!lastUser) return;
    const snapshot = readSnapshot(lastUser);
    if (!snapshot) return;
    runtime.setHydratedUser(lastUser);
    runtime.setLastWritten(snapshot);
    runtime.dispatch({
      type: "hydrate",
      tasks: snapshot.tasks,
      plans: snapshot.plans,
      etiquetas: snapshot.etiquetas,
      habitos: snapshot.habitos,
      registros: snapshot.registros,
      recorrencias: snapshot.recorrencias,
      parcelamentos: snapshot.parcelamentos,
      checkins: snapshot.checkins,
      limites: snapshot.limites,
      sonhos: snapshot.sonhos,
    });
  };

  const applyUser = (id: string) => {
    if (id === runtime.getUserIdSync()) return;
    runtime.setUserId(id);
    storageSet(LAST_USER_KEY, id);

    if (runtime.getHydratedUser() !== id) {
      // O conteúdo atual (se houver) é de outro usuário: troca por completo.
      resetStore();
      clearSnapshots({ keepUserId: id });
      const snapshot = readSnapshot(id);
      runtime.setHydratedUser(id);
      if (snapshot) {
        runtime.setLastWritten(snapshot);
        runtime.dispatch({
          type: "hydrate",
          tasks: snapshot.tasks,
          plans: snapshot.plans,
          etiquetas: snapshot.etiquetas,
          habitos: snapshot.habitos,
          registros: snapshot.registros,
          recorrencias: snapshot.recorrencias,
          parcelamentos: snapshot.parcelamentos,
          checkins: snapshot.checkins,
          limites: snapshot.limites,
          sonhos: snapshot.sonhos,
        });
      }
    }
    void revalidate();
  };

  const signedOut = () => {
    runtime.setUserId(null);
    runtime.setHydratedUser(null);
    clearSnapshots();
    storageRemove(LAST_USER_KEY);
    resetStore();
  };

  const persistSnapshot = (snapshotState?: State) => {
    const id = runtime.getUserIdSync();
    const current = snapshotState ?? runtime.getState();
    const {
      tasks,
      plans,
      etiquetas,
      habitos,
      registros,
      recorrencias,
      parcelamentos,
      checkins,
      limites,
      sonhos,
      status,
    } = current;
    const last = runtime.getLastWritten();
    if (!id || status !== "ready") return;
    if (
      last &&
      last.tasks === tasks &&
      last.plans === plans &&
      last.etiquetas === etiquetas &&
      last.habitos === habitos &&
      last.registros === registros &&
      last.recorrencias === recorrencias &&
      last.parcelamentos === parcelamentos &&
      last.checkins === checkins &&
      last.limites === limites &&
      last.sonhos === sonhos
    ) {
      return;
    }
    const nextSnapshot: Snapshot = {
      tasks,
      plans,
      etiquetas,
      habitos,
      registros,
      recorrencias,
      parcelamentos,
      checkins,
      limites,
      sonhos,
    };
    runtime.setLastWritten(nextSnapshot);
    writeSnapshot(id, nextSnapshot);
  };

  return {
    generateRecorrencias,
    revalidate,
    refetch,
    resetStore,
    hydrateInitial,
    applyUser,
    signedOut,
    persistSnapshot,
  };
}
