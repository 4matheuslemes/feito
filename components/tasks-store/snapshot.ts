import { CORES_ETIQUETA } from "@/lib/plans";
import { compareSonhos } from "@/lib/sonhos";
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
  SonhoEtapa,
  Task,
} from "@/lib/types";
import type { Snapshot } from "./types";

export { compareSonhos };

/** Versão do formato do snapshot: mude ao alterar os campos para invalidar cópias antigas. */
export const SNAPSHOT_VERSION = 10;
export const SNAPSHOT_PREFIX = "feito:dados:";
/** Chaves de versões anteriores (só tarefas): sempre removidas. */
export const LEGACY_SNAPSHOT_PREFIXES = ["feito:tarefas:v1:"];
export const LAST_USER_KEY = "feito:ultimo-usuario";

/* ----------------------------- Ordenação ----------------------------- */

const collator = new Intl.Collator("pt-BR");

/** Ordem do store: data, título e id (a mesma que a Agenda sempre usou). */
export function compareTasks(a: Task, b: Task): number {
  if (a.data !== b.data) return a.data < b.data ? -1 : 1;
  const byTitle = collator.compare(a.titulo, b.titulo);
  if (byTitle !== 0) return byTitle;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Planos: data final mais próxima primeiro (sem data final por último), depois nome. */
export function comparePlans(a: Plan, b: Plan): number {
  const endA = a.data_fim ?? "9999-12-31";
  const endB = b.data_fim ?? "9999-12-31";
  if (endA !== endB) return endA < endB ? -1 : 1;
  const byName = collator.compare(a.nome, b.nome);
  if (byName !== 0) return byName;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Etiquetas: ordem alfabética de nome, depois id. */
export function compareEtiquetas(a: Etiqueta, b: Etiqueta): number {
  const byName = collator.compare(a.nome, b.nome);
  if (byName !== 0) return byName;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Hábitos: ativos primeiro, depois criado_em (ou data_inicio), depois título e id. */
export function compareHabitos(a: Habito, b: Habito): number {
  if (a.ativo !== b.ativo) return a.ativo ? -1 : 1;
  const createdA = a.criado_em ?? a.data_inicio;
  const createdB = b.criado_em ?? b.data_inicio;
  if (createdA !== createdB) return createdA < createdB ? -1 : 1;
  const byTitle = collator.compare(a.titulo, b.titulo);
  if (byTitle !== 0) return byTitle;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Registros de hábito: data, habito_id e id. */
export function compareRegistros(a: RegistroHabito, b: RegistroHabito): number {
  if (a.data !== b.data) return a.data < b.data ? -1 : 1;
  if (a.habito_id !== b.habito_id) return a.habito_id < b.habito_id ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Recorrências: ativas primeiro, depois dia do mês, título e id. */
export function compareRecorrencias(a: Recorrencia, b: Recorrencia): number {
  if (a.ativo !== b.ativo) return a.ativo ? -1 : 1;
  if (a.dia_do_mes !== b.dia_do_mes) return a.dia_do_mes - b.dia_do_mes;
  const byTitle = collator.compare(a.titulo, b.titulo);
  if (byTitle !== 0) return byTitle;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Parcelamentos: ativos primeiro, depois data inicial, título e id. */
export function compareParcelamentos(a: Parcelamento, b: Parcelamento): number {
  if (a.ativo !== b.ativo) return a.ativo ? -1 : 1;
  if (a.data_inicial !== b.data_inicial) return a.data_inicial < b.data_inicial ? -1 : 1;
  const byTitle = collator.compare(a.titulo, b.titulo);
  if (byTitle !== 0) return byTitle;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Check-ins: semana_inicio mais recente primeiro, depois plano_id e id. */
export function compareCheckins(a: Checkin, b: Checkin): number {
  if (a.semana_inicio !== b.semana_inicio) {
    return a.semana_inicio > b.semana_inicio ? -1 : 1;
  }
  if (a.plano_id !== b.plano_id) return a.plano_id < b.plano_id ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function compareLimites(a: Limite, b: Limite): number {
  if (a.etiqueta_id !== b.etiqueta_id) {
    return a.etiqueta_id < b.etiqueta_id ? -1 : 1;
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/* --------------------- Igualdade e mesclagem pura --------------------- */

export function sameTask(a: Task, b: Task): boolean {
  return (
    a.id === b.id &&
    a.titulo === b.titulo &&
    a.data === b.data &&
    a.feito === b.feito &&
    a.serie_id === b.serie_id &&
    a.grupo === b.grupo &&
    a.criado_em === b.criado_em &&
    a.plano_id === b.plano_id &&
    a.etiqueta_id === b.etiqueta_id &&
    (a.recorrencia_id ?? null) === (b.recorrencia_id ?? null) &&
    (a.parcelamento_id ?? null) === (b.parcelamento_id ?? null) &&
    (a.parcela_numero ?? null) === (b.parcela_numero ?? null) &&
    (a.valor_pago ?? null) === (b.valor_pago ?? null) &&
    (a.feito_em ?? null) === (b.feito_em ?? null) &&
    a.valor === b.valor &&
    a.tipo === b.tipo
  );
}

export function samePlan(a: Plan, b: Plan): boolean {
  return (
    a.id === b.id &&
    a.nome === b.nome &&
    a.data_inicio === b.data_inicio &&
    a.data_fim === b.data_fim &&
    a.saldo_inicial === b.saldo_inicial
  );
}

export function sameEtiqueta(a: Etiqueta, b: Etiqueta): boolean {
  return (
    a.id === b.id &&
    a.nome === b.nome &&
    a.cor === b.cor &&
    a.icone === b.icone
  );
}

export function sameHabito(a: Habito, b: Habito): boolean {
  return (
    a.id === b.id &&
    a.titulo === b.titulo &&
    a.meta_semanal === b.meta_semanal &&
    a.data_inicio === b.data_inicio &&
    a.data_fim === b.data_fim &&
    a.etiqueta_id === b.etiqueta_id &&
    a.ativo === b.ativo
  );
}

export function sameRegistro(a: RegistroHabito, b: RegistroHabito): boolean {
  return a.id === b.id && a.habito_id === b.habito_id && a.data === b.data;
}

export function sameParcelamento(a: Parcelamento, b: Parcelamento): boolean {
  return (
    a.id === b.id &&
    a.titulo === b.titulo &&
    a.valor_parcela === b.valor_parcela &&
    a.total_parcelas === b.total_parcelas &&
    a.numero_inicial === b.numero_inicial &&
    a.data_inicial === b.data_inicial &&
    a.dia_do_mes === b.dia_do_mes &&
    a.plano_id === b.plano_id &&
    a.etiqueta_id === b.etiqueta_id &&
    (a.quitado_em ?? null) === (b.quitado_em ?? null) &&
    (a.valor_quitacao ?? null) === (b.valor_quitacao ?? null) &&
    a.ativo === b.ativo
  );
}

export function sameRecorrencia(a: Recorrencia, b: Recorrencia): boolean {
  return (
    a.id === b.id &&
    a.titulo === b.titulo &&
    a.dia_do_mes === b.dia_do_mes &&
    a.valor === b.valor &&
    a.tipo === b.tipo &&
    a.plano_id === b.plano_id &&
    a.etiqueta_id === b.etiqueta_id &&
    a.data_inicio === b.data_inicio &&
    a.data_fim === b.data_fim &&
    a.gerado_ate === b.gerado_ate &&
    a.ativo === b.ativo
  );
}

export function sameCheckin(a: Checkin, b: Checkin): boolean {
  return (
    a.id === b.id &&
    a.plano_id === b.plano_id &&
    a.semana_inicio === b.semana_inicio &&
    a.saldo_informado === b.saldo_informado &&
    a.saldo_projetado === b.saldo_projetado &&
    a.saldo_realizado === b.saldo_realizado &&
    (a.observacao ?? null) === (b.observacao ?? null)
  );
}

export function sameLimite(a: Limite, b: Limite): boolean {
  return (
    a.id === b.id &&
    a.etiqueta_id === b.etiqueta_id &&
    a.valor_mensal === b.valor_mensal
  );
}

export function sameSonhoEtapas(
  a: readonly SonhoEtapa[],
  b: readonly SonhoEtapa[],
): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (
      a[i].id !== b[i].id ||
      a[i].titulo !== b[i].titulo ||
      a[i].feito !== b[i].feito
    ) {
      return false;
    }
  }
  return true;
}

export function sameSonho(a: Sonho, b: Sonho): boolean {
  return (
    a.id === b.id &&
    a.titulo === b.titulo &&
    a.descricao === b.descricao &&
    a.valor_estimado === b.valor_estimado &&
    a.prazo === b.prazo &&
    a.etiqueta_id === b.etiqueta_id &&
    a.realizado === b.realizado &&
    a.realizado_em === b.realizado_em &&
    a.criado_em === b.criado_em &&
    sameSonhoEtapas(a.etapas, b.etapas)
  );
}

export function sameList<T>(a: T[], b: T[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Mescla o resultado da rede com o estado local. Ids "travados" (mutação em
 * andamento ou concluída depois do início da busca) mantêm a versão local.
 * Itens inalterados preservam a identidade do objeto (memo funciona).
 */
export function mergeById<T extends { id: string }>(
  current: T[],
  fetched: T[],
  locked: ReadonlySet<string>,
  same: (a: T, b: T) => boolean,
  compare: (a: T, b: T) => number,
): T[] {
  const currentById = new Map<string, T>();
  for (const item of current) currentById.set(item.id, item);

  const next: T[] = [];
  const seen = new Set<string>();
  for (const incoming of fetched) {
    seen.add(incoming.id);
    const local = currentById.get(incoming.id);
    if (locked.has(incoming.id)) {
      if (local) next.push(local);
      continue;
    }
    next.push(local && same(local, incoming) ? local : incoming);
  }
  for (const id of locked) {
    if (seen.has(id)) continue;
    const local = currentById.get(id);
    if (local) next.push(local);
  }

  next.sort(compare);
  return sameList(current, next) ? current : next;
}

/* ------------------------- localStorage seguro ------------------------ */

export function storageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function storageSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Cota excedida ou modo privado: segue sem cópia local.
  }
}

export function storageRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignorado de propósito.
  }
}

/** Remove snapshots de versões antigas e, opcionalmente, todos menos o do usuário informado. */
export function clearSnapshots(
  options: { keepUserId?: string; onlyLegacy?: boolean } = {},
): void {
  try {
    const keep = options.keepUserId ? SNAPSHOT_PREFIX + options.keepUserId : null;
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      if (LEGACY_SNAPSHOT_PREFIXES.some((prefix) => key.startsWith(prefix))) {
        keys.push(key);
      } else if (!options.onlyLegacy && key.startsWith(SNAPSHOT_PREFIX) && key !== keep) {
        keys.push(key);
      }
    }
    keys.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // Ignorado de propósito.
  }
}

/* ----------------------------- Type guards ---------------------------- */

export function isTaskLike(value: unknown): value is Task {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.titulo === "string" &&
    typeof row.data === "string" &&
    typeof row.feito === "boolean" &&
    (row.plano_id === null || typeof row.plano_id === "string") &&
    (row.etiqueta_id === null || typeof row.etiqueta_id === "string") &&
    (row.recorrencia_id === undefined ||
      row.recorrencia_id === null ||
      typeof row.recorrencia_id === "string") &&
    (row.valor === null || typeof row.valor === "number") &&
    (row.tipo === null || row.tipo === "entrada" || row.tipo === "saida")
  );
}

export function isPlanLike(value: unknown): value is Plan {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.nome === "string" &&
    (row.data_inicio === null || typeof row.data_inicio === "string") &&
    (row.data_fim === null || typeof row.data_fim === "string") &&
    typeof row.saldo_inicial === "number"
  );
}

export function isEtiquetaLike(value: unknown): value is Etiqueta {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.nome === "string" &&
    typeof row.cor === "string" &&
    (CORES_ETIQUETA as readonly string[]).includes(row.cor) &&
    typeof row.icone === "string"
  );
}

export function isHabitoLike(value: unknown): value is Habito {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.titulo === "string" &&
    typeof row.meta_semanal === "number" &&
    typeof row.data_inicio === "string" &&
    (row.data_fim === null || typeof row.data_fim === "string") &&
    (row.etiqueta_id === null || typeof row.etiqueta_id === "string") &&
    typeof row.ativo === "boolean"
  );
}

export function isRegistroLike(value: unknown): value is RegistroHabito {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.habito_id === "string" &&
    typeof row.data === "string"
  );
}

