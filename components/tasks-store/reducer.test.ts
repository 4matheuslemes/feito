import { describe, expect, it } from "vitest";
import { initialState, tasksReducer } from "./reducer";
import type { State } from "./types";
import type {
  Checkin,
  Etiqueta,
  Habito,
  Limite,
  Parcelamento,
  Plan,
  Recorrencia,
  Sonho,
  Task,
} from "@/lib/types";

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    titulo: "Aluguel",
    data: "2026-04-10",
    feito: false,
    grupo: null,
    serie_id: null,
    criado_em: "2026-04-01T00:00:00Z",
    plano_id: null,
    etiqueta_id: null,
    recorrencia_id: null,
    parcelamento_id: null,
    parcela_numero: null,
    valor: 1500,
    tipo: "saida",
    valor_pago: null,
    feito_em: null,
    ...overrides,
  };
}

function makePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    id: "p1",
    nome: "Viagem",
    data_inicio: "2026-01-01",
    data_fim: "2026-12-31",
    saldo_inicial: 2000,
    ...overrides,
  };
}

function makeEtiqueta(overrides: Partial<Etiqueta> = {}): Etiqueta {
  return {
    id: "e1",
    nome: "Moradia",
    cor: "azul",
    icone: "home",
    ...overrides,
  };
}

