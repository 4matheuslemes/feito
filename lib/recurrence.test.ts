import { describe, expect, it } from "vitest";
import { addDaysISO } from "@/lib/dates";
import {
  diaEfetivo,
  horizonte,
  mapRecorrenciaRow,
  ocorrenciasMensais,
  proximaOcorrenciaMensal,
} from "@/lib/recurrence";

describe("lib/recurrence", () => {
  it("horizonte retorna o último dia do mês (hoje + 3 meses)", () => {
    expect(horizonte("2026-01-15")).toBe("2026-04-30");
    expect(horizonte("2026-01-31")).toBe("2026-04-30");
    expect(horizonte("2023-11-30")).toBe("2024-02-29");
    expect(horizonte("2024-11-10")).toBe("2025-02-28");
    expect(horizonte("2026-10-05")).toBe("2027-01-31");
  });

  it("diaEfetivo ajusta dia 31 para meses de 30, 28 e 29 dias", () => {
    expect(diaEfetivo(2026, 4, 31)).toBe(30);
    expect(diaEfetivo(2025, 2, 31)).toBe(28);
    expect(diaEfetivo(2024, 2, 31)).toBe(29);
    expect(diaEfetivo(2024, 2, 30)).toBe(29);
    expect(diaEfetivo(2026, 1, 31)).toBe(31);
    expect(diaEfetivo(2026, 1, 0)).toBe(1);
  });

  it("ocorrenciasMensais respeita data_inicio, data_fim e ajuste de dia 31", () => {
    const regra = {
      dia_do_mes: 31,
      data_inicio: "2024-01-15",
      data_fim: "2024-04-30",
    };

    expect(ocorrenciasMensais(regra, "2024-01-01", "2024-06-30")).toEqual([
      "2024-01-31",
      "2024-02-29",
      "2024-03-31",
      "2024-04-30",
    ]);

    // Se data_inicio for posterior ao dia do mês, pula o primeiro mês
    expect(
      ocorrenciasMensais(
        { dia_do_mes: 10, data_inicio: "2025-01-15", data_fim: "2025-03-09" },
        "2025-01-01",
        "2025-05-01",
      ),
    ).toEqual(["2025-02-10"]);

    expect(ocorrenciasMensais(regra, "2024-05-01", "2024-06-30")).toEqual([]);
    expect(ocorrenciasMensais(regra, "2024-04-01", "2024-02-01")).toEqual([]);
  });

  it("ocorrenciasMensais suporta geração incremental com gerado_ate sem duplicar datas", () => {
    const regra = {
      dia_do_mes: 31,
      data_inicio: "2025-01-10",
      data_fim: null,
    };

    const limite1 = horizonte("2025-01-10"); // 2025-04-30
    const lote1 = ocorrenciasMensais(regra, regra.data_inicio, limite1);
    expect(lote1).toEqual([
      "2025-01-31",
      "2025-02-28",
      "2025-03-31",
      "2025-04-30",
    ]);

    const geradoAte = limite1;
    // Ainda no mesmo horizonte: nada novo a gerar
    expect(
      ocorrenciasMensais(regra, addDaysISO(geradoAte, 1), limite1),
    ).toEqual([]);

    // Avançando o horizonte para 2025-05-31
    const limite2 = horizonte("2025-02-01"); // 2025-05-31
    const lote2 = ocorrenciasMensais(regra, addDaysISO(geradoAte, 1), limite2);
    expect(lote2).toEqual(["2025-05-31"]);
  });

  it("proximaOcorrenciaMensal e mapRecorrenciaRow tratam limites e tipos", () => {
    const regra = {
      dia_do_mes: 15,
      data_inicio: "2026-03-01",
      data_fim: "2026-05-10",
    };

    expect(proximaOcorrenciaMensal(regra, "2026-03-10")).toBe("2026-03-15");
    expect(proximaOcorrenciaMensal(regra, "2026-03-15")).toBe("2026-03-15");
    expect(proximaOcorrenciaMensal(regra, "2026-03-16")).toBe("2026-04-15");
    expect(proximaOcorrenciaMensal(regra, "2026-05-11")).toBeNull();

    const mapped = mapRecorrenciaRow({
      id: "r1",
      titulo: "Internet",
      dia_do_mes: 40,
      valor: "120.9",
      tipo: null,
      data_inicio: "2026-01-01",
      gerado_ate: "2026-04-30",
    });
    expect(mapped.dia_do_mes).toBe(1);
    expect(mapped.valor).toBe(120.9);
    expect(mapped.tipo).toBe("saida");
    expect(mapped.gerado_ate).toBe("2026-04-30");
  });
});
