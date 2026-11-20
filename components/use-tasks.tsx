"use client";

import { useCallback, useMemo } from "react";
import { useTasksActions, useTasksState } from "@/components/tasks-provider";
import type { DeleteScope } from "@/components/delete-sheet";
import type { Task } from "@/lib/types";

/**
 * Lê e age sobre o store único de tarefas e planos (TasksProvider, montado no layout).
 * Não busca nada por conta própria: as telas só filtram o que exibem.
 * As ações são otimistas e falam direto com o Supabase pelo navegador.
 */
export function useTasks() {
  const {
    tasks,
    plans,
    etiquetas,
    habitos,
    registros,
    recorrencias,
    parcelamentos,
    checkins,
    status,
    today,
    correctingTaskId,
  } = useTasksState();
  const {
    toggle,
    remove: removeItem,
    removeSeries,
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
    endCorrection,
    refetch,
  } = useTasksActions();

  const remove = useCallback(
    (task: Task, scope: DeleteScope) => {
      if (scope === "serie" && task.serie_id !== null) removeSeries(task);
      else removeItem(task);
    },
    [removeItem, removeSeries],
  );

  return useMemo(
    () => ({
      tasks,
      plans,
      etiquetas,
      habitos,
      registros,
      recorrencias,
      parcelamentos,
      checkins,
      status,
      today,
      correctingTaskId,
      toggle,
      remove,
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
      endCorrection,
      refetch,
    }),
    [
      tasks,
      plans,
      etiquetas,
      habitos,
      registros,
      recorrencias,
      parcelamentos,
      checkins,
      status,
      today,
      correctingTaskId,
      toggle,
      remove,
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
      endCorrection,
      refetch,
    ],
  );
}
