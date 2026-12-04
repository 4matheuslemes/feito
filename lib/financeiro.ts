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

export type FinContaFixaInput = {
  titulo: string;
  tipo: FinTipo;
  valor: number;
  categoria?: string | null;
  dia_vencimento: number;
  data_inicio: string;
  data_fim?: string | null;
  ativo?: boolean;
};

export type FinContaFixaEdit = Partial<FinContaFixaInput>;

export type FinFinanciamentoInput = {
  titulo: string;
  categoria?: string | null;
  valor_parcela: number;
  total_parcelas: number;
  numero_inicial?: number;
  dia_vencimento: number;
  data_inicial: string;
  ativo?: boolean;
};

export type FinFinanciamentoEdit = Partial<{
  titulo: string;
  categoria: string | null;
  valor_parcela: number;
  total_parcelas: number;
  dia_vencimento: number;
  ativo: boolean;
}>;

export type FinCompetenciaGerada = {
  competencia: string;
  data: string;
};

export type ResumoContasFixasFin = {
  ativas: number;
  pausadas: number;
  entradasMensais: number;
  saidasMensais: number;
  saldoMensal: number;
};

export type ResumoFinanciamentoFin = {
  parcelasPagas: number;
  parcelasPendentes: number;
  totalGeradas: number;
  valorPago: number;
  valorRestante: number;
  economia: number;
  quitado: boolean;
  proximaParcela: FinLancamento | null;
};

export type ResumoGeralFinanciamentosFin = {
  ativos: number;
  quitados: number;
  totalRestante: number;
  parcelaMensalAtiva: number;
  economiaTotal: number;
};

export const FIN_MAX_PARCELAS = 420;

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

/* ----------------------------- Contas fixas ------------------------------ */

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Ajusta o dia de vencimento para meses mais curtos (`mes` de 1 a 12).
 * Ex.: dia 31 -> 30 em abril, 28 em fevereiro comum, 29 em fevereiro bissexto.
 */
export function diaEfetivoFin(ano: number, mes: number, dia: number): number {
  const ultimoDia = new Date(ano, mes, 0).getDate();
  const inteiro = Number.isFinite(dia) ? Math.trunc(dia) : 1;
  return Math.max(1, Math.min(inteiro, ultimoDia));
}

/**
 * Gera todas as competências (`YYYY-MM`) e datas de vencimento (`YYYY-MM-DD`) de uma
 * conta fixa dentro da janela inclusiva `[ymInicio, ymFim]`, respeitando `ativo`,
 * `data_inicio` e `data_fim` (ambas inclusivas).
 */
export function competenciasParaGerar(
  conta: Pick<FinContaFixa, "ativo" | "dia_vencimento" | "data_inicio" | "data_fim">,
  ymInicio: string,
  ymFim: string,
): FinCompetenciaGerada[] {
  if (!conta.ativo || !ymInicio || !ymFim || ymInicio > ymFim) {
    return [];
  }

  const resultado: FinCompetenciaGerada[] = [];
  let cursor = ymInicio;
  let guard = 0;

  while (cursor <= ymFim && guard < 1200) {
    const ano = Number(cursor.slice(0, 4));
    const mes = Number(cursor.slice(5, 7));
    if (!Number.isFinite(ano) || !Number.isFinite(mes) || mes < 1 || mes > 12) {
      break;
    }

    const dia = diaEfetivoFin(ano, mes, conta.dia_vencimento);
    const data = `${ano}-${pad2(mes)}-${pad2(dia)}`;

    const depoisDoInicio = !conta.data_inicio || data >= conta.data_inicio;
    const antesDoFim = !conta.data_fim || data <= conta.data_fim;

    if (depoisDoInicio && antesDoFim) {
      resultado.push({ competencia: cursor, data });
    }

    cursor = addMonthsFinYM(cursor, 1);
    guard += 1;
  }

  return resultado;
}

/**
 * Calcula a próxima data de vencimento (`YYYY-MM-DD`) de uma conta fixa a partir de `todayISO`.
 * Retorna `null` se a conta estiver pausada ou encerrada antes de `todayISO`.
 */
