/** Domínio puro do módulo Financeiro (/financeiro). Sem React. */

import { roundMoney } from "./money";

export type FinTipo = "entrada" | "saida";

export type FinConfig = {
  user_id: string;
  saldo_inicial: number;
  atualizado_em?: string;
};

export type FinContaFixa = {
  id: string;
  user_id?: string;
  titulo: string;
  tipo: FinTipo;
  valor: number;
  categoria: string | null;
  dia_vencimento: number;
  data_inicio: string;
  data_fim: string | null;
  ativo: boolean;
  criado_em?: string;
};

export type FinFinanciamento = {
  id: string;
  user_id?: string;
  titulo: string;
  categoria: string | null;
  valor_parcela: number;
  total_parcelas: number;
  numero_inicial: number;
  dia_vencimento: number;
  data_inicial: string;
  ativo: boolean;
  quitado_em: string | null;
  valor_quitacao: number | null;
  criado_em?: string;
};

export type FinLancamento = {
  id: string;
  user_id?: string;
  titulo: string;
  tipo: FinTipo;
  valor: number;
  valor_pago: number | null;
  data: string;
  pago: boolean;
  pago_em: string | null;
  categoria: string | null;
  observacao: string | null;
  competencia: string | null;
  conta_fixa_id: string | null;
  financiamento_id: string | null;
  parcela_numero: number | null;
  criado_em?: string;
};

export type FinLancamentoInput = {
  titulo: string;
  tipo: FinTipo;
  valor: number;
  data: string;
  pago?: boolean;
  pago_em?: string | null;
  valor_pago?: number | null;
  categoria?: string | null;
  observacao?: string | null;
  competencia?: string | null;
  conta_fixa_id?: string | null;
  financiamento_id?: string | null;
  parcela_numero?: number | null;
};

export type FinLancamentoEdit = Partial<FinLancamentoInput>;

export type SaldoAcumulado = {
  saldoInicial: number;
  entradasPagas: number;
  saidasPagas: number;
  entradasAcumuladas: number;
  saidasAcumuladas: number;
  saldoRealAtual: number;
  saldoAposTudo: number;
};

export type ResumoMesFin = {
  entradasTotal: number;
  entradasPagas: number;
  entradasPendentes: number;
  saidasTotal: number;
  saidasPagas: number;
  saidasPendentes: number;
  resultadoMes: number;
  resultadoRealizadoMes: number;
  contagemTotal: number;
  contagemPendentes: number;
};

export type GastoCategoria = {
  categoria: string;
  total: number;
  pago: number;
  pendente: number;
  percentual: number;
  quantidade: number;
};

export type PontoMesFin = {
  ym: string;
  labelCurto: string;
  entradas: number;
  saidas: number;
  saldo: number;
};

export type FinFiltros = {
  tipo: "todos" | FinTipo;
  status: "todos" | "pago" | "pendente";
  busca: string;
};

export const FIN_CATEGORIAS_SUGERIDAS = [
  "Moradia",
  "Alimentação",
  "Transporte",
  "Financiamento",
  "Contas",
  "Saúde",
  "Lazer",
  "Educação",
  "Salário",
  "Renda extra",
  "Outros",
] as const;

/* ---------------------------- Helpers de mês ----------------------------- */

const MESES_NOMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
] as const;

const MESES_CURTOS = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
] as const;

/** Soma `delta` meses a um mês ISO `YYYY-MM` (lida com deltas negativos e virada de ano). */
export function addMonthsFinYM(ym: string, delta: number): string {
  const ano = Number(ym.slice(0, 4));
  const mes = Number(ym.slice(5, 7));
  const total = ano * 12 + (mes - 1) + delta;
  const novoAno = Math.floor(total / 12);
  const novoMes = (((total % 12) + 12) % 12) + 1;
  return `${novoAno}-${String(novoMes).padStart(2, "0")}`;
}

/** Formata `YYYY-MM` como `"Dezembro de 2026"`. */
export function formatMonthYearFinBR(ym: string): string {
  const ano = ym.slice(0, 4);
  const idx = Number(ym.slice(5, 7)) - 1;
  const nome = MESES_NOMES[idx];
  return nome ? `${nome} de ${ano}` : ym;
}

