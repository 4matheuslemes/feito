/** Gastos mensais por etiqueta e limites mensais. Funções puras, sem React. */

import { roundMoney } from "./money";
import { hasValue, valorEfetivo } from "./plans";
import type { Etiqueta, Limite, Task } from "./types";

/* ------------------------------- Mapeamento ------------------------------- */

function toNumber(value: unknown): number {
  if (value === null || value === undefined || value === "") return 0;
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? roundMoney(num) : 0;
}

/** Converte uma linha de public.limites (numeric pode vir como string) em Limite. */
export function mapLimiteRow(row: Record<string, unknown>): Limite {
  return {
    id: String(row.id),
    etiqueta_id: String(row.etiqueta_id ?? ""),
    valor_mensal: toNumber(row.valor_mensal),
    criado_em: typeof row.criado_em === "string" ? row.criado_em : undefined,
  };
}

/* ----------------------------- Helpers de mês ----------------------------- */

const MESES_NOMES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const;

/** Soma `delta` meses a um mês ISO `YYYY-MM` (lidando com virada de ano). */
export function addMonthsYM(mesISO: string, delta: number): string {
  const ano = Number(mesISO.slice(0, 4));
  const mes = Number(mesISO.slice(5, 7));
  const total = ano * 12 + (mes - 1) + delta;
  const novoAno = Math.floor(total / 12);
  const novoMes = (total % 12) + 1;
  return `${novoAno}-${String(novoMes).padStart(2, "0")}`;
}

/** Formata `YYYY-MM` como `"novembro de 2026"`. */
export function formatMonthLabelBR(mesISO: string): string {
  const ano = mesISO.slice(0, 4);
  const idx = Number(mesISO.slice(5, 7)) - 1;
  const nome = MESES_NOMES[idx] ?? mesISO;
  return `${nome} de ${ano}`;
}

/* ----------------------------- Helpers Puros ------------------------------ */

/**
 * O mês (`YYYY-MM`) em que o item conta:
 * - Para item FEITO: o mês de `feito_em` (ou da `data`, se `feito_em` for nulo).
 * - Para item PENDENTE: o mês da `data`.
 */
export function mesDoItem(
  tarefa: Pick<Task, "data" | "feito" | "feito_em">,
): string {
  const dataRef =
    tarefa.feito && tarefa.feito_em ? tarefa.feito_em : tarefa.data;
  return dataRef.slice(0, 7);
}

export type LinhaGasto = {
  etiquetaId: string | null;
  etiqueta: Etiqueta | null;
  pago: number;
  previsto: number;
  total: number;
  itens: Task[];
};

/**
 * Calcula os gastos de um mês (`YYYY-MM`), considerando SOMENTE itens de SAÍDA
 * (`tipo === "saida"`) com valor.
 * Agrupa por etiqueta (e `"Sem etiqueta"`, com `etiquetaId = null`), ordenando por
 * `total` decrescente e deixando `"Sem etiqueta"` sempre por último.
 */
export function gastosDoMes(
  tarefas: readonly Task[],
  etiquetas: readonly Etiqueta[],
  mesISO: string,
): LinhaGasto[] {
  const etiquetaPorId = new Map<string, Etiqueta>();
  for (const et of etiquetas) {
    etiquetaPorId.set(et.id, et);
  }

  const grupos = new Map<
    string | null,
    { pago: number; previsto: number; itens: Task[] }
  >();

  for (const task of tarefas) {
    if (!hasValue(task) || task.tipo !== "saida") continue;
    if (mesDoItem(task) !== mesISO) continue;

    const key =
      task.etiqueta_id && etiquetaPorId.has(task.etiqueta_id)
        ? task.etiqueta_id
        : null;

    let grupo = grupos.get(key);
    if (!grupo) {
      grupo = { pago: 0, previsto: 0, itens: [] };
      grupos.set(key, grupo);
    }

    if (task.feito) {
      const val = valorEfetivo(task) ?? task.valor;
      grupo.pago = roundMoney(grupo.pago + val);
    } else {
      grupo.previsto = roundMoney(grupo.previsto + task.valor);
    }
    grupo.itens.push(task);
  }

  const linhas: LinhaGasto[] = [];
  for (const [etiquetaId, grupo] of grupos.entries()) {
    const itensOrdenados = [...grupo.itens].sort((a, b) => {
      if (a.data !== b.data) return a.data < b.data ? -1 : 1;
      const byTitle = a.titulo.localeCompare(b.titulo, "pt-BR");
      if (byTitle !== 0) return byTitle;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });

    linhas.push({
      etiquetaId,
      etiqueta: etiquetaId ? (etiquetaPorId.get(etiquetaId) ?? null) : null,
      pago: grupo.pago,
      previsto: grupo.previsto,
      total: roundMoney(grupo.pago + grupo.previsto),
      itens: itensOrdenados,
    });
  }

  linhas.sort((a, b) => {
    if (a.etiquetaId === null && b.etiquetaId !== null) return 1;
    if (a.etiquetaId !== null && b.etiquetaId === null) return -1;
    if (a.total !== b.total) return b.total - a.total;
    const nomeA = a.etiqueta?.nome ?? "";
    const nomeB = b.etiqueta?.nome ?? "";
    return nomeA.localeCompare(nomeB, "pt-BR");
  });

  return linhas;
}

export type SituacaoLimite = {
  restante: number;
  passouNoPago: boolean;
  passouNoPrevisto: boolean;
  excesso: number;
};

/**
 * Avalia a situação de uma etiqueta frente ao seu limite mensal:
 * - `restante`: `limite − total`
 * - `passouNoPago`: `pago > limite`
 * - `passouNoPrevisto`: `total > limite` e `!passouNoPago`
 * - `excesso`: quanto `total` passou do `limite` (0 quando `total <= limite`)
 */
export function situacaoDoLimite(
  linha: Pick<LinhaGasto, "pago" | "previsto" | "total">,
  limite: number,
): SituacaoLimite {
  const lim = roundMoney(limite);
  const pago = roundMoney(linha.pago);
  const total = roundMoney(linha.total);
  const restante = roundMoney(lim - total);
  const passouNoPago = pago > lim;
  const passouNoPrevisto = !passouNoPago && total > lim;
  const excesso = total > lim ? roundMoney(total - lim) : 0;

  return {
    restante,
    passouNoPago,
    passouNoPrevisto,
    excesso,
  };
}

/** Soma o total `pago` e `previsto` das linhas do mês. */
export function totaisDoMes(
  linhas: readonly Pick<LinhaGasto, "pago" | "previsto">[],
): { pago: number; previsto: number; total: number } {
  let pago = 0;
  let previsto = 0;
  for (const linha of linhas) {
    pago += linha.pago;
    previsto += linha.previsto;
  }
  pago = roundMoney(pago);
  previsto = roundMoney(previsto);
  return {
    pago,
    previsto,
    total: roundMoney(pago + previsto),
  };
}