export function proximaCompetenciaConta(
  conta: Pick<FinContaFixa, "ativo" | "dia_vencimento" | "data_inicio" | "data_fim">,
  todayISO: string,
): string | null {
  if (!conta.ativo || !todayISO) return null;
  const baseISO =
    conta.data_inicio && conta.data_inicio > todayISO
      ? conta.data_inicio
      : todayISO;
  if (conta.data_fim && conta.data_fim < baseISO) return null;

  const ymBase = baseISO.slice(0, 7);
  const candidatas = competenciasParaGerar(
    conta,
    ymBase,
    addMonthsFinYM(ymBase, 1),
  );
  const proxima = candidatas.find((item) => item.data >= baseISO);
  return proxima?.data ?? null;
}

/** Soma mensal das contas fixas ativas (entradas, saídas e saldo líquido mensal). */
export function resumoContasFixasFin(
  contasFixas: readonly FinContaFixa[],
): ResumoContasFixasFin {
  let ativas = 0;
  let pausadas = 0;
  let entradasMensais = 0;
  let saidasMensais = 0;

  for (const conta of contasFixas) {
    if (!conta.ativo) {
      pausadas += 1;
      continue;
    }
    ativas += 1;
    const valor = roundMoney(conta.valor);
    if (conta.tipo === "entrada") {
      entradasMensais = roundMoney(entradasMensais + valor);
    } else {
      saidasMensais = roundMoney(saidasMensais + valor);
    }
  }

  return {
    ativas,
    pausadas,
    entradasMensais,
    saidasMensais,
    saldoMensal: roundMoney(entradasMensais - saidasMensais),
  };
}

/* --------------------- Financiamentos e parcelamentos -------------------- */

/** Título padrão da parcela: `"Título (N/total)"`. */
export function tituloParcelaFin(
  titulo: string,
  numero: number,
  total: number,
): string {
  return `${titulo.trim()} (${numero}/${total})`;
}

/** Data ajustada por `diaEfetivoFin` da parcela `numero` a partir do mês de `data_inicial`. */
export function dataParcelaFin(
  fin: Pick<FinFinanciamento, "data_inicial" | "numero_inicial" | "dia_vencimento">,
  numero: number,
  diaOverride?: number,
): string {
  const ymInicial = fin.data_inicial.slice(0, 7);
  const offset = numero - fin.numero_inicial;
  const ym = addMonthsFinYM(ymInicial, offset);
  const ano = Number(ym.slice(0, 4));
  const mes = Number(ym.slice(5, 7));
  const dia = diaEfetivoFin(ano, mes, diaOverride ?? fin.dia_vencimento);
  return `${ano}-${pad2(mes)}-${pad2(dia)}`;
}

/**
 * Gera os lançamentos das parcelas de `numero_inicial` até `total_parcelas` (limite `1..420`).
 */
export function gerarParcelasFin(
  fin: Pick<
    FinFinanciamento,
    | "id"
    | "titulo"
    | "categoria"
    | "valor_parcela"
    | "total_parcelas"
    | "numero_inicial"
    | "dia_vencimento"
    | "data_inicial"
  >,
): FinLancamentoInput[] {
  const total = Math.max(
    1,
    Math.min(FIN_MAX_PARCELAS, Math.trunc(fin.total_parcelas)),
  );
  const inicio = Math.max(1, Math.min(total, Math.trunc(fin.numero_inicial)));
  const valor = roundMoney(fin.valor_parcela);
  const categoria = fin.categoria?.trim() || "Financiamento";

  const parcelas: FinLancamentoInput[] = [];
  for (let n = inicio; n <= total; n += 1) {
    parcelas.push({
      titulo: tituloParcelaFin(fin.titulo, n, total),
      tipo: "saida",
      valor,
      data: dataParcelaFin(
        {
          data_inicial: fin.data_inicial,
          numero_inicial: inicio,
          dia_vencimento: fin.dia_vencimento,
        },
        n,
      ),
      pago: false,
      pago_em: null,
      valor_pago: null,
      categoria,
      observacao: null,
      competencia: null,
      conta_fixa_id: null,
      financiamento_id: fin.id,
      parcela_numero: n,
    });
  }

  return parcelas;
}

