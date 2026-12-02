"use client";

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useState,
} from "react";
import { usePrivacy } from "@/components/privacy-provider";
import { useToast } from "@/components/toast";
import { todayISO } from "@/lib/dates";
import { createClient } from "@/lib/supabase/client";
import { createCheckinActions } from "./tasks-store/actions-checkins";
import { createEtiquetaActions } from "./tasks-store/actions-etiquetas";
import { createHabitoActions } from "./tasks-store/actions-habitos";
import { createLimiteActions } from "./tasks-store/actions-limites";
import { createParcelamentoActions } from "./tasks-store/actions-parcelamentos";
import { createPlanActions } from "./tasks-store/actions-plans";
import { createRecorrenciaActions } from "./tasks-store/actions-recorrencias";
import { createSonhoActions } from "./tasks-store/actions-sonhos";
import { createTaskActions } from "./tasks-store/actions-tasks";
import { initialState, tasksReducer } from "./tasks-store/reducer";
import { createStoreRuntime } from "./tasks-store/runtime";
import { createSyncController } from "./tasks-store/sync";
import type { ActionsValue, StateValue } from "./tasks-store/types";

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
  SonhoEdit,
  SonhoInput,
  StoreStatus,
  TaskEdit,
  TaskInput,
} from "./tasks-store/types";

const REVALIDATE_MIN_MS = 30_000;
const SNAPSHOT_DEBOUNCE_MS = 400;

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

  const [{ runtime, sync, actionsValue }] = useState(() => {
    const storeRuntime = createStoreRuntime({
      getSupabase: createClient,
      dispatch,
      initialState,
      initialDiscreet: discreet,
      showToast,
      startCorrection: (taskId) => setCorrectingTaskId(taskId),
      endCorrection: () => setCorrectingTaskId(null),
    });

    const syncController = createSyncController(storeRuntime);
    storeRuntime.bindSync(syncController);

    const actions: ActionsValue = {
      ...createTaskActions(storeRuntime),
      ...createPlanActions(storeRuntime),
      ...createEtiquetaActions(storeRuntime),
      ...createHabitoActions(storeRuntime),
      ...createRecorrenciaActions(storeRuntime),
      ...createParcelamentoActions(storeRuntime),
      ...createCheckinActions(storeRuntime),
      ...createLimiteActions(storeRuntime),
      ...createSonhoActions(storeRuntime),
      refetch: syncController.refetch,
    };

    return { runtime: storeRuntime, sync: syncController, actionsValue: actions };
  });

  useLayoutEffect(() => {
    runtime.setState(state);
    runtime.setDiscreet(discreet);
    runtime.setShowToast(showToast);
  }, [runtime, state, discreet, showToast]);

  /* ---- Cópia local: preenche o store antes da primeira pintura ---- */

  useLayoutEffect(() => {
    sync.hydrateInitial();
  }, [sync]);

  /* ---- Usuário, saída e revalidação em segundo plano ---- */

  useEffect(() => {
    const supabase = createClient();

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        sync.signedOut();
        return;
      }
      const id = session?.user?.id;
      // Adiado: não chame o Supabase de dentro do próprio callback de autenticação.
      if (id) setTimeout(() => sync.applyUser(id), 0);
    });

    void supabase.auth.getSession().then(({ data: result }) => {
      const id = result.session?.user?.id;
      if (id) sync.applyUser(id);
    });

    function onWake() {
      if (document.visibilityState !== "visible") return;
      dispatch({ type: "today", today: todayISO() });
      if (!runtime.getUserIdSync()) return;
      if (Date.now() - runtime.getLastFetch() < REVALIDATE_MIN_MS) return;
      void sync.revalidate();
    }

    function persistNow() {
      sync.persistSnapshot();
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
  }, [runtime, sync]);

  /* ---- Snapshot: grava com atraso a cada mudança ---- */

  useEffect(() => {
    if (state.status !== "ready") return;
    const timer = setTimeout(() => {
      sync.persistSnapshot(state);
    }, SNAPSHOT_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [state, sync]);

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
      sonhos: state.sonhos,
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
      state.sonhos,
      state.status,
      state.today,
      correctingTaskId,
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
