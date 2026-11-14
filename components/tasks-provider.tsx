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
import { mapHabitoRow, mapRegistroHabitoRow } from "@/lib/habits";
import { CORES_ETIQUETA, mapEtiquetaRow, mapPlanRow, mapTaskRow } from "@/lib/plans";
import { createClient } from "@/lib/supabase/client";
import type { Etiqueta, Habito, Plan, RegistroHabito, Task } from "@/lib/types";

export type StoreStatus = "loading" | "ready" | "error";

/** Campos de uma tarefa que podem ser editados pelo usuário. */
export type TaskEdit = Partial<
  Pick<Task, "titulo" | "data" | "valor" | "tipo" | "plano_id" | "etiqueta_id">
>;
/** Campos editáveis de um plano. */
export type PlanInput = Omit<Plan, "id">;
export type PlanEdit = Partial<PlanInput>;
/** Campos editáveis de uma etiqueta. */
export type EtiquetaInput = Omit<Etiqueta, "id">;
export type EtiquetaEdit = Partial<EtiquetaInput>;
/** Campos editáveis de um hábito. */
export type HabitoInput = Omit<Habito, "id" | "criado_em">;
export type HabitoEdit = Partial<HabitoInput>;

const PAGE_SIZE = 1000;
const TASK_COLUMNS =
  "id, titulo, data, feito, serie_id, grupo, criado_em, plano_id, etiqueta_id, valor, tipo";
const PLAN_COLUMNS = "id, nome, data_inicio, data_fim, saldo_inicial";
const ETIQUETA_COLUMNS = "id, nome, cor, icone";
const HABITO_COLUMNS =
  "id, titulo, meta_semanal, data_inicio, data_fim, etiqueta_id, ativo, criado_em";
const REGISTRO_COLUMNS = "id, habito_id, data";

/** Versão do formato do snapshot: mude ao alterar os campos para invalidar cópias antigas. */
const SNAPSHOT_VERSION = 4;
const SNAPSHOT_PREFIX = "feito:dados:";
/** Chaves de versões anteriores (só tarefas): sempre removidas. */
const LEGACY_SNAPSHOT_PREFIXES = ["feito:tarefas:v1:"];
const LAST_USER_KEY = "feito:ultimo-usuario";
const REVALIDATE_MIN_MS = 30_000;
const SNAPSHOT_DEBOUNCE_MS = 400;

const TOGGLE_ERROR = "Não foi possível atualizar a tarefa. A alteração foi desfeita.";
const DELETE_ERROR = "Não foi possível excluir. A tarefa foi restaurada.";
const EDIT_ERROR = "Não foi possível salvar o item. A alteração foi desfeita.";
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

/* ----------------------------- Ordenação ----------------------------- */

const collator = new Intl.Collator("pt-BR");

