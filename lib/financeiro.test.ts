import { describe, expect, it } from "vitest";
import {
  addMonthsFinYM,
  filtrarLancamentos,
  formatMonthYearFinBR,
  gastosPorCategoria,
  mapFinConfigRow,
  mapFinContaFixaRow,
  mapFinFinanciamentoRow,
  mapFinLancamentoRow,
  mesDoLancamento,
  resumoMesFin,
  saldoAcumuladoAte,
  serieUltimosMeses,
  valorEfetivoFin,
  type FinLancamento,
} from "@/lib/financeiro";

function makeLancamento(overrides: Partial<FinLancamento> = {}): FinLancamento {
  return {
    id: "l1",
    titulo: "Mercado",
    tipo: "saida",
    valor: 100,
    valor_pago: null,
    data: "2026-12-10",
    pago: false,
    pago_em: null,
    categoria: "Alimentação",
    observacao: null,
    competencia: "2026-12",
    conta_fixa_id: null,
    financiamento_id: null,
    parcela_numero: null,
    ...overrides,
  };
}

describe("lib/financeiro", () => {
  it("mapeia linhas do Supabase com numeric string ou number e defaults seguros", () => {
    expect(
      mapFinConfigRow({
        user_id: "u1",
        saldo_inicial: "-1250.55",
        atualizado_em: "2026-12-01T10:00:00Z",
      }),
    ).toEqual({
      user_id: "u1",
      saldo_inicial: -1250.55,
      atualizado_em: "2026-12-01T10:00:00Z",
    });

    expect(
      mapFinConfigRow({ user_id: "u1", saldo_inicial: null }),
    ).toMatchObject({ user_id: "u1", saldo_inicial: 0 });

    expect(
      mapFinContaFixaRow({
        id: "cf1",
        user_id: "u1",
        titulo: "Aluguel",
        tipo: "saida",
        valor: "2100.4",
        categoria: "  Moradia ",
        dia_vencimento: "5",
        data_inicio: "2026-01-01",
        data_fim: null,
        ativo: true,
      }),
    ).toEqual({
      id: "cf1",
      user_id: "u1",
      titulo: "Aluguel",
      tipo: "saida",
      valor: 2100.4,
      categoria: "Moradia",
      dia_vencimento: 5,
      data_inicio: "2026-01-01",
      data_fim: null,
      ativo: true,
      criado_em: undefined,
    });

    expect(
      mapFinFinanciamentoRow({
        id: "f1",
        titulo: "Carro",
        categoria: "",
        valor_parcela: "899.99",
        total_parcelas: "48",
        numero_inicial: "3",
        dia_vencimento: "15",
        data_inicial: "2026-03-15",
        ativo: true,
        quitado_em: null,
        valor_quitacao: null,
      }),
    ).toEqual({
      id: "f1",
      user_id: undefined,
      titulo: "Carro",
      categoria: null,
      valor_parcela: 899.99,
      total_parcelas: 48,
      numero_inicial: 3,
      dia_vencimento: 15,
      data_inicial: "2026-03-15",
      ativo: true,
      quitado_em: null,
      valor_quitacao: null,
      criado_em: undefined,
    });

    expect(
      mapFinLancamentoRow({
        id: "l10",
        titulo: "Salário",
        tipo: "entrada",
        valor: "5432.10",
        valor_pago: "5500.00",
        data: "2026-12-05",
        pago: true,
        pago_em: "2026-12-05",
        categoria: "Salário",
        observacao: "Com bônus",
        competencia: "2026-12",
        conta_fixa_id: null,
        financiamento_id: null,
        parcela_numero: null,
      }),
    ).toEqual({
      id: "l10",
      user_id: undefined,
      titulo: "Salário",
      tipo: "entrada",
      valor: 5432.1,
      valor_pago: 5500,
      data: "2026-12-05",
      pago: true,
      pago_em: "2026-12-05",
      categoria: "Salário",
      observacao: "Com bônus",
      competencia: "2026-12",
      conta_fixa_id: null,
      financiamento_id: null,
      parcela_numero: null,
      criado_em: undefined,
    });
  });

  it("valorEfetivoFin e mesDoLancamento respeitam pago e valor_pago", () => {
    expect(
      valorEfetivoFin({ pago: true, valor: 200, valor_pago: 185.45 }),
    ).toBe(185.45);
    expect(
      valorEfetivoFin({ pago: true, valor: 200, valor_pago: 0 }),
    ).toBe(0);
    expect(
      valorEfetivoFin({ pago: true, valor: 200, valor_pago: null }),
    ).toBe(200);
    expect(
      valorEfetivoFin({ pago: false, valor: 200, valor_pago: 150 }),
    ).toBe(200);
    expect(mesDoLancamento({ data: "2026-12-28" })).toBe("2026-12");
  });

  it("saldoAcumuladoAte calcula saldoRealAtual e saldoAposTudo ignorando meses futuros", () => {
    const lancamentos: FinLancamento[] = [
      // Mês anterior (novembro): entrada paga com diferença + saída paga
      makeLancamento({
        id: "1",
        tipo: "entrada",
        data: "2026-11-05",
        valor: 3000,
        pago: true,
        valor_pago: 3100,
      }),
      makeLancamento({
        id: "2",
        tipo: "saida",
        data: "2026-11-10",
        valor: 1200,
        pago: true,
        valor_pago: 1200,
      }),
      // Mês selecionado (dezembro): entrada pendente + saída paga + saída pendente
      makeLancamento({
        id: "3",
        tipo: "entrada",
        data: "2026-12-05",
        valor: 2000,
        pago: false,
      }),
      makeLancamento({
        id: "4",
        tipo: "saida",
        data: "2026-12-08",
        valor: 500,
        pago: true,
        valor_pago: 450,
      }),
      makeLancamento({
        id: "5",
        tipo: "saida",
        data: "2026-12-20",
        valor: 800,
        pago: false,
      }),
      // Mês futuro (janeiro/2027): deve ser ignorado quando ymLimite = "2026-12"
      makeLancamento({
        id: "6",
        tipo: "saida",
        data: "2027-01-05",
        valor: 9999,
        pago: false,
      }),
    ];

    // Saldo inicial negativo: -200
    // Pagos até 2026-12: +3100 - 1200 - 450 = +1450 => saldoRealAtual = 1250
    // Tudo até 2026-12: +3100 + 2000 - 1200 - 450 - 800 = +2650 => saldoAposTudo = 2450
    expect(saldoAcumuladoAte(-200, lancamentos, "2026-12")).toEqual({
      saldoInicial: -200,
      entradasPagas: 3100,
      saidasPagas: 1650,
      entradasAcumuladas: 5100,
      saidasAcumuladas: 2450,
      saldoRealAtual: 1250,
      saldoAposTudo: 2450,
    });
  });

  it("resumoMesFin mantém precisão de centavos sem ruído de ponto flutuante", () => {
    const lancamentos: FinLancamento[] = [
      makeLancamento({
        id: "1",
        tipo: "entrada",
        data: "2026-12-01",
        valor: 0.1,
        pago: true,
        valor_pago: 0.1,
      }),
      makeLancamento({
        id: "2",
        tipo: "entrada",
        data: "2026-12-02",
        valor: 0.2,
        pago: false,
      }),
      makeLancamento({
        id: "3",
        tipo: "saida",
        data: "2026-12-03",
        valor: 0.15,
        pago: true,
        valor_pago: 0.12,
      }),
      makeLancamento({
        id: "4",
        tipo: "saida",
        data: "2026-12-04",
        valor: 0.08,
        pago: false,
      }),
      // Outro mês ignorado
      makeLancamento({
        id: "5",
        tipo: "saida",
        data: "2026-11-30",
        valor: 500,
        pago: true,
      }),
    ];

    expect(resumoMesFin(lancamentos, "2026-12")).toEqual({
      entradasTotal: 0.3,
      entradasPagas: 0.1,
      entradasPendentes: 0.2,
      saidasTotal: 0.2,
      saidasPagas: 0.12,
      saidasPendentes: 0.08,
      resultadoMes: 0.1,
      resultadoRealizadoMes: -0.02,
      contagemTotal: 4,
      contagemPendentes: 2,
    });
  });

  it("gastosPorCategoria agrupa saídas do mês, usa Sem categoria e calcula percentuais", () => {
    const lancamentos: FinLancamento[] = [
      makeLancamento({
        id: "1",
        categoria: "Moradia",
        valor: 600,
        pago: true,
        valor_pago: 600,
      }),
      makeLancamento({
        id: "2",
        categoria: "Alimentação",
        valor: 250,
        pago: true,
      }),
      makeLancamento({
        id: "3",
        categoria: "Alimentação",
        valor: 50,
        pago: false,
      }),
      makeLancamento({
        id: "4",
        categoria: null,
        valor: 100,
        pago: false,
      }),
      // Entrada não entra nos gastos por categoria
      makeLancamento({
        id: "5",
        tipo: "entrada",
        categoria: "Salário",
        valor: 4000,
        pago: true,
      }),
    ];

    expect(gastosPorCategoria(lancamentos, "2026-12")).toEqual([
      {
        categoria: "Moradia",
        total: 600,
        pago: 600,
        pendente: 0,
        percentual: 60,
        quantidade: 1,
      },
      {
        categoria: "Alimentação",
        total: 300,
        pago: 250,
        pendente: 50,
        percentual: 30,
        quantidade: 2,
      },
      {
        categoria: "Sem categoria",
        total: 100,
        pago: 0,
        pendente: 100,
        percentual: 10,
        quantidade: 1,
      },
    ]);
  });

  it("serieUltimosMeses gera janela cronológica inclusive na virada de ano", () => {
    const lancamentos: FinLancamento[] = [
      makeLancamento({
        id: "1",
        tipo: "entrada",
        data: "2025-11-10",
        valor: 1000,
        pago: true,
      }),
      makeLancamento({
        id: "2",
        tipo: "saida",
        data: "2025-12-15",
        valor: 450,
        pago: false,
      }),
      makeLancamento({
        id: "3",
        tipo: "entrada",
        data: "2026-01-05",
        valor: 2200,
        pago: true,
      }),
      makeLancamento({
        id: "4",
        tipo: "saida",
        data: "2026-02-20",
        valor: 700,
        pago: true,
      }),
    ];

    expect(serieUltimosMeses(lancamentos, "2026-02", 6)).toEqual([
      { ym: "2025-09", labelCurto: "Set", entradas: 0, saidas: 0, saldo: 0 },
      { ym: "2025-10", labelCurto: "Out", entradas: 0, saidas: 0, saldo: 0 },
      {
        ym: "2025-11",
        labelCurto: "Nov",
        entradas: 1000,
        saidas: 0,
        saldo: 1000,
      },
      {
        ym: "2025-12",
        labelCurto: "Dez",
        entradas: 0,
        saidas: 450,
        saldo: -450,
      },
      {
        ym: "2026-01",
        labelCurto: "Jan",
        entradas: 2200,
        saidas: 0,
        saldo: 2200,
      },
      {
        ym: "2026-02",
        labelCurto: "Fev",
        entradas: 0,
        saidas: 700,
        saldo: -700,
      },
    ]);
  });

  it("filtrarLancamentos aplica filtros de tipo, status e busca NFD sem acento", () => {
    const lista: FinLancamento[] = [
      makeLancamento({
        id: "1",
        titulo: "Cartão de Crédito",
        tipo: "saida",
        pago: false,
        categoria: "Contas",
        observacao: "Fatura mensal",
      }),
      makeLancamento({
        id: "2",
        titulo: "Salário",
        tipo: "entrada",
        pago: true,
        categoria: "Salário",
        observacao: "Depósito empresa",
      }),
      makeLancamento({
        id: "3",
        titulo: "Supermercado",
        tipo: "saida",
        pago: true,
        categoria: "Alimentação",
        observacao: "Compras da semana",
      }),
    ];

    expect(
      filtrarLancamentos(lista, {
        tipo: "saida",
        status: "pendente",
        busca: "credito",
      }).map((i) => i.id),
    ).toEqual(["1"]);

    expect(
      filtrarLancamentos(lista, {
        tipo: "todos",
        status: "pago",
        busca: "alimentacao",
      }).map((i) => i.id),
    ).toEqual(["3"]);

    expect(
      filtrarLancamentos(lista, {
        tipo: "entrada",
        status: "todos",
        busca: "deposito",
      }).map((i) => i.id),
    ).toEqual(["2"]);
  });

  it("helpers de mês addMonthsFinYM e formatMonthYearFinBR funcionam na virada de ano", () => {
    expect(addMonthsFinYM("2026-12", 1)).toBe("2027-01");
    expect(addMonthsFinYM("2026-01", -1)).toBe("2025-12");
    expect(addMonthsFinYM("2026-02", -5)).toBe("2025-09");
    expect(formatMonthYearFinBR("2026-12")).toBe("Dezembro de 2026");
  });
});
