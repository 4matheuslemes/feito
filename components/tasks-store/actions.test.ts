import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import type { ToastOptions } from "@/components/toast";
import type { Parcelamento, Recorrencia, Sonho, Task } from "@/lib/types";
import { createHabitoActions } from "./actions-habitos";
import { createLimiteActions } from "./actions-limites";
import { createParcelamentoActions } from "./actions-parcelamentos";
import { createRecorrenciaActions } from "./actions-recorrencias";
import { createSonhoActions } from "./actions-sonhos";
import { createTaskActions } from "./actions-tasks";
import { initialState, tasksReducer } from "./reducer";
import { createStoreRuntime } from "./runtime";
import type { State } from "./types";

function flushMicrotasks() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    titulo: "Aluguel",
    data: "2026-04-10",
    feito: false,
    serie_id: null,
    grupo: null,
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

function makeHarness(
  supabase: SupabaseClient,
  seed: Partial<State> = {},
) {
  let state: State = {
    ...initialState,
    status: "ready",
    today: "2026-04-10",
    ...seed,
  };
  const toasts: Array<{ text: string; options?: ToastOptions }> = [];
  const startCorrection = vi.fn();
  const endCorrection = vi.fn();
  const revalidate = vi.fn().mockResolvedValue(true);
  const generateRecorrencias = vi.fn().mockResolvedValue(undefined);

  const runtime = createStoreRuntime({
    getSupabase: () => supabase,
    dispatch: (action) => {
      state = tasksReducer(state, action);
      runtime.setState(state);
    },
    initialState: state,
    showToast: (text, options) => {
      toasts.push({ text, options });
    },
    startCorrection,
    endCorrection,
  });
  runtime.setUserId("user-1");
  runtime.bindSync({ revalidate, generateRecorrencias });

  return {
    runtime,
    toasts,
    startCorrection,
    endCorrection,
    revalidate,
    generateRecorrencias,
    getState: () => state,
  };
}

