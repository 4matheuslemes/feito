import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { initialState, tasksReducer } from "./reducer";
import { createStoreRuntime } from "./runtime";
import { createSyncController } from "./sync";
import type { Action, State } from "./types";

function createStatefulHarness(
  supabase: SupabaseClient,
  seed: Partial<State> = {},
) {
  let state: State = { ...initialState, today: "2026-04-10", ...seed };
  const actions: Action[] = [];

  const runtime = createStoreRuntime({
    getSupabase: () => supabase,
    dispatch: (action) => {
      actions.push(action);
      state = tasksReducer(state, action);
      runtime.setState(state);
    },
    initialState: state,
    showToast: vi.fn(),
    startCorrection: vi.fn(),
    endCorrection: vi.fn(),
  });

  const sync = createSyncController(runtime);
  runtime.bindSync(sync);

  return {
    runtime,
    sync,
    actions,
    getState: () => state,
  };
}

function makeQueryResult(result: { data: unknown; error: unknown }) {
  const builder = {
    select: () => builder,
    order: () => builder,
    range: () => builder,
    eq: () => builder,
    gte: () => builder,
    lte: () => builder,
    then: (
      onFulfilled: (value: { data: unknown; error: unknown }) => unknown,
      onRejected?: (reason: unknown) => unknown,
    ) => Promise.resolve(result).then(onFulfilled, onRejected),
  };
  return builder;
}

