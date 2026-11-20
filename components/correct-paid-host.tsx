"use client";

import { EditTaskSheet } from "@/components/edit-task-sheet";
import { useTasksActions, useTasksState } from "@/components/tasks-provider";

/**
 * Abre a folha de edição do item já focada no campo "Valor pago" quando o usuário
 * toca em "Corrigir" no aviso exibido ao marcar um item com valor.
 */
export function CorrectPaidHost() {
  const { tasks, correctingTaskId } = useTasksState();
  const { endCorrection } = useTasksActions();

  const task = correctingTaskId
    ? tasks.find((item) => item.id === correctingTaskId)
    : undefined;
  if (!task) return null;

  return <EditTaskSheet key={task.id} task={task} focusPaid onClose={endCorrection} />;
}
