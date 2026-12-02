import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LEGACY_SNAPSHOT_PREFIXES,
  SNAPSHOT_PREFIX,
  SNAPSHOT_VERSION,
  clearSnapshots,
  compareTasks,
  isCheckinLike,
  isEtiquetaLike,
  isHabitoLike,
  isLimiteLike,
  isParcelamentoLike,
  isPlanLike,
  isRecorrenciaLike,
  isRegistroLike,
  isSonhoEtapaLike,
  isSonhoLike,
  isTaskLike,
  mergeById,
  readSnapshot,
  sameTask,
  writeSnapshot,
} from "./snapshot";
import type { Snapshot } from "./types";
import type {
  Checkin,
  Etiqueta,
  Habito,
  Limite,
  Parcelamento,
  Plan,
  Recorrencia,
  RegistroHabito,
  Sonho,
  Task,
} from "@/lib/types";

class MemoryStorage {
  private map = new Map<string, string>();

  get length(): number {
    return this.map.size;
  }

  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
  }
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    titulo: "Conta de luz",
    data: "2026-04-10",
    feito: false,
    grupo: null,
    serie_id: null,
    criado_em: "2026-04-01T00:00:00Z",
    plano_id: "p1",
    etiqueta_id: "e1",
    recorrencia_id: null,
    parcelamento_id: null,
    parcela_numero: null,
    valor: 120,
    tipo: "saida",
    valor_pago: null,
    feito_em: null,
    ...overrides,
  };
}

function makePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    id: "p1",
    nome: "Reserva",
    data_inicio: "2026-01-01",
    data_fim: "2026-12-31",
    saldo_inicial: 1000,
    ...overrides,
  };
}

function makeEtiqueta(overrides: Partial<Etiqueta> = {}): Etiqueta {
  return {
    id: "e1",
    nome: "Casa",
    cor: "azul",
    icone: "home",
    ...overrides,
  };
}

