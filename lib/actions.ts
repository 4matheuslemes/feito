"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { ok: true } | { ok: false; error: string };

const idSchema = z.uuid();
const scopeSchema = z.enum(["item", "serie"]);

const INVALID: ActionResult = { ok: false, error: "Requisição inválida." };

/** Marca ou desmarca uma tarefa. O RLS do Supabase garante que só atinge linhas do usuário. */
export async function toggleTaskAction(
  id: string,
  feito: boolean,
): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success || typeof feito !== "boolean") {
    return INVALID;
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tarefas")
    .update({ feito })
    .eq("id", id)
    .select("id");
  if (error || !data || data.length === 0) {
    return { ok: false, error: "Não foi possível atualizar a tarefa." };
  }
  return { ok: true };
}

/**
 * Exclui uma tarefa pelo id. Com escopo "serie", exclui todas as ocorrências
 * (passadas e futuras) que compartilham o mesmo serie_id.
 */
export async function deleteTaskAction(
  id: string,
  scope: "item" | "serie",
  serieId: string | null,
): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success || !scopeSchema.safeParse(scope).success) {
    return INVALID;
  }
  const supabase = await createClient();

  if (scope === "serie") {
    if (!serieId || !idSchema.safeParse(serieId).success) return INVALID;
    const { error } = await supabase
      .from("tarefas")
      .delete()
      .eq("serie_id", serieId);
    return error
      ? { ok: false, error: "Não foi possível excluir a série." }
      : { ok: true };
  }

  const { error } = await supabase.from("tarefas").delete().eq("id", id);
  return error
    ? { ok: false, error: "Não foi possível excluir a tarefa." }
    : { ok: true };
}

