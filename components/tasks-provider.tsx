"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { usePrivacy } from "@/components/privacy-provider";
import { useToast } from "@/components/toast";
import { addDaysISO, formatShortBR, todayISO } from "@/lib/dates";
import { mapCheckinRow } from "@/lib/checkin";
import { mapLimiteRow } from "@/lib/gastos";
import { mapHabitoRow, mapRegistroHabitoRow } from "@/lib/habits";
import {
  dataMensalDaParcela,
  gerarParcelas,
  mapParcelamentoRow,
  tituloDaParcela,
  totalMinimo,
} from "@/lib/installments";
import { formatMoney, roundMoney } from "@/lib/money";
import {
  hasValue,
  mapEtiquetaRow,
  mapPlanRow,
  mapTaskRow,
} from "@/lib/plans";
import {
  horizonte,
  mapRecorrenciaRow,
  ocorrenciasMensais,
} from "@/lib/recurrence";
import { createClient } from "@/lib/supabase/client";
import type {
  Checkin,
  Etiqueta,
  Habito,
  Limite,
  Parcelamento,
  Plan,
  Recorrencia,
  RegistroHabito,
  Task,
} from "@/lib/types";
import { initialState, tasksReducer } from "./tasks-store/reducer";
import {
  LAST_USER_KEY,
  clearSnapshots,
  readSnapshot,
  storageGet,
  storageRemove,
  storageSet,
  writeSnapshot,
} from "./tasks-store/snapshot";
import type {
  ActionsValue,
  CheckinInput,
  EtiquetaEdit,
  EtiquetaInput,
  HabitoEdit,
  HabitoInput,
  ParcelamentoEdit,
  ParcelamentoInput,
  PlanEdit,
  PlanInput,
  RecorrenciaEdit,
  RecorrenciaInput,
  Snapshot,
  StateValue,
  TaskEdit,
} from "./tasks-store/types";

export type {
  CheckinInput,
  EtiquetaEdit,
  EtiquetaInput,
  HabitoEdit,
  HabitoInput,
  ParcelamentoEdit,
  ParcelamentoInput,
  PlanEdit,
  PlanInput,
  RecorrenciaEdit,
  RecorrenciaInput,
  StoreStatus,
  TaskEdit,
} from "./tasks-store/types";

const PAGE_SIZE = 1000;
const TASK_COLUMNS =
  "id, titulo, data, feito, serie_id, grupo, criado_em, plano_id, etiqueta_id, recorrencia_id, parcelamento_id, parcela_numero, valor, tipo, valor_pago, feito_em";
const PLAN_COLUMNS = "id, nome, data_inicio, data_fim, saldo_inicial";
const ETIQUETA_COLUMNS = "id, nome, cor, icone";
const HABITO_COLUMNS =
  "id, titulo, meta_semanal, data_inicio, data_fim, etiqueta_id, ativo, criado_em";
const REGISTRO_COLUMNS = "id, habito_id, data";
const RECORRENCIA_COLUMNS =
  "id, titulo, dia_do_mes, valor, tipo, plano_id, etiqueta_id, data_inicio, data_fim, gerado_ate, ativo, criado_em";
const PARCELAMENTO_COLUMNS =
  "id, titulo, valor_parcela, total_parcelas, numero_inicial, data_inicial, dia_do_mes, plano_id, etiqueta_id, ativo, quitado_em, valor_quitacao, criado_em";
const CHECKIN_COLUMNS =
  "id, plano_id, semana_inicio, saldo_informado, saldo_projetado, saldo_realizado, observacao, criado_em";
const LIMITE_COLUMNS = "id, etiqueta_id, valor_mensal, criado_em";
const PARCELA_BATCH_SIZE = 200;

const REVALIDATE_MIN_MS = 30_000;
const SNAPSHOT_DEBOUNCE_MS = 400;

const TOGGLE_ERROR = "Não foi possível atualizar a tarefa. A alteração foi desfeita.";
const DELETE_ERROR = "Não foi possível excluir. A tarefa foi restaurada.";
const UNDO_DELETE_ERROR = "Não foi possível desfazer.";
const EDIT_ERROR = "Não foi possível salvar o item. A alteração foi desfeita.";
const DUPLICATE_DATE_ERROR = "Já existe um item dessa conta nessa data.";
const PLAN_ADD_ERROR = "Não foi possível criar o plano. Tente de novo.";
const PLAN_EDIT_ERROR = "Não foi possível salvar o plano. A alteração foi desfeita.";
const PLAN_DELETE_ERROR = "Não foi possível excluir o plano. Ele foi restaurado.";
const ETIQUETA_ADD_ERROR = "Não foi possível criar a etiqueta. Tente de novo.";
const ETIQUETA_EDIT_ERROR = "Não foi possível salvar a etiqueta. A alteração foi desfeita.";
const ETIQUETA_DELETE_ERROR = "Não foi possível excluir a etiqueta. Ela foi restaurada.";
const HABITO_ADD_ERROR = "Não foi possível criar o hábito. Tente de novo.";
const HABITO_EDIT_ERROR = "Não foi possível salvar o hábito. A alteração foi desfeita.";
const HABITO_DELETE_ERROR = "Não foi possível excluir o hábito. Ele foi restaurado.";
const REGISTRO_TOGGLE_ERROR = "Não foi possível registrar o hábito. A alteração foi desfeita.";
const RECORRENCIA_ADD_ERROR = "Não foi possível criar a conta mensal. Tente de novo.";
const RECORRENCIA_EDIT_ERROR = "Não foi possível salvar a conta mensal. A alteração foi desfeita.";
const RECORRENCIA_DELETE_ERROR = "Não foi possível excluir a conta mensal. Ela foi restaurada.";
const PARCELAMENTO_ADD_ERROR = "Não foi possível criar o parcelamento. Nada foi salvo.";
const PARCELAMENTO_EDIT_ERROR = "Não foi possível salvar o parcelamento. A alteração foi desfeita.";
const PARCELAMENTO_DELETE_ERROR = "Não foi possível excluir o parcelamento. Ele foi restaurado.";
const PARCELAMENTO_QUITAR_ERROR = "Não foi possível quitar o parcelamento. Nada foi alterado.";
const CHECKIN_SAVE_ERROR = "Não foi possível salvar o check-in. A alteração foi desfeita.";
const CHECKIN_DELETE_ERROR = "Não foi possível excluir o check-in. Ele foi restaurado.";
const LIMITE_SAVE_ERROR = "Não foi possível salvar o limite. A alteração foi desfeita.";
const LIMITE_DELETE_ERROR = "Não foi possível remover o limite. Ele foi restaurado.";

/* ------------------------------- Rede -------------------------------- */

/** Busca TODAS as tarefas do usuário (RLS) em blocos de 1000. */
async function fetchAllTasks(): Promise<Task[] | null> {
  const supabase = createClient();
  const byId = new Map<string, Task>();
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("tarefas")
      .select(TASK_COLUMNS)
      .order("data", { ascending: true })
      .order("titulo", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error || !data) return null;
    for (const row of data as Record<string, unknown>[]) {
      const task = mapTaskRow(row);
      byId.set(task.id, task);
    }
    if (data.length < PAGE_SIZE) break;
  }
  return [...byId.values()];
}

/** Consulta única com todos os planos do usuário. */
async function fetchAllPlans(): Promise<Plan[] | null> {
  const { data, error } = await createClient().from("planos").select(PLAN_COLUMNS);
  if (error || !data) return null;
  return (data as Record<string, unknown>[]).map(mapPlanRow);
}

/** Consulta única com todas as etiquetas do usuário. */
async function fetchAllEtiquetas(): Promise<Etiqueta[] | null> {
  const { data, error } = await createClient()
    .from("etiquetas")
    .select(ETIQUETA_COLUMNS)
    .order("nome", { ascending: true });
  if (error || !data) return null;
  return (data as Record<string, unknown>[]).map(mapEtiquetaRow);
}

/** Consulta única com todos os hábitos do usuário. */
async function fetchAllHabitos(): Promise<Habito[] | null> {
  const { data, error } = await createClient()
    .from("habitos")
    .select(HABITO_COLUMNS)
    .order("criado_em", { ascending: true });
  if (error || !data) return null;
  return (data as Record<string, unknown>[]).map(mapHabitoRow);
}

