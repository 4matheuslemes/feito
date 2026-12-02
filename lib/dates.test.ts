import { describe, expect, it } from "vitest";
import {
  MAX_ITEMS_PER_ENTRY,
  WEEK_START_DAY,
  addDaysISO,
  diffDaysISO,
  endOfNextMonthISO,
  endOfWeekISO,
  formatDateRange,
  formatDayHeading,
  generateWeeklyDates,
  isValidISODate,
  nextMondayISO,
  parseISODate,
  startOfWeekISO,
  toISODate,
} from "@/lib/dates";

describe("lib/dates", () => {
  it("parseISODate faz parse ao meio-dia local sem shift de fuso e mantém round-trip", () => {
    const cases = ["2026-01-01", "2024-02-29", "2025-12-31", "2026-11-07"];
    for (const iso of cases) {
      const d = parseISODate(iso);
      expect(d.getHours()).toBe(12);
      expect(d.getMinutes()).toBe(0);
      expect(d.getSeconds()).toBe(0);
      expect(toISODate(d)).toBe(iso);
    }
  });

  it("isValidISODate valida formato YYYY-MM-DD e datas reais (incluindo bissextos)", () => {
    expect(isValidISODate("2026-01-01")).toBe(true);
    expect(isValidISODate("2024-02-29")).toBe(true);
    expect(isValidISODate("2000-02-29")).toBe(true);

    expect(isValidISODate("2025-02-29")).toBe(false);
    expect(isValidISODate("2026-04-31")).toBe(false);
    expect(isValidISODate("2026-13-01")).toBe(false);
    expect(isValidISODate("2026-00-10")).toBe(false);
    expect(isValidISODate("2026-1-5")).toBe(false);
    expect(isValidISODate("")).toBe(false);
    expect(isValidISODate("2026/01/01")).toBe(false);
  });

  it("startOfWeekISO e endOfWeekISO usam semana começando na segunda-feira (WEEK_START_DAY = 1)", () => {
    expect(WEEK_START_DAY).toBe(1);

    // Virada de ano: 2025-12-29 (segunda) a 2026-01-04 (domingo)
    expect(startOfWeekISO("2025-12-29")).toBe("2025-12-29");
    expect(endOfWeekISO("2025-12-29")).toBe("2026-01-04");

    expect(startOfWeekISO("2026-01-01")).toBe("2025-12-29");
    expect(endOfWeekISO("2026-01-01")).toBe("2026-01-04");

    expect(startOfWeekISO("2026-01-04")).toBe("2025-12-29");
    expect(endOfWeekISO("2026-01-04")).toBe("2026-01-04");

    // Ano bissexto e virada de mês: 2024-02-29 (quinta)
    expect(startOfWeekISO("2024-02-29")).toBe("2024-02-26");
    expect(endOfWeekISO("2024-02-29")).toBe("2024-03-03");
  });

  it("addDaysISO e diffDaysISO tratam viradas de ano e anos bissextos", () => {
    expect(addDaysISO("2025-12-31", 1)).toBe("2026-01-01");
    expect(addDaysISO("2026-01-01", -1)).toBe("2025-12-31");

    expect(addDaysISO("2024-02-28", 1)).toBe("2024-02-29");
    expect(diffDaysISO("2024-02-28", "2024-03-01")).toBe(2);

    expect(addDaysISO("2025-02-28", 1)).toBe("2025-03-01");
    expect(diffDaysISO("2025-02-28", "2025-03-01")).toBe(1);

    expect(diffDaysISO("2026-03-10", "2026-03-05")).toBe(-5);
  });

  it("nextMondayISO retorna a próxima segunda-feira estritamente posterior", () => {
    // 2026-03-09 é segunda-feira -> +7 dias
    expect(nextMondayISO("2026-03-09")).toBe("2026-03-16");
    // 2026-03-15 é domingo -> +1 dia
    expect(nextMondayISO("2026-03-15")).toBe("2026-03-16");
    // 2026-03-11 é quarta-feira -> +5 dias
    expect(nextMondayISO("2026-03-11")).toBe("2026-03-16");
  });

  it("endOfNextMonthISO devolve o último dia do mês seguinte", () => {
    expect(endOfNextMonthISO("2024-01-31")).toBe("2024-02-29");
    expect(endOfNextMonthISO("2025-01-31")).toBe("2025-02-28");
    expect(endOfNextMonthISO("2026-12-15")).toBe("2027-01-31");
  });

  it("generateWeeklyDates respeita dias da semana e o limite MAX_ITEMS_PER_ENTRY = 366", () => {
    expect(MAX_ITEMS_PER_ENTRY).toBe(366);

    // 2026-03-09 (seg) a 2026-03-15 (dom) com seg/qua/sex [1, 3, 5]
    expect(generateWeeklyDates("2026-03-09", "2026-03-15", [1, 3, 5])).toEqual([
      "2026-03-09",
      "2026-03-11",
      "2026-03-13",
    ]);

    expect(generateWeeklyDates("invalid", "2026-03-15", [1])).toEqual([]);
    expect(generateWeeklyDates("2026-03-15", "2026-03-09", [1])).toEqual([]);
    expect(generateWeeklyDates("2026-03-09", "2026-03-15", [])).toEqual([]);

    const todosOsDias = [0, 1, 2, 3, 4, 5, 6];
    const bissexto = generateWeeklyDates("2024-01-01", "2024-12-31", todosOsDias);
    expect(bissexto).toHaveLength(366);

    const excedido = generateWeeklyDates("2024-01-01", "2025-01-05", todosOsDias);
    expect(excedido).toHaveLength(MAX_ITEMS_PER_ENTRY + 1);
  });

  it("formatDayHeading e formatDateRange formatam intervalos e rótulos relativos", () => {
    expect(formatDayHeading("2026-11-07", "2026-11-07")).toBe("Hoje, 7 Nov");
    expect(formatDayHeading("2026-11-08", "2026-11-07")).toBe("Amanhã, 8 Nov");
    expect(formatDayHeading("2026-11-06", "2026-11-07")).toBe("Ontem, 6 Nov");
    expect(formatDayHeading("2026-11-10", "2026-11-07")).toBe("Terça, 10 Nov");

    expect(formatDateRange("2026-11-09", "2026-11-09")).toBe("9 de novembro");
    expect(formatDateRange("2026-11-09", "2026-11-15")).toBe("9 a 15 de novembro");
    expect(formatDateRange("2026-11-30", "2026-12-06")).toBe(
      "30 de novembro a 6 de dezembro",
    );
    expect(formatDateRange("2025-12-29", "2026-01-04")).toBe(
      "29 de dezembro de 2025 a 4 de janeiro de 2026",
    );
  });
});
