import {
  compareCheckins,
  compareEtiquetas,
  compareHabitos,
  compareLimites,
  compareParcelamentos,
  comparePlans,
  compareRecorrencias,
  compareRegistros,
  compareSonhos,
  compareTasks,
  mergeById,
  sameCheckin,
  sameEtiqueta,
  sameHabito,
  sameLimite,
  sameParcelamento,
  samePlan,
  sameRecorrencia,
  sameRegistro,
  sameSonho,
  sameTask,
} from "./snapshot";
import type { Action, State } from "./types";

/** Todos os campos de `expected` batem com os de `item`? */
function matches<T extends object>(item: T, expected: Partial<T>): boolean {
  return (Object.keys(expected) as (keyof T)[]).every(
    (key) => item[key] === expected[key],
  );
}

export const initialState: State = {
  tasks: [],
  plans: [],
  etiquetas: [],
  habitos: [],
  registros: [],
  recorrencias: [],
  parcelamentos: [],
  checkins: [],
  limites: [],
  sonhos: [],
  status: "loading",
  today: null,
};

export function tasksReducer(state: State, action: Action): State {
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
          recorrencias: action.recorrencias,
          parcelamentos: action.parcelamentos,
          checkins: action.checkins,
          limites: action.limites,
          sonhos: action.sonhos,
          status: "ready",
        };
    case "reset":
      return { ...initialState, today: state.today };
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
      const recorrencias = mergeById(
        state.recorrencias,
        action.recorrencias,
        action.locked,
        sameRecorrencia,
        compareRecorrencias,
      );
      const parcelamentos = mergeById(
        state.parcelamentos,
        action.parcelamentos,
        action.locked,
        sameParcelamento,
        compareParcelamentos,
      );
      const checkins = mergeById(
        state.checkins,
        action.checkins,
        action.locked,
        sameCheckin,
        compareCheckins,
      );
      const limites = mergeById(
        state.limites,
        action.limites,
        action.locked,
        sameLimite,
        compareLimites,
      );
      const sonhos = mergeById(
        state.sonhos,
        action.sonhos,
        action.locked,
        sameSonho,
        compareSonhos,
      );
      return state.status === "ready" &&
        tasks === state.tasks &&
        plans === state.plans &&
        etiquetas === state.etiquetas &&
        habitos === state.habitos &&
        registros === state.registros &&
        recorrencias === state.recorrencias &&
        parcelamentos === state.parcelamentos &&
        checkins === state.checkins &&
        limites === state.limites &&
        sonhos === state.sonhos
        ? state
        : {
          ...state,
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
          status: "ready",
        };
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
    case "updateManyDates": {
      if (action.datesById.size === 0) return state;
      let changed = false;
      const tasks = state.tasks.map((task) => {
        const nextDate = action.datesById.get(task.id);
        if (nextDate !== undefined && nextDate !== task.data) {
          changed = true;
          return { ...task, data: nextDate };
        }
        return task;
      });
      if (!changed) return state;
      tasks.sort(compareTasks);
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
      // Os itens e recorrências ficam, só perdem o vínculo (o banco faz o mesmo e remove check-ins em cascata).
      const plans = state.plans.filter((plan) => plan.id !== action.id);
      const tasks = state.tasks.map((task) =>
        task.plano_id === action.id ? { ...task, plano_id: null } : task,
      );
      const recorrencias = state.recorrencias.map((rec) =>
        rec.plano_id === action.id ? { ...rec, plano_id: null } : rec,
      );
      const parcelamentos = state.parcelamentos.map((parc) =>
        parc.plano_id === action.id ? { ...parc, plano_id: null } : parc,
      );
      const checkins = state.checkins.filter(
        (checkin) => checkin.plano_id !== action.id,
      );
      return { ...state, plans, tasks, recorrencias, parcelamentos, checkins };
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
      const recorrencias = state.recorrencias.map((rec) =>
        action.recorrenciaIds.has(rec.id) && rec.plano_id === null
          ? { ...rec, plano_id: action.plan.id }
          : rec,
      );
      const parcelamentos = state.parcelamentos.map((parc) =>
        action.parcelamentoIds.has(parc.id) && parc.plano_id === null
          ? { ...parc, plano_id: action.plan.id }
          : parc,
      );
      const restoredCheckinIds = new Set(
        action.restoredCheckins.map((checkin) => checkin.id),
      );
      const checkins =
        action.restoredCheckins.length === 0
          ? state.checkins
          : [
            ...state.checkins.filter(
              (checkin) => !restoredCheckinIds.has(checkin.id),
            ),
            ...action.restoredCheckins,
          ].sort(compareCheckins);
      return { ...state, plans, tasks, recorrencias, parcelamentos, checkins };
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
      // Os itens, hábitos, recorrências, parcelamentos e sonhos ficam, só perdem a etiqueta (o banco zera etiqueta_id e remove o limite em cascata).
      const etiquetas = state.etiquetas.filter((item) => item.id !== action.id);
      const tasks = state.tasks.map((task) =>
        task.etiqueta_id === action.id ? { ...task, etiqueta_id: null } : task,
      );
      const habitos = state.habitos.map((habito) =>
        habito.etiqueta_id === action.id ? { ...habito, etiqueta_id: null } : habito,
      );
      const recorrencias = state.recorrencias.map((rec) =>
        rec.etiqueta_id === action.id ? { ...rec, etiqueta_id: null } : rec,
      );
      const parcelamentos = state.parcelamentos.map((parc) =>
        parc.etiqueta_id === action.id ? { ...parc, etiqueta_id: null } : parc,
      );
      const sonhos = state.sonhos.map((sonho) =>
        sonho.etiqueta_id === action.id ? { ...sonho, etiqueta_id: null } : sonho,
      );
      const limites = state.limites.filter((lim) => lim.etiqueta_id !== action.id);
      return { ...state, etiquetas, tasks, habitos, recorrencias, parcelamentos, sonhos, limites };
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
      const recorrencias = state.recorrencias.map((rec) =>
        action.recorrenciaIds.has(rec.id) && rec.etiqueta_id === null
          ? { ...rec, etiqueta_id: action.etiqueta.id }
          : rec,
      );
      const parcelamentos = state.parcelamentos.map((parc) =>
        action.parcelamentoIds.has(parc.id) && parc.etiqueta_id === null
          ? { ...parc, etiqueta_id: action.etiqueta.id }
          : parc,
      );
      const sonhos = state.sonhos.map((sonho) =>
        action.sonhoIds.has(sonho.id) && sonho.etiqueta_id === null
          ? { ...sonho, etiqueta_id: action.etiqueta.id }
          : sonho,
      );
      const restoredIds = new Set(action.restoredLimites.map((lim) => lim.id));
      const limites =
        action.restoredLimites.length === 0
          ? state.limites
          : [
            ...state.limites.filter(
              (lim) => !restoredIds.has(lim.id) && lim.etiqueta_id !== action.etiqueta.id,
            ),
            ...action.restoredLimites,
          ].sort(compareLimites);
      return { ...state, etiquetas, tasks, habitos, recorrencias, parcelamentos, sonhos, limites };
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
    case "addRecorrencia": {
      const recorrencias = [
        ...state.recorrencias.filter((item) => item.id !== action.recorrencia.id),
        action.recorrencia,
      ].sort(compareRecorrencias);
      return { ...state, recorrencias };
    }
    case "updateRecorrencia": {
      const target = state.recorrencias.find((item) => item.id === action.id);
      if (!target) return state;
      if (action.guard && !matches(target, action.guard)) return state;
      const updated = { ...target, ...action.changes };
      const recorrencias = sameRecorrencia(updated, target)
        ? state.recorrencias
        : state.recorrencias
          .map((item) => (item === target ? updated : item))
          .sort(compareRecorrencias);

      let tasks = state.tasks;
      if (action.removeFuturePendingFrom) {
        const fromISO = action.removeFuturePendingFrom;
        tasks = tasks.filter(
          (task) =>
            !(
              task.recorrencia_id === action.id &&
              task.data >= fromISO &&
              !task.feito
            ),
        );
      } else if (
        action.taskChanges &&
        Object.keys(action.taskChanges).length > 0 &&
        state.today
      ) {
        const today = state.today;
        const patch = action.taskChanges;
        let changed = false;
        const mapped = tasks.map((task) => {
          if (
            task.recorrencia_id === action.id &&
            task.data >= today &&
            !task.feito
          ) {
            const nextTask = { ...task, ...patch };
            if (!sameTask(nextTask, task)) {
              changed = true;
              return nextTask;
            }
          }
          return task;
        });
        if (changed) {
          tasks = [...mapped].sort(compareTasks);
        }
      }

      return recorrencias === state.recorrencias && tasks === state.tasks
        ? state
        : { ...state, recorrencias, tasks };
    }
    case "removeRecorrencia": {
      const recorrencias = state.recorrencias.filter(
        (item) => item.id !== action.id,
      );
      const fromISO = action.removeFutureFrom;
      const tasks = state.tasks
        .filter(
          (task) =>
            !(
              fromISO &&
              task.recorrencia_id === action.id &&
              task.data >= fromISO &&
              !task.feito
            ),
        )
        .map((task) =>
          task.recorrencia_id === action.id
            ? { ...task, recorrencia_id: null }
            : task,
        );
      return { ...state, recorrencias, tasks };
    }
    case "restoreRecorrencia": {
      const recorrencias = [
        ...state.recorrencias.filter((item) => item.id !== action.recorrencia.id),
        action.recorrencia,
      ].sort(compareRecorrencias);
      const restoredIds = new Set(action.restoredTasks.map((t) => t.id));
      const tasks = [
        ...state.tasks
          .filter((task) => !restoredIds.has(task.id))
          .map((task) =>
            action.linkedTaskIds.has(task.id) &&
              (task.recorrencia_id === null || task.recorrencia_id === undefined)
              ? { ...task, recorrencia_id: action.recorrencia.id }
              : task,
          ),
        ...action.restoredTasks,
      ].sort(compareTasks);
      return { ...state, recorrencias, tasks };
    }
    case "addParcelamento": {
      const parcelamentos = [
        ...state.parcelamentos.filter((item) => item.id !== action.parcelamento.id),
        action.parcelamento,
      ].sort(compareParcelamentos);
      const incomingIds = new Set(action.tasks.map((task) => task.id));
      const tasks =
        action.tasks.length === 0
          ? state.tasks
          : [
            ...state.tasks.filter((task) => !incomingIds.has(task.id)),
            ...action.tasks,
          ].sort(compareTasks);
      return { ...state, parcelamentos, tasks };
    }
    case "updateParcelamento": {
      const target = state.parcelamentos.find((item) => item.id === action.id);
      if (!target) return state;
      if (action.guard && !matches(target, action.guard)) return state;
      const updated = { ...target, ...action.changes };
      if (sameParcelamento(updated, target)) return state;
      const parcelamentos = state.parcelamentos
        .map((item) => (item === target ? updated : item))
        .sort(compareParcelamentos);
      return { ...state, parcelamentos };
    }
    case "removeParcelamento": {
      const parcelamentos = state.parcelamentos.filter((item) => item.id !== action.id);
      const tasks = state.tasks
        .filter((task) => !action.removedTaskIds.has(task.id))
        .map((task) =>
          task.parcelamento_id === action.id ? { ...task, parcelamento_id: null } : task,
        );
      return { ...state, parcelamentos, tasks };
    }
    case "restoreParcelamento": {
      const parcelamentos = [
        ...state.parcelamentos.filter((item) => item.id !== action.parcelamento.id),
        action.parcelamento,
      ].sort(compareParcelamentos);
      const restoredIds = new Set(action.removedTasks.map((task) => task.id));
      const tasks = [
        ...state.tasks
          .filter((task) => !restoredIds.has(task.id))
          .map((task) =>
            action.linkedTaskIds.has(task.id) && !task.parcelamento_id
              ? { ...task, parcelamento_id: action.parcelamento.id }
              : task,
          ),
        ...action.removedTasks,
      ].sort(compareTasks);
      return { ...state, parcelamentos, tasks };
    }
    case "saveCheckin": {
      const checkins = [
        ...state.checkins.filter(
          (item) =>
            item.id !== action.checkin.id &&
            !(
              item.plano_id === action.checkin.plano_id &&
              item.semana_inicio === action.checkin.semana_inicio
            ),
        ),
        action.checkin,
      ].sort(compareCheckins);
      return { ...state, checkins };
    }
    case "removeCheckin": {
      const checkins = state.checkins.filter((item) => item.id !== action.id);
      return checkins.length === state.checkins.length ? state : { ...state, checkins };
    }
    case "setLimite": {
      const limites = [
        ...state.limites.filter(
          (item) =>
            item.id !== action.limite.id &&
            item.etiqueta_id !== action.limite.etiqueta_id,
        ),
        action.limite,
      ].sort(compareLimites);
      return { ...state, limites };
    }
    case "removeLimite": {
      const limites = state.limites.filter(
        (item) =>
          item.etiqueta_id !== action.etiquetaId &&
          (action.id === undefined || item.id !== action.id),
      );
      return limites.length === state.limites.length ? state : { ...state, limites };
    }
    case "addSonho": {
      const sonhos = [
        ...state.sonhos.filter((item) => item.id !== action.sonho.id),
        action.sonho,
      ].sort(compareSonhos);
      return { ...state, sonhos };
    }
    case "updateSonho": {
      const target = state.sonhos.find((item) => item.id === action.id);
      if (!target) return state;
      if (action.guard && !matches(target, action.guard)) return state;
      const updated = { ...target, ...action.changes };
      if (sameSonho(updated, target)) return state;
      const sonhos = state.sonhos
        .map((item) => (item === target ? updated : item))
        .sort(compareSonhos);
      return { ...state, sonhos };
    }
    case "removeSonho": {
      const sonhos = state.sonhos.filter((item) => item.id !== action.id);
      return sonhos.length === state.sonhos.length ? state : { ...state, sonhos };
    }
    case "restoreSonho": {
      const sonhos = [
        ...state.sonhos.filter((item) => item.id !== action.sonho.id),
        action.sonho,
      ].sort(compareSonhos);
      return { ...state, sonhos };
    }
  }
}
