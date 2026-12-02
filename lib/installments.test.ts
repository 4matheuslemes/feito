import { describe, expect, it } from "vitest";
import {
  dataDaParcela,
  gerarParcelas,
  mapParcelamentoRow,
  resumo,
  totalGeral,
  totalMinimo,
} from "@/lib/installments";
import type { Parcelamento, Task } from "@/lib/types";

function makeParcelamento(overrides: Partial<Parcelamento> = {}): Parcelamento {
  return {
    id: "parc-1",
    titulo: "Notebook",
    valor_parcela: 250,
    total_parcelas: 5,
    numero_inicial: 1,
    data_inicial: "2026-01-10",
    dia_do_mes: 10,
    plano_id: "p1",
    etiqueta_id: null,
    ativo: true,
    quitado_em: null,
    valor_quitacao: null,
    ...overrides,
  };
}

function makeParcelaTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    titulo: "Notebook (1/5)",
    data: "2026-01-10",
    feito: false,
    grupo: null,
    serie_id: null,
    criado_em: "2026-01-01T00:00:00Z",
    plano_id: "p1",
    etiqueta_id: null,
    parcelamento_id: "parc-1",
    parcela_numero: 1,
    valor: 250,
    tipo: "saida",
    ...overrides,
  };
}

describe("lib/installments", () => {
  it("gerarParcelas suporta numero_inicial > 1, ajuste em fevereiro e limite 1..120", () => {
    const parc = makeParcelamento({
      numero_inicial: 4,
      total_parcelas: 6,
      data_inicial: "2024-01-15",
      dia_do_mes: 31,
      valor_parcela: 199.9,
    });

    expect(gerarParcelas(parc)).toEqual([
      { numero: 4, data: "2024-01-15", valor: 199.9 },
      { numero: 5, data: "2024-02-29", valor: 199.9 },
      { numero: 6, data: "2024-03-31", valor: 199.9 },
    ]);

    expect(
      dataDaParcela(
        makeParcelamento({
          numero_inicial: 1,
          total_parcelas: 3,
          data_inicial: "2025-01-31",
          dia_do_mes: 31,
        }),
        2,
      ),
    ).toBe("2025-02-28");

    const de120 = gerarParcelas(
      makeParcelamento({
        numero_inicial: 1,
        total_parcelas: 120,
        data_inicial: "2026-01-05",
        dia_do_mes: 5,
      }),
    );
    expect(de120).toHaveLength(120);
    expect(de120[0]).toEqual({ numero: 1, data: "2026-01-05", valor: 250 });
    expect(de120[119]).toEqual({ numero: 120, data: "2035-12-05", valor: 250 });

    expect(
      gerarParcelas(makeParcelamento({ numero_inicial: 5, total_parcelas: 3 })),
    ).toEqual([]);

    const clampedLow = mapParcelamentoRow({
      id: "x",
      total_parcelas: 0,
      numero_inicial: -2,
      dia_do_mes: 0,
      valor_parcela: "100.5",
    });
    expect(clampedLow.total_parcelas).toBe(1);
    expect(clampedLow.numero_inicial).toBe(1);
    expect(clampedLow.dia_do_mes).toBe(1);
    expect(clampedLow.valor_parcela).toBe(100.5);

    const clampedHigh = mapParcelamentoRow({
      id: "y",
      total_parcelas: 200,
      numero_inicial: 150,
      dia_do_mes: 45,
    });
    expect(clampedHigh.total_parcelas).toBe(120);
    expect(clampedHigh.numero_inicial).toBe(120);
    expect(clampedHigh.dia_do_mes).toBe(31);
  });

  it("resumo calcula parcelamento aberto e lida com parcelas editadas manualmente", () => {
    const parc = makeParcelamento({
      id: "parc-1",
      numero_inicial: 3,
      total_parcelas: 6,
      data_inicial: "2026-01-10",
      dia_do_mes: 10,
      valor_parcela: 200,
    });

    const itens: Task[] = [
      // Parcela 3 paga
      makeParcelaTask({ id: "t3", parcela_numero: 3, data: "2026-01-10", feito: true, valor: 200 }),
      // Parcela 4 editada manualmente: valor diferente e data adiada depois da 6ª
      makeParcelaTask({ id: "t4", parcela_numero: 4, data: "2026-05-20", feito: false, valor: 350.5 }),
      // Parcela 5 pendente padrão
      makeParcelaTask({ id: "t5", parcela_numero: 5, data: "2026-03-10", feito: false, valor: 200 }),
      // Parcela 6 ausente em `itens` (deve usar fallback de dataDaParcela e valor_parcela)
    ];

    const r = resumo(parc, itens);
    expect(r.quitado).toBe(false);
    // numero_inicial = 3 -> 2 anteriores já pagas + 1 paga nos itens = 3
    expect(r.pagas).toBe(3);
    expect(r.restantes).toBe(3);
    expect(r.valorRestante).toBe(750.5);
    expect(r.proxima).toEqual({ numero: 5, data: "2026-03-10", valor: 200 });
    expect(r.ultimaData).toBe("2026-05-20");
    expect(r.progresso).toBe(0.5);
    expect(r.quitadoEm).toBeNull();
  });

  it("resumo trata quitação normal e quitação antecipada com desconto ou acréscimo", () => {
    const parc = makeParcelamento({
      id: "parc-1",
      numero_inicial: 1,
      total_parcelas: 3,
      valor_parcela: 100,
    });

    // Todas pagas normalmente
    const todasPagas = [1, 2, 3].map((n) =>
      makeParcelaTask({ id: `t${n}`, parcela_numero: n, feito: true }),
    );
    const rNormal = resumo(parc, todasPagas);
    expect(rNormal.quitado).toBe(true);
    expect(rNormal.restantes).toBe(0);
    expect(rNormal.valorRestante).toBe(0);
    expect(rNormal.proxima).toBeNull();
    expect(rNormal.quitadoEm).toBeNull();

    // Quitado antecipadamente com desconto
    const parcDesconto = makeParcelamento({
      id: "parc-1",
      total_parcelas: 5,
      quitado_em: "2026-02-15",
      valor_quitacao: 680,
    });
    const rDesconto = resumo(parcDesconto, [
      makeParcelaTask({
        id: "tq",
        titulo: "Notebook (quitação)",
        parcela_numero: 2,
        feito: true,
        valor: 800,
        valor_pago: 680,
      }),
    ]);
    expect(rDesconto.quitado).toBe(true);
    expect(rDesconto.pagas).toBe(5);
    expect(rDesconto.restantes).toBe(0);
    expect(rDesconto.quitadoEm).toBe("2026-02-15");
    expect(rDesconto.pagou).toBe(680);
    expect(rDesconto.previsto).toBe(800);

    // Quitado antecipadamente com acréscimo e sem tarefa de quitação
    const parcAcrescimo = makeParcelamento({
      id: "parc-2",
      total_parcelas: 4,
      quitado_em: "2026-03-01",
      valor_quitacao: 950,
    });
    const rAcrescimo = resumo(parcAcrescimo, [
      makeParcelaTask({
        id: "tq2",
        parcelamento_id: "parc-2",
        titulo: "Outro (quitação)",
        parcela_numero: 1,
        feito: true,
        valor: 800,
        valor_pago: 950,
      }),
    ]);
    expect(rAcrescimo.pagou).toBe(950);
    expect(rAcrescimo.previsto).toBe(800);
    expect(resumo(parcAcrescimo, []).previsto).toBeNull();
  });

  it("totalGeral e totalMinimo agregam corretamente", () => {
    const pAtivo = makeParcelamento({ id: "a", total_parcelas: 3, valor_parcela: 100 });
    const pInativo = makeParcelamento({ id: "b", ativo: false, total_parcelas: 3, valor_parcela: 500 });
    const pQuitado = makeParcelamento({
      id: "c",
      total_parcelas: 3,
      quitado_em: "2026-01-20",
      valor_quitacao: 250,
    });

    const itens: Task[] = [
      makeParcelaTask({ id: "a1", parcelamento_id: "a", parcela_numero: 1, feito: true, valor: 100 }),
      makeParcelaTask({ id: "a2", parcelamento_id: "a", parcela_numero: 2, feito: true, valor: 100 }),
      makeParcelaTask({ id: "a3", parcelamento_id: "a", parcela_numero: 3, feito: false, valor: 100 }),
    ];

    expect(totalGeral([pAtivo, pInativo, pQuitado], itens)).toEqual({
      totalDevido: 100,
      parcelasRestantes: 1,
      quantidade: 1,
    });
    expect(totalMinimo({ id: "a", numero_inicial: 1 }, itens)).toBe(2);
    expect(totalMinimo({ id: "a", numero_inicial: 4 }, itens)).toBe(4);
  });
});