/** Menor `total_parcelas` válido na edição: `max(1, numero_inicial, maiorParcelaPaga)`. */
export function totalMinimoFinanciamento(
  fin: Pick<FinFinanciamento, "id" | "numero_inicial">,
  lancamentos: readonly FinLancamento[],
): number {
  let maiorPaga = 0;
  for (const item of lancamentos) {
    if (
      item.financiamento_id === fin.id &&
      item.pago &&
      item.parcela_numero !== null &&
      item.parcela_numero > maiorPaga
    ) {
      maiorPaga = item.parcela_numero;
    }
  }
  return Math.max(1, Math.trunc(fin.numero_inicial), maiorPaga);
}

/**
 * Resume um financiamento/parcelamento a partir dos lançamentos vinculados a ele.
 */
export function resumoFinanciamento(
  fin: FinFinanciamento,
  lancamentos: readonly FinLancamento[],
): ResumoFinanciamentoFin {
  const vinculados = lancamentos.filter(
    (item) => item.financiamento_id === fin.id,
  );
  const pagas = vinculados.filter((item) => item.pago);
  const pendentes = vinculados.filter((item) => !item.pago);

  let valorPago = 0;
  let economia = 0;
  for (const item of pagas) {
    const efetivo = valorEfetivoFin(item);
    valorPago = roundMoney(valorPago + efetivo);
    if (item.tipo === "saida" && efetivo < item.valor) {
      economia = roundMoney(economia + (item.valor - efetivo));
    }
  }

  const quitadoPorCampo = fin.quitado_em !== null;
  const todasPagas = vinculados.length > 0 && pendentes.length === 0;
  const quitado = quitadoPorCampo || todasPagas;

  let valorRestante = 0;
  let proximaParcela: FinLancamento | null = null;

  if (!quitado) {
    const pendentesOrdenadas = [...pendentes].sort((a, b) => {
      if (a.data !== b.data) return a.data < b.data ? -1 : 1;
      const na = a.parcela_numero ?? Number.MAX_SAFE_INTEGER;
      const nb = b.parcela_numero ?? Number.MAX_SAFE_INTEGER;
      if (na !== nb) return na - nb;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
    for (const item of pendentesOrdenadas) {
      valorRestante = roundMoney(valorRestante + roundMoney(item.valor));
    }
    proximaParcela = pendentesOrdenadas[0] ?? null;
  }

  return {
    parcelasPagas: pagas.length,
    parcelasPendentes: quitado ? 0 : pendentes.length,
    totalGeradas: vinculados.length,
    valorPago,
    valorRestante,
    economia,
    quitado,
    proximaParcela,
  };
}

/** Resume todos os financiamentos/parcelamentos do usuário. */
export function resumoGeralFinanciamentos(
  financiamentos: readonly FinFinanciamento[],
  lancamentos: readonly FinLancamento[],
): ResumoGeralFinanciamentosFin {
  let ativos = 0;
  let quitados = 0;
  let totalRestante = 0;
  let parcelaMensalAtiva = 0;
  let economiaTotal = 0;

  for (const fin of financiamentos) {
    const resumo = resumoFinanciamento(fin, lancamentos);
    economiaTotal = roundMoney(economiaTotal + resumo.economia);

    if (resumo.quitado) {
      quitados += 1;
    } else if (fin.ativo) {
      ativos += 1;
      totalRestante = roundMoney(totalRestante + resumo.valorRestante);
      parcelaMensalAtiva = roundMoney(
        parcelaMensalAtiva + roundMoney(fin.valor_parcela),
      );
    }
  }

  return {
    ativos,
    quitados,
    totalRestante,
    parcelaMensalAtiva,
    economiaTotal,
  };
}
