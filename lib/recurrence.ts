/** Regras de contas mensais (recorrências). Funções puras, sem React. */

import { parseISODate, toISODate } from "./dates";
import type { Recorrencia, TipoValor } from "./types";

/* ------------------------------- Mapeamento ------------------------------- */

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : null;
}

function toTipo(value: unknown): TipoValor | null {
  return value === "entrada" || value === "saida" ? value : null;
}

function toStringOrNull(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

/** Converte uma linha de public.recorrencias em Recorrencia. */
export function mapRecorrenciaRow(row: Record<string, unknown>): Recorrencia {
  const rawDia =
    typeof row.dia_do_mes === "number"
      ? row.dia_do_mes
      : Number(row.dia_do_mes);
  const dia =
    Number.isFinite(rawDia) && rawDia >= 1 && rawDia <= 31
      ? Math.round(rawDia)
      : 1;
  const valor = toNumber(row.valor);

  return {
    id: String(row.id),
    titulo: String(row.titulo ?? ""),
    dia_do_mes: dia,
    valor,
    tipo: valor === null ? null : (toTipo(row.tipo) ?? "saida"),
    plano_id: toStringOrNull(row.plano_id),
    etiqueta_id: toStringOrNull(row.etiqueta_id),
    data_inicio: String(row.data_inicio ?? ""),
    data_fim: toStringOrNull(row.data_fim),
    gerado_ate: toStringOrNull(row.gerado_ate),
    ativo: row.ativo !== false,
    criado_em: typeof row.criado_em === "string" ? row.criado_em : undefined,
  };
}

/* ----------------------------- Helpers Puros ------------------------------ */

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Retorna o dia pedido limitado ao último dia daquele mês (mes de 1 a 12).
 * Ex.: 31 vira 30 em abril (mes=4) e 28 ou 29 em fevereiro (mes=2).
 */
export function diaEfetivo(ano: number, mes: number, dia: number): number {
  const ultimoDiaDoMes = new Date(ano, mes, 0).getDate();
  return Math.max(1, Math.min(Math.round(dia), ultimoDiaDoMes));
}

/**
 * Último dia do mês de (hoje + 3 meses), como YYYY-MM-DD.
 */
export function horizonte(hojeISO: string): string {
  const d = parseISODate(hojeISO);
  // d.getMonth() é 0..11; somar 4 com dia 0 devolve o último dia de (mes + 3).
  return toISODate(new Date(d.getFullYear(), d.getMonth() + 4, 0, 12));
}

export type RegraMensalMinima = Pick<
  Recorrencia,
  "dia_do_mes" | "data_inicio" | "data_fim"
>;

/**
 * Datas ISO, em ordem crescente, dentro de [max(data_inicio, desdeISO), min(data_fim, ateISO)].
 */
export function ocorrenciasMensais(
  regra: RegraMensalMinima,
  desdeISO: string,
  ateISO: string,
): string[] {
  const inicio = regra.data_inicio > desdeISO ? regra.data_inicio : desdeISO;
  const fim =
    regra.data_fim && regra.data_fim < ateISO ? regra.data_fim : ateISO;

  if (!inicio || !fim || inicio > fim) {
    return [];
  }

  const startYear = Number(inicio.slice(0, 4));
  const startMonth = Number(inicio.slice(5, 7));
  const endYear = Number(fim.slice(0, 4));
  const endMonth = Number(fim.slice(5, 7));

  if (
    !Number.isFinite(startYear) ||
    !Number.isFinite(startMonth) ||
    !Number.isFinite(endYear) ||
    !Number.isFinite(endMonth)
  ) {
    return [];
  }

  const datas: string[] = [];
  let ano = startYear;
  let mes = startMonth;
  let guard = 0;

  while (
    (ano < endYear || (ano === endYear && mes <= endMonth)) &&
    guard < 1200
  ) {
    const dia = diaEfetivo(ano, mes, regra.dia_do_mes);
    const dataISO = `${ano}-${pad2(mes)}-${pad2(dia)}`;
    if (dataISO >= inicio && dataISO <= fim) {
      datas.push(dataISO);
    }

    if (mes === 12) {
      ano += 1;
      mes = 1;
    } else {
      mes += 1;
    }
    guard += 1;
  }

  return datas;
}

/**
 * Calcula a próxima data de ocorrência da regra a partir de max(hojeISO, data_inicio),
 * respeitando data_fim (retorna null se não houver próxima ocorrência).
 */
export function proximaOcorrenciaMensal(
  regra: RegraMensalMinima,
  hojeISO: string,
): string | null {
  const base = regra.data_inicio > hojeISO ? regra.data_inicio : hojeISO;
  const limite = regra.data_fim ?? horizonte(base);
  if (regra.data_fim && regra.data_fim < base) return null;
  // Busca nos próximos 2 meses a partir de base para garantir encontrar a próxima ocorrência
  const d = parseISODate(base);
  const fimBusca = toISODate(new Date(d.getFullYear(), d.getMonth() + 3, 0, 12));
  const ate = regra.data_fim && regra.data_fim < fimBusca ? regra.data_fim : fimBusca;
  const lista = ocorrenciasMensais(regra, base, ate);
  return lista[0] ?? (limite >= base ? ocorrenciasMensais(regra, base, limite)[0] ?? null : null);
}
