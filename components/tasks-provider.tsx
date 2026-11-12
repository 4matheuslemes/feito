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
} from "react";
import { useToast } from "@/components/toast";
import { todayISO } from "@/lib/dates";
import { createClient } from "@/lib/supabase/client";
import type { Task } from "@/lib/types";

export type StoreStatus = "loading" | "ready" | "error";

const PAGE_SIZE = 1000;
const COLUMNS = "id, titulo, data, feito, serie_id, grupo, criado_em";
const SNAPSHOT_PREFIX = "feito:tarefas:v1:";
const LAST_USER_KEY = "feito:ultimo-usuario";
const REVALIDATE_MIN_MS = 30_000;
const SNAPSHOT_DEBOUNCE_MS = 400;

const TOGGLE_ERROR = "Não foi possível atualizar a tarefa. A alteração foi desfeita.";
const DELETE_ERROR = "Não foi possível excluir. A tarefa foi restaurada.";

/* ----------------------------- Ordenação ----------------------------- */

const collator = new Intl.Collator("pt-BR");

/** Ordem do store: data, título e id (a mesma que a Agenda sempre usou). */
function compareTasks(a: Task, b: Task): number {
  if (a.data !== b.data) return a.data < b.data ? -1 : 1;
  const byTitle = collator.compare(a.titulo, b.titulo);
  if (byTitle !== 0) return byTitle;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function sameTask(a: Task, b: Task): boolean {
  return (
    a.id === b.id &&
    a.titulo === b.titulo &&
    a.data === b.data &&
    a.feito === b.feito &&
    a.serie_id === b.serie_id &&
    a.grupo === b.grupo &&
    a.criado_em === b.criado_em
  );
}

function sameList(a: Task[], b: Task[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/* ------------------------------ Reducer ------------------------------ */

type State = {
  tasks: Task[];
  status: StoreStatus;
  /** Data de hoje (fuso local). null até montar no navegador. */
  today: string | null;
};

type Action =
  | { type: "today"; today: string }
  | { type: "hydrate"; tasks: Task[] }
  | { type: "reset" }
  | { type: "loading" }
  | { type: "failed" }
  | { type: "merge"; fetched: Task[]; locked: ReadonlySet<string> }
  | { type: "patch"; id: string; feito: boolean; onlyIf?: boolean }
  | { type: "remove"; ids: ReadonlySet<string> }
  | { type: "add"; tasks: Task[] };

const INITIAL_STATE: State = { tasks: [], status: "loading", today: null };

/**
 * Mescla o resultado da rede com o estado local. Ids "travados" (mutação em
 * andamento ou concluída depois do início da busca) mantêm a versão local.
 * Itens inalterados preservam a identidade do objeto (memo funciona).
 */
function mergeFetched(
  current: Task[],
  fetched: Task[],
  locked: ReadonlySet<string>,
): Task[] {
  const currentById = new Map<string, Task>();
  for (const task of current) currentById.set(task.id, task);

  const next: Task[] = [];
  const seen = new Set<string>();
  for (const incoming of fetched) {
    seen.add(incoming.id);
    const local = currentById.get(incoming.id);
    if (locked.has(incoming.id)) {
      if (local) next.push(local);
      continue;
    }
    next.push(local && sameTask(local, incoming) ? local : incoming);
  }
  for (const id of locked) {
    if (seen.has(id)) continue;
    const local = currentById.get(id);
    if (local) next.push(local);
  }

  next.sort(compareTasks);
  return sameList(current, next) ? current : next;
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "today":
      return state.today === action.today ? state : { ...state, today: action.today };
    case "hydrate":
      // Nunca sobrescreve dados mais novos que já estão no store.
      return state.status === "ready"
        ? state
        : { ...state, tasks: action.tasks, status: "ready" };
    case "reset":
      return { ...INITIAL_STATE, today: state.today };
    case "loading":
      return state.status === "error" ? { ...state, status: "loading" } : state;
    case "failed":
      // Falha em segundo plano (já há dados) é silenciosa.
      return state.status === "ready" ? state : { ...state, status: "error" };
    case "merge": {
      const tasks = mergeFetched(state.tasks, action.fetched, action.locked);
      return state.status === "ready" && tasks === state.tasks
        ? state
        : { ...state, tasks, status: "ready" };
    }
    case "patch": {
      let changed = false;
      const tasks = state.tasks.map((task) => {
        if (task.id !== action.id || task.feito === action.feito) return task;
        if (action.onlyIf !== undefined && task.feito !== action.onlyIf) return task;
        changed = true;
        return { ...task, feito: action.feito };
      });
      return changed ? { ...state, tasks } : state;
    }
    case "remove": {
      const tasks = state.tasks.filter((task) => !action.ids.has(task.id));
      return tasks.length === state.tasks.length ? state : { ...state, tasks };
    }
    case "add": {
      if (action.tasks.length === 0) return state;
      const incomingIds = new Set(action.tasks.map((task) => task.id));
      const tasks = [
        ...state.tasks.filter((task) => !incomingIds.has(task.id)),
        ...action.tasks,
      ].sort(compareTasks);
      return { ...state, tasks };
    }
  }
}

/* ------------------------- localStorage seguro ------------------------ */

function storageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Cota excedida ou modo privado: segue sem cópia local.
  }
}

function storageRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignorado de propósito.
  }
}

/** Remove todos os snapshots, exceto o do usuário informado (se houver). */
function clearSnapshots(keepUserId?: string): void {
  try {
    const keep = keepUserId ? SNAPSHOT_PREFIX + keepUserId : null;
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(SNAPSHOT_PREFIX) && key !== keep) keys.push(key);
    }
    keys.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // Ignorado de propósito.
  }
}

function isTaskLike(value: unknown): value is Task {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.titulo === "string" &&
    typeof row.data === "string" &&
    typeof row.feito === "boolean"
  );
}

function readSnapshot(userId: string): Task[] | null {
  const raw = storageGet(SNAPSHOT_PREFIX + userId);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every(isTaskLike)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeSnapshot(userId: string, tasks: Task[]): void {
  storageSet(SNAPSHOT_PREFIX + userId, JSON.stringify(tasks));
}

/* ------------------------------- Rede -------------------------------- */

/** Busca TODAS as tarefas do usuário (RLS) em blocos de 1000. */
async function fetchAllTasks(): Promise<Task[] | null> {
  const supabase = createClient();
  const byId = new Map<string, Task>();
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("tarefas")
      .select(COLUMNS)
      .order("data", { ascending: true })
      .order("titulo", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error || !data) return null;
    for (const row of data as Task[]) byId.set(row.id, row);
    if (data.length < PAGE_SIZE) break;
  }
  return [...byId.values()];
}

/* ------------------------------ Contextos ----------------------------- */

type StateValue = {
  tasks: Task[];
  status: StoreStatus;
  /** Data de hoje (fuso local). null até montar no navegador. */
  today: string | null;
};