/** Formata `YYYY-MM` como `"Dez"` (ou com ano quando necessário). */
export function formatShortMonthFinBR(ym: string): string {
  const idx = Number(ym.slice(5, 7)) - 1;
  return MESES_CURTOS[idx] ?? ym;
}

/* -------------------------- Mappers defensivos --------------------------- */

function toMoneyNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === "") return fallback;
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? roundMoney(num) : fallback;
}

function toNullableMoneyNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? roundMoney(num) : null;
}

function toIntNumber(value: unknown, fallback: number): number {
  if (value === null || value === undefined || value === "") return fallback;
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? Math.trunc(num) : fallback;
}

function toNullableIntNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? Math.trunc(num) : null;
}

function toOptionalString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function toTipo(value: unknown): FinTipo {
  return value === "entrada" ? "entrada" : "saida";
}

export function mapFinConfigRow(row: Record<string, unknown>): FinConfig {
  return {
    user_id: String(row.user_id ?? ""),
    saldo_inicial: toMoneyNumber(row.saldo_inicial, 0),
    atualizado_em:
      typeof row.atualizado_em === "string" ? row.atualizado_em : undefined,
  };
}

export function mapFinContaFixaRow(row: Record<string, unknown>): FinContaFixa {
  return {
    id: String(row.id ?? ""),
    user_id: typeof row.user_id === "string" ? row.user_id : undefined,
    titulo: String(row.titulo ?? ""),
    tipo: toTipo(row.tipo),
    valor: toMoneyNumber(row.valor, 0),
    categoria: toOptionalString(row.categoria),
    dia_vencimento: toIntNumber(row.dia_vencimento, 1),
    data_inicio: String(row.data_inicio ?? ""),
    data_fim: typeof row.data_fim === "string" ? row.data_fim : null,
    ativo: typeof row.ativo === "boolean" ? row.ativo : true,
    criado_em: typeof row.criado_em === "string" ? row.criado_em : undefined,
  };
}

export function mapFinFinanciamentoRow(
  row: Record<string, unknown>,
): FinFinanciamento {
  return {
    id: String(row.id ?? ""),
    user_id: typeof row.user_id === "string" ? row.user_id : undefined,
    titulo: String(row.titulo ?? ""),
    categoria: toOptionalString(row.categoria),
    valor_parcela: toMoneyNumber(row.valor_parcela, 0),
    total_parcelas: toIntNumber(row.total_parcelas, 1),
    numero_inicial: toIntNumber(row.numero_inicial, 1),
    dia_vencimento: toIntNumber(row.dia_vencimento, 1),
    data_inicial: String(row.data_inicial ?? ""),
    ativo: typeof row.ativo === "boolean" ? row.ativo : true,
    quitado_em: typeof row.quitado_em === "string" ? row.quitado_em : null,
    valor_quitacao: toNullableMoneyNumber(row.valor_quitacao),
    criado_em: typeof row.criado_em === "string" ? row.criado_em : undefined,
  };
}

export function mapFinLancamentoRow(
  row: Record<string, unknown>,
): FinLancamento {
  return {
    id: String(row.id ?? ""),
    user_id: typeof row.user_id === "string" ? row.user_id : undefined,
    titulo: String(row.titulo ?? ""),
    tipo: toTipo(row.tipo),
    valor: toMoneyNumber(row.valor, 0),
    valor_pago: toNullableMoneyNumber(row.valor_pago),
    data: String(row.data ?? ""),
    pago: Boolean(row.pago),
    pago_em: typeof row.pago_em === "string" ? row.pago_em : null,
    categoria: toOptionalString(row.categoria),
    observacao: toOptionalString(row.observacao),
    competencia:
      typeof row.competencia === "string" && row.competencia.trim() !== ""
        ? row.competencia.trim()
        : null,
    conta_fixa_id:
      typeof row.conta_fixa_id === "string" ? row.conta_fixa_id : null,
    financiamento_id:
      typeof row.financiamento_id === "string" ? row.financiamento_id : null,
    parcela_numero: toNullableIntNumber(row.parcela_numero),
    criado_em: typeof row.criado_em === "string" ? row.criado_em : undefined,
  };
}

