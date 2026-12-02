import { describe, expect, it } from "vitest";
import {
  buildLedger,
  economiaTotal,
  groupByWeek,
  ledgerBalance,
  mapTaskRow,
  projecaoAtualizada,
  projectedBalance,
  projectionsForRange,
  saldoRealizado,
  sortPlansForDisplay,
  valorEfetivo,
} from "@/lib/plans";
import type { Plan, Task } from "@/lib/types";

function makePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    id: "p1",
    nome: "Plano Principal",
    data_inicio: "2026-03-01",
    data_fim: "2026-06-30",
    saldo_inicial: 1000,
    ...overrides,
  };
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    titulo: "Item",
    data: "2026-03-10",
    feito: false,
    grupo: null,
    serie_id: null,
    criado_em: "2026-03-01T00:00:00Z",
    plano_id: "p1",
    etiqueta_id: null,
    valor: 100,
    tipo: "saida",
    ...overrides,
  };
}

describe("lib/plans", () => {
  it("valorEfetivo prioriza valor_pago finito (inclusive 0) e faz fallback para valor", () => {
    expect(valorEfetivo({ valor: 100, valor_pago: 80 })).toBe(80);
    expect(valorEfetivo({ valor: 100, valor_pago: 0 })).toBe(0);
    expect(valorEfetivo({ valor: 100, valor_pago: null })).toBe(100);
    expect(valorEfetivo({ valor: 100, valor_pago: undefined })).toBe(100);
    expect(valorEfetivo({ valor: null, valor_pago: null })).toBeNull();
  });

  it("saldoRealizado considera apenas itens feitos do plano até ateISO usando valorEfetivo", () => {
    const plan = makePlan({ id: "p1", saldo_inicial: 1000 });
    const tasks: Task[] = [
      makeTask({ id: "1", data: "2026-03-05", feito: true, tipo: "entrada", valor: 500, valor_pago: 550 }),
      makeTask({ id: "2", data: "2026-03-10", feito: true, tipo: "saida", valor: 200, valor_pago: 150 }),
      makeTask({ id: "3", data: "2026-03-10", feito: false, tipo: "saida", valor: 300, valor_pago: 50 }),
      makeTask({ id: "4", data: "2026-03-12", feito: true, tipo: "saida", valor: 100 }),
      makeTask({ id: "5", data: "2026-03-08", feito: true, plano_id: "p2", tipo: "saida", valor: 999 }),
      makeTask({ id: "6", data: "2026-03-09", feito: true, tipo: null, valor: null }),
    ];

    // 1000 + 550 - 150 = 1400
    expect(saldoRealizado(plan, tasks, "2026-03-10")).toBe(1400);
  });

  it("projecaoAtualizada soma feitos com valorEfetivo e pendentes com valor previsto até ateISO", () => {
    const plan = makePlan({ id: "p1", saldo_inicial: 1000 });
    const tasks: Task[] = [
      makeTask({ id: "1", data: "2026-03-05", feito: true, tipo: "entrada", valor: 500, valor_pago: 520 }),
      makeTask({ id: "2", data: "2026-03-08", feito: true, tipo: "saida", valor: 200, valor_pago: 180 }),
      // Pendente ignora valor_pago e usa valor previsto (300)
      makeTask({ id: "3", data: "2026-03-10", feito: false, tipo: "saida", valor: 300, valor_pago: 50 }),
      makeTask({ id: "4", data: "2026-03-20", feito: false, tipo: "saida", valor: 999 }),
    ];

    // 1000 + 520 - 180 - 300 = 1040
    expect(projecaoAtualizada(plan, tasks, "2026-03-15")).toBe(1040);
  });

  it("economiaTotal soma apenas saídas feitas onde valor_pago < valor, ignorando entradas e pendentes", () => {
    const tasks: Task[] = [
      // Saída feita com desconto: economia 20.15
      makeTask({ id: "1", feito: true, tipo: "saida", valor: 100.3, valor_pago: 80.15 }),
      // Saída feita com desconto: economia 10.20
      makeTask({ id: "2", feito: true, tipo: "saida", valor: 50.2, valor_pago: 40 }),
      // Saída feita com acréscimo (não gera economia negativa)
      makeTask({ id: "3", feito: true, tipo: "saida", valor: 100, valor_pago: 120 }),
      // Saída feita paga no valor exato
      makeTask({ id: "4", feito: true, tipo: "saida", valor: 100, valor_pago: 100 }),
      // Saída feita sem valor_pago
      makeTask({ id: "5", feito: true, tipo: "saida", valor: 100, valor_pago: null }),
      // Saída pendente com valor_pago menor (deve ser ignorada)
      makeTask({ id: "6", feito: false, tipo: "saida", valor: 200, valor_pago: 100 }),
      // Entrada feita com valor_pago menor (nunca conta como economia)
      makeTask({ id: "7", feito: true, tipo: "entrada", valor: 500, valor_pago: 400 }),
    ];

    expect(economiaTotal(tasks)).toBe(30.35);
  });

  it("buildLedger e ledgerBalance batem com projectedBalance e projectionsForRange preserva ordem", () => {
    const p1 = makePlan({ id: "p1", nome: "A", saldo_inicial: 100 });
    const p2 = makePlan({ id: "p2", nome: "B", saldo_inicial: 500 });
    const p3 = makePlan({ id: "p3", nome: "C", saldo_inicial: 250 });

    const tasks: Task[] = [
      makeTask({ id: "1", plano_id: "p1", data: "2026-03-10", feito: true, tipo: "saida", valor: 40, valor_pago: 10 }),
      makeTask({ id: "2", plano_id: "p1", data: "2026-03-10", feito: false, tipo: "entrada", valor: 80 }),
      makeTask({ id: "3", plano_id: "p1", data: "2026-03-15", feito: false, tipo: "saida", valor: 25 }),
      makeTask({ id: "4", plano_id: "p2", data: "2026-03-20", feito: false, tipo: "saida", valor: 100 }),
    ];

    const ledger = buildLedger([p1, p2, p3], tasks);

    for (const date of ["2026-03-01", "2026-03-10", "2026-03-12", "2026-03-15", "2026-03-31"]) {
      expect(ledgerBalance(ledger, p1, date)).toBe(projectedBalance(p1, tasks, date));
      expect(ledgerBalance(ledger, p3, date)).toBe(projectedBalance(p3, tasks, date));
    }
    // projectedBalance usa valor previsto (100 - 40 + 80 = 140)
    expect(ledgerBalance(ledger, p1, "2026-03-10")).toBe(140);

    const windowTasks = [tasks[3], tasks[0]];
    expect(projectionsForRange([p1, p2, p3], ledger, windowTasks, "2026-03-15")).toEqual([
      { plan: p1, saldo: 115 },
      { plan: p2, saldo: 500 },
    ]);
  });

  it("groupByWeek agrupa tarefas por semana (segunda a domingo) e por dia", () => {
    const tasks: Task[] = [
      makeTask({ id: "1", data: "2026-03-15" }), // domingo da semana 2026-03-09..2026-03-15
      makeTask({ id: "2", data: "2026-03-09" }), // segunda
      makeTask({ id: "3", data: "2026-03-09" }), // segunda (mesmo dia)
      makeTask({ id: "4", data: "2026-03-16" }), // segunda da semana seguinte
    ];

    const groups = groupByWeek(tasks);
    expect(groups).toHaveLength(2);

    expect(groups[0].weekStart).toBe("2026-03-09");
    expect(groups[0].weekEnd).toBe("2026-03-15");
    expect(groups[0].tasks.map((t) => t.id)).toEqual(["1", "2", "3"]);
    expect(groups[0].days).toHaveLength(2);
    expect(groups[0].days[0][0]).toBe("2026-03-15");
    expect(groups[0].days[1][0]).toBe("2026-03-09");
    expect(groups[0].days[1][1]).toHaveLength(2);

    expect(groups[1].weekStart).toBe("2026-03-16");
    expect(groups[1].weekEnd).toBe("2026-03-22");
  });

  it("mapTaskRow e sortPlansForDisplay convertem strings numéricas e ordenam ativos antes de encerrados", () => {
    const mapped = mapTaskRow({
      id: "t-99",
      titulo: "Mercado",
      data: "2026-03-10",
      feito: true,
      valor: "123.45",
      valor_pago: "100.5",
      tipo: "saida",
      parcela_numero: "2",
    });
    expect(mapped.valor).toBe(123.45);
    expect(mapped.valor_pago).toBe(100.5);
    expect(mapped.parcela_numero).toBe(2);
    expect(mapped.tipo).toBe("saida");

    const semValor = mapTaskRow({ id: "t-100", valor: null, tipo: "saida" });
    expect(semValor.tipo).toBeNull();

    const pEncerrado = makePlan({ id: "1", nome: "Antigo", data_fim: "2026-03-01" });
    const pSemFim = makePlan({ id: "2", nome: "Continuo", data_fim: null });
    const pAtivoCurto = makePlan({ id: "3", nome: "Curto", data_fim: "2026-03-20" });
    expect(
      sortPlansForDisplay([pEncerrado, pSemFim, pAtivoCurto], "2026-03-10").map((p) => p.id),
    ).toEqual(["3", "2", "1"]);
  });
});
