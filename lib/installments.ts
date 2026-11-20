/** Parcelamentos e dívidas. Funções puras, sem React. */

import { roundMoney } from "./money";
import type { Parcelamento, Task } from "./types";

/* ------------------------------- Mapeamento ------------------------------- */

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : null;
}

function toStringOrNull(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = toNumber(value);
  if (num === null) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

/** Converte uma linha de public.parcelamentos (numeric pode vir como string) em Parcelamento. */
export function mapParcelamentoRow(row: Record<string, unknown>): Parcelamento {
  return {
    id: String(row.id),
    titulo: String(row.titulo ?? ""),
    valor_parcela: toNumber(row.valor_parcela) ?? 0,
    total_parcelas: clampInt(row.total_parcelas, 1, 120, 1),
    numero_inicial: clampInt(row.numero_inicial, 1, 120, 1),
    data_inicial: String(row.data_inicial ?? ""),
    dia_do_mes: clampInt(row.dia_do_mes, 1, 31, 1),
    plano_id: toStringOrNull(row.plano_id),
    etiqueta_id: toStringOrNull(row.etiqueta_id),
    ativo: row.ativo !== false,
    quitado_em: toStringOrNull(row.quitado_em),
    valor_quitacao: toNumber(row.valor_quitacao),
    criado_em: typeof row.criado_em === "string" ? row.criado_em : undefined,
  };
}

/* ----------------------------- Helpers de data ---------------------------- */

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Último dia do mês (mes de 1 a 12) limitando o dia pedido. */
function diaLimitado(ano: number, mes: number, dia: number): number {
  const ultimo = new Date(ano, mes, 0).getDate();
  return Math.max(1, Math.min(Math.round(dia), ultimo));
}

export type ParcelamentoBase = Pick<
  Parcelamento,
  "valor_parcela" | "total_parcelas" | "numero_inicial" | "data_inicial" | "dia_do_mes"
>;

/**
 * Data "de calendário" da parcela N pela regra mensal: mês de `data_inicial` mais
 * (N − numero_inicial) meses, no `dia` (padrão `dia_do_mes`), limitado ao último dia do mês.
 * Usada para reagendar as parcelas pendentes quando o dia do mês muda.
 */
export function dataMensalDaParcela(
  parc: ParcelamentoBase,
  numero: number,
  dia: number = parc.dia_do_mes,
): string {
  const ano0 = Number(parc.data_inicial.slice(0, 4));
  const mes0 = Number(parc.data_inicial.slice(5, 7));
  const offset = numero - parc.numero_inicial;
  const indice = ano0 * 12 + (mes0 - 1) + offset;
  const ano = Math.floor(indice / 12);
  const mes = (indice % 12) + 1;
  return `${ano}-${pad2(mes)}-${pad2(diaLimitado(ano, mes, dia))}`;
}

/**
 * Data da parcela de número N. A parcela `numero_inicial` cai em `data_inicial`;
 * as seguintes, mês a mês, no `dia_do_mes`, limitado ao último dia de cada mês.
 */
export function dataDaParcela(parc: ParcelamentoBase, numero: number): string {
  if (numero === parc.numero_inicial) return parc.data_inicial;
  return dataMensalDaParcela(parc, numero);
}

export type ParcelaGerada = { numero: number; data: string; valor: number };

/** Parcelas de `numero_inicial` até `total_parcelas`. */
export function gerarParcelas(parc: ParcelamentoBase): ParcelaGerada[] {
  const lista: ParcelaGerada[] = [];
  for (let numero = parc.numero_inicial; numero <= parc.total_parcelas; numero += 1) {
    lista.push({
      numero,
      data: dataDaParcela(parc, numero),
      valor: parc.valor_parcela,
    });
  }
  return lista;
}

/** "tituloDaParcela" e datas -> texto: "30/11/2026". */
export function formatDataCompleta(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

/** "Título (N/total)", ou só o título quando total = 1. */
export function tituloDaParcela(titulo: string, numero: number, total: number): string {
  return total === 1 ? titulo : `${titulo} (${numero}/${total})`;
}

/* --------------------------------- Resumo --------------------------------- */

export type ProximaParcela = { numero: number; data: string; valor: number };

export type ResumoParcelamento = {
  pagas: number;
  restantes: number;
  valorRestante: number;
  proxima: ProximaParcela | null;
  ultimaData: string | null;
  quitado: boolean;
  progresso: number;
  /** Data da quitação antecipada (parcelamento com `quitado_em`), senão null. */
  quitadoEm: string | null;
  /** Total pago na quitação antecipada. */
  pagou: number | null;
  /** Valor previsto das parcelas que a quitação substituiu (para mostrar a economia). */
  previsto: number | null;
};

/** Itens (tarefas) que pertencem ao parcelamento. */
export function itensDoParcelamento(
  parcelamentoId: string,
  itens: readonly Task[],
): Task[] {
  return itens.filter(
    (item) => item.parcelamento_id === parcelamentoId && item.parcela_numero != null,
  );
}

export function resumo(
  parc: Pick<Parcelamento, "id" | "quitado_em" | "valor_quitacao"> & ParcelamentoBase,
  itens: readonly Task[],
): ResumoParcelamento {
  const doParc = itensDoParcelamento(parc.id, itens);

  // Quitado de uma vez: nada a pagar, nada restante.
  if (parc.quitado_em) {
    const quitacao = doParc.find((item) => item.feito && item.titulo.endsWith("(quitação)"));
    return {
      pagas: parc.total_parcelas,
      restantes: 0,
      valorRestante: 0,
      proxima: null,
      ultimaData: parc.quitado_em,
      quitado: true,
      progresso: 1,
      quitadoEm: parc.quitado_em,
      pagou: parc.valor_quitacao ?? null,
      previsto: quitacao?.valor ?? null,
    };
  }
  const porNumero = new Map<number, Task>();
  for (const item of doParc) {
    if (item.parcela_numero == null) continue;
    const atual = porNumero.get(item.parcela_numero);
    // Em duplicidade, uma parcela marcada como paga prevalece.
    if (!atual || (!atual.feito && item.feito)) porNumero.set(item.parcela_numero, item);
  }

  const pagasItens = doParc.filter((item) => item.feito).length;
  const pagas = Math.min(
    parc.total_parcelas,
    Math.max(0, parc.numero_inicial - 1) + pagasItens,
  );
  const restantes = Math.max(0, parc.total_parcelas - pagas);

  let valorRestante = 0;
  let proxima: ProximaParcela | null = null;
  let ultimaData: string | null = null;

  for (let numero = parc.numero_inicial; numero <= parc.total_parcelas; numero += 1) {
    const item = porNumero.get(numero);
    const data = item?.data || dataDaParcela(parc, numero);
    if (ultimaData === null || data > ultimaData) ultimaData = data;
    if (item?.feito) continue;
    const valor = item?.valor ?? parc.valor_parcela;
    valorRestante += valor;
    if (proxima === null || data < proxima.data) {
      proxima = { numero, data, valor };
    }
  }
  // Itens fora do intervalo gerado também contam para a última data.
  for (const item of doParc) {
    if (item.data && (ultimaData === null || item.data > ultimaData)) {
      ultimaData = item.data;
    }
  }

  const quitado = restantes === 0;
  return {
    pagas,
    restantes,
    valorRestante: quitado ? 0 : roundMoney(valorRestante),
    proxima: quitado ? null : proxima,
    ultimaData,
    quitado,
    progresso: parc.total_parcelas > 0 ? Math.min(1, pagas / parc.total_parcelas) : 0,
    quitadoEm: null,
    pagou: null,
    previsto: null,
  };
}

export type TotalGeral = {
  totalDevido: number;
  parcelasRestantes: number;
  quantidade: number;
};

/** Soma das dívidas dos parcelamentos ativos e não quitados. */
export function totalGeral(
  parcelamentos: readonly Parcelamento[],
  itens: readonly Task[],
): TotalGeral {
  let totalDevido = 0;
  let parcelasRestantes = 0;
  let quantidade = 0;
  for (const parc of parcelamentos) {
    if (!parc.ativo) continue;
    const r = resumo(parc, itens);
    if (r.quitado) continue;
    totalDevido += r.valorRestante;
    parcelasRestantes += r.restantes;
    quantidade += 1;
  }
  return { totalDevido: roundMoney(totalDevido), parcelasRestantes, quantidade };
}

/** Menor total permitido: não pode ficar abaixo da maior parcela já paga nem do número inicial. */
export function totalMinimo(
  parc: Pick<Parcelamento, "id" | "numero_inicial">,
  itens: readonly Task[],
): number {
  let maiorPaga = 0;
  for (const item of itensDoParcelamento(parc.id, itens)) {
    if (item.feito && item.parcela_numero != null && item.parcela_numero > maiorPaga) {
      maiorPaga = item.parcela_numero;
    }
  }
  return Math.max(1, parc.numero_inicial, maiorPaga);
}
