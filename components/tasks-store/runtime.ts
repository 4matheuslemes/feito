import type { SupabaseClient } from "@supabase/supabase-js";
import type { ToastOptions } from "@/components/toast";
import type { Task } from "@/lib/types";
import type { Action, Snapshot, State } from "./types";

export const PAGE_SIZE = 1000;
export const TASK_COLUMNS =
  "id, titulo, data, feito, serie_id, grupo, criado_em, plano_id, etiqueta_id, recorrencia_id, parcelamento_id, parcela_numero, valor, tipo, valor_pago, feito_em";
export const PLAN_COLUMNS = "id, nome, data_inicio, data_fim, saldo_inicial";
export const ETIQUETA_COLUMNS = "id, nome, cor, icone";
export const HABITO_COLUMNS =
  "id, titulo, meta_semanal, data_inicio, data_fim, etiqueta_id, ativo, criado_em";
export const REGISTRO_COLUMNS = "id, habito_id, data";
export const RECORRENCIA_COLUMNS =
  "id, titulo, dia_do_mes, valor, tipo, plano_id, etiqueta_id, data_inicio, data_fim, gerado_ate, ativo, criado_em";
export const PARCELAMENTO_COLUMNS =
  "id, titulo, valor_parcela, total_parcelas, numero_inicial, data_inicial, dia_do_mes, plano_id, etiqueta_id, ativo, quitado_em, valor_quitacao, criado_em";
export const CHECKIN_COLUMNS =
  "id, plano_id, semana_inicio, saldo_informado, saldo_projetado, saldo_realizado, observacao, criado_em";
export const LIMITE_COLUMNS = "id, etiqueta_id, valor_mensal, criado_em";
export const SONHO_COLUMNS =
  "id, titulo, descricao, valor_estimado, prazo, etiqueta_id, etapas, realizado, realizado_em, criado_em";
export const PARCELA_BATCH_SIZE = 200;

export type RefBox<T> = {
  current: T;
};

export type KeyedQueue = {
  /** Serializa as requisições do mesmo id (a ordem de chegada ao servidor é a do toque). */
  enqueue: (id: string, job: () => Promise<void>) => void;
  clear: () => void;
};

export function createKeyedQueue(): KeyedQueue {
  const chains = new Map<string, Promise<void>>();
  return {
    enqueue(id: string, job: () => Promise<void>) {
      const previous = chains.get(id) ?? Promise.resolve();
      const next = previous.then(job);
      chains.set(id, next);
      void next.finally(() => {
        if (chains.get(id) === next) chains.delete(id);
      });
    },
    clear() {
      chains.clear();
    },
  };
}

/** Busca todas as páginas de uma tabela PostgREST em blocos de `pageSize`, deduplicando por id. */
export async function fetchAllPaginated<T extends { id: string }>(
  fetchPage: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: unknown[] | null; error: unknown }>,
  mapRow: (row: Record<string, unknown>) => T,
  pageSize = PAGE_SIZE,
): Promise<T[] | null> {
  const byId = new Map<string, T>();
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error || !data) return null;
    for (const row of data as Record<string, unknown>[]) {
      const item = mapRow(row);
      byId.set(item.id, item);
    }
    if (data.length < pageSize) break;
  }
  return [...byId.values()];
}

export function isDuplicateKeyError(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === "23505";
}

export type SyncHooks = {
  revalidate: () => Promise<boolean>;
  generateRecorrencias: () => Promise<void>;
};

/** Runtime compartilhado entre sync e fábricas de ações, evitando stale closures e ciclos. */
export type StoreRuntime = {
  getSupabase: () => SupabaseClient;
  dispatch: (action: Action) => void;
  getState: () => State;
  setState: (state: State) => void;
  getUserIdSync: () => string | null;
  setUserId: (id: string | null) => void;
  getUserId: () => Promise<string | null>;
  getHydratedUser: () => string | null;
  setHydratedUser: (id: string | null) => void;
  getLastFetch: () => number;
  setLastFetch: (timestamp: number) => void;
  getLastWritten: () => Snapshot | null;
  setLastWritten: (snapshot: Snapshot | null) => void;
  isDiscreet: () => boolean;
  setDiscreet: (discreet: boolean) => void;
  showToast: (text: string, options?: ToastOptions) => void;
  setShowToast: (showToast: (text: string, options?: ToastOptions) => void) => void;
  startCorrection: (taskId: string) => void;
  endCorrection: () => void;
  touch: (ids: string[]) => void;
  beginMutation: (ids: string[]) => void;
  endMutation: (ids: string[]) => void;
  isMutating: (id: string) => boolean;
  pendingRef: RefBox<Map<string, number>>;
  touchedRef: RefBox<Map<string, number>>;
  pendingToggleRegistrosRef: RefBox<Set<string>>;
  lastDeletedTaskRef: RefBox<Task | null>;
  enqueue: (id: string, job: () => Promise<void>) => void;
  clearQueues: () => void;
  bindSync: (hooks: SyncHooks) => void;
  revalidate: () => Promise<boolean>;
  generateRecorrencias: () => Promise<void>;
};

