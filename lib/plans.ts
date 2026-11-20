/** Regras de planos e valores. Funções puras, sem React. */

import { diffDaysISO, endOfWeekISO, startOfWeekISO } from "./dates";
import { roundMoney } from "./money";
import type { CorEtiqueta, Etiqueta, Plan, Task, TipoValor } from "./types";

/* ------------------------------- Mapeamento ------------------------------- */

export const CORES_ETIQUETA: readonly CorEtiqueta[] = [
  "verde",
  "azul",
  "ciano",
  "amarelo",
  "laranja",
  "vermelho",
  "rosa",
  "roxo",
];

function toCorEtiqueta(value: unknown): CorEtiqueta {
  if (
    typeof value === "string" &&
    (CORES_ETIQUETA as readonly string[]).includes(value)
  ) {
    return value as CorEtiqueta;
  }
  return "verde";
}

/** numeric pode chegar como string do PostgREST. */
function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}

function toTipo(value: unknown): TipoValor | null {
  return value === "entrada" || value === "saida" ? value : null;
}

function toStringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** Converte uma linha de public.tarefas (valor pode ser string) em Task. */
export function mapTaskRow(row: Record<string, unknown>): Task {
  const valor = toNumber(row.valor);
  return {
    id: String(row.id),
    titulo: String(row.titulo ?? ""),
    data: String(row.data ?? ""),
    feito: row.feito === true,
    grupo: toStringOrNull(row.grupo),
    serie_id: toStringOrNull(row.serie_id),
    criado_em: String(row.criado_em ?? ""),
    plano_id: toStringOrNull(row.plano_id),
    etiqueta_id: toStringOrNull(row.etiqueta_id),
    recorrencia_id: toStringOrNull(row.recorrencia_id),
    parcelamento_id: toStringOrNull(row.parcelamento_id),
    parcela_numero: toNumber(row.parcela_numero),
    valor_pago: toNumber(row.valor_pago),
    feito_em: toStringOrNull(row.feito_em),
    valor,
    tipo: valor === null ? null : toTipo(row.tipo),
  };
}

/** Converte uma linha de public.planos (saldo_inicial pode ser string) em Plan. */
export function mapPlanRow(row: Record<string, unknown>): Plan {
  return {
    id: String(row.id),
    nome: String(row.nome ?? ""),
    data_inicio: toStringOrNull(row.data_inicio),
    data_fim: toStringOrNull(row.data_fim),
    saldo_inicial: toNumber(row.saldo_inicial) ?? 0,
  };
}

/** Converte uma linha de public.etiquetas em Etiqueta. */
export function mapEtiquetaRow(row: Record<string, unknown>): Etiqueta {
  return {
    id: String(row.id),
    nome: String(row.nome ?? ""),
    cor: toCorEtiqueta(row.cor),
    icone: typeof row.icone === "string" ? row.icone : "label",
  };
}

/* --------------------------------- Valores -------------------------------- */

/** Item com valor: número finito e tipo definido. */
export function hasValue(
  task: Pick<Task, "valor" | "tipo">,
): task is { valor: number; tipo: TipoValor } {
  return task.valor !== null && task.tipo !== null && Number.isFinite(task.valor);
}

export type MoneySummary = {
  entradas: number;
  saidas: number;
  /** entradas − saídas */
  saldo: number;
  comValor: number;
  semValor: number;
};

/** Resumo de um conjunto de tarefas: entradas, saídas, saldo líquido e itens sem valor. */
export function summarizeTasks(tasks: readonly Task[]): MoneySummary {
  let entradas = 0;
  let saidas = 0;
  let comValor = 0;
  let semValor = 0;
  for (const task of tasks) {
    if (!hasValue(task)) {
      semValor += 1;
      continue;
    }
    comValor += 1;
    if (task.tipo === "entrada") entradas += task.valor;
    else saidas += task.valor;
  }
  entradas = roundMoney(entradas);
  saidas = roundMoney(saidas);
  return { entradas, saidas, saldo: roundMoney(entradas - saidas), comValor, semValor };
}

/* ---------------------------- Previsto x realizado ------------------------ */

/** Valor que vale de fato: `valor_pago` quando existir, senão o previsto (`valor`). */
export function valorEfetivo(task: Pick<Task, "valor" | "valor_pago">): number | null {
  if (task.valor_pago !== null && task.valor_pago !== undefined && Number.isFinite(task.valor_pago)) {
    return task.valor_pago;
  }
  return task.valor;
}

