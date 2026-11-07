import { z } from "zod";
import { endOfNextMonthISO, isValidISODate } from "@/lib/dates";
import type { InterpretedItem } from "@/lib/types";

const isoDate = z.string().refine(isValidISODate, "Data inválida");

export const interpretRequestSchema = z.object({
  texto: z.string().trim().min(1).max(500),
  hoje: isoDate,
});

/** Formato bruto devolvido pela IA. Campos ausentes podem vir como null. */
const rawItemSchema = z.object({
  titulo: z.string().trim().min(1).max(200),
  tipo: z.enum(["unica", "semanal"]),
  data: isoDate.nullish(),
  dias_da_semana: z.array(z.number().int().min(0).max(6)).nullish(),
  data_inicio: isoDate.nullish(),
  data_fim: isoDate.nullish(),
});

export const rawResponseSchema = z.object({
  itens: z.array(rawItemSchema).min(1).max(20),
});

/** Normaliza um item bruto. Retorna null quando faltam campos obrigatórios. */
function normalizeItem(
  raw: z.infer<typeof rawItemSchema>,
  today: string,
): InterpretedItem | null {
  if (raw.tipo === "unica") {
    if (!raw.data) return null;
    return { titulo: raw.titulo, tipo: "unica", data: raw.data };
  }
  const weekdays = [...new Set(raw.dias_da_semana ?? [])].sort((a, b) => a - b);
  if (weekdays.length === 0) return null;
  const start = raw.data_inicio ?? today;
  const end = raw.data_fim ?? endOfNextMonthISO(today);
  if (end < start) return null;
  return {
    titulo: raw.titulo,
    tipo: "semanal",
    dias_da_semana: weekdays,
    data_inicio: start,
    data_fim: end,
  };
}

/** Valida o texto JSON da IA com zod. Retorna null se for inválido. */
export function parseInterpretation(
  text: string,
  today: string,
): InterpretedItem[] | null {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  const parsed = rawResponseSchema.safeParse(json);
  if (!parsed.success) return null;
  const items: InterpretedItem[] = [];
  for (const raw of parsed.data.itens) {
    const item = normalizeItem(raw, today);
    if (!item) return null;
    items.push(item);
  }
  return items;
}