/* ------------------------- Cálculos financeiros -------------------------- */

/** Se pago e com valor_pago definido, usa valor_pago; senão usa valor previsto. */
export function valorEfetivoFin(
  item: Pick<FinLancamento, "pago" | "valor" | "valor_pago">,
): number {
  if (item.pago && item.valor_pago !== null && item.valor_pago !== undefined) {
    return roundMoney(item.valor_pago);
  }
  return roundMoney(item.valor);
}

/** Retorna `YYYY-MM` baseado em `item.data` (competência do vencimento/lançamento). */
export function mesDoLancamento(item: Pick<FinLancamento, "data">): string {
  return item.data.slice(0, 7);
}

/**
 * Calcula o saldo acumulado até o fim do mês `ymLimite` (`YYYY-MM`):
 * - `saldoRealAtual`: `saldoInicial` + entradas pagas − saídas pagas até `ymLimite`.
 * - `saldoAposTudo`: `saldoInicial` + todas as entradas (pagas + pendentes) − todas as saídas até `ymLimite`.
 */
export function saldoAcumuladoAte(
  saldoInicial: number,
  lancamentos: readonly FinLancamento[],
  ymLimite: string,
): SaldoAcumulado {
  const inicial = roundMoney(saldoInicial);
  let entradasPagas = 0;
  let saidasPagas = 0;
  let entradasAcumuladas = 0;
  let saidasAcumuladas = 0;

  for (const item of lancamentos) {
    const mes = mesDoLancamento(item);
    if (!mes || mes > ymLimite) continue;
    const valor = valorEfetivoFin(item);

    if (item.tipo === "entrada") {
      entradasAcumuladas = roundMoney(entradasAcumuladas + valor);
      if (item.pago) {
        entradasPagas = roundMoney(entradasPagas + valor);
      }
    } else {
      saidasAcumuladas = roundMoney(saidasAcumuladas + valor);
      if (item.pago) {
        saidasPagas = roundMoney(saidasPagas + valor);
      }
    }
  }

  return {
    saldoInicial: inicial,
    entradasPagas,
    saidasPagas,
    entradasAcumuladas,
    saidasAcumuladas,
    saldoRealAtual: roundMoney(inicial + entradasPagas - saidasPagas),
    saldoAposTudo: roundMoney(inicial + entradasAcumuladas - saidasAcumuladas),
  };
}

/** Resume entradas, saídas, resultado e contagens para um mês específico (`YYYY-MM`). */
export function resumoMesFin(
  lancamentos: readonly FinLancamento[],
  ym: string,
): ResumoMesFin {
  let entradasTotal = 0;
  let entradasPagas = 0;
  let entradasPendentes = 0;
  let saidasTotal = 0;
  let saidasPagas = 0;
  let saidasPendentes = 0;
  let contagemTotal = 0;
  let contagemPendentes = 0;

  for (const item of lancamentos) {
    if (mesDoLancamento(item) !== ym) continue;
    contagemTotal += 1;
    if (!item.pago) contagemPendentes += 1;

    const valor = valorEfetivoFin(item);
    if (item.tipo === "entrada") {
      entradasTotal = roundMoney(entradasTotal + valor);
      if (item.pago) {
        entradasPagas = roundMoney(entradasPagas + valor);
      } else {
        entradasPendentes = roundMoney(entradasPendentes + valor);
      }
    } else {
      saidasTotal = roundMoney(saidasTotal + valor);
      if (item.pago) {
        saidasPagas = roundMoney(saidasPagas + valor);
      } else {
        saidasPendentes = roundMoney(saidasPendentes + valor);
      }
    }
  }

  return {
    entradasTotal,
    entradasPagas,
    entradasPendentes,
    saidasTotal,
    saidasPagas,
    saidasPendentes,
    resultadoMes: roundMoney(entradasTotal - saidasTotal),
    resultadoRealizadoMes: roundMoney(entradasPagas - saidasPagas),
    contagemTotal,
    contagemPendentes,
  };
}

