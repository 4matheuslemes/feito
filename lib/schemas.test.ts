import { describe, expect, it } from "vitest";
import { MAX_ITEMS_PER_ENTRY, generateWeeklyDates } from "@/lib/dates";
import {
  interpretRequestSchema,
  normalizeString,
  parseInterpretation,
  rawResponseSchema,
} from "@/lib/schemas";

describe("lib/schemas", () => {
  it("interpretRequestSchema valida texto, hoje e normaliza etiquetas ausentes/null", () => {
    const ok = interpretRequestSchema.safeParse({
      texto: "  Pagar aluguel dia 5  ",
      hoje: "2026-03-10",
      etiquetas: null,
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.texto).toBe("Pagar aluguel dia 5");
      expect(ok.data.etiquetas).toEqual([]);
    }

    expect(
      interpretRequestSchema.safeParse({ texto: "   ", hoje: "2026-03-10" }).success,
    ).toBe(false);
    expect(
      interpretRequestSchema.safeParse({
        texto: "a".repeat(501),
        hoje: "2026-03-10",
      }).success,
    ).toBe(false);
    expect(
      interpretRequestSchema.safeParse({ texto: "ok", hoje: "2026-02-30" }).success,
    ).toBe(false);
    expect(
      interpretRequestSchema.safeParse({
        texto: "ok",
        hoje: "2026-03-10",
        etiquetas: Array.from({ length: 31 }, (_, i) => `tag-${i}`),
      }).success,
    ).toBe(false);
  });

  it("parseInterpretation faz match case/accent-insensitive de etiquetas e trata valor/fluxo", () => {
    expect(normalizeString("  Alimentação  ")).toBe("alimentacao");

    const json = JSON.stringify({
      itens: [
        {
          titulo: "Supermercado",
          tipo: "unica",
          data: "2026-03-12",
          etiqueta: "ALIMENTACAO",
          valor: "R$ 1.250,50",
          fluxo: null,
        },
        {
          titulo: "Freelance",
          tipo: "unica",
          data: "2026-03-15",
          etiqueta: "Desconhecida",
          valor: 800,
          fluxo: "ENTRADA",
        },
        {
          titulo: "Nota zerada",
          tipo: "unica",
          data: "2026-03-16",
          valor: 0,
          fluxo: "entrada",
        },
      ],
    });

    const parsed = parseInterpretation(json, "2026-03-10", ["Alimentação", "Saúde"]);
    expect(parsed).toEqual([
      {
        titulo: "Supermercado",
        tipo: "unica",
        data: "2026-03-12",
        etiqueta: "Alimentação",
        valor: 1250.5,
        fluxo: "saida",
      },
      {
        titulo: "Freelance",
        tipo: "unica",
        data: "2026-03-15",
        etiqueta: null,
        valor: 800,
        fluxo: "entrada",
      },
      {
        titulo: "Nota zerada",
        tipo: "unica",
        data: "2026-03-16",
        etiqueta: null,
        valor: null,
        fluxo: null,
      },
    ]);
  });

  it("parseInterpretation aplica fallback mensal sem dia -> unica e habito sem meta -> semanal", () => {
    const json = JSON.stringify({
      itens: [
        {
          titulo: "Conta sem dia",
          tipo: "mensal",
          dia_do_mes: null,
          data: null,
          valor: 90,
        },
        {
          titulo: "Aluguel",
          tipo: "mensal",
          dia_do_mes: 45, // clamp para 31
          valor: 1500,
        },
        {
          titulo: "Treino sem meta",
          tipo: "habito",
          meta_semanal: null,
          etiqueta: "saúde",
        },
        {
          titulo: "Leitura",
          tipo: "habito",
          meta_semanal: 10, // clamp para 7
          etiqueta: "Estudos",
        },
      ],
    });

    const parsed = parseInterpretation(json, "2026-03-10", ["Saúde"]);
    expect(parsed).toEqual([
      {
        titulo: "Conta sem dia",
        tipo: "unica",
        data: "2026-03-10",
        etiqueta: null,
        valor: 90,
        fluxo: "saida",
      },
      {
        titulo: "Aluguel",
        tipo: "mensal",
        dia_do_mes: 31,
        data_fim: null,
        etiqueta: null,
        valor: 1500,
        fluxo: "saida",
      },
      {
        titulo: "Treino sem meta",
        tipo: "semanal",
        dias_da_semana: [1, 3, 5],
        data_inicio: "2026-03-10",
        data_fim: "2026-04-30", // endOfNextMonthISO("2026-03-10")
        etiqueta: "Saúde",
        valor: null,
        fluxo: null,
      },
      {
        titulo: "Leitura",
        tipo: "habito",
        meta_semanal: 7,
        data_fim: null,
        etiqueta: null,
      },
    ]);
  });

  it("respeita limite MAX_ITEMS_PER_ENTRY = 366 ao expandir item semanal parseado", () => {
    expect(MAX_ITEMS_PER_ENTRY).toBe(366);

    const parsed = parseInterpretation(
      JSON.stringify({
        itens: [
          {
            titulo: "Diário",
            tipo: "semanal",
            dias_da_semana: [6, 0, 1, 2, 3, 4, 5, 1],
            data_inicio: "2024-01-01",
            data_fim: "2024-12-31",
          },
          {
            titulo: "Excedido",
            tipo: "semanal",
            dias_da_semana: [0, 1, 2, 3, 4, 5, 6],
            data_inicio: "2024-01-01",
            data_fim: "2025-01-05",
          },
        ],
      }),
      "2024-01-01",
    );

    expect(parsed).not.toBeNull();
    if (!parsed) return;

    const okItem = parsed[0];
    expect(okItem.tipo).toBe("semanal");
    if (okItem.tipo === "semanal") {
      expect(okItem.dias_da_semana).toEqual([0, 1, 2, 3, 4, 5, 6]);
      expect(
        generateWeeklyDates(okItem.data_inicio, okItem.data_fim, okItem.dias_da_semana).length,
      ).toBe(366);
    }

    const overflowItem = parsed[1];
    if (overflowItem.tipo === "semanal") {
      expect(
        generateWeeklyDates(
          overflowItem.data_inicio,
          overflowItem.data_fim,
          overflowItem.dias_da_semana,
        ).length,
      ).toBeGreaterThan(MAX_ITEMS_PER_ENTRY);
    }
  });

  it("rejeita JSON malformado, rawResponse inválido e itens inconsistentes", () => {
    expect(parseInterpretation("{invalido", "2026-03-10")).toBeNull();
    expect(rawResponseSchema.safeParse({ itens: [] }).success).toBe(false);
    expect(
      rawResponseSchema.safeParse({
        itens: [{ titulo: "X", tipo: "semanal", dias_da_semana: [7] }],
      }).success,
    ).toBe(false);

    // "unica" sem data
    expect(
      parseInterpretation(
        JSON.stringify({ itens: [{ titulo: "Sem data", tipo: "unica", data: null }] }),
        "2026-03-10",
      ),
    ).toBeNull();

    // "semanal" sem dias_da_semana
    expect(
      parseInterpretation(
        JSON.stringify({ itens: [{ titulo: "Vazio", tipo: "semanal", dias_da_semana: [] }] }),
        "2026-03-10",
      ),
    ).toBeNull();

    // data_fim anterior a data_inicio
    expect(
      parseInterpretation(
        JSON.stringify({
          itens: [
            {
              titulo: "Invertido",
              tipo: "semanal",
              dias_da_semana: [1],
              data_inicio: "2026-03-20",
              data_fim: "2026-03-10",
            },
          ],
        }),
        "2026-03-10",
      ),
    ).toBeNull();

    // mensal com data_fim no passado
    expect(
      parseInterpretation(
        JSON.stringify({
          itens: [
            {
              titulo: "Expirado",
              tipo: "mensal",
              dia_do_mes: 10,
              data_fim: "2026-03-01",
            },
          ],
        }),
        "2026-03-10",
      ),
    ).toBeNull();
  });
});
