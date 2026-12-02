/** Utilitários de data. Todas as datas trafegam como "YYYY-MM-DD" (fuso local do usuário). */

export const MAX_ITEMS_PER_ENTRY = 366;

export const DAY_LETTERS = ["D", "S", "T", "Q", "Q", "S", "S"] as const;
export const DAY_NAMES = [
  "domingo",
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
] as const;
const DAY_SHORT = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"] as const;
const MONTH_NAMES = [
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

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Cria um Date ao meio-dia local, evitando bugs de fuso e horário de verão. */
export function parseISODate(iso: string): Date {
  return new Date(iso + "T12:00:00");
}

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function isValidISODate(value: string): boolean {
  if (!ISO_RE.test(value)) return false;
  const d = parseISODate(value);
  return !Number.isNaN(d.getTime()) && toISODate(d) === value;
}

/** Data de hoje no fuso local do navegador. */
export function todayISO(): string {
  return toISODate(new Date());
}

export function addDaysISO(iso: string, days: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** Último dia do mês seguinte ao da data informada. */
export function endOfNextMonthISO(iso: string): string {
  const d = parseISODate(iso);
  // Dia 0 do mês +2 = último dia do mês +1.
  return toISODate(new Date(d.getFullYear(), d.getMonth() + 2, 0, 12));
}

/**
 * Gera as datas de uma recorrência semanal: percorre dia a dia de `start` a `end`
 * e inclui o dia quando `getDay()` está em `weekdays`.
 * Para assim que ultrapassa o limite, retornando um tamanho maior que o máximo.
 */
export function generateWeeklyDates(
  start: string,
  end: string,
  weekdays: readonly number[],
): string[] {
  const result: string[] = [];
  if (!isValidISODate(start) || !isValidISODate(end) || weekdays.length === 0) {
    return result;
  }
  const days = new Set(weekdays);
  const cursor = parseISODate(start);
  const last = parseISODate(end);
  let guard = 0;
  while (cursor <= last && guard < 40000) {
    if (days.has(cursor.getDay())) {
      result.push(toISODate(cursor));
      if (result.length > MAX_ITEMS_PER_ENTRY) break;
    }
    cursor.setDate(cursor.getDate() + 1);
    guard += 1;
  }
  return result;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Ex.: "Sábado, 7 de novembro". */
export function formatLongBR(iso: string): string {
  const d = parseISODate(iso);
  return `${capitalize(DAY_NAMES[d.getDay()].split("-")[0])}, ${d.getDate()} de ${MONTH_NAMES[d.getMonth()]}`;
}

/** Ex.: "09/11". */
export function formatShortBR(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

/** Ex.: "09/11/2026". */
export function formatFullBR(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

const MONTH_SHORT = [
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

/** Ex.: "Hoje, 7 Nov", "Amanhã, 8 Nov", "Sexta, 9 Nov". */
export function formatDayHeading(iso: string, today: string): string {
  const d = parseISODate(iso);
  const tail = `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`;
  if (iso === today) return `Hoje, ${tail}`;
  if (iso === addDaysISO(today, 1)) return `Amanhã, ${tail}`;
  if (iso === addDaysISO(today, -1)) return `Ontem, ${tail}`;
  return `${capitalize(DAY_NAMES[d.getDay()].split("-")[0])}, ${tail}`;
}

/** Ex.: "seg 09/11". */
export function formatWithWeekdayBR(iso: string): string {
  return `${DAY_SHORT[parseISODate(iso).getDay()]} ${formatShortBR(iso)}`;
}


/** Primeiro dia da semana no app: 1 = segunda-feira (0 = domingo). */
export const WEEK_START_DAY = 1;

/** Diferença em dias de calendário (b - a) entre duas datas ISO. */
export function diffDaysISO(a: string, b: string): number {
  return Math.round(
    (parseISODate(b).getTime() - parseISODate(a).getTime()) / 86_400_000,
  );
}

/** Data do primeiro dia (segunda-feira) da semana que contém a data. */
export function startOfWeekISO(iso: string): string {
  const d = parseISODate(iso);
  const offset = (d.getDay() - WEEK_START_DAY + 7) % 7;
  d.setDate(d.getDate() - offset);
  return toISODate(d);
}

/** Data do último dia (domingo) da semana que contém a data. */
export function endOfWeekISO(iso: string): string {
  return addDaysISO(startOfWeekISO(iso), 6);
}

/** A segunda-feira estritamente seguinte à data informada (se hoje é segunda, retorna +7 dias). */
export function nextMondayISO(iso: string): string {
  const d = parseISODate(iso);
  const day = d.getDay();
  const daysUntilNextMonday = (8 - day) % 7 || 7;
  return addDaysISO(iso, daysUntilNextMonday);
}

/** Ex.: "9 a 15 de novembro", "30 de novembro a 6 de dezembro". */
export function formatDateRange(startISO: string, endISO: string): string {
  const start = parseISODate(startISO);
  const end = parseISODate(endISO);
  const sameYear = start.getFullYear() === end.getFullYear();
  const sameMonth = sameYear && start.getMonth() === end.getMonth();
  if (startISO === endISO) {
    return `${end.getDate()} de ${MONTH_NAMES[end.getMonth()]}`;
  }
  if (sameMonth) {
    return `${start.getDate()} a ${end.getDate()} de ${MONTH_NAMES[end.getMonth()]}`;
  }
  const left = `${start.getDate()} de ${MONTH_NAMES[start.getMonth()]}${sameYear ? "" : ` de ${start.getFullYear()}`}`;
  const right = `${end.getDate()} de ${MONTH_NAMES[end.getMonth()]}${sameYear ? "" : ` de ${end.getFullYear()}`}`;
  return `${left} a ${right}`;
}
