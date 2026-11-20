/** Série acumulada de saldo do plano (Previsto x Atualizado). Funções puras, sem React. */

import { roundMoney } from "./money";
import { hasValue, valorEfetivo } from "./plans";
import type { Plan, Task } from "./types";

export type PontoSaldo = {
  data: string;
  previsto: number;
  atualizado: number;
  /** True apenas no ponto inicial (saldo_inicial antes dos itens). */
  inicial?: boolean;
};

export type MenorSaldo = {
  valor: number;
  data: string;
};

export type ResumoSerieSaldo = {
  menorPrevisto: MenorSaldo | null;
  menorAtualizado: MenorSaldo | null;
  diasAbaixoDeZero: number;
  saldoFinalPrevisto: number;
  saldoFinalAtualizado: number;
};

/**
 * Gera a série acumulada de saldo do plano:
 * - Um ponto inicial na `data_inicio` do plano (se anterior ou igual à primeira data)
 *   ou na primeira data com item, com `previsto = atualizado = saldo_inicial`.
 * - Um ponto por DATA em que existe ao menos um item do plano com valor, com o saldo
 *   acumulado ao fim daquela data:
 *   * `previsto`: `saldo_inicial + entradas − saídas` (usando sempre `valor` previsto).
 *   * `atualizado`: `saldo_inicial + feitos (valorEfetivo) + pendentes (valor previsto)`.
 * - Itens sem valor ou de outros planos são ignorados.
 */
export function serieDeSaldo(
  plano: Plan,
  tarefas: readonly Task[],
  hojeISO?: string,
): PontoSaldo[] {
  const doPlano = tarefas.filter(
    (task) => task.plano_id === plano.id && hasValue(task),
  );

  const saldoInicial = roundMoney(plano.saldo_inicial);

  if (doPlano.length === 0) {
    const dataRef = plano.data_inicio ?? hojeISO ?? "";
    if (!dataRef) return [];
    return [
      {
        data: dataRef,
        previsto: saldoInicial,
        atualizado: saldoInicial,
        inicial: true,
      },
    ];
  }

  const deltasPorData = new Map<
    string,
    { previsto: number; atualizado: number }
  >();

  for (const task of doPlano) {
    const valorPrevisto = task.valor ?? 0;
    const valorRealOuPrevisto = task.feito
      ? (valorEfetivo(task) ?? valorPrevisto)
      : valorPrevisto;
    const sinal = task.tipo === "entrada" ? 1 : -1;

    const atual = deltasPorData.get(task.data) ?? {
      previsto: 0,
      atualizado: 0,
    };
    atual.previsto = roundMoney(atual.previsto + sinal * valorPrevisto);
    atual.atualizado = roundMoney(
      atual.atualizado + sinal * valorRealOuPrevisto,
    );
    deltasPorData.set(task.data, atual);
  }

  const datasOrdenadas = [...deltasPorData.keys()].sort();
  const primeiraData = datasOrdenadas[0];
  const dataPontoInicial =
    plano.data_inicio && plano.data_inicio <= primeiraData
      ? plano.data_inicio
      : primeiraData;

  const pontos: PontoSaldo[] = [
    {
      data: dataPontoInicial,
      previsto: saldoInicial,
      atualizado: saldoInicial,
      inicial: true,
    },
  ];

  let acumuladoPrevisto = saldoInicial;
  let acumuladoAtualizado = saldoInicial;

  for (const data of datasOrdenadas) {
    const delta = deltasPorData.get(data)!;
    acumuladoPrevisto = roundMoney(acumuladoPrevisto + delta.previsto);
    acumuladoAtualizado = roundMoney(acumuladoAtualizado + delta.atualizado);
    pontos.push({
      data,
      previsto: acumuladoPrevisto,
      atualizado: acumuladoAtualizado,
    });
  }

  return pontos;
}

/**
 * Calcula o resumo da série:
 * - `menorPrevisto` e `menorAtualizado` (valor e data; avaliados nos pontos de data de itens
 *   quando disponíveis, ou no ponto inicial se for o único).
 * - `diasAbaixoDeZero`: quantidade de datas de itens com saldo `atualizado < 0`.
 * - `saldoFinalPrevisto` e `saldoFinalAtualizado`.
 */
export function resumoDaSerie(serie: readonly PontoSaldo[]): ResumoSerieSaldo {
  if (serie.length === 0) {
    return {
      menorPrevisto: null,
      menorAtualizado: null,
      diasAbaixoDeZero: 0,
      saldoFinalPrevisto: 0,
      saldoFinalAtualizado: 0,
    };
  }

  const pontosDeItens = serie.filter((p) => !p.inicial);
  const baseAvaliacao = pontosDeItens.length > 0 ? pontosDeItens : serie;

  let menorPrevisto: MenorSaldo = {
    valor: baseAvaliacao[0].previsto,
    data: baseAvaliacao[0].data,
  };
  let menorAtualizado: MenorSaldo = {
    valor: baseAvaliacao[0].atualizado,
    data: baseAvaliacao[0].data,
  };
  let diasAbaixoDeZero = 0;

  for (const p of baseAvaliacao) {
    if (p.previsto < menorPrevisto.valor) {
      menorPrevisto = { valor: p.previsto, data: p.data };
    }
    if (p.atualizado < menorAtualizado.valor) {
      menorAtualizado = { valor: p.atualizado, data: p.data };
    }
    if (p.atualizado < 0) {
      diasAbaixoDeZero += 1;
    }
  }

  const ultimo = serie[serie.length - 1];

  return {
    menorPrevisto,
    menorAtualizado,
    diasAbaixoDeZero,
    saldoFinalPrevisto: ultimo.previsto,
    saldoFinalAtualizado: ultimo.atualizado,
  };
}