export function isRecorrenciaLike(value: unknown): value is Recorrencia {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.titulo === "string" &&
    typeof row.dia_do_mes === "number" &&
    (row.valor === null || typeof row.valor === "number") &&
    (row.tipo === null || row.tipo === "entrada" || row.tipo === "saida") &&
    (row.plano_id === null || typeof row.plano_id === "string") &&
    (row.etiqueta_id === null || typeof row.etiqueta_id === "string") &&
    typeof row.data_inicio === "string" &&
    (row.data_fim === null || typeof row.data_fim === "string") &&
    (row.gerado_ate === null || typeof row.gerado_ate === "string") &&
    typeof row.ativo === "boolean"
  );
}

export function isParcelamentoLike(value: unknown): value is Parcelamento {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.titulo === "string" &&
    typeof row.valor_parcela === "number" &&
    typeof row.total_parcelas === "number" &&
    typeof row.numero_inicial === "number" &&
    typeof row.data_inicial === "string" &&
    typeof row.dia_do_mes === "number" &&
    (row.plano_id === null || typeof row.plano_id === "string") &&
    (row.etiqueta_id === null || typeof row.etiqueta_id === "string") &&
    typeof row.ativo === "boolean"
  );
}

export function isCheckinLike(value: unknown): value is Checkin {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.plano_id === "string" &&
    typeof row.semana_inicio === "string" &&
    typeof row.saldo_informado === "number" &&
    typeof row.saldo_projetado === "number" &&
    typeof row.saldo_realizado === "number" &&
    (row.observacao === null || typeof row.observacao === "string")
  );
}