describe("createTaskActions", () => {
  it("optimistically toggles task with value, shows Corrigir snackbar, and rolls back on failure", async () => {
    const supabase = {
      from: () => ({
        update: () => ({
          eq: () => ({
            select: async () => ({ data: null, error: { message: "fail" } }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const task = makeTask();
    const { runtime, toasts, startCorrection, getState } = makeHarness(
      supabase,
      { tasks: [task] },
    );
    const actions = createTaskActions(runtime);

    actions.toggle(task);

    // Estado otimista imediato
    expect(getState().tasks[0]).toMatchObject({
      feito: true,
      feito_em: "2026-04-10",
      valor_pago: 1500,
    });
    expect(toasts[0]?.options?.action?.label).toBe("Corrigir");
    toasts[0]?.options?.action?.onAction();
    expect(startCorrection).toHaveBeenCalledWith("t1");

    await flushMicrotasks();

    // Rollback após falha no Supabase
    expect(getState().tasks[0]).toMatchObject({
      feito: false,
      feito_em: null,
      valor_pago: null,
    });
    expect(toasts[1]?.text).toBe(
      "Não foi possível atualizar a tarefa. A alteração foi desfeita.",
    );
  });

  it("removes a task and supports Desfazer via serialized queue", async () => {
    const calls: string[] = [];
    const supabase = {
      from: () => ({
        delete: () => ({
          eq: async () => {
            calls.push("delete");
            return { error: null };
          },
        }),
        insert: async () => {
          calls.push("insert");
          return { error: null };
        },
      }),
    } as unknown as SupabaseClient;

    const task = makeTask();
    const { runtime, toasts, getState } = makeHarness(supabase, {
      tasks: [task],
    });
    const actions = createTaskActions(runtime);

    actions.remove(task);
    expect(getState().tasks).toHaveLength(0);
    expect(toasts[0]?.text).toBe("Item excluído");
    expect(toasts[0]?.options?.action?.label).toBe("Desfazer");

    toasts[0]?.options?.action?.onAction();
    expect(getState().tasks).toHaveLength(1);

    await flushMicrotasks();
    // Delete roda primeiro, depois o insert do Desfazer na mesma chave
    expect(calls).toEqual(["delete", "insert"]);
    expect(getState().tasks[0]?.id).toBe("t1");
  });

  it("shows duplicate date error on 23505 when postponing a task", async () => {
    const supabase = {
      from: () => ({
        update: () => ({
          eq: () => ({
            select: async () => ({ data: null, error: { code: "23505" } }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const task = makeTask({ data: "2026-04-10" });
    const { runtime, toasts, getState } = makeHarness(supabase, {
      tasks: [task],
    });
    const actions = createTaskActions(runtime);

    actions.postponeTask("t1", "2026-04-15");
    expect(getState().tasks[0]?.data).toBe("2026-04-15");

    await flushMicrotasks();
    expect(getState().tasks[0]?.data).toBe("2026-04-10");
    expect(toasts[1]?.text).toBe("Já existe um item dessa conta nessa data.");
  });

  it("createTasks persists batch, protects against concurrent revalidate, maps rows, and updates store", async () => {
    let insertedRows: Array<Record<string, unknown>> = [];
    let pendingDuringInsert = 0;

    const supabase = {
      from: (table: string) => {
        expect(table).toBe("tarefas");
        return {
          insert: (rows: Array<Record<string, unknown>>) => {
            insertedRows = rows;
            pendingDuringInsert = runtime.pendingRef.current.size;
            return {
              select: async () => ({
                data: rows.map((row) => ({
                  ...row,
                  grupo: null,
                  criado_em: "2026-04-10T12:00:00Z",
                  recorrencia_id: null,
                  parcelamento_id: null,
                  parcela_numero: null,
                  valor_pago: null,
                  feito_em: null,
                  // Simula numeric retornando como string do PostgREST
                  valor: row.valor === null ? null : String(row.valor),
                })),
                error: null,
              }),
            };
          },
        };
      },
    } as unknown as SupabaseClient;

    const { runtime, revalidate, getState } = makeHarness(supabase);
    const actions = createTaskActions(runtime);

    const created = await actions.createTasks([
      {
        titulo: "Conta de luz",
        data: "2026-04-15",
        feito: false,
        serie_id: null,
        valor: 210.5,
        tipo: "saida",
        plano_id: "p1",
        etiqueta_id: "e1",
      },
      {
        titulo: "Treino",
        data: "2026-04-12",
        feito: false,
        serie_id: "serie-1",
        valor: null,
        tipo: null,
        plano_id: null,
        etiqueta_id: null,
      },
    ]);

    expect(pendingDuringInsert).toBe(2);
    expect(runtime.pendingRef.current.size).toBe(0);
    expect(insertedRows).toHaveLength(2);
    expect(insertedRows[0]?.user_id).toBe("user-1");
    expect(created).toHaveLength(2);
    expect(revalidate).not.toHaveBeenCalled();

    // Estado ordenado por data (12 antes de 15) e valor convertido para número
    expect(getState().tasks.map((t) => t.titulo)).toEqual([
      "Treino",
      "Conta de luz",
    ]);
    expect(getState().tasks[1]?.valor).toBe(210.5);
    expect(runtime.touchedRef.current.has(getState().tasks[0]!.id)).toBe(true);
    expect(runtime.touchedRef.current.has(getState().tasks[1]!.id)).toBe(true);
  });

  it("createTasks returns null without mutating state and clears pending lock on error", async () => {
    const supabase = {
      from: () => ({
        insert: () => ({
          select: async () => ({ data: null, error: { message: "db error" } }),
        }),
      }),
    } as unknown as SupabaseClient;

    const { runtime, getState } = makeHarness(supabase);
    const actions = createTaskActions(runtime);

    const created = await actions.createTasks([
      {
        titulo: "Item que falha",
        data: "2026-04-15",
        feito: false,
        serie_id: null,
        valor: null,
        tipo: null,
        plano_id: null,
        etiqueta_id: null,
      },
    ]);

    expect(created).toBeNull();
    expect(getState().tasks).toHaveLength(0);
    expect(runtime.pendingRef.current.size).toBe(0);
  });

  it("createTasks triggers revalidate when server returns fewer rows than inserted", async () => {
    const supabase = {
      from: () => ({
        insert: (rows: Array<Record<string, unknown>>) => ({
          select: async () => ({
            data: [
              {
                ...rows[0],
                grupo: null,
                criado_em: "2026-04-10T12:00:00Z",
                recorrencia_id: null,
                parcelamento_id: null,
                parcela_numero: null,
                valor_pago: null,
                feito_em: null,
              },
            ],
            error: null,
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const { runtime, revalidate, getState } = makeHarness(supabase);
    const actions = createTaskActions(runtime);

    const created = await actions.createTasks([
      {
        titulo: "Item 1",
        data: "2026-04-12",
        serie_id: "s1",
        valor: null,
        tipo: null,
        plano_id: null,
        etiqueta_id: null,
      },
      {
        titulo: "Item 2",
        data: "2026-04-14",
        serie_id: "s1",
        valor: null,
        tipo: null,
        plano_id: null,
        etiqueta_id: null,
      },
    ]);

    expect(created).toHaveLength(1);
    expect(getState().tasks).toHaveLength(1);
    expect(revalidate).toHaveBeenCalledTimes(1);
  });
});

describe("createRecorrenciaActions", () => {
  it("revalidates on partialWrite failure when schedule changes", async () => {
    const supabase = {
      from: (table: string) => {
        if (table === "tarefas") {
          return {
            delete: () => ({
              eq: () => ({
                eq: () => ({
                  gte: async () => ({ error: null }),
                }),
              }),
            }),
          };
        }
        return {
          update: () => ({
            eq: () => ({
              select: async () => ({ data: null, error: { message: "boom" } }),
            }),
          }),
        };
      },
    } as unknown as SupabaseClient;

    const rec: Recorrencia = {
      id: "rec-1",
      titulo: "Aluguel",
      dia_do_mes: 10,
      valor: 1500,
      tipo: "saida",
      plano_id: null,
      etiqueta_id: null,
      data_inicio: "2026-01-01",
      data_fim: null,
      gerado_ate: "2026-06-30",
      ativo: true,
      criado_em: "2026-01-01T00:00:00Z",
    };
    const futureTask = makeTask({
      id: "t-future",
      recorrencia_id: "rec-1",
      data: "2026-05-10",
    });

    const { runtime, toasts, revalidate, getState } = makeHarness(supabase, {
      recorrencias: [rec],
      tasks: [futureTask],
    });
    const actions = createRecorrenciaActions(runtime);

    actions.updateRecorrencia("rec-1", { dia_do_mes: 15 });
    expect(getState().tasks).toHaveLength(0);
    expect(getState().recorrencias[0]?.dia_do_mes).toBe(15);

    await flushMicrotasks();

    expect(getState().recorrencias[0]?.dia_do_mes).toBe(10);
    expect(getState().tasks).toHaveLength(1);
    expect(toasts[0]?.text).toBe(
      "Não foi possível salvar a conta mensal. A alteração foi desfeita.",
    );
    expect(revalidate).toHaveBeenCalledTimes(1);
  });
});

describe("createParcelamentoActions", () => {
  it("calls quitar_parcelamento RPC and revalidates on success", async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null });
    const supabase = { rpc } as unknown as SupabaseClient;

    const parc: Parcelamento = {
      id: "parc-1",
      titulo: "Sofá",
      valor_parcela: 250,
      total_parcelas: 3,
      numero_inicial: 1,
      data_inicial: "2026-04-10",
      dia_do_mes: 10,
      plano_id: null,
      etiqueta_id: null,
      ativo: true,
      quitado_em: null,
      valor_quitacao: null,
      criado_em: "2026-04-01T00:00:00Z",
    };
    const t1 = makeTask({
      id: "p1",
      titulo: "Sofá (1/3)",
      parcelamento_id: "parc-1",
      parcela_numero: 1,
      valor: 250,
    });
    const t2 = makeTask({
      id: "p2",
      titulo: "Sofá (2/3)",
      parcelamento_id: "parc-1",
      parcela_numero: 2,
      valor: 250,
    });

    const { runtime, revalidate, getState } = makeHarness(supabase, {
      parcelamentos: [parc],
      tasks: [t1, t2],
    });
    const actions = createParcelamentoActions(runtime);

    actions.quitarParcelamento("parc-1", 450, "2026-04-10");
    expect(getState().tasks).toHaveLength(1);
    expect(getState().tasks[0]).toMatchObject({
      id: "p1",
      titulo: "Sofá (quitação)",
      feito: true,
      valor: 500,
      valor_pago: 450,
    });
    expect(getState().parcelamentos[0]).toMatchObject({
      quitado_em: "2026-04-10",
      valor_quitacao: 450,
    });

    await flushMicrotasks();
    expect(rpc).toHaveBeenCalledWith("quitar_parcelamento", {
      p_id: "parc-1",
      p_valor: 450,
      p_data: "2026-04-10",
    });
    expect(revalidate).toHaveBeenCalledTimes(1);
  });
});

describe("createHabitoActions", () => {
  it("treats 23505 on toggleRegistro insert as success and blocks duplicate concurrent clicks", async () => {
    let insertCount = 0;
    const supabase = {
      from: () => ({
        insert: async () => {
          insertCount += 1;
          return { error: { code: "23505" } };
        },
      }),
    } as unknown as SupabaseClient;

    const { runtime, toasts, getState } = makeHarness(supabase);
    const actions = createHabitoActions(runtime);

    actions.toggleRegistro("h1", "2026-04-10");
    actions.toggleRegistro("h1", "2026-04-10");
    expect(getState().registros).toHaveLength(1);

    await flushMicrotasks();
    expect(insertCount).toBe(1);
    expect(toasts).toHaveLength(0);
    expect(getState().registros).toHaveLength(1);
  });
});

describe("createLimiteActions", () => {
  it("rolls back limite creation on error", async () => {
    const supabase = {
      from: () => ({
        upsert: () => ({
          select: () => ({
            maybeSingle: async () => ({
              data: null,
              error: { message: "err" },
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const { runtime, toasts, getState } = makeHarness(supabase);
    const actions = createLimiteActions(runtime);

    actions.setLimite("etq-1", 500);
    expect(getState().limites).toHaveLength(1);

    await flushMicrotasks();
    expect(getState().limites).toHaveLength(0);
    expect(toasts[0]?.text).toBe(
      "Não foi possível salvar o limite. A alteração foi desfeita.",
    );
  });
});

describe("createSonhoActions", () => {
  function makeSonho(overrides: Partial<Sonho> = {}): Sonho {
    return {
      id: "sonho-1",
      titulo: "Aprender piano",
      descricao: null,
      valor_estimado: 2500,
      prazo: "2026-12-01",
      etiqueta_id: null,
      etapas: [
        { id: "et-1", titulo: "Comprar teclado", feito: false },
        { id: "et-2", titulo: "Escolher professor", feito: false },
      ],
      realizado: false,
      realizado_em: null,
      criado_em: "2026-04-01T10:00:00Z",
      ...overrides,
    };
  }

  it("toggleSonhoRealizado marca com data de hoje, reabre zerando realizado_em e faz rollback em erro", async () => {
    const updates: Array<Record<string, unknown>> = [];
    let shouldFail = false;

    const supabase = {
      from: (table: string) => {
        expect(table).toBe("sonhos");
        return {
          update: (payload: Record<string, unknown>) => {
            updates.push(payload);
            return {
              eq: () => ({
                select: async () =>
                  shouldFail
                    ? { data: null, error: { message: "err" } }
                    : { data: [{ id: "sonho-1" }], error: null },
              }),
            };
          },
        };
      },
    } as unknown as SupabaseClient;

    const sonho = makeSonho();
    const { runtime, toasts, getState } = makeHarness(supabase, {
      sonhos: [sonho],
    });
    const actions = createSonhoActions(runtime);

    // Marca como realizado (sucesso)
    actions.toggleSonhoRealizado(sonho);
    expect(getState().sonhos[0]).toMatchObject({
      realizado: true,
      realizado_em: "2026-04-10",
    });

    await flushMicrotasks();
    expect(updates[0]).toEqual({ realizado: true, realizado_em: "2026-04-10" });
    expect(toasts).toHaveLength(0);

    // Reabre (sucesso)
    actions.toggleSonhoRealizado(getState().sonhos[0]!);
    expect(getState().sonhos[0]).toMatchObject({
      realizado: false,
      realizado_em: null,
    });
    await flushMicrotasks();
    expect(updates[1]).toEqual({ realizado: false, realizado_em: null });

    // Falha ao marcar -> rollback e toast
    shouldFail = true;
    actions.toggleSonhoRealizado(getState().sonhos[0]!);
    expect(getState().sonhos[0]?.realizado).toBe(true);

    await flushMicrotasks();
    expect(getState().sonhos[0]).toMatchObject({
      realizado: false,
      realizado_em: null,
    });
    expect(toasts[0]?.text).toBe(
      "Não foi possível atualizar o sonho. A alteração foi desfeita.",
    );
  });

  it("toggleSonhoEtapa alterna apenas a etapa sem marcar o sonho como realizado e faz rollback em erro", async () => {
    let shouldFail = false;
    const payloads: Array<Record<string, unknown>> = [];

    const supabase = {
      from: () => ({
        update: (payload: Record<string, unknown>) => {
          payloads.push(payload);
          return {
            eq: () => ({
              select: async () =>
                shouldFail
                  ? { data: null, error: { message: "err" } }
                  : { data: [{ id: "sonho-1" }], error: null },
            }),
          };
        },
      }),
    } as unknown as SupabaseClient;

    const sonho = makeSonho({
      etapas: [{ id: "et-1", titulo: "Único passo", feito: false }],
    });
    const { runtime, toasts, getState } = makeHarness(supabase, {
      sonhos: [sonho],
    });
    const actions = createSonhoActions(runtime);

    // Completa a última etapa: sonho continua não realizado
    actions.toggleSonhoEtapa(sonho, "et-1");
    expect(getState().sonhos[0]?.etapas[0]?.feito).toBe(true);
    expect(getState().sonhos[0]?.realizado).toBe(false);
    expect(getState().sonhos[0]?.realizado_em).toBeNull();

    await flushMicrotasks();
    expect(payloads[0]).toEqual({
      etapas: [{ id: "et-1", titulo: "Único passo", feito: true }],
    });
    expect(toasts).toHaveLength(0);

    // Erro ao desmarcar -> rollback
    shouldFail = true;
    actions.toggleSonhoEtapa(getState().sonhos[0]!, "et-1");
    expect(getState().sonhos[0]?.etapas[0]?.feito).toBe(false);

    await flushMicrotasks();
    expect(getState().sonhos[0]?.etapas[0]?.feito).toBe(true);
    expect(toasts[0]?.text).toBe(
      "Não foi possível atualizar o passo. A alteração foi desfeita.",
    );
  });
});