export type CreateStoreRuntimeOptions = {
  getSupabase: () => SupabaseClient;
  dispatch: (action: Action) => void;
  initialState: State;
  initialDiscreet?: boolean;
  showToast: (text: string, options?: ToastOptions) => void;
  startCorrection: (taskId: string) => void;
  endCorrection: () => void;
};

export function createStoreRuntime(
  options: CreateStoreRuntimeOptions,
): StoreRuntime {
  const queue = createKeyedQueue();
  const pendingRef: RefBox<Map<string, number>> = { current: new Map() };
  const touchedRef: RefBox<Map<string, number>> = { current: new Map() };
  const pendingToggleRegistrosRef: RefBox<Set<string>> = { current: new Set() };
  const lastDeletedTaskRef: RefBox<Task | null> = { current: null };

  let currentState = options.initialState;
  let currentDiscreet = options.initialDiscreet ?? false;
  let currentShowToast = options.showToast;
  let syncHooks: SyncHooks = {
    revalidate: async () => false,
    generateRecorrencias: async () => {},
  };

  let userId: string | null = null;
  let hydratedUser: string | null = null;
  let lastFetch = 0;
  let lastWritten: Snapshot | null = null;

  const touch = (ids: string[]) => {
    const now = Date.now();
    for (const id of ids) touchedRef.current.set(id, now);
  };

  const beginMutation = (ids: string[]) => {
    for (const id of ids) {
      pendingRef.current.set(id, (pendingRef.current.get(id) ?? 0) + 1);
    }
    touch(ids);
  };

  const endMutation = (ids: string[]) => {
    for (const id of ids) {
      const count = (pendingRef.current.get(id) ?? 1) - 1;
      if (count <= 0) pendingRef.current.delete(id);
      else pendingRef.current.set(id, count);
    }
    // Concluir também conta como "tocado": uma busca iniciada antes pode ter lido o valor antigo.
    touch(ids);
  };

  const getUserId = async (): Promise<string | null> => {
    let id = userId;
    if (!id) {
      const { data } = await options.getSupabase().auth.getSession();
      id = data.session?.user?.id ?? null;
    }
    return id;
  };

  return {
    getSupabase: options.getSupabase,
    dispatch: options.dispatch,
    getState: () => currentState,
    setState: (state) => {
      currentState = state;
    },
    getUserIdSync: () => userId,
    setUserId: (id) => {
      userId = id;
    },
    getUserId,
    getHydratedUser: () => hydratedUser,
    setHydratedUser: (id) => {
      hydratedUser = id;
    },
    getLastFetch: () => lastFetch,
    setLastFetch: (timestamp) => {
      lastFetch = timestamp;
    },
    getLastWritten: () => lastWritten,
    setLastWritten: (snapshot) => {
      lastWritten = snapshot;
    },
    isDiscreet: () => currentDiscreet,
    setDiscreet: (discreet) => {
      currentDiscreet = discreet;
    },
    showToast: (text, toastOptions) => currentShowToast(text, toastOptions),
    setShowToast: (fn) => {
      currentShowToast = fn;
    },
    startCorrection: options.startCorrection,
    endCorrection: options.endCorrection,
    touch,
    beginMutation,
    endMutation,
    isMutating: (id) => pendingRef.current.has(id),
    pendingRef,
    touchedRef,
    pendingToggleRegistrosRef,
    lastDeletedTaskRef,
    enqueue: queue.enqueue,
    clearQueues: queue.clear,
    bindSync: (hooks) => {
      syncHooks = hooks;
    },
    revalidate: () => syncHooks.revalidate(),
    generateRecorrencias: () => syncHooks.generateRecorrencias(),
  };
}