describe("createSyncController", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("revalidates all 10 tables in parallel, protects pending IDs, and deduplicates in-flight calls", async () => {
    vi.useFakeTimers();
    const tableCalls: string[] = [];

    const supabase = {
      from: (table: string) => {
        tableCalls.push(table);
        if (table === "tarefas") {
          return makeQueryResult({
            data: [
              {
                id: "t-locked",
                titulo: "Versao servidor",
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
                valor: 100,
                tipo: "saida",
                valor_pago: null,
                feito_em: null,
              },
              {
                id: "t-fresh",
                titulo: "Internet",
                data: "2026-04-12",
                feito: false,
                serie_id: null,
                grupo: null,
                criado_em: "2026-04-01T00:00:00Z",
                plano_id: null,
                etiqueta_id: null,
                recorrencia_id: null,
                parcelamento_id: null,
                parcela_numero: null,
                valor: 120,
                tipo: "saida",
                valor_pago: null,
                feito_em: null,
              },
            ],
            error: null,
          });
        }
        return makeQueryResult({ data: [], error: null });
      },
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      },
    } as unknown as SupabaseClient;

    const { runtime, sync, getState } = createStatefulHarness(supabase, {
      status: "ready",
      tasks: [
        {
          id: "t-locked",
          titulo: "Versao local otimista",
          data: "2026-04-10",
          feito: true,
          serie_id: null,
          grupo: null,
          criado_em: "2026-04-01T00:00:00Z",
          plano_id: null,
          etiqueta_id: null,
          recorrencia_id: null,
          parcelamento_id: null,
          parcela_numero: null,
          valor: 100,
          tipo: "saida",
          valor_pago: 100,
          feito_em: "2026-04-10",
        },
      ],
    });
    runtime.setUserId("u1");
    runtime.beginMutation(["t-locked"]);

    const p1 = sync.revalidate();
    const p2 = sync.revalidate();
    expect(p1).toBe(p2);

    const ok = await p1;
    expect(ok).toBe(true);
    expect(tableCalls).toHaveLength(10);
    expect(tableCalls).toContain("sonhos");

    const lockedTask = getState().tasks.find((t) => t.id === "t-locked");
    const freshTask = getState().tasks.find((t) => t.id === "t-fresh");
    expect(lockedTask?.titulo).toBe("Versao local otimista");
    expect(lockedTask?.feito).toBe(true);
    expect(freshTask?.titulo).toBe("Internet");
  });

  it("enforces single-flight lock and queues a rerun pass in generateRecorrencias", async () => {
    let releaseFirstUpsert!: () => void;
    const firstUpsertGate = new Promise<void>((resolve) => {
      releaseFirstUpsert = resolve;
    });
    const upsertCalls: Array<{
      rows: unknown[];
      options: Record<string, unknown>;
    }> = [];
    const updatedRecs: Array<{ id: string; gerado_ate: string }> = [];

    const supabase = {
      from: (table: string) => {
        if (table === "tarefas") {
          return {
            upsert: (rows: unknown[], options: Record<string, unknown>) => {
              upsertCalls.push({ rows, options });
              const wait =
                upsertCalls.length === 1 ? firstUpsertGate : Promise.resolve();
              return wait.then(() => ({ error: null }));
            },
            select: () => ({
              eq: (_col: string, recId: string) => ({
                gte: () => ({
                  lte: async () => ({
                    data: [
                      {
                        id: `gen-${recId}`,
                        titulo: recId === "rec-1" ? "Aluguel" : "Academia",
                        data: "2026-04-15",
                        feito: false,
                        serie_id: null,
                        grupo: null,
                        criado_em: "2026-04-10T00:00:00Z",
                        plano_id: null,
                        etiqueta_id: null,
                        recorrencia_id: recId,
                        parcelamento_id: null,
                        parcela_numero: null,
                        valor: 500,
                        tipo: "saida",
                        valor_pago: null,
                        feito_em: null,
                      },
                    ],
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (table === "recorrencias") {
          return {
            update: (payload: { gerado_ate: string }) => ({
              eq: async (_col: string, id: string) => {
                updatedRecs.push({ id, gerado_ate: payload.gerado_ate });
                return { error: null };
              },
            }),
          };
        }
        return makeQueryResult({ data: [], error: null });
      },
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      },
    } as unknown as SupabaseClient;

    const { runtime, sync, getState } = createStatefulHarness(supabase, {
      status: "ready",
      today: "2026-04-10",
      recorrencias: [
        {
          id: "rec-1",
          titulo: "Aluguel",
          dia_do_mes: 15,
          valor: 1500,
          tipo: "saida",
          plano_id: null,
          etiqueta_id: null,
          data_inicio: "2026-04-01",
          data_fim: null,
          gerado_ate: null,
          ativo: true,
          criado_em: "2026-04-01T00:00:00Z",
        },
      ],
    });
    runtime.setUserId("u1");

    const run1 = sync.generateRecorrencias();

    // Enquanto a primeira geração está em voo, surge outra recorrência e nova chamada.
    runtime.dispatch({
      type: "addRecorrencia",
      recorrencia: {
        id: "rec-2",
        titulo: "Academia",
        dia_do_mes: 20,
        valor: 120,
        tipo: "saida",
        plano_id: null,
        etiqueta_id: null,
        data_inicio: "2026-04-01",
        data_fim: null,
        gerado_ate: null,
        ativo: true,
        criado_em: "2026-04-10T00:00:00Z",
      },
    });
    const run2 = sync.generateRecorrencias();
    expect(run2).toBe(run1);

    releaseFirstUpsert();
    await run1;

    expect(upsertCalls).toHaveLength(2);
    expect(upsertCalls[0].options).toEqual({
      onConflict: "recorrencia_id,data",
      ignoreDuplicates: true,
    });
    expect(updatedRecs.map((u) => u.id)).toEqual(["rec-1", "rec-2"]);
    // Mesma data ("2026-04-15"): "Academia" (gen-rec-2) vem antes de "Aluguel" (gen-rec-1)
    expect(getState().tasks.map((t) => t.id)).toEqual([
      "gen-rec-2",
      "gen-rec-1",
    ]);
    expect(
      getState().recorrencias.every((r) => r.gerado_ate !== null),
    ).toBe(true);
  });

  it("refetch dispatches loading before calling revalidate", async () => {
    const supabase = {
      from: () => makeQueryResult({ data: null, error: { message: "offline" } }),
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      },
    } as unknown as SupabaseClient;

    const { runtime, sync, actions, getState } = createStatefulHarness(
      supabase,
      { status: "error" },
    );
    runtime.setUserId("u1");

    const ok = await sync.refetch();
    expect(ok).toBe(false);
    expect(actions[0]).toEqual({ type: "loading" });
    expect(actions[1]).toEqual({ type: "failed" });
    expect(getState().status).toBe("error");
  });
});