function makeHabito(overrides: Partial<Habito> = {}): Habito {
  return {
    id: "h1",
    titulo: "Ler 20 min",
    meta_semanal: 5,
    data_inicio: "2026-01-01",
    data_fim: null,
    etiqueta_id: "e1",
    ativo: true,
    criado_em: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeRegistro(overrides: Partial<RegistroHabito> = {}): RegistroHabito {
  return {
    id: "reg1",
    habito_id: "h1",
    data: "2026-04-10",
    ...overrides,
  };
}

function makeRecorrencia(overrides: Partial<Recorrencia> = {}): Recorrencia {
  return {
    id: "rec1",
    titulo: "Internet",
    dia_do_mes: 15,
    valor: 99.9,
    tipo: "saida",
    plano_id: "p1",
    etiqueta_id: "e1",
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
    titulo: "Notebook",
    valor_parcela: 300,
    total_parcelas: 10,
    numero_inicial: 1,
    data_inicial: "2026-01-10",
    dia_do_mes: 10,
    plano_id: "p1",
    etiqueta_id: "e1",
    ativo: true,
    quitado_em: null,
    valor_quitacao: null,
    criado_em: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeCheckin(overrides: Partial<Checkin> = {}): Checkin {
  return {
    id: "chk1",
    plano_id: "p1",
    semana_inicio: "2026-04-06",
    saldo_informado: 850,
    saldo_projetado: 900,
    saldo_realizado: 880,
    observacao: "Tudo certo",
    criado_em: "2026-04-12T10:00:00Z",
    ...overrides,
  };
}

function makeLimite(overrides: Partial<Limite> = {}): Limite {
  return {
    id: "lim1",
    etiqueta_id: "e1",
    valor_mensal: 500,
    criado_em: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeSonho(overrides: Partial<Sonho> = {}): Sonho {
  return {
    id: "s1",
    titulo: "Viagem ao Japão",
    descricao: "Duas semanas em outubro",
    valor_estimado: 15000,
    prazo: "2027-10-01",
    etiqueta_id: "e1",
    etapas: [{ id: "et1", titulo: "Passaporte", feito: true }],
    realizado: false,
    realizado_em: null,
    criado_em: "2026-04-01T10:00:00Z",
    ...overrides,
  };
}

function makeSnapshot(): Snapshot {
  return {
    tasks: [makeTask()],
    plans: [makePlan()],
    etiquetas: [makeEtiqueta()],
    habitos: [makeHabito()],
    registros: [makeRegistro()],
    recorrencias: [makeRecorrencia()],
    parcelamentos: [makeParcelamento()],
    checkins: [makeCheckin()],
    limites: [makeLimite()],
    sonhos: [makeSonho()],
  };
}

describe("tasks-store/snapshot — localStorage e versão", () => {
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = new MemoryStorage();
    vi.stubGlobal("window", { localStorage: storage });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("mantém SNAPSHOT_VERSION === 10 e faz round-trip completo via writeSnapshot/readSnapshot", () => {
    expect(SNAPSHOT_VERSION).toBe(10);
    const snap = makeSnapshot();
    writeSnapshot("user-1", snap);

    const raw = storage.getItem(SNAPSHOT_PREFIX + "user-1");
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw as string).v).toBe(10);

    expect(readSnapshot("user-1")).toEqual(snap);
  });

  it("invalida snapshot quando SNAPSHOT_VERSION não bate", () => {
    const snap = makeSnapshot();
    storage.setItem(
      SNAPSHOT_PREFIX + "user-1",
      JSON.stringify({ v: SNAPSHOT_VERSION - 1, ...snap }),
    );
    expect(readSnapshot("user-1")).toBeNull();

    storage.setItem(
      SNAPSHOT_PREFIX + "user-1",
      JSON.stringify({ v: SNAPSHOT_VERSION + 1, ...snap }),
    );
    expect(readSnapshot("user-1")).toBeNull();

    storage.setItem(SNAPSHOT_PREFIX + "user-1", JSON.stringify({ ...snap }));
    expect(readSnapshot("user-1")).toBeNull();
  });

  it("invalida snapshot quando JSON está corrompido ou incompleto", () => {
    storage.setItem(SNAPSHOT_PREFIX + "user-1", "{json-invalido");
    expect(readSnapshot("user-1")).toBeNull();

    storage.setItem(SNAPSHOT_PREFIX + "user-1", "null");
    expect(readSnapshot("user-1")).toBeNull();

    // Incompleto: falta a chave `limites`
    const { limites: _omitted, ...incomplete } = makeSnapshot();
    void _omitted;
    storage.setItem(
      SNAPSHOT_PREFIX + "user-1",
      JSON.stringify({ v: SNAPSHOT_VERSION, ...incomplete }),
    );
    expect(readSnapshot("user-1")).toBeNull();

    // Item inválido dentro de uma coleção
    const badSnap = {
      v: SNAPSHOT_VERSION,
      ...makeSnapshot(),
      tasks: [{ id: "t1", titulo: 123 }],
    };
    storage.setItem(SNAPSHOT_PREFIX + "user-1", JSON.stringify(badSnap));
    expect(readSnapshot("user-1")).toBeNull();
  });

  it("clearSnapshots remove chaves legadas e respeita keepUserId e onlyLegacy", () => {
    const legacyKey = LEGACY_SNAPSHOT_PREFIXES[0] + "user-old";
    const user1Key = SNAPSHOT_PREFIX + "user-1";
    const user2Key = SNAPSHOT_PREFIX + "user-2";
    const unrelatedKey = "outra:chave";

    storage.setItem(legacyKey, "{}");
    storage.setItem(user1Key, "{}");
    storage.setItem(user2Key, "{}");
    storage.setItem(unrelatedKey, "ok");

    clearSnapshots({ onlyLegacy: true });
    expect(storage.getItem(legacyKey)).toBeNull();
    expect(storage.getItem(user1Key)).toBe("{}");
    expect(storage.getItem(user2Key)).toBe("{}");
    expect(storage.getItem(unrelatedKey)).toBe("ok");

    clearSnapshots({ keepUserId: "user-1" });
    expect(storage.getItem(user1Key)).toBe("{}");
    expect(storage.getItem(user2Key)).toBeNull();
    expect(storage.getItem(unrelatedKey)).toBe("ok");

    clearSnapshots();
    expect(storage.getItem(user1Key)).toBeNull();
    expect(storage.getItem(unrelatedKey)).toBe("ok");
  });

  it("retorna null com segurança quando window não está disponível", () => {
    vi.unstubAllGlobals();
    expect(readSnapshot("user-1")).toBeNull();
  });
});

describe("tasks-store/snapshot — mergeById e identidade de referência", () => {
  it("preserva referência do array e de cada item quando nada mudou", () => {
    const t1 = makeTask({ id: "t1", data: "2026-04-10", titulo: "A" });
    const t2 = makeTask({ id: "t2", data: "2026-04-11", titulo: "B" });
    const current = [t1, t2];

    // Clones estruturalmente iguais simulando retorno da rede
    const fetched = [{ ...t2 }, { ...t1 }];
    const merged = mergeById(current, fetched, new Set(), sameTask, compareTasks);

    expect(merged).toBe(current);
    expect(merged[0]).toBe(t1);
    expect(merged[1]).toBe(t2);
  });

  it("retorna nova referência apenas para o item alterado, preservando os inalterados", () => {
    const t1 = makeTask({ id: "t1", data: "2026-04-10", titulo: "A", feito: false });
    const t2 = makeTask({ id: "t2", data: "2026-04-11", titulo: "B", feito: false });
    const current = [t1, t2];

    const t1Clone = { ...t1 };
    const t2Updated = { ...t2, feito: true, feito_em: "2026-04-11" };
    const merged = mergeById(
      current,
      [t1Clone, t2Updated],
      new Set(),
      sameTask,
      compareTasks,
    );

    expect(merged).not.toBe(current);
    expect(merged[0]).toBe(t1);
    expect(merged[1]).not.toBe(t2);
    expect(merged[1]).toBe(t2Updated);
  });

  it("respeita ids travados (locked): mantém versão local, criações pendentes e remoções pendentes", () => {
    const localEdited = makeTask({ id: "t1", data: "2026-04-10", titulo: "Local" });
    const localNew = makeTask({ id: "t3", data: "2026-04-12", titulo: "Nova local" });
    const current = [localEdited, localNew];

    const serverStale = makeTask({ id: "t1", data: "2026-04-10", titulo: "Servidor antigo" });
    const serverDeletedLocally = makeTask({ id: "t2", data: "2026-04-11", titulo: "Deletada" });
    const serverOther = makeTask({ id: "t4", data: "2026-04-13", titulo: "Do servidor" });

    const locked = new Set(["t1", "t2", "t3"]);
    const merged = mergeById(
      current,
      [serverStale, serverDeletedLocally, serverOther],
      locked,
      sameTask,
      compareTasks,
    );

    expect(merged.map((t) => t.id)).toEqual(["t1", "t3", "t4"]);
    expect(merged[0]).toBe(localEdited);
    expect(merged[1]).toBe(localNew);
    expect(merged[2]).toBe(serverOther);
  });
});

describe("tasks-store/snapshot — type guards", () => {
  it("valida objetos válidos em todos os type guards", () => {
    expect(isTaskLike(makeTask())).toBe(true);
    expect(
      isTaskLike(
        makeTask({
          plano_id: null,
          etiqueta_id: null,
          recorrencia_id: undefined,
          valor: null,
          tipo: null,
        }),
      ),
    ).toBe(true);
    expect(isPlanLike(makePlan())).toBe(true);
    expect(isPlanLike(makePlan({ data_inicio: null, data_fim: null }))).toBe(true);
    expect(isEtiquetaLike(makeEtiqueta())).toBe(true);
    expect(isHabitoLike(makeHabito())).toBe(true);
    expect(isRegistroLike(makeRegistro())).toBe(true);
    expect(isRecorrenciaLike(makeRecorrencia())).toBe(true);
    expect(
      isRecorrenciaLike(
        makeRecorrencia({
          valor: null,
          tipo: null,
          plano_id: null,
          etiqueta_id: null,
          gerado_ate: null,
        }),
      ),
    ).toBe(true);
    expect(isParcelamentoLike(makeParcelamento())).toBe(true);
    expect(isCheckinLike(makeCheckin())).toBe(true);
    expect(isCheckinLike(makeCheckin({ observacao: null }))).toBe(true);
    expect(isLimiteLike(makeLimite())).toBe(true);
    expect(isSonhoEtapaLike({ id: "et1", titulo: "Passo", feito: false })).toBe(true);
    expect(isSonhoLike(makeSonho())).toBe(true);
    expect(
      isSonhoLike(
        makeSonho({
          descricao: null,
          valor_estimado: null,
          prazo: null,
          etiqueta_id: null,
          etapas: [],
          realizado: true,
          realizado_em: "2026-05-01",
        }),
      ),
    ).toBe(true);
  });

  it("rejeita objetos inválidos, nulos e primitivos nos type guards", () => {
    for (const invalid of [null, undefined, "texto", 42, []]) {
      expect(isTaskLike(invalid)).toBe(false);
      expect(isPlanLike(invalid)).toBe(false);
      expect(isEtiquetaLike(invalid)).toBe(false);
      expect(isHabitoLike(invalid)).toBe(false);
      expect(isRegistroLike(invalid)).toBe(false);
      expect(isRecorrenciaLike(invalid)).toBe(false);
      expect(isParcelamentoLike(invalid)).toBe(false);
      expect(isCheckinLike(invalid)).toBe(false);
      expect(isLimiteLike(invalid)).toBe(false);
      expect(isSonhoEtapaLike(invalid)).toBe(false);
      expect(isSonhoLike(invalid)).toBe(false);
    }

    expect(isTaskLike({ ...makeTask(), tipo: "invalido" })).toBe(false);
    expect(isTaskLike({ ...makeTask(), valor: "120" })).toBe(false);
    expect(isTaskLike({ ...makeTask(), recorrencia_id: 99 })).toBe(false);

    expect(isPlanLike({ ...makePlan(), saldo_inicial: "1000" })).toBe(false);
    expect(isEtiquetaLike({ ...makeEtiqueta(), cor: "preto" })).toBe(false);
    expect(isHabitoLike({ ...makeHabito(), meta_semanal: "5" })).toBe(false);
    expect(isRegistroLike({ ...makeRegistro(), habito_id: null })).toBe(false);
    expect(isRecorrenciaLike({ ...makeRecorrencia(), dia_do_mes: "15" })).toBe(false);
    expect(isRecorrenciaLike({ ...makeRecorrencia(), tipo: "outro" })).toBe(false);
    expect(isParcelamentoLike({ ...makeParcelamento(), total_parcelas: null })).toBe(false);
    expect(isCheckinLike({ ...makeCheckin(), saldo_informado: "850" })).toBe(false);
    expect(isCheckinLike({ ...makeCheckin(), observacao: 123 })).toBe(false);
    expect(isLimiteLike({ ...makeLimite(), valor_mensal: "500" })).toBe(false);
    expect(isSonhoEtapaLike({ id: "", titulo: "Passo", feito: false })).toBe(false);
    expect(isSonhoLike({ ...makeSonho(), valor_estimado: -10 })).toBe(false);
    expect(isSonhoLike({ ...makeSonho(), realizado: false, realizado_em: "2026-04-10" })).toBe(false);
    expect(isSonhoLike({ ...makeSonho(), etapas: [{ id: "1", titulo: 123, feito: false }] })).toBe(false);
  });
});
