import { describe, expect, it } from "vitest";
import {
  addMonthsFinYM,
  competenciasParaGerar,
  diaEfetivoFin,
  filtrarLancamentos,
  formatMonthYearFinBR,
  gastosPorCategoria,
  gerarParcelasFin,
  mapFinConfigRow,
  mapFinContaFixaRow,
  mapFinFinanciamentoRow,
  mapFinLancamentoRow,
  mesDoLancamento,
  proximaCompetenciaConta,
  resumoContasFixasFin,
  resumoFinanciamento,
  resumoGeralFinanciamentos,
  resumoMesFin,
  saldoAcumuladoAte,
  serieUltimosMeses,
  totalMinimoFinanciamento,
  valorEfetivoFin,
  type FinContaFixa,
  type FinFinanciamento,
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

  it("diaEfetivoFin ajusta fevereiro bissexto/comum e meses de 30 dias", () => {
    expect(diaEfetivoFin(2024, 2, 31)).toBe(29);
    expect(diaEfetivoFin(2024, 2, 30)).toBe(29);
    expect(diaEfetivoFin(2026, 2, 31)).toBe(28);
    expect(diaEfetivoFin(2026, 4, 31)).toBe(30);
    expect(diaEfetivoFin(2026, 6, 31)).toBe(30);
    expect(diaEfetivoFin(2026, 12, 31)).toBe(31);
    expect(diaEfetivoFin(2026, 5, 0)).toBe(1);
  });

  it("competenciasParaGerar respeita ativo, data_inicio, data_fim e ajuste de dia", () => {
    const contaBase: FinContaFixa = {
      id: "cf-1",
      titulo: "Aluguel",
      tipo: "saida",
      valor: 1800,
      categoria: "Moradia",
      dia_vencimento: 31,
      data_inicio: "2026-01-15",
      data_fim: "2026-04-30",
      ativo: true,
    };

    expect(competenciasParaGerar(contaBase, "2025-12", "2026-05")).toEqual([
      { competencia: "2026-01", data: "2026-01-31" },
      { competencia: "2026-02", data: "2026-02-28" },
      { competencia: "2026-03", data: "2026-03-31" },
      { competencia: "2026-04", data: "2026-04-30" },
    ]);

    // Conta pausada não gera nada
    expect(
      competenciasParaGerar({ ...contaBase, ativo: false }, "2026-01", "2026-04"),
    ).toEqual([]);

    // Se data_inicio for depois do dia de vencimento naquele mês, pula o mês inicial
    expect(
      competenciasParaGerar(
        {
          ...contaBase,
          dia_vencimento: 5,
          data_inicio: "2026-01-10",
          data_fim: "2026-03-04",
        },
        "2026-01",
        "2026-03",
      ),
    ).toEqual([{ competencia: "2026-02", data: "2026-02-05" }]);
  });

  it("proximaCompetenciaConta calcula o próximo vencimento e resumoContasFixasFin soma ativas", () => {
    const aluguel: FinContaFixa = {
      id: "cf-1",
      titulo: "Aluguel",
      tipo: "saida",
      valor: 2000,
      categoria: "Moradia",
      dia_vencimento: 10,
      data_inicio: "2026-01-01",
      data_fim: null,
      ativo: true,
    };
    const salario: FinContaFixa = {
      id: "cf-2",
      titulo: "Salário",
      tipo: "entrada",
      valor: 6500,
      categoria: "Salário",
      dia_vencimento: 5,
      data_inicio: "2026-01-01",
      data_fim: null,
      ativo: true,
    };
    const academiaPausada: FinContaFixa = {
      id: "cf-3",
      titulo: "Academia",
      tipo: "saida",
      valor: 150,
      categoria: "Saúde",
      dia_vencimento: 15,
      data_inicio: "2026-01-01",
      data_fim: null,
      ativo: false,
    };

    expect(proximaCompetenciaConta(aluguel, "2026-12-04")).toBe("2026-12-10");
    expect(proximaCompetenciaConta(aluguel, "2026-12-10")).toBe("2026-12-10");
    expect(proximaCompetenciaConta(aluguel, "2026-12-11")).toBe("2027-01-10");
    expect(proximaCompetenciaConta(academiaPausada, "2026-12-04")).toBeNull();
    expect(
      proximaCompetenciaConta(
        { ...aluguel, data_fim: "2026-11-30" },
        "2026-12-04",
      ),
    ).toBeNull();

    expect(resumoContasFixasFin([aluguel, salario, academiaPausada])).toEqual({
      ativas: 2,
      pausadas: 1,
      entradasMensais: 6500,
      saidasMensais: 2000,
      saldoMensal: 4500,
    });
  });

  it("gerarParcelasFin suporta numero_inicial > 1, categoria padrão e financiamento longo de 360 parcelas", () => {
    const finParcial: FinFinanciamento = {
      id: "fin-1",
      titulo: "Carro",
      categoria: null,
      valor_parcela: 1250.5,
      total_parcelas: 6,
      numero_inicial: 4,
      dia_vencimento: 31,
      data_inicial: "2026-01-31",
      ativo: true,
      quitado_em: null,
      valor_quitacao: null,
    };

    const geradas = gerarParcelasFin(finParcial);
    expect(geradas).toHaveLength(3);
    expect(geradas).toEqual([
      {
        titulo: "Carro (4/6)",
        tipo: "saida",
        valor: 1250.5,
        data: "2026-01-31",
        pago: false,
        pago_em: null,
        valor_pago: null,
        categoria: "Financiamento",
        observacao: null,
        competencia: null,
        conta_fixa_id: null,
        financiamento_id: "fin-1",
        parcela_numero: 4,
      },
      {
        titulo: "Carro (5/6)",
        tipo: "saida",
        valor: 1250.5,
        data: "2026-02-28",
        pago: false,
        pago_em: null,
        valor_pago: null,
        categoria: "Financiamento",
        observacao: null,
        competencia: null,
        conta_fixa_id: null,
        financiamento_id: "fin-1",
        parcela_numero: 5,
      },
      {
        titulo: "Carro (6/6)",
        tipo: "saida",
        valor: 1250.5,
        data: "2026-03-31",
        pago: false,
        pago_em: null,
        valor_pago: null,
        categoria: "Financiamento",
        observacao: null,
        competencia: null,
        conta_fixa_id: null,
        financiamento_id: "fin-1",
        parcela_numero: 6,
      },
    ]);

    const imovel: FinFinanciamento = {
      id: "fin-360",
      titulo: "Apartamento",
      categoria: "Moradia",
      valor_parcela: 2450,
      total_parcelas: 360,
      numero_inicial: 1,
      dia_vencimento: 15,
      data_inicial: "2026-01-15",
      ativo: true,
      quitado_em: null,
      valor_quitacao: null,
    };

    const parcelas360 = gerarParcelasFin(imovel);
    expect(parcelas360).toHaveLength(360);
    expect(parcelas360[0]).toMatchObject({
      titulo: "Apartamento (1/360)",
      data: "2026-01-15",
      categoria: "Moradia",
      parcela_numero: 1,
    });
    expect(parcelas360[359]).toMatchObject({
      titulo: "Apartamento (360/360)",
      data: "2055-12-15",
      categoria: "Moradia",
      parcela_numero: 360,
    });
  });

  it("resumoFinanciamento cobre aberto com parcela editada manualmente e quitado com desconto", () => {
    const finAberto: FinFinanciamento = {
      id: "fin-a",
      titulo: "Notebook",
      categoria: "Financiamento",
      valor_parcela: 500,
      total_parcelas: 4,
      numero_inicial: 1,
      dia_vencimento: 10,
      data_inicial: "2026-10-10",
      ativo: true,
      quitado_em: null,
      valor_quitacao: null,
    };

    const lancamentosAberto: FinLancamento[] = [
      makeLancamento({
        id: "p1",
        titulo: "Notebook (1/4)",
        data: "2026-10-10",
        valor: 500,
        pago: true,
        valor_pago: 480,
        pago_em: "2026-10-08",
        financiamento_id: "fin-a",
        parcela_numero: 1,
        competencia: null,
      }),
      makeLancamento({
        id: "p2",
        titulo: "Notebook (2/4)",
        data: "2026-11-10",
        valor: 525.5, // Editada manualmente
        pago: false,
        financiamento_id: "fin-a",
        parcela_numero: 2,
        competencia: null,
      }),
      makeLancamento({
        id: "p3",
        titulo: "Notebook (3/4)",
        data: "2026-12-10",
        valor: 500,
        pago: false,
        financiamento_id: "fin-a",
        parcela_numero: 3,
        competencia: null,
      }),
      makeLancamento({
        id: "p4",
        titulo: "Notebook (4/4)",
        data: "2027-01-10",
        valor: 500,
        pago: false,
        financiamento_id: "fin-a",
        parcela_numero: 4,
        competencia: null,
      }),
    ];

    expect(resumoFinanciamento(finAberto, lancamentosAberto)).toEqual({
      parcelasPagas: 1,
      parcelasPendentes: 3,
      totalGeradas: 4,
      valorPago: 480,
      valorRestante: 1525.5,
      economia: 20,
      quitado: false,
      proximaParcela: lancamentosAberto[1],
    });
    expect(totalMinimoFinanciamento(finAberto, lancamentosAberto)).toBe(1);

    // Financiamento quitado antecipadamente com desconto (espelho do RPC fin_quitar_financiamento)
    const finQuitado: FinFinanciamento = {
      id: "fin-q",
      titulo: "Moto",
      categoria: "Transporte",
      valor_parcela: 800,
      total_parcelas: 12,
      numero_inicial: 1,
      dia_vencimento: 20,
      data_inicial: "2026-01-20",
      ativo: false,
      quitado_em: "2026-03-15",
      valor_quitacao: 6800,
    };

    const lancamentosQuitado: FinLancamento[] = [
      makeLancamento({
        id: "q1",
        titulo: "Moto (1/12)",
        data: "2026-01-20",
        valor: 800,
        pago: true,
        valor_pago: 800,
        pago_em: "2026-01-20",
        financiamento_id: "fin-q",
        parcela_numero: 1,
        competencia: null,
      }),
      makeLancamento({
        id: "q2",
        titulo: "Moto (2/12)",
        data: "2026-02-20",
        valor: 800,
        pago: true,
        valor_pago: 800,
        pago_em: "2026-02-20",
        financiamento_id: "fin-q",
        parcela_numero: 2,
        competencia: null,
      }),
      makeLancamento({
        id: "q3",
        titulo: "Moto (quitação)",
        data: "2026-03-15",
        valor: 8000, // soma das 10 parcelas pendentes
        pago: true,
        valor_pago: 6800,
        pago_em: "2026-03-15",
        financiamento_id: "fin-q",
        parcela_numero: 3,
        competencia: null,
      }),
    ];

    expect(resumoFinanciamento(finQuitado, lancamentosQuitado)).toEqual({
      parcelasPagas: 3,
      parcelasPendentes: 0,
      totalGeradas: 3,
      valorPago: 8400,
      valorRestante: 0,
      economia: 1200,
      quitado: true,
      proximaParcela: null,
    });

    expect(
      resumoGeralFinanciamentos(
        [finAberto, finQuitado],
        [...lancamentosAberto, ...lancamentosQuitado],
      ),
    ).toEqual({
      ativos: 1,
      quitados: 1,
      totalRestante: 1525.5,
      parcelaMensalAtiva: 500,
      economiaTotal: 1220,
    });
  });
});