/** Busca TODOS os registros de hábito do usuário (RLS) em blocos de 1000. */
async function fetchAllRegistrosHabito(): Promise<RegistroHabito[] | null> {
  const supabase = createClient();
  const byId = new Map<string, RegistroHabito>();
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("habito_registros")
      .select(REGISTRO_COLUMNS)
      .order("data", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error || !data) return null;
    for (const row of data as Record<string, unknown>[]) {
      const reg = mapRegistroHabitoRow(row);
      byId.set(reg.id, reg);
    }
    if (data.length < PAGE_SIZE) break;
  }
  return [...byId.values()];
}

/** Consulta única com todas as contas mensais (recorrências) do usuário. */
async function fetchAllRecorrencias(): Promise<Recorrencia[] | null> {
  const { data, error } = await createClient()
    .from("recorrencias")
    .select(RECORRENCIA_COLUMNS)
    .order("dia_do_mes", { ascending: true });
  if (error || !data) return null;
  return (data as Record<string, unknown>[]).map(mapRecorrenciaRow);
}

/** Consulta única com todos os parcelamentos do usuário. */
async function fetchAllParcelamentos(): Promise<Parcelamento[] | null> {
  const { data, error } = await createClient()
    .from("parcelamentos")
    .select(PARCELAMENTO_COLUMNS)
    .order("data_inicial", { ascending: true });
  if (error || !data) return null;
  return (data as Record<string, unknown>[]).map(mapParcelamentoRow);
}

/** Consulta única com todos os check-ins semanais do usuário. */
async function fetchAllCheckins(): Promise<Checkin[] | null> {
  const { data, error } = await createClient()
    .from("checkins")
    .select(CHECKIN_COLUMNS)
    .order("semana_inicio", { ascending: false });
  if (error || !data) return null;
  return (data as Record<string, unknown>[]).map(mapCheckinRow);
}

/** Consulta única com todos os limites mensais por etiqueta do usuário. */
async function fetchAllLimites(): Promise<Limite[] | null> {
  const { data, error } = await createClient()
    .from("limites")
    .select(LIMITE_COLUMNS)
    .order("etiqueta_id", { ascending: true });
  if (error || !data) return null;
  return (data as Record<string, unknown>[]).map(mapLimiteRow);
}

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

/* ------------------------------ Contextos ----------------------------- */

const StateContext = createContext<StateValue | null>(null);
const ActionsContext = createContext<ActionsValue | null>(null);

export function useTasksState(): StateValue {
  const value = useContext(StateContext);
  if (!value) throw new Error("useTasksState precisa estar dentro de TasksProvider.");
  return value;
}

export function useTasksActions(): ActionsValue {
  const value = useContext(ActionsContext);
  if (!value) throw new Error("useTasksActions precisa estar dentro de TasksProvider.");
  return value;
}

/* ------------------------------ Provedor ------------------------------ */