/**
 * Saldo realizado até uma data (inclusive): saldo_inicial + entradas − saídas só dos
 * itens FEITOS do plano (valorEfetivo) com data <= ateISO.
 */
export function saldoRealizado(
  plan: Plan,
  tasks: readonly Task[],
  ateISO: string,
): number {
  let balance = plan.saldo_inicial;
  for (const task of tasks) {
    if (task.plano_id !== plan.id || !task.feito || task.data > ateISO || !hasValue(task)) {
      continue;
    }
    const valor = valorEfetivo(task) ?? 0;
    balance += task.tipo === "entrada" ? valor : -valor;
  }
  return roundMoney(balance);
}

/**
 * Projeção atualizada até uma data (inclusive): saldo_inicial + itens feitos (valorEfetivo)
 * + itens pendentes (valor previsto), todos do plano e com data <= ateISO.
 */
export function projecaoAtualizada(
  plan: Plan,
  tasks: readonly Task[],
  ateISO: string,
): number {
  let balance = plan.saldo_inicial;
  for (const task of tasks) {
    if (task.plano_id !== plan.id || task.data > ateISO || !hasValue(task)) continue;
    const valor = task.feito ? (valorEfetivo(task) ?? 0) : task.valor;
    balance += task.tipo === "entrada" ? valor : -valor;
  }
  return roundMoney(balance);
}

/**
 * Economia total: soma de (valor − valor_pago) dos itens de SAÍDA feitos em que
 * valor_pago < valor. Entradas ficam de fora.
 */
export function economiaTotal(tasks: readonly Task[]): number {
  let total = 0;
  for (const task of tasks) {
    if (
      !task.feito ||
      task.tipo !== "saida" ||
      task.valor === null ||
      task.valor_pago === null ||
      task.valor_pago === undefined
    ) {
      continue;
    }
    if (task.valor_pago < task.valor) total += task.valor - task.valor_pago;
  }
  return roundMoney(total);
}

/** Soma realizada (entradas − saídas, valorEfetivo) dos itens FEITOS com valor. */
export function somaRealizada(tasks: readonly Task[]): number {
  let total = 0;
  for (const task of tasks) {
    if (!task.feito || !hasValue(task)) continue;
    const valor = valorEfetivo(task) ?? 0;
    total += task.tipo === "entrada" ? valor : -valor;
  }
  return roundMoney(total);
}

/** Há ao menos um item feito com valor? */
export function hasFeitoComValor(tasks: readonly Task[]): boolean {
  return tasks.some((task) => task.feito && hasValue(task));
}

/* -------------------------------- Progresso ------------------------------- */

export function planProgress(tasks: readonly Task[]): { done: number; total: number } {
  let done = 0;
  for (const task of tasks) {
    if (task.feito) done += 1;
  }
  return { done, total: tasks.length };
}

/** Dias até data_fim (0 = hoje, negativo = encerrado). null sem data final. */
export function daysRemaining(dataFim: string | null, today: string): number | null {
  if (!dataFim) return null;
  return diffDaysISO(today, dataFim);
}

/** "Faltam 49 dias", "Falta 1 dia", "Termina hoje" ou "Encerrado". null sem data final. */
export function countdownLabel(dataFim: string | null, today: string): string | null {
  const days = daysRemaining(dataFim, today);
  if (days === null) return null;
  if (days < 0) return "Encerrado";
  if (days === 0) return "Termina hoje";
  if (days === 1) return "Falta 1 dia";
  return `Faltam ${days} dias`;
}

export function isPlanEnded(plan: Plan, today: string): boolean {
  const days = daysRemaining(plan.data_fim, today);
  return days !== null && days < 0;
}

/* ---------------------------- Saldo projetado ----------------------------- */

/**
 * Saldo projetado até uma data (inclusive): saldo_inicial + entradas − saídas de
 * TODAS as tarefas do plano com data <= until. Só entram tarefas com valor.
 */
export function projectedBalance(
  plan: Plan,
  tasks: readonly Task[],
  until: string,
): number {
  let balance = plan.saldo_inicial;
  for (const task of tasks) {
    if (task.plano_id !== plan.id || task.data > until || !hasValue(task)) continue;
    balance += task.tipo === "entrada" ? task.valor : -task.valor;
  }
  return roundMoney(balance);
}