/** Ordem do store: data, título e id (a mesma que a Agenda sempre usou). */
function compareTasks(a: Task, b: Task): number {
  if (a.data !== b.data) return a.data < b.data ? -1 : 1;
  const byTitle = collator.compare(a.titulo, b.titulo);
  if (byTitle !== 0) return byTitle;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Planos: data final mais próxima primeiro (sem data final por último), depois nome. */
function comparePlans(a: Plan, b: Plan): number {
  const endA = a.data_fim ?? "9999-12-31";
  const endB = b.data_fim ?? "9999-12-31";
  if (endA !== endB) return endA < endB ? -1 : 1;
  const byName = collator.compare(a.nome, b.nome);
  if (byName !== 0) return byName;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Etiquetas: ordem alfabética de nome, depois id. */
function compareEtiquetas(a: Etiqueta, b: Etiqueta): number {
  const byName = collator.compare(a.nome, b.nome);
  if (byName !== 0) return byName;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Hábitos: ativos primeiro, depois criado_em (ou data_inicio), depois título e id. */
function compareHabitos(a: Habito, b: Habito): number {
  if (a.ativo !== b.ativo) return a.ativo ? -1 : 1;
  const createdA = a.criado_em ?? a.data_inicio;
  const createdB = b.criado_em ?? b.data_inicio;
  if (createdA !== createdB) return createdA < createdB ? -1 : 1;
  const byTitle = collator.compare(a.titulo, b.titulo);
  if (byTitle !== 0) return byTitle;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Registros de hábito: data, habito_id e id. */
function compareRegistros(a: RegistroHabito, b: RegistroHabito): number {
  if (a.data !== b.data) return a.data < b.data ? -1 : 1;
  if (a.habito_id !== b.habito_id) return a.habito_id < b.habito_id ? -1 : 1;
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
    a.criado_em === b.criado_em &&
    a.plano_id === b.plano_id &&
    a.etiqueta_id === b.etiqueta_id &&
    a.valor === b.valor &&
    a.tipo === b.tipo
  );
}

function samePlan(a: Plan, b: Plan): boolean {
  return (
    a.id === b.id &&
    a.nome === b.nome &&
    a.data_inicio === b.data_inicio &&
    a.data_fim === b.data_fim &&
    a.saldo_inicial === b.saldo_inicial
  );
}

function sameEtiqueta(a: Etiqueta, b: Etiqueta): boolean {
  return (
    a.id === b.id &&
    a.nome === b.nome &&
    a.cor === b.cor &&
    a.icone === b.icone
  );
}

function sameHabito(a: Habito, b: Habito): boolean {
  return (
    a.id === b.id &&
    a.titulo === b.titulo &&
    a.meta_semanal === b.meta_semanal &&
    a.data_inicio === b.data_inicio &&
    a.data_fim === b.data_fim &&
    a.etiqueta_id === b.etiqueta_id &&
    a.ativo === b.ativo
  );
}

function sameRegistro(a: RegistroHabito, b: RegistroHabito): boolean {
  return a.id === b.id && a.habito_id === b.habito_id && a.data === b.data;
}

function sameList<T>(a: T[], b: T[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/** Todos os campos de `expected` batem com os de `item`? */
function matches<T extends object>(item: T, expected: Partial<T>): boolean {
  return (Object.keys(expected) as (keyof T)[]).every(
    (key) => item[key] === expected[key],
  );
}

/* ------------------------------ Reducer ------------------------------ */

type State = {
  tasks: Task[];
  plans: Plan[];
  etiquetas: Etiqueta[];
  habitos: Habito[];
  registros: RegistroHabito[];
  status: StoreStatus;
  /** Data de hoje (fuso local). null até montar no navegador. */
  today: string | null;
};

type Action =
  | { type: "today"; today: string }
  | {
      type: "hydrate";
      tasks: Task[];
      plans: Plan[];
      etiquetas: Etiqueta[];
      habitos: Habito[];
      registros: RegistroHabito[];
    }
  | { type: "reset" }
  | { type: "loading" }
  | { type: "failed" }
  | {
      type: "merge";
      tasks: Task[];
      plans: Plan[];
      etiquetas: Etiqueta[];
      habitos: Habito[];
      registros: RegistroHabito[];
      locked: ReadonlySet<string>;
    }
  | { type: "update"; id: string; changes: Partial<Task>; guard?: Partial<Task> }
  | { type: "remove"; ids: ReadonlySet<string> }
  | { type: "add"; tasks: Task[] }
  | { type: "addPlan"; plan: Plan }
  | { type: "updatePlan"; id: string; changes: Partial<Plan>; guard?: Partial<Plan> }
  | { type: "removePlan"; id: string }
  | { type: "restorePlan"; plan: Plan; taskIds: ReadonlySet<string> }
  | { type: "addEtiqueta"; etiqueta: Etiqueta }
  | { type: "updateEtiqueta"; id: string; changes: Partial<Etiqueta>; guard?: Partial<Etiqueta> }
  | { type: "removeEtiqueta"; id: string }
  | {
      type: "restoreEtiqueta";
      etiqueta: Etiqueta;
      taskIds: ReadonlySet<string>;
      habitoIds: ReadonlySet<string>;
    }
  | { type: "addHabito"; habito: Habito }
  | { type: "updateHabito"; id: string; changes: Partial<Habito>; guard?: Partial<Habito> }
  | { type: "removeHabito"; id: string }
  | { type: "restoreHabito"; habito: Habito; registros: RegistroHabito[] }
  | { type: "addRegistro"; registro: RegistroHabito }
  | { type: "removeRegistrosDia"; habitoId: string; dataISO: string }
  | { type: "restoreRegistros"; registros: RegistroHabito[] };

const INITIAL_STATE: State = {
  tasks: [],
  plans: [],
  etiquetas: [],
  habitos: [],
  registros: [],
  status: "loading",
  today: null,
};

/**
 * Mescla o resultado da rede com o estado local. Ids "travados" (mutação em
 * andamento ou concluída depois do início da busca) mantêm a versão local.
 * Itens inalterados preservam a identidade do objeto (memo funciona).
 */
function mergeById<T extends { id: string }>(
  current: T[],
  fetched: T[],
  locked: ReadonlySet<string>,
  same: (a: T, b: T) => boolean,
  compare: (a: T, b: T) => number,
): T[] {
  const currentById = new Map<string, T>();
  for (const item of current) currentById.set(item.id, item);

  const next: T[] = [];
  const seen = new Set<string>();
  for (const incoming of fetched) {
    seen.add(incoming.id);
    const local = currentById.get(incoming.id);
    if (locked.has(incoming.id)) {
      if (local) next.push(local);
      continue;
    }
    next.push(local && same(local, incoming) ? local : incoming);
  }
  for (const id of locked) {
    if (seen.has(id)) continue;
    const local = currentById.get(id);
    if (local) next.push(local);
  }

  next.sort(compare);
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
        : {
            ...state,
            tasks: action.tasks,
            plans: action.plans,
            etiquetas: action.etiquetas,
            habitos: action.habitos,
            registros: action.registros,
            status: "ready",
          };
    case "reset":
      return { ...INITIAL_STATE, today: state.today };
    case "loading":
      return state.status === "error" ? { ...state, status: "loading" } : state;
    case "failed":
      // Falha em segundo plano (já há dados) é silenciosa.
      return state.status === "ready" ? state : { ...state, status: "error" };
    case "merge": {
      const tasks = mergeById(state.tasks, action.tasks, action.locked, sameTask, compareTasks);
      const plans = mergeById(state.plans, action.plans, action.locked, samePlan, comparePlans);
      const etiquetas = mergeById(
        state.etiquetas,
        action.etiquetas,
        action.locked,
        sameEtiqueta,
        compareEtiquetas,
      );
      const habitos = mergeById(
        state.habitos,
        action.habitos,
        action.locked,
        sameHabito,
        compareHabitos,
      );
      const registros = mergeById(
        state.registros,
        action.registros,
        action.locked,
        sameRegistro,
        compareRegistros,
      );
      return state.status === "ready" &&
        tasks === state.tasks &&
        plans === state.plans &&
        etiquetas === state.etiquetas &&
        habitos === state.habitos &&
        registros === state.registros
        ? state
        : { ...state, tasks, plans, etiquetas, habitos, registros, status: "ready" };
    }
    case "update": {
      const target = state.tasks.find((task) => task.id === action.id);
      if (!target) return state;
      if (action.guard && !matches(target, action.guard)) return state;
      const updated = { ...target, ...action.changes };
      if (sameTask(updated, target)) return state;
      const tasks = state.tasks.map((task) => (task === target ? updated : task));
      if ("data" in action.changes || "titulo" in action.changes) {
        tasks.sort(compareTasks);
      }
      return { ...state, tasks };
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
    case "addPlan": {
      const plans = [
        ...state.plans.filter((plan) => plan.id !== action.plan.id),
        action.plan,
      ].sort(comparePlans);
      return { ...state, plans };
    }
    case "updatePlan": {
      const target = state.plans.find((plan) => plan.id === action.id);
      if (!target) return state;
      if (action.guard && !matches(target, action.guard)) return state;
      const updated = { ...target, ...action.changes };
      if (samePlan(updated, target)) return state;
      const plans = state.plans
        .map((plan) => (plan === target ? updated : plan))
        .sort(comparePlans);
      return { ...state, plans };
    }
    case "removePlan": {
      // Os itens ficam, só perdem o vínculo (o banco faz o mesmo).
      const plans = state.plans.filter((plan) => plan.id !== action.id);
      const tasks = state.tasks.map((task) =>
        task.plano_id === action.id ? { ...task, plano_id: null } : task,
      );
      return { ...state, plans, tasks };
    }
    case "restorePlan": {
      const plans = [
        ...state.plans.filter((plan) => plan.id !== action.plan.id),
        action.plan,
      ].sort(comparePlans);
      const tasks = state.tasks.map((task) =>
        action.taskIds.has(task.id) && task.plano_id === null
          ? { ...task, plano_id: action.plan.id }
          : task,
      );
      return { ...state, plans, tasks };
    }
    case "addEtiqueta": {
      const etiquetas = [
        ...state.etiquetas.filter((item) => item.id !== action.etiqueta.id),
        action.etiqueta,
      ].sort(compareEtiquetas);
      return { ...state, etiquetas };
    }
    case "updateEtiqueta": {
      const target = state.etiquetas.find((item) => item.id === action.id);
      if (!target) return state;
      if (action.guard && !matches(target, action.guard)) return state;
      const updated = { ...target, ...action.changes };
      if (sameEtiqueta(updated, target)) return state;
      const etiquetas = state.etiquetas
        .map((item) => (item === target ? updated : item))
        .sort(compareEtiquetas);
      return { ...state, etiquetas };
    }
    case "removeEtiqueta": {
      // Os itens e hábitos ficam, só perdem a etiqueta (o banco zera etiqueta_id).
      const etiquetas = state.etiquetas.filter((item) => item.id !== action.id);
      const tasks = state.tasks.map((task) =>
        task.etiqueta_id === action.id ? { ...task, etiqueta_id: null } : task,
      );
      const habitos = state.habitos.map((habito) =>
        habito.etiqueta_id === action.id ? { ...habito, etiqueta_id: null } : habito,
      );
      return { ...state, etiquetas, tasks, habitos };
    }
    case "restoreEtiqueta": {
      const etiquetas = [
        ...state.etiquetas.filter((item) => item.id !== action.etiqueta.id),
        action.etiqueta,
      ].sort(compareEtiquetas);
      const tasks = state.tasks.map((task) =>
        action.taskIds.has(task.id) && task.etiqueta_id === null
          ? { ...task, etiqueta_id: action.etiqueta.id }
          : task,
      );
      const habitos = state.habitos.map((habito) =>
        action.habitoIds.has(habito.id) && habito.etiqueta_id === null
          ? { ...habito, etiqueta_id: action.etiqueta.id }
          : habito,
      );
      return { ...state, etiquetas, tasks, habitos };
    }
    case "addHabito": {
      const habitos = [
        ...state.habitos.filter((item) => item.id !== action.habito.id),
        action.habito,
      ].sort(compareHabitos);
      return { ...state, habitos };
    }
    case "updateHabito": {
      const target = state.habitos.find((item) => item.id === action.id);
      if (!target) return state;
      if (action.guard && !matches(target, action.guard)) return state;
      const updated = { ...target, ...action.changes };
      if (sameHabito(updated, target)) return state;
      const habitos = state.habitos
        .map((item) => (item === target ? updated : item))
        .sort(compareHabitos);
      return { ...state, habitos };
    }
    case "removeHabito": {
      const habitos = state.habitos.filter((item) => item.id !== action.id);
      const registros = state.registros.filter((reg) => reg.habito_id !== action.id);
      return { ...state, habitos, registros };
    }
    case "restoreHabito": {
      const habitos = [
        ...state.habitos.filter((item) => item.id !== action.habito.id),
        action.habito,
      ].sort(compareHabitos);
      const incomingIds = new Set(action.registros.map((reg) => reg.id));
      const registros = [
        ...state.registros.filter((reg) => !incomingIds.has(reg.id)),
        ...action.registros,
      ].sort(compareRegistros);
      return { ...state, habitos, registros };
    }
    case "addRegistro": {
      const registros = [
        ...state.registros.filter(
          (reg) =>
            reg.id !== action.registro.id &&
            !(
              reg.habito_id === action.registro.habito_id &&
              reg.data === action.registro.data
            ),
        ),
        action.registro,
      ].sort(compareRegistros);
      return { ...state, registros };
    }
    case "removeRegistrosDia": {
      const registros = state.registros.filter(
        (reg) =>
          !(reg.habito_id === action.habitoId && reg.data === action.dataISO),
      );
      return registros.length === state.registros.length
        ? state
        : { ...state, registros };
    }
    case "restoreRegistros": {
      if (action.registros.length === 0) return state;
      const incomingIds = new Set(action.registros.map((reg) => reg.id));
      const registros = [
        ...state.registros.filter((reg) => !incomingIds.has(reg.id)),
        ...action.registros,
      ].sort(compareRegistros);
      return { ...state, registros };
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

/** Remove snapshots de versões antigas e, opcionalmente, todos menos o do usuário informado. */
function clearSnapshots(options: { keepUserId?: string; onlyLegacy?: boolean } = {}): void {
  try {
    const keep = options.keepUserId ? SNAPSHOT_PREFIX + options.keepUserId : null;
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      if (LEGACY_SNAPSHOT_PREFIXES.some((prefix) => key.startsWith(prefix))) {
        keys.push(key);
      } else if (!options.onlyLegacy && key.startsWith(SNAPSHOT_PREFIX) && key !== keep) {
        keys.push(key);
      }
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
    typeof row.feito === "boolean" &&
    (row.plano_id === null || typeof row.plano_id === "string") &&
    (row.etiqueta_id === null || typeof row.etiqueta_id === "string") &&
    (row.valor === null || typeof row.valor === "number") &&
    (row.tipo === null || row.tipo === "entrada" || row.tipo === "saida")
  );
}

function isPlanLike(value: unknown): value is Plan {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.nome === "string" &&
    (row.data_inicio === null || typeof row.data_inicio === "string") &&
    (row.data_fim === null || typeof row.data_fim === "string") &&
    typeof row.saldo_inicial === "number"
  );
}

function isEtiquetaLike(value: unknown): value is Etiqueta {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.nome === "string" &&
    typeof row.cor === "string" &&
    (CORES_ETIQUETA as readonly string[]).includes(row.cor) &&
    typeof row.icone === "string"
  );
}

function isHabitoLike(value: unknown): value is Habito {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.titulo === "string" &&
    typeof row.meta_semanal === "number" &&
    typeof row.data_inicio === "string" &&
    (row.data_fim === null || typeof row.data_fim === "string") &&
    (row.etiqueta_id === null || typeof row.etiqueta_id === "string") &&
    typeof row.ativo === "boolean"
  );
}

function isRegistroLike(value: unknown): value is RegistroHabito {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.habito_id === "string" &&
    typeof row.data === "string"
  );
}

type Snapshot = {
  tasks: Task[];
  plans: Plan[];
  etiquetas: Etiqueta[];
  habitos: Habito[];
  registros: RegistroHabito[];
};

function readSnapshot(userId: string): Snapshot | null {
  const raw = storageGet(SNAPSHOT_PREFIX + userId);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as {
      v?: unknown;
      tasks?: unknown;
      plans?: unknown;
      etiquetas?: unknown;
      habitos?: unknown;
      registros?: unknown;
    } | null;
    if (!parsed || parsed.v !== SNAPSHOT_VERSION) return null;
    if (!Array.isArray(parsed.tasks) || !parsed.tasks.every(isTaskLike)) return null;
    if (!Array.isArray(parsed.plans) || !parsed.plans.every(isPlanLike)) return null;
    if (!Array.isArray(parsed.etiquetas) || !parsed.etiquetas.every(isEtiquetaLike)) return null;
    if (!Array.isArray(parsed.habitos) || !parsed.habitos.every(isHabitoLike)) return null;
    if (!Array.isArray(parsed.registros) || !parsed.registros.every(isRegistroLike)) return null;
    return {
      tasks: parsed.tasks,
      plans: parsed.plans,
      etiquetas: parsed.etiquetas,
      habitos: parsed.habitos,
      registros: parsed.registros,
    };
  } catch {
    return null;
  }
}

function writeSnapshot(userId: string, snapshot: Snapshot): void {
  storageSet(
    SNAPSHOT_PREFIX + userId,
    JSON.stringify({
      v: SNAPSHOT_VERSION,
      tasks: snapshot.tasks,
      plans: snapshot.plans,
      etiquetas: snapshot.etiquetas,
      habitos: snapshot.habitos,
      registros: snapshot.registros,
    }),
  );
}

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

/* ------------------------------ Contextos ----------------------------- */

type StateValue = {
  tasks: Task[];
  plans: Plan[];
  etiquetas: Etiqueta[];
  habitos: Habito[];
  registros: RegistroHabito[];
  status: StoreStatus;
  /** Data de hoje (fuso local). null até montar no navegador. */
  today: string | null;
};

type ActionsValue = {
  toggle: (task: Task) => void;
  remove: (task: Task) => void;
  removeSeries: (task: Task) => void;
  addMany: (tasks: Task[]) => void;
  updateTask: (id: string, changes: TaskEdit) => void;
  addPlan: (input: PlanInput) => void;
  updatePlan: (id: string, changes: PlanEdit) => void;
  removePlan: (id: string) => void;
  addEtiqueta: (input: EtiquetaInput) => void;
  updateEtiqueta: (id: string, changes: EtiquetaEdit) => void;
  removeEtiqueta: (id: string) => void;
  addHabito: (input: HabitoInput) => void;
  updateHabito: (id: string, changes: HabitoEdit) => void;
  removeHabito: (id: string) => void;
  toggleRegistro: (habitoId: string, dataISO: string) => void;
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
  const pendingToggleRegistrosRef = useRef(new Set<string>());
  const touchedRef = useRef(new Map<string, number>());
  const chainsRef = useRef(new Map<string, Promise<void>>());
  const inFlightRef = useRef<Promise<boolean> | null>(null);
  const lastFetchRef = useRef(0);
  const lastWrittenRef = useRef<Snapshot | null>(null);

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
      let tasks: Task[] | null = null;
      let plans: Plan[] | null = null;
      let etiquetas: Etiqueta[] | null = null;
      let habitos: Habito[] | null = null;
      let registros: RegistroHabito[] | null = null;
      try {
        [tasks, plans, etiquetas, habitos, registros] = await Promise.all([
          fetchAllTasks(),
          fetchAllPlans(),
          fetchAllEtiquetas(),
          fetchAllHabitos(),
          fetchAllRegistrosHabito(),
        ]);
      } catch {
        tasks = null;
        plans = null;
        etiquetas = null;
        habitos = null;
        registros = null;
      }
      // O usuário mudou (ou saiu) durante a busca: descarta o resultado.
      if (userIdRef.current !== forUser) return false;
      if (!tasks || !plans || !etiquetas || !habitos || !registros) {
        dispatch({ type: "failed" });
        return false;
      }
      lastFetchRef.current = Date.now();

      const locked = new Set<string>(pendingRef.current.keys());
      for (const [id, at] of touchedRef.current) {
        if (at >= startedAt) locked.add(id);
        else touchedRef.current.delete(id);
      }
      dispatch({ type: "merge", tasks, plans, etiquetas, habitos, registros, locked });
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
    });
  }, []);

  /* ---- Usuário, saída e revalidação em segundo plano ---- */

  useEffect(() => {
    const supabase = createClient();

    function resetStore() {
      inFlightRef.current = null;
      pendingRef.current.clear();
      pendingToggleRegistrosRef.current.clear();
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
      const { tasks, plans, etiquetas, habitos, registros, status } = stateRef.current;
      const last = lastWrittenRef.current;
      if (!id || status !== "ready") return;
      if (
        last &&
        last.tasks === tasks &&
        last.plans === plans &&
        last.etiquetas === etiquetas &&
        last.habitos === habitos &&
        last.registros === registros
      ) {
        return;
      }
      lastWrittenRef.current = { tasks, plans, etiquetas, habitos, registros };
      writeSnapshot(id, { tasks, plans, etiquetas, habitos, registros });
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
        last.registros === state.registros
      ) {
        return;
      }
      lastWrittenRef.current = {
        tasks: state.tasks,
        plans: state.plans,
        etiquetas: state.etiquetas,
        habitos: state.habitos,
        registros: state.registros,
      };
      writeSnapshot(id, {
        tasks: state.tasks,
        plans: state.plans,
        etiquetas: state.etiquetas,
        habitos: state.habitos,
        registros: state.registros,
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

      beginMutation([task.id]);
      dispatch({ type: "update", id: task.id, changes: { feito: next } });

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
          dispatch({
            type: "update",
            id: task.id,
            changes: { feito: previous },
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
        try {
          const { data, error } = await createClient()
            .from("tarefas")
            .update(changes)
            .eq("id", id)
            .select("id");
          ok = !error && !!data && data.length > 0;
        } catch {
          ok = false;
        }
        endMutation([id]);
        if (!ok) {
          dispatch({ type: "update", id, changes: previous, guard: changes });
          showToast(EDIT_ERROR);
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

      beginMutation([id, ...taskIds]);
      dispatch({ type: "removePlan", id });

      void (async () => {
        let ok = false;
        try {
          const { error } = await createClient().from("planos").delete().eq("id", id);
          ok = !error;
        } catch {
          ok = false;
        }
        endMutation([id, ...taskIds]);
        if (!ok) {
          dispatch({ type: "restorePlan", plan, taskIds: new Set(taskIds) });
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

      beginMutation([id, ...taskIds, ...habitoIds]);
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
        endMutation([id, ...taskIds, ...habitoIds]);
        if (!ok) {
          dispatch({
            type: "restoreEtiqueta",
            etiqueta,
            taskIds: new Set(taskIds),
            habitoIds: new Set(habitoIds),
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
        try {
          const supabase = createClient();
          const { error: regError } = await supabase
            .from("habito_registros")
            .delete()
            .eq("habito_id", id);
          if (!regError) {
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
        }
      })();
    },
    [beginMutation, endMutation, showToast],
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

  const stateValue = useMemo<StateValue>(
    () => ({
      tasks: state.tasks,
      plans: state.plans,
      etiquetas: state.etiquetas,
      habitos: state.habitos,
      registros: state.registros,
      status: state.status,
      today: state.today,
    }),
    [
      state.tasks,
      state.plans,
      state.etiquetas,
      state.habitos,
      state.registros,
      state.status,
      state.today,
    ],
  );

  const actionsValue = useMemo<ActionsValue>(
    () => ({
      toggle,
      remove,
      removeSeries,
      addMany,
      updateTask,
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
      refetch,
    }),
    [
      toggle,
      remove,
      removeSeries,
      addMany,
      updateTask,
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