export function TasksProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(tasksReducer, initialState);
  const { toast, showToast } = useToast();
  const { discreet } = usePrivacy();
  const [correctingTaskId, setCorrectingTaskId] = useState<string | null>(null);
  const discreetRef = useRef(discreet);

  const stateRef = useRef(state);
  const userIdRef = useRef<string | null>(null);
  const hydratedUserRef = useRef<string | null>(null);
  const pendingRef = useRef(new Map<string, number>());
  const pendingToggleRegistrosRef = useRef(new Set<string>());
  const touchedRef = useRef(new Map<string, number>());
  const chainsRef = useRef(new Map<string, Promise<void>>());
  const inFlightRef = useRef<Promise<boolean> | null>(null);
  const generatingPromiseRef = useRef<Promise<void> | null>(null);
  const rerunGenerationRef = useRef(false);
  const lastFetchRef = useRef(0);
  const lastWrittenRef = useRef<Snapshot | null>(null);
  /** Último item excluído individualmente (apenas em memória, nunca em localStorage). */
  const lastDeletedTaskRef = useRef<Task | null>(null);

  useEffect(() => {
    stateRef.current = state;
    discreetRef.current = discreet;
  });

  /* ---- Controle de mutações em andamento ---- */

  const touch = useCallback((ids: string[]) => {
    const now = Date.now();
    for (const id of ids) touchedRef.current.set(id, now);
  }, []);

  const beginMutation = useCallback(
    (ids: string[]) => {
      for (const id of ids) {
        pendingRef.current.set(id, (pendingRef.current.get(id) ?? 0) + 1);
      }
      touch(ids);
    },
    [touch],
  );

  const endMutation = useCallback(
    (ids: string[]) => {
      for (const id of ids) {
        const count = (pendingRef.current.get(id) ?? 1) - 1;
        if (count <= 0) pendingRef.current.delete(id);
        else pendingRef.current.set(id, count);
      }
      // Concluir também conta como "tocado": uma busca iniciada antes pode ter lido o valor antigo.
      touch(ids);
    },
    [touch],
  );

  /** Serializa as requisições do mesmo id (a ordem de chegada ao servidor é a do toque). */
  const enqueue = useCallback((id: string, job: () => Promise<void>) => {
    const previous = chainsRef.current.get(id) ?? Promise.resolve();
    const next = previous.then(job);
    chainsRef.current.set(id, next);
    void next.finally(() => {
      if (chainsRef.current.get(id) === next) chainsRef.current.delete(id);
    });
  }, []);

  /* ---- Geração de contas mensais (idempotente, trava única) ---- */

  const generateRecorrencias = useCallback((): Promise<void> => {
    if (generatingPromiseRef.current) {
      rerunGenerationRef.current = true;
      return generatingPromiseRef.current;
    }

    const runPass = async () => {
      try {
        const forUser = userIdRef.current;
        const today = stateRef.current.today || todayISO();
        const limitISO = horizonte(today);
        const candidates = stateRef.current.recorrencias.filter(
          (r) =>
            r.ativo &&
            !pendingRef.current.has(r.id) &&
            (r.gerado_ate === null || r.gerado_ate < limitISO),
        );
        if (candidates.length === 0) return;

        const supabase = createClient();
        let userId = forUser;
        if (!userId) {
          const { data } = await supabase.auth.getSession();
          userId = data.session?.user?.id ?? null;
        }
        if (!userId) return;

        for (const candidate of candidates) {
          if (userIdRef.current && userIdRef.current !== forUser) return;
          if (pendingRef.current.has(candidate.id)) continue;
          const regra = stateRef.current.recorrencias.find(
            (r) => r.id === candidate.id,
          );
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
              touch(mapped.map((t) => t.id));
              dispatch({ type: "add", tasks: mapped });
            }
          }

          const { error: updateError } = await supabase
            .from("recorrencias")
            .update({ gerado_ate: limitISO })
            .eq("id", regra.id);
          if (!updateError) {
            touch([regra.id]);
            dispatch({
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
        rerunGenerationRef.current = false;
        await runPass();
      } while (rerunGenerationRef.current);
    })().finally(() => {
      if (generatingPromiseRef.current === run) {
        generatingPromiseRef.current = null;
      }
    });

    generatingPromiseRef.current = run;
    return run;
  }, [touch]);

  /* ---- Carga e revalidação ---- */

  const revalidate = useCallback((): Promise<boolean> => {
    if (inFlightRef.current) return inFlightRef.current;
    const startedAt = Date.now();
    const forUser = userIdRef.current;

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
      try {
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
        ] = await Promise.all([
          fetchAllTasks(),
          fetchAllPlans(),
          fetchAllEtiquetas(),
          fetchAllHabitos(),
          fetchAllRegistrosHabito(),
          fetchAllRecorrencias(),
          fetchAllParcelamentos(),
          fetchAllCheckins(),
          fetchAllLimites(),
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
      }
      // O usuário mudou (ou saiu) durante a busca: descarta o resultado.
      if (userIdRef.current !== forUser) return false;
      if (
        !tasks ||
        !plans ||
        !etiquetas ||
        !habitos ||
        !registros ||
        !recorrencias ||
        !parcelamentos ||
        !checkins ||
        !limites
      ) {
        dispatch({ type: "failed" });
        return false;
      }
      lastFetchRef.current = Date.now();

      const locked = new Set<string>(pendingRef.current.keys());
      for (const [id, at] of touchedRef.current) {
        if (at >= startedAt) locked.add(id);
        else touchedRef.current.delete(id);
      }
      dispatch({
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
        locked,
      });
      setTimeout(() => {
        void generateRecorrencias();
      }, 0);
      return true;
    })().finally(() => {
      if (inFlightRef.current === run) inFlightRef.current = null;
    });

    inFlightRef.current = run;
    return run;
  }, [generateRecorrencias]);

  const refetch = useCallback((): Promise<boolean> => {
    dispatch({ type: "loading" });
    return revalidate();
  }, [revalidate]);

  /* ---- Cópia local: preenche o store antes da primeira pintura ---- */

  useLayoutEffect(() => {
    // A data de hoje só existe no navegador (evita erro de hidratação/prerender).
    dispatch({ type: "today", today: todayISO() });
    clearSnapshots({ onlyLegacy: true });
    const lastUser = storageGet(LAST_USER_KEY);
    if (!lastUser) return;
    const snapshot = readSnapshot(lastUser);
    if (!snapshot) return;
    hydratedUserRef.current = lastUser;
    lastWrittenRef.current = snapshot;
    dispatch({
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
    });
  }, []);

  /* ---- Usuário, saída e revalidação em segundo plano ---- */

  useEffect(() => {
    const supabase = createClient();

    function resetStore() {
      inFlightRef.current = null;
      generatingPromiseRef.current = null;
      rerunGenerationRef.current = false;
      pendingRef.current.clear();
      pendingToggleRegistrosRef.current.clear();
      touchedRef.current.clear();
      chainsRef.current.clear();
      lastFetchRef.current = 0;
      lastWrittenRef.current = null;
      lastDeletedTaskRef.current = null;
      dispatch({ type: "reset" });
    }

    function applyUser(id: string) {
      if (id === userIdRef.current) return;
      userIdRef.current = id;
      storageSet(LAST_USER_KEY, id);

      if (hydratedUserRef.current !== id) {
        // O conteúdo atual (se houver) é de outro usuário: troca por completo.
        resetStore();
        clearSnapshots({ keepUserId: id });
        const snapshot = readSnapshot(id);
        hydratedUserRef.current = id;
        if (snapshot) {
          lastWrittenRef.current = snapshot;
          dispatch({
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
          });
        }
      }
      void revalidate();
    }

    function signedOut() {
      userIdRef.current = null;
      hydratedUserRef.current = null;
      clearSnapshots();
      storageRemove(LAST_USER_KEY);
      resetStore();
    }

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        signedOut();
        return;
      }
      const id = session?.user?.id;
      // Adiado: não chame o Supabase de dentro do próprio callback de autenticação.
      if (id) setTimeout(() => applyUser(id), 0);
    });

    void supabase.auth.getSession().then(({ data: result }) => {
      const id = result.session?.user?.id;
      if (id) applyUser(id);
    });

    function onWake() {
      if (document.visibilityState !== "visible") return;
      dispatch({ type: "today", today: todayISO() });
      if (!userIdRef.current) return;
      if (Date.now() - lastFetchRef.current < REVALIDATE_MIN_MS) return;
      void revalidate();
    }

    function persistNow() {
      const id = userIdRef.current;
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
        status,
      } = stateRef.current;
      const last = lastWrittenRef.current;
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
        last.limites === limites
      ) {
        return;
      }
      lastWrittenRef.current = {
        tasks,
        plans,
        etiquetas,
        habitos,
        registros,
        recorrencias,
        parcelamentos,
        checkins,
        limites,
      };
      writeSnapshot(id, {
        tasks,
        plans,
        etiquetas,
        habitos,
        registros,
        recorrencias,
        parcelamentos,
        checkins,
        limites,
      });
    }

    function onHide() {
      if (document.visibilityState === "hidden") persistNow();
    }

    document.addEventListener("visibilitychange", onWake);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("focus", onWake);
    window.addEventListener("pagehide", persistNow);
    return () => {
      data.subscription.unsubscribe();
      document.removeEventListener("visibilitychange", onWake);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("focus", onWake);
      window.removeEventListener("pagehide", persistNow);
    };
  }, [revalidate]);

  /* ---- Snapshot: grava com atraso a cada mudança ---- */

  useEffect(() => {
    if (state.status !== "ready") return;
    const timer = setTimeout(() => {
      const id = userIdRef.current;
      const last = lastWrittenRef.current;
      if (!id) return;
      if (
        last &&
        last.tasks === state.tasks &&
        last.plans === state.plans &&
        last.etiquetas === state.etiquetas &&
        last.habitos === state.habitos &&
        last.registros === state.registros &&
        last.recorrencias === state.recorrencias &&
        last.parcelamentos === state.parcelamentos &&
        last.checkins === state.checkins &&
        last.limites === state.limites
      ) {
        return;
      }
      lastWrittenRef.current = {
        tasks: state.tasks,
        plans: state.plans,
        etiquetas: state.etiquetas,
        habitos: state.habitos,
        registros: state.registros,
        recorrencias: state.recorrencias,
        parcelamentos: state.parcelamentos,
        checkins: state.checkins,
        limites: state.limites,
      };
      writeSnapshot(id, {
        tasks: state.tasks,
        plans: state.plans,
        etiquetas: state.etiquetas,
        habitos: state.habitos,
        registros: state.registros,
        recorrencias: state.recorrencias,
        parcelamentos: state.parcelamentos,
        checkins: state.checkins,
        limites: state.limites,
      });
    }, SNAPSHOT_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [state]);

  /* ---- Ações (otimistas: a tela muda na hora, a rede roda depois) ---- */

  const toggle = useCallback(
    (task: Task) => {
      const current =
        stateRef.current.tasks.find((item) => item.id === task.id) ?? task;
      const previous = current.feito;
      const next = !previous;
      const hoje = stateRef.current.today ?? todayISO();
      const comValor = hasValue(current);

      // Na MESMA gravação: feito, feito_em e (se houver valor e valor_pago nulo) valor_pago = valor.
      const setsPaid =
        next && comValor && (current.valor_pago === null || current.valor_pago === undefined);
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

      beginMutation([task.id]);
      dispatch({ type: "update", id: task.id, changes });

      if (next && comValor) {
        const pago = setsPaid ? (current.valor ?? 0) : (current.valor_pago ?? current.valor ?? 0);
        const verbo = current.tipo === "entrada" ? "Recebido" : "Pago";
        showToast(`${verbo} ${formatMoney(pago, { discreet: discreetRef.current })}`, {
          action: { label: "Corrigir", onAction: () => setCorrectingTaskId(task.id) },
          durationMs: 6000,
        });
      }

      enqueue(task.id, async () => {
        let ok = false;
        try {
          const { data, error } = await createClient()
            .from("tarefas")
            .update(changes)
            .eq("id", task.id)
            .select("id");
          ok = !error && !!data && data.length > 0;
        } catch {
          ok = false;
        }
        endMutation([task.id]);
        if (!ok) {
          // Só reverte se a tela ainda mostra o valor que este toque aplicou.
          dispatch({
            type: "update",
            id: task.id,
            changes: previousValues,
            guard: { feito: next },
          });
          showToast(TOGGLE_ERROR);
        }
      });
    },
    [beginMutation, endMutation, enqueue, showToast],
  );

  const updateTask = useCallback(
    (id: string, changes: TaskEdit) => {
      const current = stateRef.current.tasks.find((item) => item.id === id);
      if (!current) return;
      const keys = Object.keys(changes) as (keyof TaskEdit)[];
      if (keys.length === 0) return;
      const previous = Object.fromEntries(
        keys.map((key) => [key, current[key]]),
      ) as TaskEdit;

      beginMutation([id]);
      dispatch({ type: "update", id, changes });

      enqueue(id, async () => {
        let ok = false;
        let isDuplicate = false;
        try {
          const { data, error } = await createClient()
            .from("tarefas")
            .update(changes)
            .eq("id", id)
            .select("id");
          if (error) {
            isDuplicate = (error as { code?: string }).code === "23505";
          }
          ok = !error && !!data && data.length > 0;
        } catch {
          ok = false;
        }
        endMutation([id]);
        if (!ok) {
          dispatch({ type: "update", id, changes: previous, guard: changes });
          showToast(isDuplicate ? DUPLICATE_DATE_ERROR : EDIT_ERROR);
        }
      });
    },
    [beginMutation, endMutation, enqueue, showToast],
  );

  const removeMany = useCallback(
    (items: Task[], request: () => PromiseLike<{ error: unknown }>) => {
      if (items.length === 0) return;
      const ids = items.map((item) => item.id);
      beginMutation(ids);
      dispatch({ type: "remove", ids: new Set(ids) });

      void (async () => {
        let ok = false;
        try {
          const { error } = await request();
          ok = !error;
        } catch {
          ok = false;
        }
        endMutation(ids);
        if (!ok) {
          dispatch({ type: "add", tasks: items });
          showToast(DELETE_ERROR);
        }
      })();
    },
    [beginMutation, endMutation, showToast],
  );

  const remove = useCallback(
    (task: Task) => {
      const target =
        stateRef.current.tasks.find((item) => item.id === task.id) ?? task;
      const snapshot: Task = { ...target };
      lastDeletedTaskRef.current = snapshot;

      beginMutation([snapshot.id]);
      dispatch({ type: "remove", ids: new Set([snapshot.id]) });

      showToast("Item excluído", {
        durationMs: 6000,
        action: {
          label: "Desfazer",
          onAction: () => {
            const toRestore = lastDeletedTaskRef.current;
            if (!toRestore || toRestore.id !== snapshot.id) return;
            lastDeletedTaskRef.current = null;

            beginMutation([toRestore.id]);
            dispatch({ type: "add", tasks: [toRestore] });

            enqueue(toRestore.id, async () => {
              let ok = false;
              try {
                const supabase = createClient();
                let userId = userIdRef.current;
                if (!userId) {
                  const { data } = await supabase.auth.getSession();
                  userId = data.session?.user?.id ?? null;
                }
                if (userId) {
                  const { error } = await supabase
                    .from("tarefas")
                    .insert(taskFullRow(toRestore, userId));
                  ok = !error;
                }
              } catch {
                ok = false;
              }
              endMutation([toRestore.id]);
              if (!ok) {
                dispatch({ type: "remove", ids: new Set([toRestore.id]) });
                showToast(UNDO_DELETE_ERROR);
              }
            });
          },
        },
      });

      enqueue(snapshot.id, async () => {
        let ok = false;
        try {
          const { error } = await createClient()
            .from("tarefas")
            .delete()
            .eq("id", snapshot.id);
          ok = !error;
        } catch {
          ok = false;
        }
        endMutation([snapshot.id]);
        if (!ok) {
          if (lastDeletedTaskRef.current?.id === snapshot.id) {
            lastDeletedTaskRef.current = null;
          }
          dispatch({ type: "add", tasks: [snapshot] });
          showToast(DELETE_ERROR);
        }
      });
    },
    [beginMutation, endMutation, enqueue, showToast],
  );

  const postponeTask = useCallback(
    (id: string, newDateISO: string) => {
      const current = stateRef.current.tasks.find((item) => item.id === id);
      if (!current) return;
      const previousDate = current.data;
      if (previousDate === newDateISO) return;

      beginMutation([id]);
      dispatch({ type: "update", id, changes: { data: newDateISO } });

      showToast(`Item adiado para ${formatShortBR(newDateISO)}`, {
        durationMs: 6000,
        action: {
          label: "Desfazer",
          onAction: () => {
            beginMutation([id]);
            dispatch({ type: "update", id, changes: { data: previousDate } });
            enqueue(id, async () => {
              let ok = false;
              try {
                const { data, error } = await createClient()
                  .from("tarefas")
                  .update({ data: previousDate })
                  .eq("id", id)
                  .select("id");
                ok = !error && !!data && data.length > 0;
              } catch {
                ok = false;
              }
              endMutation([id]);
              if (!ok) {
                dispatch({
                  type: "update",
                  id,
                  changes: { data: newDateISO },
                  guard: { data: previousDate },
                });
                showToast(EDIT_ERROR);
              }
            });
          },
        },
      });

      enqueue(id, async () => {
        let ok = false;
        let isDuplicate = false;
        try {
          const { data, error } = await createClient()
            .from("tarefas")
            .update({ data: newDateISO })
            .eq("id", id)
            .select("id");
          if (error) {
            isDuplicate = (error as { code?: string }).code === "23505";
          }
          ok = !error && !!data && data.length > 0;
        } catch {
          ok = false;
        }
        endMutation([id]);
        if (!ok) {
          dispatch({
            type: "update",
            id,
            changes: { data: previousDate },
            guard: { data: newDateISO },
          });
          showToast(isDuplicate ? DUPLICATE_DATE_ERROR : EDIT_ERROR);
        }
      });
    },
    [beginMutation, endMutation, enqueue, showToast],
  );

  const postponeTasksToToday = useCallback(
    (tasksToMove: Task[]) => {
      const today = stateRef.current.today ?? todayISO();
      const targets = tasksToMove
        .map(
          (t) => stateRef.current.tasks.find((item) => item.id === t.id) ?? t,
        )
        .filter((t) => !t.feito && t.data < today);
      if (targets.length === 0) return;

      const snapshots = targets.map((t) => ({ ...t }));
      const ids = snapshots.map((t) => t.id);
      const originalDates = new Map(snapshots.map((t) => [t.id, t.data]));
      const todayDates = new Map(snapshots.map((t) => [t.id, today]));

      beginMutation(ids);
      dispatch({ type: "updateManyDates", datesById: todayDates });

      const count = snapshots.length;
      const toastMsg =
        count === 1
          ? "1 item movido para hoje"
          : `${count} itens movidos para hoje`;

      showToast(toastMsg, {
        durationMs: 6000,
        action: {
          label: "Desfazer",
          onAction: () => {
            beginMutation(ids);
            dispatch({ type: "updateManyDates", datesById: originalDates });

            void (async () => {
              let ok = false;
              try {
                const supabase = createClient();
                const uniqueOriginalDates = new Set(originalDates.values());
                if (uniqueOriginalDates.size === 1) {
                  const [onlyDate] = uniqueOriginalDates;
                  const { error } = await supabase
                    .from("tarefas")
                    .update({ data: onlyDate })
                    .in("id", ids);
                  ok = !error;
                } else {
                  let userId = userIdRef.current;
                  if (!userId) {
                    const { data } = await supabase.auth.getSession();
                    userId = data.session?.user?.id ?? null;
                  }
                  if (userId) {
                    const currentTasks = snapshots.map((snap) => {
                      const live =
                        stateRef.current.tasks.find((t) => t.id === snap.id) ??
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
              endMutation(ids);
              if (!ok) {
                dispatch({ type: "updateManyDates", datesById: todayDates });
                showToast(EDIT_ERROR);
              }
            })();
          },
        },
      });

      void (async () => {
        let ok = false;
        let isDuplicate = false;
        try {
          const { data, error } = await createClient()
            .from("tarefas")
            .update({ data: today })
            .in("id", ids)
            .select("id");
          if (error) {
            isDuplicate = (error as { code?: string }).code === "23505";
          }
          ok = !error && !!data && data.length > 0;
        } catch {
          ok = false;
        }
        endMutation(ids);
        if (!ok) {
          dispatch({ type: "updateManyDates", datesById: originalDates });
          showToast(isDuplicate ? DUPLICATE_DATE_ERROR : EDIT_ERROR);
        }
      })();
    },
    [beginMutation, endMutation, showToast],
  );

  const removeSeries = useCallback(
    (task: Task) => {
      const serieId = task.serie_id;
      if (serieId === null) {
        remove(task);
        return;
      }
      const items = stateRef.current.tasks.filter(
        (item) => item.serie_id === serieId,
      );
      removeMany(items, () =>
        createClient().from("tarefas").delete().eq("serie_id", serieId),
      );
    },
    [remove, removeMany],
  );

  const addMany = useCallback(
    (tasks: Task[]) => {
      if (tasks.length === 0) return;
      touch(tasks.map((task) => task.id));
      dispatch({ type: "add", tasks });
    },
    [touch],
  );

  const addPlan = useCallback(
    (input: PlanInput) => {
      const id = crypto.randomUUID();
      const plan: Plan = { id, ...input };
      beginMutation([id]);
      dispatch({ type: "addPlan", plan });

      void (async () => {
        let ok = false;
        try {
          const supabase = createClient();
          let userId = userIdRef.current;
          if (!userId) {
            const { data } = await supabase.auth.getSession();
            userId = data.session?.user?.id ?? null;
          }
          if (userId) {
            const { error } = await supabase
              .from("planos")
              .insert({ id, user_id: userId, ...input });
            ok = !error;
          }
        } catch {
          ok = false;
        }
        endMutation([id]);
        if (!ok) {
          dispatch({ type: "removePlan", id });
          showToast(PLAN_ADD_ERROR);
        }
      })();
    },
    [beginMutation, endMutation, showToast],
  );

  const updatePlan = useCallback(
    (id: string, changes: PlanEdit) => {
      const current = stateRef.current.plans.find((item) => item.id === id);
      if (!current) return;
      const keys = Object.keys(changes) as (keyof PlanEdit)[];
      if (keys.length === 0) return;
      const previous = Object.fromEntries(
        keys.map((key) => [key, current[key]]),
      ) as PlanEdit;

      beginMutation([id]);
      dispatch({ type: "updatePlan", id, changes });

      enqueue(id, async () => {
        let ok = false;
        try {
          const { data, error } = await createClient()
            .from("planos")
            .update(changes)
            .eq("id", id)
            .select("id");
          ok = !error && !!data && data.length > 0;
        } catch {
          ok = false;
        }
        endMutation([id]);
        if (!ok) {
          dispatch({ type: "updatePlan", id, changes: previous, guard: changes });
          showToast(PLAN_EDIT_ERROR);
        }
      });
    },
    [beginMutation, endMutation, enqueue, showToast],
  );

  const removePlan = useCallback(
    (id: string) => {
      const plan = stateRef.current.plans.find((item) => item.id === id);
      if (!plan) return;
      const taskIds = stateRef.current.tasks
        .filter((task) => task.plano_id === id)
        .map((task) => task.id);
      const recorrenciaIds = stateRef.current.recorrencias
        .filter((rec) => rec.plano_id === id)
        .map((rec) => rec.id);
      const parcelamentoIds = stateRef.current.parcelamentos
        .filter((parc) => parc.plano_id === id)
        .map((parc) => parc.id);
      const removedCheckins = stateRef.current.checkins.filter(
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

      beginMutation(allIds);
      dispatch({ type: "removePlan", id });

      void (async () => {
        let ok = false;
        try {
          const { error } = await createClient().from("planos").delete().eq("id", id);
          ok = !error;
        } catch {
          ok = false;
        }
        endMutation(allIds);
        if (!ok) {
          dispatch({
            type: "restorePlan",
            plan,
            taskIds: new Set(taskIds),
            recorrenciaIds: new Set(recorrenciaIds),
            parcelamentoIds: new Set(parcelamentoIds),
            restoredCheckins: removedCheckins,
          });
          showToast(PLAN_DELETE_ERROR);
        }
      })();
    },
    [beginMutation, endMutation, showToast],
  );

  const addEtiqueta = useCallback(
    (input: EtiquetaInput) => {
      const id = crypto.randomUUID();
      const etiqueta: Etiqueta = { id, ...input };
      beginMutation([id]);
      dispatch({ type: "addEtiqueta", etiqueta });

      void (async () => {
        let ok = false;
        try {
          const supabase = createClient();
          let userId = userIdRef.current;
          if (!userId) {
            const { data } = await supabase.auth.getSession();
            userId = data.session?.user?.id ?? null;
          }
          if (userId) {
            const { error } = await supabase
              .from("etiquetas")
              .insert({ id, user_id: userId, ...input });
            ok = !error;
          }
        } catch {
          ok = false;
        }
        endMutation([id]);
        if (!ok) {
          dispatch({ type: "removeEtiqueta", id });
          showToast(ETIQUETA_ADD_ERROR);
        }
      })();
    },
    [beginMutation, endMutation, showToast],
  );

  const updateEtiqueta = useCallback(
    (id: string, changes: EtiquetaEdit) => {
      const current = stateRef.current.etiquetas.find((item) => item.id === id);
      if (!current) return;
      const keys = Object.keys(changes) as (keyof EtiquetaEdit)[];
      if (keys.length === 0) return;
      const previous = Object.fromEntries(
        keys.map((key) => [key, current[key]]),
      ) as EtiquetaEdit;

      beginMutation([id]);
      dispatch({ type: "updateEtiqueta", id, changes });

      enqueue(id, async () => {
        let ok = false;
        try {
          const { data, error } = await createClient()
            .from("etiquetas")
            .update(changes)
            .eq("id", id)
            .select("id");
          ok = !error && !!data && data.length > 0;
        } catch {
          ok = false;
        }
        endMutation([id]);
        if (!ok) {
          dispatch({
            type: "updateEtiqueta",
            id,
            changes: previous,
            guard: changes,
          });
          showToast(ETIQUETA_EDIT_ERROR);
        }
      });
    },
    [beginMutation, endMutation, enqueue, showToast],
  );

  const removeEtiqueta = useCallback(
    (id: string) => {
      const etiqueta = stateRef.current.etiquetas.find((item) => item.id === id);
      if (!etiqueta) return;
      const taskIds = stateRef.current.tasks
        .filter((task) => task.etiqueta_id === id)
        .map((task) => task.id);
      const habitoIds = stateRef.current.habitos
        .filter((habito) => habito.etiqueta_id === id)
        .map((habito) => habito.id);
      const recorrenciaIds = stateRef.current.recorrencias
        .filter((rec) => rec.etiqueta_id === id)
        .map((rec) => rec.id);
      const parcelamentoIds = stateRef.current.parcelamentos
        .filter((parc) => parc.etiqueta_id === id)
        .map((parc) => parc.id);
      const removedLimites = stateRef.current.limites.filter(
        (lim) => lim.etiqueta_id === id,
      );
      const limiteIds = removedLimites.map((lim) => lim.id);
      const allIds = [
        id,
        ...taskIds,
        ...habitoIds,
        ...recorrenciaIds,
        ...parcelamentoIds,
        ...limiteIds,
      ];

      beginMutation(allIds);
      dispatch({ type: "removeEtiqueta", id });

      void (async () => {
        let ok = false;
        try {
          const { error } = await createClient()
            .from("etiquetas")
            .delete()
            .eq("id", id);
          ok = !error;
        } catch {
          ok = false;
        }
        endMutation(allIds);
        if (!ok) {
          dispatch({
            type: "restoreEtiqueta",
            etiqueta,
            taskIds: new Set(taskIds),
            habitoIds: new Set(habitoIds),
            recorrenciaIds: new Set(recorrenciaIds),
            parcelamentoIds: new Set(parcelamentoIds),
            restoredLimites: removedLimites,
          });
          showToast(ETIQUETA_DELETE_ERROR);
        }
      })();
    },
    [beginMutation, endMutation, showToast],
  );

  const addHabito = useCallback(
    (input: HabitoInput) => {
      const id = crypto.randomUUID();
      const criado_em = new Date().toISOString();
      const habito: Habito = { id, criado_em, ...input };
      beginMutation([id]);
      dispatch({ type: "addHabito", habito });

      void (async () => {
        let ok = false;
        try {
          const supabase = createClient();
          let userId = userIdRef.current;
          if (!userId) {
            const { data } = await supabase.auth.getSession();
            userId = data.session?.user?.id ?? null;
          }
          if (userId) {
            const { error } = await supabase
              .from("habitos")
              .insert({ id, user_id: userId, ...input });
            ok = !error;
          }
        } catch {
          ok = false;
        }
        endMutation([id]);
        if (!ok) {
          dispatch({ type: "removeHabito", id });
          showToast(HABITO_ADD_ERROR);
        }
      })();
    },
    [beginMutation, endMutation, showToast],
  );

  const updateHabito = useCallback(
    (id: string, changes: HabitoEdit) => {
      const current = stateRef.current.habitos.find((item) => item.id === id);
      if (!current) return;
      const keys = Object.keys(changes) as (keyof HabitoEdit)[];
      if (keys.length === 0) return;
      const previous = Object.fromEntries(
        keys.map((key) => [key, current[key]]),
      ) as HabitoEdit;

      beginMutation([id]);
      dispatch({ type: "updateHabito", id, changes });

      enqueue(id, async () => {
        let ok = false;
        try {
          const { data, error } = await createClient()
            .from("habitos")
            .update(changes)
            .eq("id", id)
            .select("id");
          ok = !error && !!data && data.length > 0;
        } catch {
          ok = false;
        }
        endMutation([id]);
        if (!ok) {
          dispatch({
            type: "updateHabito",
            id,
            changes: previous,
            guard: changes,
          });
          showToast(HABITO_EDIT_ERROR);
        }
      });
    },
    [beginMutation, endMutation, enqueue, showToast],
  );

  const removeHabito = useCallback(
    (id: string) => {
      const habito = stateRef.current.habitos.find((item) => item.id === id);
      if (!habito) return;
      const removedRegistros = stateRef.current.registros.filter(
        (reg) => reg.habito_id === id,
      );
      const regIds = removedRegistros.map((reg) => reg.id);

      beginMutation([id, ...regIds]);
      dispatch({ type: "removeHabito", id });

      void (async () => {
        let ok = false;
        let partialWrite = false;
        try {
          const supabase = createClient();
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
        endMutation([id, ...regIds]);
        if (!ok) {
          dispatch({
            type: "restoreHabito",
            habito,
            registros: removedRegistros,
          });
          showToast(HABITO_DELETE_ERROR);
          if (partialWrite) {
            // Registros já podem ter sido removidos no banco: sincroniza com o servidor.
            void revalidate();
          }
        }
      })();
    },
    [beginMutation, endMutation, revalidate, showToast],
  );

  const toggleRegistro = useCallback(
    (habitoId: string, dataISO: string) => {
      const toggleKey = `${habitoId}:${dataISO}`;
      if (pendingToggleRegistrosRef.current.has(toggleKey)) return;

      const existing = stateRef.current.registros.filter(
        (reg) => reg.habito_id === habitoId && reg.data === dataISO,
      );

      pendingToggleRegistrosRef.current.add(toggleKey);

      if (existing.length > 0) {
        const ids = existing.map((reg) => reg.id);
        beginMutation(ids);
        dispatch({ type: "removeRegistrosDia", habitoId, dataISO });

        void (async () => {
          let ok = false;
          try {
            const { error } = await createClient()
              .from("habito_registros")
              .delete()
              .eq("habito_id", habitoId)
              .eq("data", dataISO);
            ok = !error;
          } catch {
            ok = false;
          } finally {
            pendingToggleRegistrosRef.current.delete(toggleKey);
            endMutation(ids);
          }
          if (!ok) {
            dispatch({ type: "restoreRegistros", registros: existing });
            showToast(REGISTRO_TOGGLE_ERROR);
          }
        })();
      } else {
        const id = crypto.randomUUID();
        const optimistic: RegistroHabito = {
          id,
          habito_id: habitoId,
          data: dataISO,
        };
        beginMutation([id]);
        dispatch({ type: "addRegistro", registro: optimistic });

        void (async () => {
          let ok = false;
          try {
            const supabase = createClient();
            let userId = userIdRef.current;
            if (!userId) {
              const { data } = await supabase.auth.getSession();
              userId = data.session?.user?.id ?? null;
            }
            if (userId) {
              const { error } = await supabase.from("habito_registros").insert({
                id,
                user_id: userId,
                habito_id: habitoId,
                data: dataISO,
              });
              const code = (error as { code?: string } | null)?.code;
              ok = !error || code === "23505";
            }
          } catch {
            ok = false;
          } finally {
            pendingToggleRegistrosRef.current.delete(toggleKey);
            endMutation([id]);
          }
          if (!ok) {
            dispatch({ type: "removeRegistrosDia", habitoId, dataISO });
            showToast(REGISTRO_TOGGLE_ERROR);
          }
        })();
      }
    },
    [beginMutation, endMutation, showToast],
  );

  const addRecorrencia = useCallback(
    (input: RecorrenciaInput) => {
      const id = crypto.randomUUID();
      const criado_em = new Date().toISOString();
      const recorrencia: Recorrencia = {
        id,
        criado_em,
        gerado_ate: null,
        ...input,
      };
      beginMutation([id]);
      dispatch({ type: "addRecorrencia", recorrencia });

      void (async () => {
        let ok = false;
        try {
          const supabase = createClient();
          let userId = userIdRef.current;
          if (!userId) {
            const { data } = await supabase.auth.getSession();
            userId = data.session?.user?.id ?? null;
          }
          if (userId) {
            const { error } = await supabase
              .from("recorrencias")
              .insert({ id, user_id: userId, gerado_ate: null, ...input });
            ok = !error;
          }
        } catch {
          ok = false;
        }
        endMutation([id]);
        if (!ok) {
          dispatch({ type: "removeRecorrencia", id });
          showToast(RECORRENCIA_ADD_ERROR);
        } else if (recorrencia.ativo) {
          void generateRecorrencias();
        }
      })();
    },
    [beginMutation, endMutation, generateRecorrencias, showToast],
  );

  const updateRecorrencia = useCallback(
    (id: string, changes: RecorrenciaEdit) => {
      const current = stateRef.current.recorrencias.find(
        (item) => item.id === id,
      );
      if (!current) return;
      const keys = Object.keys(changes) as (keyof RecorrenciaEdit)[];
      if (keys.length === 0) return;

      const today = stateRef.current.today || todayISO();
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

      const futurePendingTasks = stateRef.current.tasks.filter(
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

        beginMutation([id, ...futureTaskIds]);
        dispatch({ type: "updateRecorrencia", id, changes: fullChanges });
        if (futureTaskIds.length > 0) {
          dispatch({ type: "remove", ids: new Set(futureTaskIds) });
        }

        enqueue(id, async () => {
          let ok = false;
          let partialWrite = false;
          try {
            const supabase = createClient();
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
          endMutation([id, ...futureTaskIds]);
          if (!ok) {
            dispatch({
              type: "updateRecorrencia",
              id,
              changes: previous,
              guard: fullChanges,
            });
            if (futurePendingTasks.length > 0) {
              dispatch({ type: "add", tasks: futurePendingTasks });
            }
            showToast(RECORRENCIA_EDIT_ERROR);
            if (partialWrite) {
              // O banco já pode ter removido as tarefas futuras: sincroniza com o servidor.
              void revalidate();
            }
          } else if (changes.ativo ?? current.ativo) {
            void generateRecorrencias();
          }
        });
      } else {
        const previous = Object.fromEntries(
          keys.map((key) => [key, current[key]]),
        ) as RecorrenciaEdit;
        const hasMetaChanges = Object.keys(metaChanges).length > 0;
        const affectedIds = hasMetaChanges ? [id, ...futureTaskIds] : [id];

        beginMutation(affectedIds);
        dispatch({ type: "updateRecorrencia", id, changes });
        if (hasMetaChanges) {
          for (const task of futurePendingTasks) {
            dispatch({ type: "update", id: task.id, changes: metaChanges });
          }
        }

        enqueue(id, async () => {
          let ok = false;
          let partialWrite = false;
          try {
            const supabase = createClient();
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
          endMutation(affectedIds);
          if (!ok) {
            dispatch({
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
                dispatch({
                  type: "update",
                  id: task.id,
                  changes: prevTaskMeta,
                  guard: metaChanges,
                });
              }
            }
            showToast(RECORRENCIA_EDIT_ERROR);
            if (partialWrite) {
              void revalidate();
            }
          } else if (changes.ativo ?? current.ativo) {
            void generateRecorrencias();
          }
        });
      }
    },
    [
      beginMutation,
      endMutation,
      enqueue,
      generateRecorrencias,
      revalidate,
      showToast,
    ],
  );

  const removeRecorrencia = useCallback(
    (id: string, options?: { removeFutureTasks?: boolean }) => {
      const recorrencia = stateRef.current.recorrencias.find(
        (item) => item.id === id,
      );
      if (!recorrencia) return;
      const removeFutureTasks = options?.removeFutureTasks ?? false;
      const today = stateRef.current.today || todayISO();

      const allLinkedTasks = stateRef.current.tasks.filter(
        (t) => t.recorrencia_id === id,
      );
      const futurePendingTasks = removeFutureTasks
        ? allLinkedTasks.filter((t) => !t.feito && t.data >= today)
        : [];
      const removedTaskIds = new Set(futurePendingTasks.map((t) => t.id));
      const detachedTaskIds = allLinkedTasks
        .filter((t) => !removedTaskIds.has(t.id))
        .map((t) => t.id);
      const allAffectedIds = [id, ...allLinkedTasks.map((t) => t.id)];

      beginMutation(allAffectedIds);
      dispatch({
        type: "removeRecorrencia",
        id,
        removeFutureFrom: removeFutureTasks ? today : undefined,
      });

      void (async () => {
        let ok = false;
        let partialWrite = false;
        try {
          const supabase = createClient();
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
        endMutation(allAffectedIds);
        if (!ok) {
          dispatch({
            type: "restoreRecorrencia",
            recorrencia,
            linkedTaskIds: new Set(detachedTaskIds),
            restoredTasks: futurePendingTasks,
          });
          showToast(RECORRENCIA_DELETE_ERROR);
          if (partialWrite) {
            // As tarefas futuras já podem ter sido removidas no banco: sincroniza com o servidor.
            void revalidate();
          }
        }
      })();
    },
    [beginMutation, endMutation, revalidate, showToast],
  );

  const toggleRecorrencia = useCallback(
    (id: string) => {
      const current = stateRef.current.recorrencias.find(
        (item) => item.id === id,
      );
      if (!current) return;
      updateRecorrencia(id, { ativo: !current.ativo });
    },
    [updateRecorrencia],
  );

  /* ---- Parcelamentos e dívidas ---- */

  const getUserId = useCallback(async (): Promise<string | null> => {
    let userId = userIdRef.current;
    if (!userId) {
      const { data } = await createClient().auth.getSession();
      userId = data.session?.user?.id ?? null;
    }
    return userId;
  }, []);

  const addParcelamento = useCallback(
    (input: ParcelamentoInput) => {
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

      beginMutation(ids);
      dispatch({ type: "addParcelamento", parcelamento, tasks });

      void (async () => {
        let ok = false;
        const supabase = createClient();
        try {
          const userId = await getUserId();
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
        endMutation(ids);
        if (!ok) {
          dispatch({
            type: "removeParcelamento",
            id,
            removedTaskIds: new Set(tasks.map((task) => task.id)),
          });
          showToast(PARCELAMENTO_ADD_ERROR);
        }
      })();
    },
    [beginMutation, endMutation, getUserId, showToast],
  );

  const updateParcelamento = useCallback(
    (id: string, changes: ParcelamentoEdit) => {
      const current = stateRef.current.parcelamentos.find((item) => item.id === id);
      if (!current) return;
      const allTasks = stateRef.current.tasks;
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
        (key) => nextChanges[key] !== undefined && nextChanges[key] !== current[key],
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
      const planoChanged = effective.plano_id !== undefined || "plano_id" in effective;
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
        if (titleChanged) patch.titulo = tituloDaParcela(next.titulo, numero, nextTotal);
        if (
          valorChanged &&
          task.valor !== null &&
          roundMoney(task.valor) === roundMoney(current.valor_parcela)
        ) {
          patch.valor = next.valor_parcela;
        }
        if (planoChanged) patch.plano_id = next.plano_id;
        if (etiquetaChanged) patch.etiqueta_id = next.etiqueta_id;
        if (diaChanged) patch.data = dataMensalDaParcela(next, numero, next.dia_do_mes);
        const patchKeys = (Object.keys(patch) as (keyof TaskEdit)[]).filter(
          (key) => patch[key] !== task[key],
        );
        if (patchKeys.length === 0) continue;
        patches.set(task.id, {
          task,
          patch: Object.fromEntries(patchKeys.map((key) => [key, patch[key]])) as TaskEdit,
        });
      }

      const added: Task[] =
        nextTotal > current.total_parcelas
          ? gerarParcelas(next)
            .filter((parcela) => parcela.numero > current.total_parcelas)
            .map((parcela) =>
              buildParcelaTask(next, parcela.numero, parcela.data, parcela.valor, nextTotal),
            )
          : [];

      const touchedIds = [
        id,
        ...patches.keys(),
        ...removed.map((task) => task.id),
        ...added.map((task) => task.id),
      ];
      beginMutation(touchedIds);
      dispatch({ type: "updateParcelamento", id, changes: effective });
      for (const [taskId, { patch }] of patches) {
        dispatch({ type: "update", id: taskId, changes: patch });
      }
      if (removed.length > 0) {
        dispatch({ type: "remove", ids: new Set(removed.map((task) => task.id)) });
      }
      if (added.length > 0) dispatch({ type: "add", tasks: added });

      enqueue(id, async () => {
        let ok = false;
        try {
          const supabase = createClient();
          const userId = await getUserId();
          if (!userId) throw new Error("sem usuário");

          const { data, error } = await supabase
            .from("parcelamentos")
            .update(effective)
            .eq("id", id)
            .select("id");
          if (error || !data || data.length === 0) throw new Error("parcelamento");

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
              .upsert(patchRows.slice(i, i + PARCELA_BATCH_SIZE), { onConflict: "id" });
            if (upError) throw new Error("atualizar");
          }

          if (added.length > 0) {
            for (let i = 0; i < added.length; i += PARCELA_BATCH_SIZE) {
              const batch = added
                .slice(i, i + PARCELA_BATCH_SIZE)
                .map((task) => parcelaInsertRow(task, userId));
              const { error: addError } = await supabase.from("tarefas").upsert(batch, {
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
              touch(mapped.map((task) => task.id));
              if (stale.length > 0) {
                dispatch({ type: "remove", ids: new Set(stale.map((task) => task.id)) });
              }
              dispatch({ type: "add", tasks: mapped });
            }
          }
          ok = true;
        } catch {
          ok = false;
        }
        endMutation(touchedIds);
        if (!ok) {
          dispatch({ type: "updateParcelamento", id, changes: previous, guard: effective });
          for (const [taskId, { task, patch }] of patches) {
            const prevPatch = Object.fromEntries(
              (Object.keys(patch) as (keyof TaskEdit)[]).map((key) => [key, task[key]]),
            ) as TaskEdit;
            dispatch({ type: "update", id: taskId, changes: prevPatch, guard: patch });
          }
          if (added.length > 0) {
            dispatch({ type: "remove", ids: new Set(added.map((task) => task.id)) });
          }
          if (removed.length > 0) dispatch({ type: "add", tasks: removed });
          showToast(PARCELAMENTO_EDIT_ERROR);
          // O banco pode ter aplicado parte das mudanças: sincroniza com a verdade do servidor.
          void revalidate();
        }
      });
    },
    [beginMutation, endMutation, enqueue, getUserId, revalidate, showToast, touch],
  );

  const removeParcelamento = useCallback(
    (id: string, options?: { removePending?: boolean }) => {
      const parcelamento = stateRef.current.parcelamentos.find((item) => item.id === id);
      if (!parcelamento) return;
      const removePending = options?.removePending ?? false;
      const linked = stateRef.current.tasks.filter((task) => task.parcelamento_id === id);
      const removedTasks = removePending ? linked.filter((task) => !task.feito) : [];
      const removedIds = new Set(removedTasks.map((task) => task.id));
      const detachedIds = linked
        .filter((task) => !removedIds.has(task.id))
        .map((task) => task.id);
      const ids = [id, ...linked.map((task) => task.id)];

      beginMutation(ids);
      dispatch({ type: "removeParcelamento", id, removedTaskIds: removedIds });

      void (async () => {
        let ok = false;
        try {
          const supabase = createClient();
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
            const { error } = await supabase.from("parcelamentos").delete().eq("id", id);
            ok = !error;
          }
        } catch {
          ok = false;
        }
        endMutation(ids);
        if (!ok) {
          dispatch({
            type: "restoreParcelamento",
            parcelamento,
            removedTasks,
            linkedTaskIds: new Set(detachedIds),
          });
          showToast(PARCELAMENTO_DELETE_ERROR);
          void revalidate();
        }
      })();
    },
    [beginMutation, endMutation, revalidate, showToast],
  );

  const quitarParcelamento = useCallback(
    (id: string, valorPago: number, dataISO: string) => {
      const parc = stateRef.current.parcelamentos.find((item) => item.id === id);
      if (!parc || parc.quitado_em) return;
      const pendentes = stateRef.current.tasks
        .filter(
          (task) =>
            task.parcelamento_id === id && task.parcela_numero != null && !task.feito,
        )
        .sort((a, b) => (a.parcela_numero ?? 0) - (b.parcela_numero ?? 0));
      if (pendentes.length === 0) return;

      const [primeira, ...demais] = pendentes;
      const soma = roundMoney(
        pendentes.reduce((acc, task) => acc + (task.valor ?? parc.valor_parcela), 0),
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

      beginMutation(ids);
      dispatch({ type: "update", id: primeira.id, changes });
      if (demais.length > 0) {
        dispatch({ type: "remove", ids: new Set(demais.map((task) => task.id)) });
      }
      dispatch({
        type: "updateParcelamento",
        id,
        changes: { quitado_em: dataISO, valor_quitacao: valorPago },
      });

      void (async () => {
        let ok = false;
        try {
          const { error } = await createClient().rpc("quitar_parcelamento", {
            p_id: id,
            p_valor: valorPago,
            p_data: dataISO,
          });
          ok = !error;
        } catch {
          ok = false;
        }
        endMutation(ids);
        if (!ok) {
          dispatch({
            type: "updateParcelamento",
            id,
            changes: { quitado_em: null, valor_quitacao: null },
          });
          dispatch({ type: "update", id: primeira.id, changes: previousFirst });
          if (demais.length > 0) dispatch({ type: "add", tasks: demais });
          showToast(PARCELAMENTO_QUITAR_ERROR);
        } else {
          // Reconcilia com o que a função SQL gravou de fato.
          void revalidate();
        }
      })();
    },
    [beginMutation, endMutation, revalidate, showToast],
  );

  const saveCheckin = useCallback(
    (input: CheckinInput) => {
      const existing = stateRef.current.checkins.find(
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

      beginMutation([id]);
      dispatch({ type: "saveCheckin", checkin });
      showToast("Check-in salvo");

      void (async () => {
        let ok = false;
        let savedRow: Checkin | null = null;
        try {
          const userId = await getUserId();
          if (userId) {
            const { data, error } = await createClient()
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
        endMutation([id]);
        if (!ok) {
          if (existing) {
            dispatch({ type: "saveCheckin", checkin: existing });
          } else {
            dispatch({ type: "removeCheckin", id });
          }
          showToast(CHECKIN_SAVE_ERROR);
        } else if (savedRow) {
          touch([savedRow.id]);
          dispatch({ type: "saveCheckin", checkin: savedRow });
        }
      })();
    },
    [beginMutation, endMutation, getUserId, showToast, touch],
  );

  const removeCheckin = useCallback(
    (id: string) => {
      const existing = stateRef.current.checkins.find((c) => c.id === id);
      if (!existing) return;

      beginMutation([id]);
      dispatch({ type: "removeCheckin", id });

      void (async () => {
        let ok = false;
        try {
          const { error } = await createClient()
            .from("checkins")
            .delete()
            .eq("id", id);
          ok = !error;
        } catch {
          ok = false;
        }
        endMutation([id]);
        if (!ok) {
          dispatch({ type: "saveCheckin", checkin: existing });
          showToast(CHECKIN_DELETE_ERROR);
        }
      })();
    },
    [beginMutation, endMutation, showToast],
  );

  const setLimite = useCallback(
    (etiquetaId: string, valor: number) => {
      const valorMensal = roundMoney(valor);
      if (!(valorMensal > 0)) return;
      const existing = stateRef.current.limites.find(
        (lim) => lim.etiqueta_id === etiquetaId,
      );
      const id = existing?.id ?? crypto.randomUUID();
      const limite: Limite = {
        id,
        etiqueta_id: etiquetaId,
        valor_mensal: valorMensal,
        criado_em: existing?.criado_em ?? new Date().toISOString(),
      };

      beginMutation([id]);
      dispatch({ type: "setLimite", limite });

      enqueue(`limite:${etiquetaId}`, async () => {
        let ok = false;
        let savedRow: Limite | null = null;
        try {
          const userId = await getUserId();
          if (userId) {
            const { data, error } = await createClient()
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
        endMutation([id]);
        if (!ok) {
          if (existing) {
            dispatch({ type: "setLimite", limite: existing });
          } else {
            dispatch({ type: "removeLimite", etiquetaId, id });
          }
          showToast(LIMITE_SAVE_ERROR);
        } else if (savedRow) {
          touch([savedRow.id]);
          dispatch({ type: "setLimite", limite: savedRow });
        }
      });
    },
    [beginMutation, endMutation, enqueue, getUserId, showToast, touch],
  );

  const removeLimite = useCallback(
    (etiquetaId: string) => {
      const existing = stateRef.current.limites.find(
        (lim) => lim.etiqueta_id === etiquetaId || lim.id === etiquetaId,
      );
      if (!existing) return;

      beginMutation([existing.id]);
      dispatch({
        type: "removeLimite",
        etiquetaId: existing.etiqueta_id,
        id: existing.id,
      });

      enqueue(`limite:${existing.etiqueta_id}`, async () => {
        let ok = false;
        try {
          const { error } = await createClient()
            .from("limites")
            .delete()
            .eq("etiqueta_id", existing.etiqueta_id);
          ok = !error;
        } catch {
          ok = false;
        }
        endMutation([existing.id]);
        if (!ok) {
          dispatch({ type: "setLimite", limite: existing });
          showToast(LIMITE_DELETE_ERROR);
        }
      });
    },
    [beginMutation, endMutation, enqueue, showToast],
  );

  const endCorrection = useCallback(() => setCorrectingTaskId(null), []);

  const stateValue = useMemo<StateValue>(
    () => ({
      tasks: state.tasks,
      plans: state.plans,
      etiquetas: state.etiquetas,
      habitos: state.habitos,
      registros: state.registros,
      recorrencias: state.recorrencias,
      parcelamentos: state.parcelamentos,
      checkins: state.checkins,
      limites: state.limites,
      status: state.status,
      today: state.today,
      correctingTaskId,
    }),
    [
      state.tasks,
      state.plans,
      state.etiquetas,
      state.habitos,
      state.registros,
      state.recorrencias,
      state.parcelamentos,
      state.checkins,
      state.limites,
      state.status,
      state.today,
      correctingTaskId,
    ],
  );

  const actionsValue = useMemo<ActionsValue>(
    () => ({
      toggle,
      remove,
      removeSeries,
      addMany,
      updateTask,
      postponeTask,
      postponeTasksToToday,
      addPlan,
      updatePlan,
      removePlan,
      addEtiqueta,
      updateEtiqueta,
      removeEtiqueta,
      addHabito,
      updateHabito,
      removeHabito,
      toggleRegistro,
      addRecorrencia,
      updateRecorrencia,
      removeRecorrencia,
      toggleRecorrencia,
      addParcelamento,
      updateParcelamento,
      removeParcelamento,
      quitarParcelamento,
      saveCheckin,
      removeCheckin,
      setLimite,
      removeLimite,
      endCorrection,
      refetch,
    }),
    [
      toggle,
      remove,
      removeSeries,
      addMany,
      updateTask,
      postponeTask,
      postponeTasksToToday,
      addPlan,
      updatePlan,
      removePlan,
      addEtiqueta,
      updateEtiqueta,
      removeEtiqueta,
      addHabito,
      updateHabito,
      removeHabito,
      toggleRegistro,
      addRecorrencia,
      updateRecorrencia,
      removeRecorrencia,
      toggleRecorrencia,
      addParcelamento,
      updateParcelamento,
      removeParcelamento,
      quitarParcelamento,
      saveCheckin,
      removeCheckin,
      setLimite,
      removeLimite,
      endCorrection,
      refetch,
    ],
  );

  return (
    <ActionsContext.Provider value={actionsValue}>
      <StateContext.Provider value={stateValue}>
        {children}
        {toast}
      </StateContext.Provider>
    </ActionsContext.Provider>
  );
}