/** Acumulado por plano, ordenado por data, para consultar saldos sem varrer tudo. */
export type PlanLedger = Map<string, { dates: string[]; cumulative: number[] }>;

export function buildLedger(plans: readonly Plan[], tasks: readonly Task[]): PlanLedger {
  const byPlan = new Map<string, Task[]>();
  for (const plan of plans) byPlan.set(plan.id, []);
  for (const task of tasks) {
    if (task.plano_id && hasValue(task)) byPlan.get(task.plano_id)?.push(task);
  }
  const ledger: PlanLedger = new Map();
  for (const plan of plans) {
    const own = (byPlan.get(plan.id) ?? []).sort((a, b) =>
      a.data < b.data ? -1 : a.data > b.data ? 1 : 0,
    );
    const dates: string[] = [];
    const cumulative: number[] = [];
    let running = plan.saldo_inicial;
    for (const task of own) {
      running = roundMoney(running + (task.tipo === "entrada" ? task.valor! : -task.valor!));
      dates.push(task.data);
      cumulative.push(running);
    }
    ledger.set(plan.id, { dates, cumulative });
  }
  return ledger;
}

/** Mesmo resultado de projectedBalance, usando o acumulado (busca binária). */
export function ledgerBalance(ledger: PlanLedger, plan: Plan, until: string): number {
  const entry = ledger.get(plan.id);
  if (!entry || entry.dates.length === 0) return roundMoney(plan.saldo_inicial);
  let low = 0;
  let high = entry.dates.length; // primeiro índice com data > until
  while (low < high) {
    const mid = (low + high) >> 1;
    if (entry.dates[mid] <= until) low = mid + 1;
    else high = mid;
  }
  return low === 0 ? roundMoney(plan.saldo_inicial) : entry.cumulative[low - 1];
}

export type PlanProjection = { plan: Plan; saldo: number };

/**
 * Um saldo projetado (até `until`) para cada plano que tem item com valor em
 * `windowTasks`. Mantém a ordem de `plans`.
 */
export function projectionsForRange(
  plans: readonly Plan[],
  ledger: PlanLedger,
  windowTasks: readonly Task[],
  until: string,
): PlanProjection[] {
  const ids = new Set<string>();
  for (const task of windowTasks) {
    if (task.plano_id && hasValue(task)) ids.add(task.plano_id);
  }
  return plans
    .filter((plan) => ids.has(plan.id))
    .map((plan) => ({ plan, saldo: ledgerBalance(ledger, plan, until) }));
}

/* ------------------------------- Agrupamento ------------------------------ */

export type WeekGroup<T extends { data: string }> = {
  weekStart: string;
  weekEnd: string;
  tasks: T[];
  days: [string, T[]][];
};

/** Agrupa por semana (segunda a domingo) e, dentro dela, por dia. Entrada ordenada por data. */
export function groupByWeek<T extends { data: string }>(tasks: readonly T[]): WeekGroup<T>[] {
  const weeks = new Map<string, WeekGroup<T>>();
  for (const task of tasks) {
    const weekStart = startOfWeekISO(task.data);
    let week = weeks.get(weekStart);
    if (!week) {
      week = { weekStart, weekEnd: endOfWeekISO(task.data), tasks: [], days: [] };
      weeks.set(weekStart, week);
    }
    week.tasks.push(task);
    const last = week.days[week.days.length - 1];
    if (last && last[0] === task.data) last[1].push(task);
    else week.days.push([task.data, [task]]);
  }
  return [...weeks.values()].sort((a, b) =>
    a.weekStart < b.weekStart ? -1 : a.weekStart > b.weekStart ? 1 : 0,
  );
}

/** Ordem de exibição dos planos: ativos primeiro (data final mais próxima), encerrados depois. */
export function sortPlansForDisplay(plans: readonly Plan[], today: string): Plan[] {
  return [...plans].sort((a, b) => {
    const endedA = isPlanEnded(a, today) ? 1 : 0;
    const endedB = isPlanEnded(b, today) ? 1 : 0;
    if (endedA !== endedB) return endedA - endedB;
    const endA = a.data_fim ?? "9999-12-31";
    const endB = b.data_fim ?? "9999-12-31";
    if (endA !== endB) return endA < endB ? -1 : 1;
    return a.nome.localeCompare(b.nome, "pt-BR");
  });
}

