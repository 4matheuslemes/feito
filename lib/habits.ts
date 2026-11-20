/** Regras de hábitos com meta semanal. Funções puras, sem React. */

import { addDaysISO, endOfWeekISO, startOfWeekISO } from "./dates";
import type { Habito, RegistroHabito } from "./types";

/* ------------------------------- Mapeamento ------------------------------- */

function toStringOrNull(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

/** Converte uma linha de public.habitos em Habito. */
export function mapHabitoRow(row: Record<string, unknown>): Habito {
  const rawMeta =
    typeof row.meta_semanal === "number"
      ? row.meta_semanal
      : Number(row.meta_semanal);
  const meta =
    Number.isFinite(rawMeta) && rawMeta >= 1 && rawMeta <= 7
      ? Math.round(rawMeta)
      : 1;

  return {
    id: String(row.id),
    titulo: String(row.titulo ?? ""),
    meta_semanal: meta,
    data_inicio: String(row.data_inicio ?? ""),
    data_fim: toStringOrNull(row.data_fim),
    etiqueta_id: toStringOrNull(row.etiqueta_id),
    ativo: row.ativo !== false,
    criado_em: typeof row.criado_em === "string" ? row.criado_em : undefined,
  };
}

/** Converte uma linha de public.habito_registros em RegistroHabito. */
export function mapRegistroHabitoRow(
  row: Record<string, unknown>,
): RegistroHabito {
  return {
    id: String(row.id),
    habito_id: String(row.habito_id ?? ""),
    data: String(row.data ?? ""),
  };
}

/* ----------------------------- Helpers Puros ------------------------------ */

/** Segunda-feira da semana que contém dataISO (YYYY-MM-DD). */
export function inicioDaSemana(dataISO: string): string {
  return startOfWeekISO(dataISO);
}

/** Domingo da semana que contém dataISO (YYYY-MM-DD). */
export function fimDaSemana(dataISO: string): string {
  return endOfWeekISO(dataISO);
}

/**
 * Quantos registros únicos daquele hábito existem na semana (segunda a domingo)
 * daquela data. Quando hojeISO é informado, considera apenas datas <= hojeISO.
 */
export function contagemNaSemana(
  habitoId: string,
  registros: readonly RegistroHabito[],
  dataISO: string,
  hojeISO?: string,
): number {
  const inicio = inicioDaSemana(dataISO);
  const fim = fimDaSemana(dataISO);
  const datasUnicas = new Set<string>();

  for (const reg of registros) {
    if (reg.habito_id !== habitoId) continue;
    if (reg.data < inicio || reg.data > fim) continue;
    if (hojeISO !== undefined && reg.data > hojeISO) continue;
    datasUnicas.add(reg.data);
  }

  return datasUnicas.size;
}

/** Retorna true quando a contagem atingiu ou superou a meta semanal. */
export function metaCumprida(contagem: number, meta: number): boolean {
  return contagem >= meta;
}

/** Filtra registros dentro da vigência do hábito (data_inicio .. data_fim). */
function filtrarRegistrosVigentes(
  habito: Habito,
  registros: readonly RegistroHabito[],
): RegistroHabito[] {
  return registros.filter((reg) => {
    if (reg.habito_id !== habito.id) return false;
    if (reg.data < habito.data_inicio) return false;
    if (habito.data_fim && reg.data > habito.data_fim) return false;
    return true;
  });
}

/**
 * Conta quantas semanas consecutivas cumpriram a meta, andando de trás para frente
 * a partir da semana atual (ou da semana de data_fim se data_fim < hojeISO).
 * - A semana atual (que contém hojeISO) entra se já bateu a meta; se ainda não bateu,
 *   é ignorada sem quebrar a sequência.
 * - Semanas anteriores a inicioDaSemana(habito.data_inicio) não existem.
 * - A semana de início (que contém data_inicio) entra se cumpriu a meta; se não cumpriu,
 *   é ignorada sem quebrar a sequência.
 * - Qualquer outra semana não cumprida interrompe a contagem.
 */
export function sequenciaDeSemanas(
  habito: Habito,
  registros: readonly RegistroHabito[],
  hojeISO: string,
): number {
  const limiteISO =
    habito.data_fim && habito.data_fim < hojeISO ? habito.data_fim : hojeISO;

  if (habito.data_inicio > limiteISO) {
    return 0;
  }

  const semanaInicio = inicioDaSemana(habito.data_inicio);
  const semanaAtualHoje = inicioDaSemana(hojeISO);
  const semanaFinalAvaliacao = inicioDaSemana(limiteISO);
  const registrosValidos = filtrarRegistrosVigentes(habito, registros);

  let streak = 0;
  let cursor = semanaFinalAvaliacao;

  while (cursor >= semanaInicio) {
    const count = contagemNaSemana(
      habito.id,
      registrosValidos,
      cursor,
      limiteISO,
    );
    const cumpriu = metaCumprida(count, habito.meta_semanal);

    if (cumpriu) {
      streak += 1;
    } else if (cursor === semanaAtualHoje || cursor === semanaInicio) {
      // Semana em andamento ou semana inicial incompleta: ignora sem quebrar
    } else {
      break;
    }

    cursor = addDaysISO(cursor, -7);
  }

  return streak;
}

/**
 * Calcula a maior sequência histórica de semanas consecutivas cumpridas pelo hábito
 * desde inicioDaSemana(data_inicio) até a semana atual (ou data_fim).
 */
export function melhorSequenciaDeSemanas(
  habito: Habito,
  registros: readonly RegistroHabito[],
  hojeISO: string,
): number {
  const limiteISO =
    habito.data_fim && habito.data_fim < hojeISO ? habito.data_fim : hojeISO;

  if (habito.data_inicio > limiteISO) {
    return 0;
  }

  const semanaInicio = inicioDaSemana(habito.data_inicio);
  const semanaAtualHoje = inicioDaSemana(hojeISO);
  const semanaFinalAvaliacao = inicioDaSemana(limiteISO);
  const registrosValidos = filtrarRegistrosVigentes(habito, registros);

  let atual = 0;
  let melhor = 0;
  let cursor = semanaInicio;

  while (cursor <= semanaFinalAvaliacao) {
    const count = contagemNaSemana(
      habito.id,
      registrosValidos,
      cursor,
      limiteISO,
    );
    const cumpriu = metaCumprida(count, habito.meta_semanal);

    if (cumpriu) {
      atual += 1;
      if (atual > melhor) melhor = atual;
    } else if (cursor === semanaInicio || cursor === semanaAtualHoje) {
      // Semana de início incompleta ou semana atual em andamento não zera a contagem
    } else {
      atual = 0;
    }

    cursor = addDaysISO(cursor, 7);
  }

  return melhor;
}

export type ResumoSemanaHabito = {
  inicio: string;
  fim: string;
  contagem: number;
  meta: number;
  cumprida: boolean;
};

/**
 * Lista das últimas n semanas (da mais antiga à mais recente) até a semana de
 * referência (hojeISO ou data_fim se já encerrado).
 */
export function ultimasSemanas(
  habito: Habito,
  registros: readonly RegistroHabito[],
  hojeISO: string,
  n: number,
): ResumoSemanaHabito[] {
  if (n <= 0) return [];
  const limiteISO =
    habito.data_fim && habito.data_fim < hojeISO ? habito.data_fim : hojeISO;
  const ultimaSemanaInicio = inicioDaSemana(limiteISO);
  const semanaInicioHabito = inicioDaSemana(habito.data_inicio);
  const registrosValidos = filtrarRegistrosVigentes(habito, registros);

  const resultado: ResumoSemanaHabito[] = [];

  for (let i = n - 1; i >= 0; i--) {
    const inicio = addDaysISO(ultimaSemanaInicio, -7 * i);
    const fim = fimDaSemana(inicio);
    const contagem =
      inicio < semanaInicioHabito
        ? 0
        : contagemNaSemana(habito.id, registrosValidos, inicio, limiteISO);
    const cumprida =
      inicio >= semanaInicioHabito &&
      metaCumprida(contagem, habito.meta_semanal);

    resultado.push({
      inicio,
      fim,
      contagem,
      meta: habito.meta_semanal,
      cumprida,
    });
  }

  return resultado;
}

/**
 * Quantidade de hábitos ativos em `hojeISO` (ativo = true, data_inicio <= hojeISO,
 * data_fim vazia ou >= hojeISO) cuja meta da semana atual (segunda a domingo)
 * ainda NÃO foi cumprida e que NÃO têm registro em `hojeISO`.
 */
export function habitosParaHoje(
  habitos: readonly Habito[],
  registros: readonly RegistroHabito[],
  hojeISO: string,
): number {
  if (!hojeISO) return 0;
  let total = 0;

  for (const habito of habitos) {
    if (!habito.ativo) continue;
    if (habito.data_inicio > hojeISO) continue;
    if (habito.data_fim !== null && habito.data_fim < hojeISO) continue;

    const temRegistroHoje = registros.some(
      (reg) => reg.habito_id === habito.id && reg.data === hojeISO,
    );
    if (temRegistroHoje) continue;

    const registrosValidos = filtrarRegistrosVigentes(habito, registros);
    const countSemana = contagemNaSemana(
      habito.id,
      registrosValidos,
      hojeISO,
      hojeISO,
    );
    if (metaCumprida(countSemana, habito.meta_semanal)) continue;

    total += 1;
  }

  return total;
}