type ActionsValue = {
  toggle: (task: Task) => void;
  remove: (task: Task) => void;
  removeSeries: (task: Task) => void;
  addMany: (tasks: Task[]) => void;
  refetch: () => Promise<boolean>;
};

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
  const [state, dispatch] = useReducer(reducer, INITIAL_STATE);
  const { toast, showToast } = useToast();

  const stateRef = useRef(state);
  const userIdRef = useRef<string | null>(null);
  const hydratedUserRef = useRef<string | null>(null);
  const pendingRef = useRef(new Map<string, number>());
  const touchedRef = useRef(new Map<string, number>());
  const chainsRef = useRef(new Map<string, Promise<void>>());
  const inFlightRef = useRef<Promise<boolean> | null>(null);
  const lastFetchRef = useRef(0);
  const lastWrittenRef = useRef<Task[] | null>(null);

  useEffect(() => {
    stateRef.current = state;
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

  /* ---- Carga e revalidação ---- */

  const revalidate = useCallback((): Promise<boolean> => {
    if (inFlightRef.current) return inFlightRef.current;
    const startedAt = Date.now();
    const forUser = userIdRef.current;

    const run = (async () => {
      let fetched: Task[] | null = null;
      try {
        fetched = await fetchAllTasks();
      } catch {
        fetched = null;
      }
      // O usuário mudou (ou saiu) durante a busca: descarta o resultado.
      if (userIdRef.current !== forUser) return false;
      if (!fetched) {
        dispatch({ type: "failed" });
        return false;
      }
      lastFetchRef.current = Date.now();

      const locked = new Set<string>(pendingRef.current.keys());
      for (const [id, at] of touchedRef.current) {
        if (at >= startedAt) locked.add(id);
        else touchedRef.current.delete(id);
      }
      dispatch({ type: "merge", fetched, locked });
      return true;
    })().finally(() => {
      if (inFlightRef.current === run) inFlightRef.current = null;
    });

    inFlightRef.current = run;
    return run;
  }, []);

  const refetch = useCallback((): Promise<boolean> => {
    dispatch({ type: "loading" });
    return revalidate();
  }, [revalidate]);

  /* ---- Cópia local: preenche o store antes da primeira pintura ---- */

  useLayoutEffect(() => {
    // A data de hoje só existe no navegador (evita erro de hidratação/prerender).
    dispatch({ type: "today", today: todayISO() });
    const lastUser = storageGet(LAST_USER_KEY);
    if (!lastUser) return;
    const snapshot = readSnapshot(lastUser);
    if (!snapshot) return;
    hydratedUserRef.current = lastUser;
    lastWrittenRef.current = snapshot;
    dispatch({ type: "hydrate", tasks: snapshot });
  }, []);

  /* ---- Usuário, saída e revalidação em segundo plano ---- */

  useEffect(() => {
    const supabase = createClient();

    function resetStore() {
      inFlightRef.current = null;
      pendingRef.current.clear();
      touchedRef.current.clear();
      chainsRef.current.clear();
      lastFetchRef.current = 0;
      lastWrittenRef.current = null;
      dispatch({ type: "reset" });
    }

    function applyUser(id: string) {
      if (id === userIdRef.current) return;
      userIdRef.current = id;
      storageSet(LAST_USER_KEY, id);

      if (hydratedUserRef.current !== id) {
        // O conteúdo atual (se houver) é de outro usuário: troca por completo.
        resetStore();
        clearSnapshots(id);
        const snapshot = readSnapshot(id);
        hydratedUserRef.current = id;
        if (snapshot) {
          lastWrittenRef.current = snapshot;
          dispatch({ type: "hydrate", tasks: snapshot });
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
      const { tasks, status } = stateRef.current;
      if (!id || status !== "ready" || lastWrittenRef.current === tasks) return;
      lastWrittenRef.current = tasks;
      writeSnapshot(id, tasks);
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
      if (!id || lastWrittenRef.current === state.tasks) return;
      lastWrittenRef.current = state.tasks;
      writeSnapshot(id, state.tasks);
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

      beginMutation([task.id]);
      dispatch({ type: "patch", id: task.id, feito: next });

      enqueue(task.id, async () => {
        let ok = false;
        try {
          const { data, error } = await createClient()
            .from("tarefas")
            .update({ feito: next })
            .eq("id", task.id)
            .select("id");
          ok = !error && !!data && data.length > 0;
        } catch {
          ok = false;
        }
        endMutation([task.id]);
        if (!ok) {
          // Só reverte se a tela ainda mostra o valor que este toque aplicou.
          dispatch({ type: "patch", id: task.id, feito: previous, onlyIf: next });
          showToast(TOGGLE_ERROR);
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
      removeMany([target], () =>
        createClient().from("tarefas").delete().eq("id", target.id),
      );
    },
    [removeMany],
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

  const stateValue = useMemo<StateValue>(
    () => ({ tasks: state.tasks, status: state.status, today: state.today }),
    [state.tasks, state.status, state.today],
  );

  const actionsValue = useMemo<ActionsValue>(
    () => ({ toggle, remove, removeSeries, addMany, refetch }),
    [toggle, remove, removeSeries, addMany, refetch],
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