function makeHabito(overrides: Partial<Habito> = {}): Habito {
  return {
    id: "h1",
    titulo: "Correr",
    meta_semanal: 3,
    data_inicio: "2026-01-01",
    data_fim: null,
    etiqueta_id: null,
    ativo: true,
    criado_em: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeRecorrencia(overrides: Partial<Recorrencia> = {}): Recorrencia {
  return {
    id: "rec1",
    titulo: "Condomínio",
    dia_do_mes: 5,
    valor: 450,
    tipo: "saida",
    plano_id: null,
    etiqueta_id: null,
    data_inicio: "2026-01-01",
    data_fim: null,
    gerado_ate: "2026-06-30",
    ativo: true,
    criado_em: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeParcelamento(overrides: Partial<Parcelamento> = {}): Parcelamento {
  return {
    id: "parc1",
    titulo: "Sofá",
    valor_parcela: 250,
    total_parcelas: 6,
    numero_inicial: 1,
    data_inicial: "2026-02-10",
    dia_do_mes: 10,
    plano_id: null,
    etiqueta_id: null,
    ativo: true,
    quitado_em: null,
    valor_quitacao: null,
    criado_em: "2026-02-01T00:00:00Z",
    ...overrides,
  };
}

function makeCheckin(overrides: Partial<Checkin> = {}): Checkin {
  return {
    id: "chk1",
    plano_id: "p1",
    semana_inicio: "2026-04-06",
    saldo_informado: 1200,
    saldo_projetado: 1300,
    saldo_realizado: 1250,
    observacao: null,
    criado_em: "2026-04-12T10:00:00Z",
    ...overrides,
  };
}

function makeLimite(overrides: Partial<Limite> = {}): Limite {
  return {
    id: "lim1",
    etiqueta_id: "e1",
    valor_mensal: 800,
    criado_em: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeSonho(overrides: Partial<Sonho> = {}): Sonho {
  return {
    id: "s1",
    titulo: "Casa própria",
    descricao: null,
    valor_estimado: 50000,
    prazo: "2028-01-01",
    etiqueta_id: null,
    etapas: [],
    realizado: false,
    realizado_em: null,
    criado_em: "2026-04-01T10:00:00Z",
    ...overrides,
  };
}

function makeState(overrides: Partial<State> = {}): State {
  return {
    ...initialState,
    status: "ready",
    today: "2026-04-10",
    ...overrides,
  };
}

describe("tasks-store/reducer — removePlan e restorePlan", () => {
  it("removePlan limpa plano_id em tasks, recorrencias e parcelamentos e remove checkins do plano", () => {
    const plan1 = makePlan({ id: "p1", nome: "Viagem" });
    const plan2 = makePlan({ id: "p2", nome: "Reserva" });

    const state = makeState({
      plans: [plan1, plan2],
      tasks: [
        makeTask({ id: "t1", plano_id: "p1" }),
        makeTask({ id: "t2", plano_id: "p2" }),
        makeTask({ id: "t3", plano_id: null }),
      ],
      recorrencias: [
        makeRecorrencia({ id: "r1", plano_id: "p1" }),
        makeRecorrencia({ id: "r2", plano_id: "p2" }),
      ],
      parcelamentos: [
        makeParcelamento({ id: "pc1", plano_id: "p1" }),
        makeParcelamento({ id: "pc2", plano_id: "p2" }),
      ],
      checkins: [
        makeCheckin({ id: "c1", plano_id: "p1", semana_inicio: "2026-04-06" }),
        makeCheckin({ id: "c2", plano_id: "p1", semana_inicio: "2026-03-30" }),
        makeCheckin({ id: "c3", plano_id: "p2", semana_inicio: "2026-04-06" }),
      ],
    });

    const next = tasksReducer(state, { type: "removePlan", id: "p1" });

    expect(next.plans.map((p) => p.id)).toEqual(["p2"]);
    expect(next.tasks.find((t) => t.id === "t1")?.plano_id).toBeNull();
    expect(next.tasks.find((t) => t.id === "t2")?.plano_id).toBe("p2");
    expect(next.tasks.find((t) => t.id === "t3")?.plano_id).toBeNull();
    expect(next.recorrencias.find((r) => r.id === "r1")?.plano_id).toBeNull();
    expect(next.recorrencias.find((r) => r.id === "r2")?.plano_id).toBe("p2");
    expect(next.parcelamentos.find((p) => p.id === "pc1")?.plano_id).toBeNull();
    expect(next.parcelamentos.find((p) => p.id === "pc2")?.plano_id).toBe("p2");
    expect(next.checkins.map((c) => c.id)).toEqual(["c3"]);
  });

  it("restorePlan restaura plano, vínculos e checkins no rollback sem sobrescrever vínculos já alterados", () => {
    const plan1 = makePlan({ id: "p1", nome: "Viagem", data_fim: "2026-06-30" });
    const plan2 = makePlan({ id: "p2", nome: "Reserva", data_fim: "2026-12-31" });
    const chk1 = makeCheckin({ id: "c1", plano_id: "p1", semana_inicio: "2026-04-06" });
    const chk2 = makeCheckin({ id: "c2", plano_id: "p2", semana_inicio: "2026-03-30" });

    // Estado após removePlan, simulando que t2 foi revinculada a p2 antes do rollback
    const afterRemove = makeState({
      plans: [plan2],
      tasks: [
        makeTask({ id: "t1", plano_id: null }),
        makeTask({ id: "t2", plano_id: "p2" }),
      ],
      recorrencias: [makeRecorrencia({ id: "r1", plano_id: null })],
      parcelamentos: [makeParcelamento({ id: "pc1", plano_id: null })],
      checkins: [chk2],
    });

    const restored = tasksReducer(afterRemove, {
      type: "restorePlan",
      plan: plan1,
      taskIds: new Set(["t1", "t2"]),
      recorrenciaIds: new Set(["r1"]),
      parcelamentoIds: new Set(["pc1"]),
      restoredCheckins: [chk1],
    });

    // p1 tem data_fim mais próxima que p2
    expect(restored.plans.map((p) => p.id)).toEqual(["p1", "p2"]);
    expect(restored.tasks.find((t) => t.id === "t1")?.plano_id).toBe("p1");
    // t2 já está vinculada a p2, então rollback não sobrescreve
    expect(restored.tasks.find((t) => t.id === "t2")?.plano_id).toBe("p2");
    expect(restored.recorrencias.find((r) => r.id === "r1")?.plano_id).toBe("p1");
    expect(restored.parcelamentos.find((p) => p.id === "pc1")?.plano_id).toBe("p1");
    // Checkins ordenados por semana_inicio decrescente
    expect(restored.checkins.map((c) => c.id)).toEqual(["c1", "c2"]);
  });
});

describe("tasks-store/reducer — tarefas (update, guard, add em lote e deduplicação)", () => {
  it("update aplica toggle/edição e reordena quando data ou titulo mudam", () => {
    const t1 = makeTask({ id: "t1", titulo: "B", data: "2026-04-10", feito: false });
    const t2 = makeTask({ id: "t2", titulo: "A", data: "2026-04-12", feito: false });
    const state = makeState({ tasks: [t1, t2] });

    // Toggle otimista de t1
    const toggled = tasksReducer(state, {
      type: "update",
      id: "t1",
      changes: { feito: true, feito_em: "2026-04-10", valor_pago: 1500 },
    });
    expect(toggled.tasks[0]).toMatchObject({
      id: "t1",
      feito: true,
      feito_em: "2026-04-10",
      valor_pago: 1500,
    });
    expect(toggled.tasks[1]).toBe(t2);

    // Alterar data de t1 para depois de t2 reordena
    const moved = tasksReducer(toggled, {
      type: "update",
      id: "t1",
      changes: { data: "2026-04-15" },
    });
    expect(moved.tasks.map((t) => t.id)).toEqual(["t2", "t1"]);

    // Sem mudança efetiva preserva a referência do state
    const noop = tasksReducer(moved, {
      type: "update",
      id: "t2",
      changes: { titulo: "A" },
    });
    expect(noop).toBe(moved);
  });

  it("update respeita guard no rollback: reverte se bate e ignora se o usuário já alterou depois", () => {
    const t1 = makeTask({ id: "t1", feito: true, feito_em: "2026-04-10", valor_pago: 1500 });
    const state = makeState({ tasks: [t1] });

    // Guard bate (feito === true) -> rollback aplicado
    const rolledBack = tasksReducer(state, {
      type: "update",
      id: "t1",
      changes: { feito: false, feito_em: null, valor_pago: null },
      guard: { feito: true },
    });
    expect(rolledBack.tasks[0]).toMatchObject({
      feito: false,
      feito_em: null,
      valor_pago: null,
    });

    // Guard não bate (já está feito: false, mas guard exige feito: true) -> ignorado
    const ignored = tasksReducer(rolledBack, {
      type: "update",
      id: "t1",
      changes: { titulo: "Revertido indevidamente" },
      guard: { feito: true },
    });
    expect(ignored).toBe(rolledBack);
  });

  it("add deduplica por id, substitui entradas existentes e mantém ordenação", () => {
    const existing1 = makeTask({ id: "t1", titulo: "Antiga", data: "2026-04-10" });
    const existing2 = makeTask({ id: "t2", titulo: "B", data: "2026-04-12" });
    const state = makeState({ tasks: [existing1, existing2] });

    // Lote vazio mantém referência
    expect(tasksReducer(state, { type: "add", tasks: [] })).toBe(state);

    const updatedT1 = makeTask({ id: "t1", titulo: "Atualizada", data: "2026-04-15" });
    const newT0 = makeTask({ id: "t0", titulo: "Primeira", data: "2026-04-01" });

    const next = tasksReducer(state, {
      type: "add",
      tasks: [updatedT1, newT0],
    });

    expect(next.tasks.map((t) => t.id)).toEqual(["t0", "t2", "t1"]);
    expect(next.tasks.find((t) => t.id === "t1")?.titulo).toBe("Atualizada");
  });

  it("updateManyDates e remove atualizam múltiplas tarefas e preservam identidade quando no-op", () => {
    const t1 = makeTask({ id: "t1", data: "2026-04-08" });
    const t2 = makeTask({ id: "t2", data: "2026-04-09" });
    const t3 = makeTask({ id: "t3", data: "2026-04-11" });
    const state = makeState({ tasks: [t1, t2, t3] });

    const moved = tasksReducer(state, {
      type: "updateManyDates",
      datesById: new Map([
        ["t1", "2026-04-12"],
        ["t2", "2026-04-10"],
      ]),
    });
    expect(moved.tasks.map((t) => `${t.id}:${t.data}`)).toEqual([
      "t2:2026-04-10",
      "t3:2026-04-11",
      "t1:2026-04-12",
    ]);

    // No-op quando datas já batem
    const movedNoop = tasksReducer(moved, {
      type: "updateManyDates",
      datesById: new Map([["t2", "2026-04-10"]]),
    });
    expect(movedNoop).toBe(moved);

    // Remoção em lote e no-op quando id não existe
    expect(tasksReducer(moved, { type: "remove", ids: new Set(["nao-existe"]) })).toBe(moved);
    const removed = tasksReducer(moved, {
      type: "remove",
      ids: new Set(["t1", "t3"]),
    });
    expect(removed.tasks.map((t) => t.id)).toEqual(["t2"]);
  });
});

describe("tasks-store/reducer — ciclo de vida, merge e removeEtiqueta/restoreEtiqueta", () => {
  it("hydrate não sobrescreve estado ready, failed é silencioso quando ready e reset preserva today", () => {
    const withToday = tasksReducer(initialState, { type: "today", today: "2026-04-10" });
    const hydrated = tasksReducer(withToday, {
      type: "hydrate",
      tasks: [makeTask()],
      plans: [],
      etiquetas: [],
      habitos: [],
      registros: [],
      recorrencias: [],
      parcelamentos: [],
      checkins: [],
      limites: [],
      sonhos: [],
    });
    expect(hydrated.status).toBe("ready");
    expect(hydrated.tasks).toHaveLength(1);

    // Segundo hydrate é ignorado quando já está ready
    const ignoredHydrate = tasksReducer(hydrated, {
      type: "hydrate",
      tasks: [],
      plans: [],
      etiquetas: [],
      habitos: [],
      registros: [],
      recorrencias: [],
      parcelamentos: [],
      checkins: [],
      limites: [],
      sonhos: [],
    });
    expect(ignoredHydrate).toBe(hydrated);

    // Falha em segundo plano não tira o status de ready
    expect(tasksReducer(hydrated, { type: "failed" })).toBe(hydrated);

    // Reset limpa dados mas preserva today
    const reset = tasksReducer(hydrated, { type: "reset" });
    expect(reset.status).toBe("loading");
    expect(reset.tasks).toEqual([]);
    expect(reset.today).toBe("2026-04-10");
  });

  it("merge preserva referência do state quando todas as listas permanecem idênticas", () => {
    const task = makeTask();
    const state = makeState({ tasks: [task] });

    const merged = tasksReducer(state, {
      type: "merge",
      tasks: [{ ...task }],
      plans: [],
      etiquetas: [],
      habitos: [],
      registros: [],
      recorrencias: [],
      parcelamentos: [],
      checkins: [],
      limites: [],
      sonhos: [],
      locked: new Set(),
    });
    expect(merged).toBe(state);
  });

  it("removeEtiqueta limpa vínculos e limites (incluindo sonhos), e restoreEtiqueta restaura no rollback", () => {
    const etiqueta = makeEtiqueta({ id: "e1" });
    const limite = makeLimite({ id: "lim1", etiqueta_id: "e1" });
    const state = makeState({
      etiquetas: [etiqueta],
      tasks: [makeTask({ id: "t1", etiqueta_id: "e1" })],
      habitos: [makeHabito({ id: "h1", etiqueta_id: "e1" })],
      recorrencias: [makeRecorrencia({ id: "r1", etiqueta_id: "e1" })],
      parcelamentos: [makeParcelamento({ id: "pc1", etiqueta_id: "e1" })],
      sonhos: [
        makeSonho({ id: "s1", etiqueta_id: "e1" }),
        makeSonho({ id: "s2", etiqueta_id: "e2" }),
      ],
      limites: [limite],
    });

    const removed = tasksReducer(state, { type: "removeEtiqueta", id: "e1" });
    expect(removed.etiquetas).toEqual([]);
    expect(removed.tasks[0].etiqueta_id).toBeNull();
    expect(removed.habitos[0].etiqueta_id).toBeNull();
    expect(removed.recorrencias[0].etiqueta_id).toBeNull();
    expect(removed.parcelamentos[0].etiqueta_id).toBeNull();
    expect(removed.sonhos.find((s) => s.id === "s1")?.etiqueta_id).toBeNull();
    expect(removed.sonhos.find((s) => s.id === "s2")?.etiqueta_id).toBe("e2");
    expect(removed.limites).toEqual([]);

    const restored = tasksReducer(removed, {
      type: "restoreEtiqueta",
      etiqueta,
      taskIds: new Set(["t1"]),
      habitoIds: new Set(["h1"]),
      recorrenciaIds: new Set(["r1"]),
      parcelamentoIds: new Set(["pc1"]),
      sonhoIds: new Set(["s1"]),
      restoredLimites: [limite],
    });
    expect(restored.etiquetas).toEqual([etiqueta]);
    expect(restored.tasks[0].etiqueta_id).toBe("e1");
    expect(restored.habitos[0].etiqueta_id).toBe("e1");
    expect(restored.recorrencias[0].etiqueta_id).toBe("e1");
    expect(restored.parcelamentos[0].etiqueta_id).toBe("e1");
    expect(restored.sonhos.find((s) => s.id === "s1")?.etiqueta_id).toBe("e1");
    expect(restored.sonhos.find((s) => s.id === "s2")?.etiqueta_id).toBe("e2");
    expect(restored.limites).toEqual([limite]);
  });

  it("addSonho, updateSonho (com guard), removeSonho e restoreSonho funcionam e mantêm ordenação", () => {
    const s1 = makeSonho({ id: "s1", titulo: "B", prazo: "2026-12-01" });
    const s2 = makeSonho({ id: "s2", titulo: "A", prazo: "2026-06-01" });

    let state = tasksReducer(makeState(), { type: "addSonho", sonho: s1 });
    state = tasksReducer(state, { type: "addSonho", sonho: s2 });
    expect(state.sonhos.map((s) => s.id)).toEqual(["s2", "s1"]);

    // Marca s2 como realizado: vai para o final
    const done = tasksReducer(state, {
      type: "updateSonho",
      id: "s2",
      changes: { realizado: true, realizado_em: "2026-04-10" },
    });
    expect(done.sonhos.map((s) => s.id)).toEqual(["s1", "s2"]);

    // Guard que não bate não altera o estado
    const ignored = tasksReducer(done, {
      type: "updateSonho",
      id: "s2",
      changes: { realizado: false, realizado_em: null },
      guard: { realizado: false },
    });
    expect(ignored).toBe(done);

    // Remove e restaura
    const removed = tasksReducer(done, { type: "removeSonho", id: "s1" });
    expect(removed.sonhos.map((s) => s.id)).toEqual(["s2"]);
    const restored = tasksReducer(removed, { type: "restoreSonho", sonho: s1 });
    expect(restored.sonhos.map((s) => s.id)).toEqual(["s1", "s2"]);
  });
});
