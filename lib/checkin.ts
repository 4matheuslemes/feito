/** Regras puras do check-in semanal. Sem React. */

import {
  addDaysISO,
  endOfWeekISO,
  parseISODate,
  startOfWeekISO,
} from "./dates";
import { roundMoney } from "./money";
import {
  hasValue,
  isPlanEnded,
  projectedBalance,
  saldoRealizado,
} from "./plans";
import type { Checkin, Plan, Task } from "./types";

/* ------------------------------- Mapeamento ------------------------------- */

function toNumber(value: unknown): number {
  if (value === null || value === undefined || value === "") return 0;
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? roundMoney(num) : 0;
}

function toStringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

/** Converte uma linha de public.checkins (numeric pode vir como string) em Checkin. */
export function mapCheckinRow(row: Record<string, unknown>): Checkin {
  return {
    id: String(row.id),
    plano_id: String(row.plano_id ?? ""),
    semana_inicio: String(row.semana_inicio ?? ""),
    saldo_informado: toNumber(row.saldo_informado),
    saldo_projetado: toNumber(row.saldo_projetado),
    saldo_realizado: toNumber(row.saldo_realizado),
    observacao: toStringOrNull(row.observacao),
    criado_em: typeof row.criado_em === "string" ? row.criado_em : undefined,
  };
}

/* ----------------------------- Helpers Puros ------------------------------ */

/**
 * Determina a segunda-feira (YYYY-MM-DD) da semana que precisa de check-in hoje:
 * - Domingo: semana atual (segunda a domingo), se ainda não tiver check-in para `planoId`.
 * - Segunda-feira: semana anterior, se ainda não tiver check-in para `planoId`.
 * - Demais dias (terça a sábado): null.
 */
export function semanaDoCheckin(
  hojeISO: string,
  checkins: readonly Pick<Checkin, "plano_id" | "semana_inicio">[],
  planoId: string,
): string | null {
  if (!hojeISO || !planoId) return null;
  const day = parseISODate(hojeISO).getDay();
  const inicioSemanaAtual = startOfWeekISO(hojeISO);

  let alvo: string | null = null;
  if (day === 0) {
    // Domingo: semana atual (segunda a domingo)
    alvo = inicioSemanaAtual;
  } else if (day === 1) {
    // Segunda-feira: semana anterior
    alvo = addDaysISO(inicioSemanaAtual, -7);
  } else {
    return null;
  }

  const jaFeito = checkins.some(
    (c) => c.plano_id === planoId && c.semana_inicio === alvo,
  );
  return jaFeito ? null : alvo;
}

/**
 * Escolhe o plano ativo para o check-in da Home:
 * o plano ativo com mais itens com valor; em caso de empate, o de `data_fim` mais próxima.
 * Quando `requireValueTasks` é true (padrão), retorna null se nenhum plano ativo tiver itens com valor.
 */
export function escolherPlanoDoCheckin(
  planos: readonly Plan[],
  tarefas: readonly Task[],
  hojeISO: string,
  options?: { requireValueTasks?: boolean },
): Plan | null {
  const requireValue = options?.requireValueTasks ?? true;
  const ativos = planos.filter((plan) => !isPlanEnded(plan, hojeISO));
  if (ativos.length === 0) return null;

  const contagemPorPlano = new Map<string, number>();
  for (const plan of ativos) contagemPorPlano.set(plan.id, 0);
  for (const task of tarefas) {
    if (task.plano_id && contagemPorPlano.has(task.plano_id) && hasValue(task)) {
      contagemPorPlano.set(
        task.plano_id,
        (contagemPorPlano.get(task.plano_id) ?? 0) + 1,
      );
    }
  }

  const candidatos = requireValue
    ? ativos.filter((p) => (contagemPorPlano.get(p.id) ?? 0) > 0)
    : ativos;
  if (candidatos.length === 0) return null;

  const ordenados = [...candidatos].sort((a, b) => {
    const countA = contagemPorPlano.get(a.id) ?? 0;
    const countB = contagemPorPlano.get(b.id) ?? 0;
    if (countA !== countB) return countB - countA;
    const endA = a.data_fim ?? "9999-12-31";
    const endB = b.data_fim ?? "9999-12-31";
    if (endA !== endB) return endA < endB ? -1 : 1;
    return a.nome.localeCompare(b.nome, "pt-BR");
  });

  return ordenados[0] ?? null;
}

/**
 * Itens pendentes (`feito = false`) do plano com `data <= fimSemana`, ordenados por data e título.
 */
export function pendentesAte(
  plano: Pick<Plan, "id">,
  tarefas: readonly Task[],
  fimSemana: string,
): Task[] {
  return tarefas
    .filter(
      (task) =>
        task.plano_id === plano.id && !task.feito && task.data <= fimSemana,
    )
    .sort((a, b) => {
      if (a.data !== b.data) return a.data < b.data ? -1 : 1;
      const byTitle = a.titulo.localeCompare(b.titulo, "pt-BR");
      if (byTitle !== 0) return byTitle;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
}

/** Saldo projetado do plano até `fimSemana` (inclusive). */
export function projetadoNaSemana(
  plano: Plan,
  tarefas: readonly Task[],
  fimSemana: string,
): number {
  return projectedBalance(plano, tarefas, fimSemana);
}

/** Saldo realizado (itens marcados, com `valorEfetivo`) do plano até `fimSemana` (inclusive). */
export function realizadoNaSemana(
  plano: Plan,
  tarefas: readonly Task[],
  fimSemana: string,
): number {
  return saldoRealizado(plano, tarefas, fimSemana);
}

/**
 * Calcula a próxima segunda-feira para a ação "Adiar -> Para segunda":
 * a segunda-feira imediatamente seguinte a `fimSemana` (ou a próxima segunda após `hojeISO`, se `hojeISO` já passou dela).
 */
export function proximaSegundaParaAdiar(
  hojeISO: string,
  fimSemana: string,
): string {
  const domingo = endOfWeekISO(fimSemana);
  const segundaSeguinte = addDaysISO(domingo, 1);
  if (hojeISO <= segundaSeguinte) return segundaSeguinte;
  return addDaysISO(startOfWeekISO(hojeISO), 7);
}
