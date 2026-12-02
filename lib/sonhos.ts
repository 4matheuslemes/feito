/** Domínio puro de Sonhos. Funções puras, sem React. */

import { roundMoney } from "./money";
import type { Sonho, SonhoEtapa } from "./types";

const collator = new Intl.Collator("pt-BR");

/* ------------------------------- Mapeamento ------------------------------- */

function toMoneyOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  return roundMoney(num);
}

function toStringOrNull(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

/** Normaliza o jsonb `etapas` com segurança, descartando entradas inválidas. */
export function normalizeSonhoEtapas(value: unknown): SonhoEtapa[] {
  if (!Array.isArray(value)) return [];
  const result: SonhoEtapa[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const raw = item as Record<string, unknown>;
    if (typeof raw.id !== "string" || raw.id.trim() === "") continue;
    if (typeof raw.titulo !== "string") continue;
    const titulo = raw.titulo.trim();
    if (titulo === "") continue;
    result.push({
      id: raw.id,
      titulo,
      feito: raw.feito === true,
    });
  }
  return result;
}

/** Converte uma linha de public.sonhos (numeric pode vir como string) em Sonho. */
export function mapSonhoRow(row: Record<string, unknown>): Sonho {
  const realizado = row.realizado === true;
  return {
    id: String(row.id),
    titulo: String(row.titulo ?? ""),
    descricao: toStringOrNull(row.descricao),
    valor_estimado: toMoneyOrNull(row.valor_estimado),
    prazo: toStringOrNull(row.prazo),
    etiqueta_id: toStringOrNull(row.etiqueta_id),
    etapas: normalizeSonhoEtapas(row.etapas),
    realizado,
    realizado_em: realizado ? toStringOrNull(row.realizado_em) : null,
    criado_em: typeof row.criado_em === "string" ? row.criado_em : "",
  };
}

/* ------------------------------- Progresso -------------------------------- */

export type ProgressoSonho = {
  feitas: number;
  total: number;
  percentual: number;
};

/** Calcula progresso das etapas de um sonho. Sem etapas: 100 se realizado, 0 caso contrário. */
export function progressoSonho(
  sonho: Pick<Sonho, "etapas" | "realizado">,
): ProgressoSonho {
  const total = sonho.etapas.length;
  if (total === 0) {
    return {
      feitas: 0,
      total: 0,
      percentual: sonho.realizado ? 100 : 0,
    };
  }
  let feitas = 0;
  for (const etapa of sonho.etapas) {
    if (etapa.feito) feitas += 1;
  }
  return {
    feitas,
    total,
    percentual: Math.round((feitas / total) * 100),
  };
}

/* ------------------------------- Ordenação -------------------------------- */

/**
 * Comparador canônico de sonhos:
 * 1) Em andamento antes de realizados.
 * 2) Em andamento: com prazo primeiro (prazo mais próximo asc), depois sem prazo (criado_em desc).
 * 3) Realizados: realizado_em desc (fallback data de criado_em desc), depois criado_em desc.
 */
export function compareSonhos(a: Sonho, b: Sonho): number {
  if (a.realizado !== b.realizado) {
    return a.realizado ? 1 : -1;
  }

  if (!a.realizado) {
    const aHasPrazo = a.prazo !== null;
    const bHasPrazo = b.prazo !== null;
    if (aHasPrazo !== bHasPrazo) {
      return aHasPrazo ? -1 : 1;
    }
    if (a.prazo !== null && b.prazo !== null && a.prazo !== b.prazo) {
      return a.prazo < b.prazo ? -1 : 1;
    }
    if (a.criado_em !== b.criado_em) {
      return a.criado_em > b.criado_em ? -1 : 1;
    }
  } else {
    const dateA = a.realizado_em ?? a.criado_em.slice(0, 10);
    const dateB = b.realizado_em ?? b.criado_em.slice(0, 10);
    if (dateA !== dateB) {
      return dateA > dateB ? -1 : 1;
    }
    if (a.criado_em !== b.criado_em) {
      return a.criado_em > b.criado_em ? -1 : 1;
    }
  }

  const byTitle = collator.compare(a.titulo, b.titulo);
  if (byTitle !== 0) return byTitle;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Retorna uma nova lista de sonhos ordenada sem mutar a entrada. */
export function ordenarSonhos(sonhos: readonly Sonho[]): Sonho[] {
  return [...sonhos].sort(compareSonhos);
}

/* --------------------------------- Resumo --------------------------------- */

export type ResumoSonhos = {
  emAndamento: number;
  realizados: number;
  valorEstimadoEmAndamento: number;
};

/** Totalizadores para o cabeçalho de /sonhos. */
export function resumoSonhos(sonhos: readonly Sonho[]): ResumoSonhos {
  let emAndamento = 0;
  let realizados = 0;
  let somaValor = 0;

  for (const sonho of sonhos) {
    if (sonho.realizado) {
      realizados += 1;
    } else {
      emAndamento += 1;
      if (
        sonho.valor_estimado !== null &&
        Number.isFinite(sonho.valor_estimado) &&
        sonho.valor_estimado > 0
      ) {
        somaValor += sonho.valor_estimado;
      }
    }
  }

  return {
    emAndamento,
    realizados,
    valorEstimadoEmAndamento: roundMoney(somaValor),
  };
}