/** Agrupa saídas do mês `ym` por categoria (ou `"Sem categoria"`), ordenado por `total` desc. */
export function gastosPorCategoria(
  lancamentos: readonly FinLancamento[],
  ym: string,
): GastoCategoria[] {
  const grupos = new Map<
    string,
    { total: number; pago: number; pendente: number; quantidade: number }
  >();
  let totalGeral = 0;

  for (const item of lancamentos) {
    if (item.tipo !== "saida" || mesDoLancamento(item) !== ym) continue;
    const categoria = item.categoria?.trim() || "Sem categoria";
    const valor = valorEfetivoFin(item);
    totalGeral = roundMoney(totalGeral + valor);

    const atual = grupos.get(categoria) ?? {
      total: 0,
      pago: 0,
      pendente: 0,
      quantidade: 0,
    };

    atual.total = roundMoney(atual.total + valor);
    if (item.pago) {
      atual.pago = roundMoney(atual.pago + valor);
    } else {
      atual.pendente = roundMoney(atual.pendente + valor);
    }
    atual.quantidade += 1;
    grupos.set(categoria, atual);
  }

  const resultado: GastoCategoria[] = [];
  for (const [categoria, grupo] of grupos.entries()) {
    resultado.push({
      categoria,
      total: grupo.total,
      pago: grupo.pago,
      pendente: grupo.pendente,
      percentual:
        totalGeral > 0 ? roundMoney((grupo.total / totalGeral) * 100) : 0,
      quantidade: grupo.quantidade,
    });
  }

  resultado.sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    return a.categoria.localeCompare(b.categoria, "pt-BR");
  });

  return resultado;
}

/** Retorna série cronológica dos últimos `quantidade` meses terminando em `ymFinal`. */
export function serieUltimosMeses(
  lancamentos: readonly FinLancamento[],
  ymFinal: string,
  quantidade = 6,
): PontoMesFin[] {
  if (quantidade <= 0) return [];

  const meses: string[] = [];
  for (let i = quantidade - 1; i >= 0; i -= 1) {
    meses.push(addMonthsFinYM(ymFinal, -i));
  }

  const porMes = new Map<string, { entradas: number; saidas: number }>();
  for (const ym of meses) {
    porMes.set(ym, { entradas: 0, saidas: 0 });
  }

  for (const item of lancamentos) {
    const ym = mesDoLancamento(item);
    const bucket = porMes.get(ym);
    if (!bucket) continue;
    const valor = valorEfetivoFin(item);
    if (item.tipo === "entrada") {
      bucket.entradas = roundMoney(bucket.entradas + valor);
    } else {
      bucket.saidas = roundMoney(bucket.saidas + valor);
    }
  }

  return meses.map((ym) => {
    const bucket = porMes.get(ym) ?? { entradas: 0, saidas: 0 };
    return {
      ym,
      labelCurto: formatShortMonthFinBR(ym),
      entradas: bucket.entradas,
      saidas: bucket.saidas,
      saldo: roundMoney(bucket.entradas - bucket.saidas),
    };
  });
}

function normalizeSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/** Filtra lançamentos por tipo, status de pagamento e busca sem acento em título, categoria e observação. */
export function filtrarLancamentos(
  lancamentos: readonly FinLancamento[],
  filtros: FinFiltros,
): FinLancamento[] {
  const query = normalizeSearch(filtros.busca.trim());

  return lancamentos.filter((item) => {
    if (filtros.tipo !== "todos" && item.tipo !== filtros.tipo) {
      return false;
    }
    if (filtros.status === "pago" && !item.pago) {
      return false;
    }
    if (filtros.status === "pendente" && item.pago) {
      return false;
    }
    if (query !== "") {
      const alvo = normalizeSearch(
        `${item.titulo} ${item.categoria ?? ""} ${item.observacao ?? ""}`,
      );
      if (!alvo.includes(query)) return false;
    }
    return true;
  });
}