export function isLimiteLike(value: unknown): value is Limite {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.etiqueta_id === "string" &&
    typeof row.valor_mensal === "number"
  );
}

export function isSonhoEtapaLike(value: unknown): value is SonhoEtapa {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    row.id.trim() !== "" &&
    typeof row.titulo === "string" &&
    row.titulo.trim() !== "" &&
    typeof row.feito === "boolean"
  );
}

export function isSonhoLike(value: unknown): value is Sonho {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.titulo === "string" &&
    (row.descricao === null || typeof row.descricao === "string") &&
    (row.valor_estimado === null ||
      (typeof row.valor_estimado === "number" &&
        Number.isFinite(row.valor_estimado) &&
        row.valor_estimado >= 0)) &&
    (row.prazo === null || typeof row.prazo === "string") &&
    (row.etiqueta_id === null || typeof row.etiqueta_id === "string") &&
    Array.isArray(row.etapas) &&
    row.etapas.every(isSonhoEtapaLike) &&
    typeof row.realizado === "boolean" &&
    (row.realizado
      ? row.realizado_em === null || typeof row.realizado_em === "string"
      : row.realizado_em === null) &&
    typeof row.criado_em === "string"
  );
}

/* --------------------- Leitura e gravação snapshot -------------------- */

export function readSnapshot(userId: string): Snapshot | null {
  const raw = storageGet(SNAPSHOT_PREFIX + userId);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as {
      v?: unknown;
      tasks?: unknown;
      plans?: unknown;
      etiquetas?: unknown;
      habitos?: unknown;
      registros?: unknown;
      recorrencias?: unknown;
      parcelamentos?: unknown;
      checkins?: unknown;
      limites?: unknown;
      sonhos?: unknown;
    } | null;
    if (!parsed || parsed.v !== SNAPSHOT_VERSION) return null;
    if (!Array.isArray(parsed.tasks) || !parsed.tasks.every(isTaskLike)) return null;
    if (!Array.isArray(parsed.plans) || !parsed.plans.every(isPlanLike)) return null;
    if (!Array.isArray(parsed.etiquetas) || !parsed.etiquetas.every(isEtiquetaLike)) return null;
    if (!Array.isArray(parsed.habitos) || !parsed.habitos.every(isHabitoLike)) return null;
    if (!Array.isArray(parsed.registros) || !parsed.registros.every(isRegistroLike)) return null;
    if (!Array.isArray(parsed.recorrencias) || !parsed.recorrencias.every(isRecorrenciaLike)) return null;
    if (!Array.isArray(parsed.parcelamentos) || !parsed.parcelamentos.every(isParcelamentoLike)) return null;
    if (!Array.isArray(parsed.checkins) || !parsed.checkins.every(isCheckinLike)) return null;
    if (!Array.isArray(parsed.limites) || !parsed.limites.every(isLimiteLike)) return null;
    if (!Array.isArray(parsed.sonhos) || !parsed.sonhos.every(isSonhoLike)) return null;
    return {
      tasks: parsed.tasks,
      plans: parsed.plans,
      etiquetas: parsed.etiquetas,
      habitos: parsed.habitos,
      registros: parsed.registros,
      recorrencias: parsed.recorrencias,
      parcelamentos: parsed.parcelamentos,
      checkins: parsed.checkins,
      limites: parsed.limites,
      sonhos: parsed.sonhos,
    };
  } catch {
    return null;
  }
}

export function writeSnapshot(userId: string, snapshot: Snapshot): void {
  storageSet(
    SNAPSHOT_PREFIX + userId,
    JSON.stringify({
      v: SNAPSHOT_VERSION,
      tasks: snapshot.tasks,
      plans: snapshot.plans,
      etiquetas: snapshot.etiquetas,
      habitos: snapshot.habitos,
      registros: snapshot.registros,
      recorrencias: snapshot.recorrencias,
      parcelamentos: snapshot.parcelamentos,
      checkins: snapshot.checkins,
      limites: snapshot.limites,
      sonhos: snapshot.sonhos,
    }),
  );
}
