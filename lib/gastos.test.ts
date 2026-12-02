import { describe, expect, it } from "vitest";
import {
  addMonthsYM,
  formatMonthLabelBR,
  gastosDoMes,
  mesDoItem,
  situacaoDoLimite,
  totaisDoMes,
} from "@/lib/gastos";
import type { Etiqueta, Task } from "@/lib/types";

function makeEtiqueta(overrides: Partial<Etiqueta> = {}): Etiqueta {
  return {
    id: "e1",
    nome: "Alimentação",
    cor: "verde",
    icone: "utensils",
    ...overrides,
  };
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    titulo: "Compra",
    data: "2026-03-10",
    feito: false,
    grupo: null,
    serie_id: null,
    criado_em: "2026-03-01T00:00:00Z",
    plano_id: null,
    etiqueta_id: "e1",
    valor: 100,
    tipo: "saida",
    ...overrides,
  };
}

describe("lib/gastos", () => {
  it("mesDoItem usa feito_em quando feito e preenchido, e cai para data quando pendente ou feito_em nulo", () => {
    expect(
      mesDoItem({ data: "2026-03-31", feito: true, feito_em: "2026-04-02" }),
    ).toBe("2026-04");
    expect(
      mesDoItem({ data: "2026-03-31", feito: true, feito_em: null }),
    ).toBe("2026-03");
    expect(
      mesDoItem({ data: "2026-03-31", feito: true, feito_em: undefined }),
    ).toBe("2026-03");
    expect(
      mesDoItem({ data: "2026-03-31", feito: false, feito_em: "2026-04-02" }),
    ).toBe("2026-03");
  });

  it("gastosDoMes calcula pago vs previsto por etiqueta e deixa Sem etiqueta por último", () => {
    const etiquetas: Etiqueta[] = [
      makeEtiqueta({ id: "e1", nome: "Mercado" }),
      makeEtiqueta({ id: "e2", nome: "Transporte" }),
    ];

    const tarefas: Task[] = [
      // Mercado: 1 pago (com valor_pago menor) + 1 previsto
      makeTask({
        id: "1",
        etiqueta_id: "e1",
        data: "2026-03-05",
        feito: true,
        feito_em: "2026-03-06",
        valor: 200,
        valor_pago: 150.25,
      }),
      makeTask({
        id: "2",
        etiqueta_id: "e1",
        data: "2026-03-20",
        feito: false,
        valor: 100.75,
      }),
      // Transporte: total menor que Mercado
      makeTask({
        id: "3",
        etiqueta_id: "e2",
        data: "2026-03-12",
        feito: true,
        valor: 80,
      }),
      // Sem etiqueta (etiqueta_id null e id desconhecido): maior valor, mas deve ir por último
      makeTask({
        id: "4",
        etiqueta_id: null,
        data: "2026-03-10",
        feito: true,
        valor: 900,
      }),
      makeTask({
        id: "5",
        etiqueta_id: "inexistente",
        data: "2026-03-11",
        feito: false,
        valor: 100,
      }),
      // Ignorados: entrada, sem valor e item pago em abril
      makeTask({
        id: "6",
        etiqueta_id: "e1",
        tipo: "entrada",
        feito: true,
        valor: 5000,
      }),
      makeTask({
        id: "7",
        etiqueta_id: "e1",
        tipo: null,
        valor: null,
      }),
      makeTask({
        id: "8",
        etiqueta_id: "e1",
        data: "2026-03-28",
        feito: true,
        feito_em: "2026-04-01",
        valor: 300,
      }),
    ];

    const linhas = gastosDoMes(tarefas, etiquetas, "2026-03");
    expect(linhas.map((l) => l.etiquetaId)).toEqual(["e1", "e2", null]);

    expect(linhas[0]).toMatchObject({
      etiquetaId: "e1",
      pago: 150.25,
      previsto: 100.75,
      total: 251,
    });
    expect(linhas[1]).toMatchObject({
      etiquetaId: "e2",
      pago: 80,
      previsto: 0,
      total: 80,
    });
    expect(linhas[2]).toMatchObject({
      etiquetaId: null,
      etiqueta: null,
      pago: 900,
      previsto: 100,
      total: 1000,
    });

    expect(totaisDoMes(linhas)).toEqual({
      pago: 1130.25,
      previsto: 200.75,
      total: 1331,
    });
  });

  it("situacaoDoLimite classifica dentro do limite, estouro no previsto e estouro no pago", () => {
    // Dentro do limite
    expect(
      situacaoDoLimite({ pago: 200, previsto: 100, total: 300 }, 500),
    ).toEqual({
      restante: 200,
      passouNoPago: false,
      passouNoPrevisto: false,
      excesso: 0,
    });

    // Exatamente no limite
    expect(
      situacaoDoLimite({ pago: 500, previsto: 0, total: 500 }, 500),
    ).toEqual({
      restante: 0,
      passouNoPago: false,
      passouNoPrevisto: false,
      excesso: 0,
    });

    // Passou apenas no previsto (pago <= limite < total)
    expect(
      situacaoDoLimite({ pago: 450, previsto: 100, total: 550 }, 500),
    ).toEqual({
      restante: -50,
      passouNoPago: false,
      passouNoPrevisto: true,
      excesso: 50,
    });

    // Passou no pago (pago > limite)
    expect(
      situacaoDoLimite({ pago: 520, previsto: 80, total: 600 }, 500),
    ).toEqual({
      restante: -100,
      passouNoPago: true,
      passouNoPrevisto: false,
      excesso: 100,
    });
  });

  it("addMonthsYM e formatMonthLabelBR lidam com virada de ano e nomes em pt-BR", () => {
    expect(addMonthsYM("2026-12", 1)).toBe("2027-01");
    expect(addMonthsYM("2026-01", -1)).toBe("2025-12");
    expect(addMonthsYM("2026-03", -14)).toBe("2025-01");
    expect(formatMonthLabelBR("2026-11")).toBe("novembro de 2026");
  });
});
