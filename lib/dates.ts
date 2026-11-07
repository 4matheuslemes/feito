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

