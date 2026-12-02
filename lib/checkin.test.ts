import { describe, expect, it } from "vitest";
import {
  escolherPlanoDoCheckin,
  pendentesAte,
  projetadoNaSemana,
  proximaSegundaParaAdiar,
  realizadoNaSemana,
  semanaDoCheckin,
} from "@/lib/checkin";
import type { Checkin, Plan, Task } from "@/lib/types";

function makePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    id: "p1",
    nome: "Viagem",
    data_inicio: "2026-03-01",
    data_fim: "2026-06-30",
    saldo_inicial: 1000,
    ...overrides,
  };
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    titulo: "Parcela",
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

describe("lib/checkin", () => {
  it("semanaDoCheckin só dispara domingo (semana atual) e segunda (semana anterior), nunca terça a sábado", () => {
    const semCheckins: Pick<Checkin, "plano_id" | "semana_inicio">[] = [];

    // Domingo 2026-03-15 -> semana atual (segunda 2026-03-09)
    expect(semanaDoCheckin("2026-03-15", semCheckins, "p1")).toBe("2026-03-09");
    // Segunda 2026-03-16 -> semana anterior (segunda 2026-03-09)
    expect(semanaDoCheckin("2026-03-16", semCheckins, "p1")).toBe("2026-03-09");

    // Terça a sábado -> sempre null
    for (const diaUtil of [
      "2026-03-10", // terça
      "2026-03-11", // quarta
      "2026-03-12", // quinta
      "2026-03-13", // sexta
      "2026-03-14", // sábado
    ]) {
      expect(semanaDoCheckin(diaUtil, semCheckins, "p1")).toBeNull();
    }

    // Virada de ano: domingo 2026-01-04 e segunda 2026-01-05 -> 2025-12-29
    expect(semanaDoCheckin("2026-01-04", semCheckins, "p1")).toBe("2025-12-29");
    expect(semanaDoCheckin("2026-01-05", semCheckins, "p1")).toBe("2025-12-29");
  });

  it("semanaDoCheckin verifica pendência por plano_id e semana_inicio", () => {
    const checkins = [{ plano_id: "p1", semana_inicio: "2026-03-09" }];

    // Já feito para p1 na semana 2026-03-09 (nem domingo nem segunda disparam)
    expect(semanaDoCheckin("2026-03-15", checkins, "p1")).toBeNull();
    expect(semanaDoCheckin("2026-03-16", checkins, "p1")).toBeNull();

    // Outro plano ainda pendente
    expect(semanaDoCheckin("2026-03-15", checkins, "p2")).toBe("2026-03-09");
    expect(semanaDoCheckin("2026-03-16", checkins, "p2")).toBe("2026-03-09");

    expect(semanaDoCheckin("", checkins, "p1")).toBeNull();
    expect(semanaDoCheckin("2026-03-15", checkins, "")).toBeNull();
  });

  it("escolherPlanoDoCheckin prioriza ativos com mais itens com valor e desempata por data_fim", () => {
    const encerrado = makePlan({ id: "enc", nome: "Encerrado", data_fim: "2026-03-01" });
    const semFim = makePlan({ id: "sem", nome: "Sem Fim", data_fim: null });
    const maisProximo = makePlan({ id: "prox", nome: "Próximo", data_fim: "2026-04-01" });
    const maisItens = makePlan({ id: "top", nome: "Top", data_fim: "2026-12-01" });

    const tarefas: Task[] = [
      makeTask({ id: "1", plano_id: "enc", valor: 100 }),
      makeTask({ id: "2", plano_id: "enc", valor: 100 }),
      makeTask({ id: "3", plano_id: "enc", valor: 100 }),
      makeTask({ id: "4", plano_id: "sem", valor: 100 }),
      makeTask({ id: "5", plano_id: "prox", valor: 100 }),
      makeTask({ id: "6", plano_id: "top", valor: 100 }),
      makeTask({ id: "7", plano_id: "top", valor: 200 }),
    ];

    expect(
      escolherPlanoDoCheckin([encerrado, semFim, maisProximo, maisItens], tarefas, "2026-03-15")?.id,
    ).toBe("top");

    // Em empate (semFim vs maisProximo), vence data_fim mais próxima
    expect(
      escolherPlanoDoCheckin([encerrado, semFim, maisProximo], tarefas, "2026-03-15")?.id,
    ).toBe("prox");

    // Sem itens com valor
    expect(escolherPlanoDoCheckin([semFim], [], "2026-03-15")).toBeNull();
    expect(
      escolherPlanoDoCheckin([semFim], [], "2026-03-15", { requireValueTasks: false })?.id,
    ).toBe("sem");
  });

  it("pendentesAte, projetadoNaSemana, realizadoNaSemana e proximaSegundaParaAdiar", () => {
    const plano = makePlan({ id: "p1", saldo_inicial: 500 });
    const tarefas: Task[] = [
      makeTask({ id: "b", data: "2026-03-12", titulo: "B", feito: false, valor: 100 }),
      makeTask({ id: "a", data: "2026-03-12", titulo: "A", feito: false, valor: 50 }),
      makeTask({ id: "c", data: "2026-03-10", titulo: "C", feito: true, valor: 200, valor_pago: 150 }),
      makeTask({ id: "d", data: "2026-03-20", titulo: "D", feito: false, valor: 300 }),
    ];

    expect(pendentesAte(plano, tarefas, "2026-03-15").map((t) => t.id)).toEqual(["a", "b"]);
    // Projetado até 15/03 usa valor previsto: 500 - 200 - 100 - 50 = 150
    expect(projetadoNaSemana(plano, tarefas, "2026-03-15")).toBe(150);
    // Realizado até 15/03 usa feito com valorEfetivo: 500 - 150 = 350
    expect(realizadoNaSemana(plano, tarefas, "2026-03-15")).toBe(350);

    // Domingo 15/03 ou segunda 16/03 para semana 09..15/03 -> segunda 2026-03-16
    expect(proximaSegundaParaAdiar("2026-03-15", "2026-03-15")).toBe("2026-03-16");
    expect(proximaSegundaParaAdiar("2026-03-16", "2026-03-15")).toBe("2026-03-16");
    // Se hoje já passou de 16/03 (ex.: terça 17/03) -> segunda da próxima semana (23/03)
    expect(proximaSegundaParaAdiar("2026-03-17", "2026-03-15")).toBe("2026-03-23");
  });
});
