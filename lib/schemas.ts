import { z } from "zod";
import { endOfNextMonthISO, isValidISODate } from "@/lib/dates";
import type { InterpretedItem, TipoValor } from "@/lib/types";

const isoDate = z.string().refine(isValidISODate, "Data inválida");

export const interpretRequestSchema = z.object({
  texto: z.string().trim().min(1).max(500),
  hoje: isoDate,
  etiquetas: z
    .array(z.string().trim().min(1).max(40))
    .max(30)
    .nullish()
    .transform((val) => val ?? []),
});

/** Formato bruto devolvido pela IA. Campos ausentes podem vir como null. */
const rawItemSchema = z
  .object({
    titulo: z.string().trim().min(1).max(200),
    tipo: z.enum(["unica", "semanal", "habito", "mensal"]),
    data: isoDate.nullish(),
    dias_da_semana: z.array(z.number().int().min(0).max(6)).nullish(),
    meta_semanal: z.unknown().nullish(),
    dia_do_mes: z.unknown().nullish(),
    data_inicio: isoDate.nullish(),
    data_fim: isoDate.nullish(),
    etiqueta: z.unknown().nullish(),
    valor: z.unknown().nullish(),
    fluxo: z.unknown().nullish(),
  })
  .passthrough();

export const rawResponseSchema = z.object({
  itens: z.array(rawItemSchema).min(1).max(20),
});

export function normalizeString(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function matchEtiqueta(
  sugestao: unknown,
  etiquetas: readonly string[],
): string | null {
  if (typeof sugestao !== "string") return null;
  const target = normalizeString(sugestao);
  if (!target) return null;
  const found = etiquetas.find((e) => normalizeString(e) === target);
  return found ?? null;
}

function parseModelValor(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  let num: number | null = null;
  if (typeof v === "number") {
    num = v;
  } else if (typeof v === "string") {
    const cleaned = v.replace(/[R$\s]/g, "").trim();
    if (cleaned === "") return null;
    if (cleaned.includes(",") && cleaned.includes(".")) {
      num = Number(cleaned.replace(/\./g, "").replace(",", "."));
    } else if (cleaned.includes(",")) {
      num = Number(cleaned.replace(",", "."));
    } else {
      num = Number(cleaned);
    }
  }
  if (num === null || !Number.isFinite(num)) return null;
  if (num <= 0 || num >= 1_000_000_000) return null;
  return Math.round(num * 100) / 100;
}

function normalizeFluxo(
  fluxoRaw: unknown,
  valor: number | null,
): TipoValor | null {
  if (valor === null) return null;
  if (typeof fluxoRaw === "string") {
    const normalized = normalizeString(fluxoRaw);
    if (normalized === "entrada") return "entrada";
    if (normalized === "saida") return "saida";
  }
  return "saida";
}

function parseMetaSemanal(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const num =
    typeof v === "number"
      ? v
      : typeof v === "string"
        ? Number(v.trim())
        : NaN;
  if (!Number.isFinite(num)) return null;
  const rounded = Math.round(num);
  if (rounded > 7) return 7;
  if (rounded < 1) return 1;
  return rounded;
}

function parseDiaDoMes(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const num =
    typeof v === "number"
      ? v
      : typeof v === "string"
        ? Number(v.trim())
        : NaN;
  if (!Number.isFinite(num)) return null;
  const rounded = Math.round(num);
  if (rounded > 31) return 31;
  if (rounded < 1) return 1;
  return rounded;
}

/** Normaliza um item bruto. Retorna null quando faltam campos obrigatórios. */
function normalizeItem(
  raw: z.infer<typeof rawItemSchema>,
  today: string,
  etiquetas: readonly string[] = [],
): InterpretedItem | null {
  const matchedEtiqueta = matchEtiqueta(raw.etiqueta, etiquetas);
  const validatedValor = parseModelValor(raw.valor);
  const validatedFluxo = normalizeFluxo(raw.fluxo, validatedValor);

  if (raw.tipo === "unica") {
    if (!raw.data) return null;
    return {
      titulo: raw.titulo,
      tipo: "unica",
      data: raw.data,
      etiqueta: matchedEtiqueta,
      valor: validatedValor,
      fluxo: validatedFluxo,
    };
  }

  if (raw.tipo === "mensal") {
    const dia = parseDiaDoMes(raw.dia_do_mes);
    if (dia !== null) {
      if (raw.data_fim && raw.data_fim < today) return null;
      return {
        titulo: raw.titulo,
        tipo: "mensal",
        dia_do_mes: dia,
        data_fim: raw.data_fim ?? null,
        etiqueta: matchedEtiqueta,
        valor: validatedValor,
        fluxo: validatedFluxo,
      };
    }
    // Sem dia válido em item "mensal": converte para "unica" como antes.
    return {
      titulo: raw.titulo,
      tipo: "unica",
      data: raw.data ?? today,
      etiqueta: matchedEtiqueta,
      valor: validatedValor,
      fluxo: validatedFluxo,
    };
  }

  if (raw.tipo === "habito") {
    const meta = parseMetaSemanal(raw.meta_semanal);
    if (meta !== null) {
      if (raw.data_fim && raw.data_fim < today) return null;
      return {
        titulo: raw.titulo,
        tipo: "habito",
        meta_semanal: meta,
        data_fim: raw.data_fim ?? null,
        etiqueta: matchedEtiqueta,
      };
    }
    // Sem meta válida em item "habito": converte para "semanal" como antes.
  }

  const rawDays = [...new Set(raw.dias_da_semana ?? [])].sort((a, b) => a - b);
  const weekdays =
    rawDays.length > 0 ? rawDays : raw.tipo === "habito" ? [1, 3, 5] : [];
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
    etiqueta: matchedEtiqueta,
    valor: validatedValor,
    fluxo: validatedFluxo,
  };
}

/** Valida o texto JSON da IA com zod. Retorna null se for inválido. */
export function parseInterpretation(
  text: string,
  today: string,
  etiquetas: readonly string[] = [],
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
    const item = normalizeItem(raw, today, etiquetas);
    if (!item) return null;
    items.push(item);
  }
  return items;
}
