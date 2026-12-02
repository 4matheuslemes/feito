/** Geração e entrega local de arquivos de exportação (JSON e CSV). Sem rede. */

import { roundMoney } from "./money";
import type {
  Checkin,
  Etiqueta,
  Habito,
  Limite,
  Parcelamento,
  Plan,
  Recorrencia,
  RegistroHabito,
  Sonho,
  Task,
} from "./types";

export type ExportStoreData = {
  tarefas: readonly Task[];
  planos: readonly Plan[];
  etiquetas: readonly Etiqueta[];
  habitos: readonly Habito[];
  habito_registros: readonly RegistroHabito[];
  recorrencias: readonly Recorrencia[];
  parcelamentos: readonly Parcelamento[];
  checkins: readonly Checkin[];
  limites: readonly Limite[];
  sonhos: readonly Sonho[];
};

export type ExportJsonPayload = {
  versao: 1;
  exportado_em: string;
  tarefas: readonly Task[];
  planos: readonly Plan[];
  etiquetas: readonly Etiqueta[];
  habitos: readonly Habito[];
  habito_registros: readonly RegistroHabito[];
  recorrencias: readonly Recorrencia[];
  parcelamentos: readonly Parcelamento[];
  checkins: readonly Checkin[];
  limites: readonly Limite[];
  sonhos: readonly Sonho[];
};

/** Gera o JSON completo do store (versão 1, indentação de 2 espaços). */
export function buildExportJson(
  data: ExportStoreData,
  exportedAtISO = new Date().toISOString(),
): string {
  const payload: ExportJsonPayload = {
    versao: 1,
    exportado_em: exportedAtISO,
    tarefas: data.tarefas,
    planos: data.planos,
    etiquetas: data.etiquetas,
    habitos: data.habitos,
    habito_registros: data.habito_registros,
    recorrencias: data.recorrencias,
    parcelamentos: data.parcelamentos,
    checkins: data.checkins,
    limites: data.limites,
    sonhos: data.sonhos,
  };
  return JSON.stringify(payload, null, 2);
}

/** Formata valor numérico com vírgula decimal para Excel em português (ex.: "350,00"). */
function formatDecimalPT(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "";
  }
  return roundMoney(value).toFixed(2).replace(".", ",");
}

/** Escapa uma célula CSV com aspas duplas (dobrando aspas internas). */
function escapeCsvCell(value: string, alwaysQuote = false): string {
  if (value === "" && !alwaysQuote) return "";
  if (alwaysQuote || /[;"\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

const CSV_COLUMNS = [
  "data",
  "titulo",
  "feito",
  "valor",
  "tipo",
  "valor_pago",
  "plano",
  "etiqueta",
  "parcelamento",
  "recorrencia",
] as const;

/**
 * Gera o CSV de itens com BOM UTF-8 (\uFEFF), separador `;`, aspas duplas com escape,
 * decimais com vírgula e ordenação por data.
 */
export function buildTasksCsv(
  tarefas: readonly Task[],
  planos: readonly Plan[],
  etiquetas: readonly Etiqueta[],
  parcelamentos: readonly Parcelamento[],
): string {
  const planoPorId = new Map<string, string>();
  for (const p of planos) planoPorId.set(p.id, p.nome);

  const etiquetaPorId = new Map<string, string>();
  for (const e of etiquetas) etiquetaPorId.set(e.id, e.nome);

  const parcelamentoPorId = new Map<string, string>();
  for (const parc of parcelamentos) parcelamentoPorId.set(parc.id, parc.titulo);

  const sorted = [...tarefas].sort((a, b) => {
    if (a.data !== b.data) return a.data < b.data ? -1 : 1;
    const byTitle = a.titulo.localeCompare(b.titulo, "pt-BR");
    if (byTitle !== 0) return byTitle;
    return a.id.localeCompare(b.id);
  });

  const header = CSV_COLUMNS.join(";");
  const lines: string[] = [header];

  for (const task of sorted) {
    const planoNome = task.plano_id ? (planoPorId.get(task.plano_id) ?? "") : "";
    const etiquetaNome = task.etiqueta_id
      ? (etiquetaPorId.get(task.etiqueta_id) ?? "")
      : "";
    const parcelamentoNome = task.parcelamento_id
      ? (parcelamentoPorId.get(task.parcelamento_id) ?? "")
      : "";
    const isRecorrencia = task.recorrencia_id ? "sim" : "não";

    const row = [
      escapeCsvCell(task.data),
      escapeCsvCell(task.titulo, true),
      escapeCsvCell(task.feito ? "sim" : "não"),
      escapeCsvCell(formatDecimalPT(task.valor)),
      escapeCsvCell(task.tipo ?? ""),
      escapeCsvCell(formatDecimalPT(task.valor_pago)),
      escapeCsvCell(planoNome, planoNome.length > 0),
      escapeCsvCell(etiquetaNome, etiquetaNome.length > 0),
      escapeCsvCell(parcelamentoNome, parcelamentoNome.length > 0),
      escapeCsvCell(isRecorrencia),
    ].join(";");

    lines.push(row);
  }

  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

/**
 * Entrega o arquivo no navegador:
 * - Se for iOS (ou dispositivo móvel compatível com Web Share de arquivos) e
 *   `navigator.canShare({ files })` for verdadeiro, usa `navigator.share`.
 * - Caso contrário, inicia download direto via `Blob` e `<a download>`.
 * - Retorna `"shared" | "downloaded" | "aborted"`.
 */
export async function deliverExportFile(
  content: string,
  filename: string,
  mimeType: string,
): Promise<"shared" | "downloaded" | "aborted"> {
  const blob = new Blob([content], { type: mimeType });

  if (typeof navigator !== "undefined") {
    const ua = navigator.userAgent || "";
    const isIOS =
      /iPhone|iPad|iPod/i.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

    if (
      isIOS &&
      typeof File !== "undefined" &&
      typeof navigator.canShare === "function" &&
      typeof navigator.share === "function"
    ) {
      try {
        const file = new File([blob], filename, { type: mimeType });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: filename });
          return "shared";
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return "aborted";
        }
        throw err;
      }
    }
  }

  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return "downloaded";
}
