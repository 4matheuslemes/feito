"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { usePrivacy } from "@/components/privacy-provider";
import { useToast } from "@/components/toast";
import { todayISO } from "@/lib/dates";
import {
  FIN_MAX_PARCELAS,
  addMonthsFinYM,
  competenciasParaGerar,
  dataParcelaFin,
  gerarParcelasFin,
  mapFinConfigRow,
  mapFinContaFixaRow,
  mapFinFinanciamentoRow,
  mapFinLancamentoRow,
  tituloParcelaFin,
  totalMinimoFinanciamento,
  type FinConfig,
  type FinContaFixa,
  type FinContaFixaEdit,
  type FinContaFixaInput,
  type FinFinanciamento,
  type FinFinanciamentoEdit,
  type FinFinanciamentoInput,
  type FinLancamento,
  type FinLancamentoEdit,
  type FinLancamentoInput,
} from "@/lib/financeiro";
import { formatMoney, roundMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/client";

const CACHE_PREFIX = "feito:financeiro:v1:";
const LAST_USER_KEY = "feito:financeiro:v1:lastUser";
const PAGE_SIZE = 1000;
const BATCH_SIZE = 200;
const REVALIDATE_MIN_MS = 30_000;
const AUTO_GEN_DEFAULT_MONTHS = 3;
const AUTO_GEN_MAX_MONTHS = 12;

const FIN_CONFIG_COLUMNS = "user_id,saldo_inicial,atualizado_em";
const FIN_LANCAMENTO_COLUMNS =
  "id,user_id,titulo,tipo,valor,valor_pago,data,pago,pago_em,categoria,observacao,competencia,conta_fixa_id,financiamento_id,parcela_numero,criado_em";
const FIN_CONTA_FIXA_COLUMNS =
  "id,user_id,titulo,tipo,valor,categoria,dia_vencimento,data_inicio,data_fim,ativo,criado_em";
const FIN_FINANCIAMENTO_COLUMNS =
  "id,user_id,titulo,categoria,valor_parcela,total_parcelas,numero_inicial,dia_vencimento,data_inicial,ativo,quitado_em,valor_quitacao,criado_em";

export type FinanceiroStatus = "loading" | "ready" | "error";

type FinState = {
  config: FinConfig;
  lancamentos: FinLancamento[];
  contasFixas: FinContaFixa[];
  financiamentos: FinFinanciamento[];
  status: FinanceiroStatus;
  today: string;
};

type FinSnapshot = {
  config: FinConfig;
  lancamentos: FinLancamento[];
  contasFixas: FinContaFixa[];
  financiamentos: FinFinanciamento[];
};

const INITIAL_STATE: FinState = {
  config: { user_id: "", saldo_inicial: 0 },
  lancamentos: [],
  contasFixas: [],
  financiamentos: [],
  status: "loading",
  today: "",
};

function cacheKey(userId: string): string {
  return `${CACHE_PREFIX}${userId}`;
}

function readCachedSnapshot(userId: string): FinSnapshot | null {
  try {
    const raw = window.localStorage.getItem(cacheKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FinSnapshot>;
    if (!parsed || !Array.isArray(parsed.lancamentos)) return null;
    return {
      config: parsed.config ?? { user_id: userId, saldo_inicial: 0 },
      lancamentos: parsed.lancamentos,
      contasFixas: Array.isArray(parsed.contasFixas) ? parsed.contasFixas : [],
      financiamentos: Array.isArray(parsed.financiamentos)
        ? parsed.financiamentos
        : [],
    };
  } catch {
    return null;
  }
}

function writeCachedSnapshot(userId: string, snapshot: FinSnapshot): void {
  try {
    window.localStorage.setItem(cacheKey(userId), JSON.stringify(snapshot));
    window.localStorage.setItem(LAST_USER_KEY, userId);
  } catch {
    // Ignora falha de cota ou modo privado
  }
}

function clearCachedSnapshot(userId: string | null): void {
  try {
    if (userId) window.localStorage.removeItem(cacheKey(userId));
    window.localStorage.removeItem(LAST_USER_KEY);
  } catch {
    // Ignora falha de acesso ao localStorage
  }
}

function sortLancamentos(items: readonly FinLancamento[]): FinLancamento[] {
  return [...items].sort((a, b) => {
    if (a.data !== b.data) return a.data < b.data ? -1 : 1;
    const ca = a.criado_em ?? "";
    const cb = b.criado_em ?? "";
    if (ca !== cb) return ca < cb ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

function sortContasFixas(items: readonly FinContaFixa[]): FinContaFixa[] {
  return [...items].sort((a, b) => {
    if (a.dia_vencimento !== b.dia_vencimento) {
      return a.dia_vencimento - b.dia_vencimento;
    }
    return a.titulo.localeCompare(b.titulo, "pt-BR");
  });
}

function sortFinanciamentos(
  items: readonly FinFinanciamento[],
): FinFinanciamento[] {
  return [...items].sort((a, b) => {
    if (a.data_inicial !== b.data_inicial) {
      return a.data_inicial < b.data_inicial ? -1 : 1;
    }
    return a.titulo.localeCompare(b.titulo, "pt-BR");
  });
}

function lancamentoToDbRow(item: FinLancamento, userId: string) {
  return {
    id: item.id,
    user_id: userId,
    titulo: item.titulo,
    tipo: item.tipo,
    valor: item.valor,
    valor_pago: item.valor_pago,
    data: item.data,
    pago: item.pago,
    pago_em: item.pago_em,
    categoria: item.categoria,
    observacao: item.observacao,
    competencia: item.competencia,
    conta_fixa_id: item.conta_fixa_id,
    financiamento_id: item.financiamento_id,
    parcela_numero: item.parcela_numero,
  };
}

function mergeLancamentos(
  existing: readonly FinLancamento[],
  incoming: readonly FinLancamento[],
): FinLancamento[] {
  if (incoming.length === 0) return sortLancamentos(existing);
  const byId = new Map<string, FinLancamento>();
  for (const item of existing) {
    byId.set(item.id, item);
  }
  for (const item of incoming) {
    byId.set(item.id, item);
  }
  return sortLancamentos([...byId.values()]);
}

async function fetchAllLancamentos(
  supabase: SupabaseClient,
): Promise<FinLancamento[] | null> {
  const result: FinLancamento[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("fin_lancamentos")
      .select(FIN_LANCAMENTO_COLUMNS)
      .order("data", { ascending: true })
      .order("criado_em", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error || !data) return null;
    const rows = (data as Record<string, unknown>[]).map(mapFinLancamentoRow);
    result.push(...rows);
    if (rows.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return result;
}

async function fetchFinConfig(
  supabase: SupabaseClient,
  userId: string,
): Promise<FinConfig | null> {
  const { data, error } = await supabase
    .from("fin_config")
    .select(FIN_CONFIG_COLUMNS)
    .maybeSingle();

  if (error) return null;
  if (!data) return { user_id: userId, saldo_inicial: 0 };
  return mapFinConfigRow(data as Record<string, unknown>);
}

async function fetchContasFixas(
  supabase: SupabaseClient,
): Promise<FinContaFixa[] | null> {
  const { data, error } = await supabase
    .from("fin_contas_fixas")
    .select(FIN_CONTA_FIXA_COLUMNS)
    .order("dia_vencimento", { ascending: true })
    .order("titulo", { ascending: true });

  if (error || !data) return null;
  return (data as Record<string, unknown>[]).map(mapFinContaFixaRow);
}

async function fetchFinanciamentos(
  supabase: SupabaseClient,
): Promise<FinFinanciamento[] | null> {
  const { data, error } = await supabase
    .from("fin_financiamentos")
    .select(FIN_FINANCIAMENTO_COLUMNS)
    .order("data_inicial", { ascending: true })
    .order("titulo", { ascending: true });

  if (error || !data) return null;
  return (data as Record<string, unknown>[]).map(mapFinFinanciamentoRow);
}

type EnsureOverride = {
  contasFixas?: readonly FinContaFixa[];
  lancamentos?: readonly FinLancamento[];
  today?: string;
};

export function useFinanceiro() {
  const [state, setState] = useState<FinState>(INITIAL_STATE);
  const stateRef = useRef<FinState>(state);
  const userIdRef = useRef<string | null>(null);
  const lastFetchRef = useRef<number>(0);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const genInFlightRef = useRef<Promise<void> | null>(null);
  const genQueuedTargetRef = useRef<string | null>(null);
  const { toast, showToast } = useToast();
  const { discreet } = usePrivacy();

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  /**
   * Garante que todas as contas fixas ativas tenham lançamentos materializados
   * de `mesAtual` até `ymAlvo` (limitado a `mesAtual + 12 meses`).
   * Usa trava single-flight para evitar corrida em chamadas simultâneas.
   */
  const ensureContasFixasAte = useCallback(
    async (ymAlvo: string, override?: EnsureOverride): Promise<void> => {
      const uid = userIdRef.current;
      if (!uid || !ymAlvo) return;

      const today = override?.today || stateRef.current.today || todayISO();
      const mesAtual = today.slice(0, 7);
      const maxAlvo = addMonthsFinYM(mesAtual, AUTO_GEN_MAX_MONTHS);
      const alvoEfetivo = ymAlvo > maxAlvo ? maxAlvo : ymAlvo;
      if (alvoEfetivo < mesAtual) return;

      if (genInFlightRef.current) {
        if (
          !genQueuedTargetRef.current ||
          alvoEfetivo > genQueuedTargetRef.current
        ) {
          genQueuedTargetRef.current = alvoEfetivo;
        }
        return genInFlightRef.current;
      }

      const promise = (async () => {
        let target: string | null = alvoEfetivo;
        let currentContas = override?.contasFixas ?? stateRef.current.contasFixas;
        let currentLancamentos =
          override?.lancamentos ?? stateRef.current.lancamentos;
        let currentToday = today;

        while (target && userIdRef.current === uid) {
          const currentMesAtual = currentToday.slice(0, 7);
          if (currentContas.length > 0 && target >= currentMesAtual) {
            const existentes = new Set<string>();
            for (const item of currentLancamentos) {
              if (!item.conta_fixa_id) continue;
              const comp = item.competencia || item.data.slice(0, 7);
              existentes.add(`${item.conta_fixa_id}::${comp}`);
            }

            const faltantes: FinLancamento[] = [];
            const criadoEm = new Date().toISOString();

            for (const conta of currentContas) {
              if (!conta.ativo) continue;
              const competencias = competenciasParaGerar(
                conta,
                currentMesAtual,
                target,
              );
              for (const { competencia, data } of competencias) {
                const chave = `${conta.id}::${competencia}`;
                if (existentes.has(chave)) continue;
                existentes.add(chave);
                faltantes.push({
                  id: crypto.randomUUID(),
                  user_id: uid,
                  titulo: conta.titulo,
                  tipo: conta.tipo,
                  valor: roundMoney(conta.valor),
                  valor_pago: null,
                  data,
                  pago: false,
                  pago_em: null,
                  categoria: conta.categoria,
                  observacao: null,
                  competencia,
                  conta_fixa_id: conta.id,
                  financiamento_id: null,
                  parcela_numero: null,
                  criado_em: criadoEm,
                });
              }
            }

            if (faltantes.length > 0) {
              const supabase = createClient();
              const inseridos: FinLancamento[] = [];

              for (let i = 0; i < faltantes.length; i += BATCH_SIZE) {
                const batch = faltantes
                  .slice(i, i + BATCH_SIZE)
                  .map((item) => lancamentoToDbRow(item, uid));
                const { data, error } = await supabase
                  .from("fin_lancamentos")
                  .upsert(batch, {
                    onConflict: "conta_fixa_id,competencia",
                    ignoreDuplicates: true,
                  })
                  .select(FIN_LANCAMENTO_COLUMNS);

                if (error) {
                  return;
                }
                if (data) {
                  inseridos.push(
                    ...(data as Record<string, unknown>[]).map(
                      mapFinLancamentoRow,
                    ),
                  );
                }
              }

              if (inseridos.length > 0 && userIdRef.current === uid) {
                currentLancamentos = mergeLancamentos(
                  currentLancamentos,
                  inseridos,
                );
                setState((prev) => ({
                  ...prev,
                  lancamentos: mergeLancamentos(prev.lancamentos, inseridos),
                }));
              }
            }
          }

          const queued = genQueuedTargetRef.current;
          genQueuedTargetRef.current = null;
          if (!queued || queued <= target || userIdRef.current !== uid) {
            break;
          }
          target = queued;
          currentContas = stateRef.current.contasFixas;
          currentToday = stateRef.current.today || todayISO();
        }
      })().finally(() => {
        genInFlightRef.current = null;
      });

      genInFlightRef.current = promise;
      return promise;
    },
    [],
  );

  const loadFromNetwork = useCallback(
    async (userId: string) => {
      if (inFlightRef.current) {
        return inFlightRef.current;
      }

      const promise = (async () => {
        const supabase = createClient();
        const [config, lancamentos, contasFixas, financiamentos] =
          await Promise.all([
            fetchFinConfig(supabase, userId),
            fetchAllLancamentos(supabase),
            fetchContasFixas(supabase),
            fetchFinanciamentos(supabase),
          ]);

        if (userIdRef.current !== userId) return;

        if (!config || !lancamentos || !contasFixas || !financiamentos) {
          setState((prev) => ({
            ...prev,
            today: prev.today || todayISO(),
            status: prev.status === "ready" ? "ready" : "error",
          }));
          if (stateRef.current.status === "ready") {
            showToast("Não foi possível atualizar o financeiro agora.");
          }
          return;
        }

        const nowToday = todayISO();
        const sortedLancamentos = sortLancamentos(lancamentos);
        const sortedContas = sortContasFixas(contasFixas);
        const sortedFins = sortFinanciamentos(financiamentos);
        const snapshot: FinSnapshot = {
          config,
          lancamentos: sortedLancamentos,
          contasFixas: sortedContas,
          financiamentos: sortedFins,
        };
        lastFetchRef.current = Date.now();
        writeCachedSnapshot(userId, snapshot);

        setState({
          ...snapshot,
          status: "ready",
          today: nowToday,
        });

        const alvoPadrao = addMonthsFinYM(
          nowToday.slice(0, 7),
          AUTO_GEN_DEFAULT_MONTHS,
        );
        void ensureContasFixasAte(alvoPadrao, {
          contasFixas: sortedContas,
          lancamentos: sortedLancamentos,
          today: nowToday,
        });
      })().finally(() => {
        inFlightRef.current = null;
      });

      inFlightRef.current = promise;
      return promise;
    },
    [ensureContasFixasAte, showToast],
  );

  const applyUser = useCallback(
    async (userId: string) => {
      if (userIdRef.current === userId && stateRef.current.status === "ready") {
        if (Date.now() - lastFetchRef.current >= REVALIDATE_MIN_MS) {
          await loadFromNetwork(userId);
        }
        return;
      }

      userIdRef.current = userId;
      const cached = readCachedSnapshot(userId);
      if (cached) {
        setState({
          ...cached,
          lancamentos: sortLancamentos(cached.lancamentos),
          contasFixas: sortContasFixas(cached.contasFixas),
          financiamentos: sortFinanciamentos(cached.financiamentos),
          status: "ready",
          today: todayISO(),
        });
      }

      await loadFromNetwork(userId);
    },
    [loadFromNetwork],
  );

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    async function boot() {
      let lastUser: string | null = null;
      try {
        lastUser = window.localStorage.getItem(LAST_USER_KEY);
      } catch {
        lastUser = null;
      }

      if (lastUser && active) {
        const cached = readCachedSnapshot(lastUser);
        if (cached) {
          userIdRef.current = lastUser;
          setState({
            ...cached,
            lancamentos: sortLancamentos(cached.lancamentos),
            contasFixas: sortContasFixas(cached.contasFixas),
            financiamentos: sortFinanciamentos(cached.financiamentos),
            status: "ready",
            today: todayISO(),
          });
        }
      }

      const { data } = await supabase.auth.getSession();
      if (!active) return;

      const userId = data.session?.user?.id ?? null;
      if (userId) {
        await applyUser(userId);
      } else {
        setState({ ...INITIAL_STATE, today: todayISO(), status: "error" });
      }
    }

    void boot();

    const { data: authSub } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!active) return;
        if (event === "SIGNED_OUT") {
          clearCachedSnapshot(userIdRef.current);
          userIdRef.current = null;
          lastFetchRef.current = 0;
          genQueuedTargetRef.current = null;
          setState({ ...INITIAL_STATE, today: todayISO() });
          return;
        }
        const id = session?.user?.id;
        if (id) {
          setTimeout(() => {
            if (active) void applyUser(id);
          }, 0);
        }
      },
    );

    function onVisibilityOrFocus() {
      if (document.visibilityState !== "visible") return;
      const uid = userIdRef.current;
      if (!uid) return;
      setState((prev) =>
        prev.today === todayISO() ? prev : { ...prev, today: todayISO() },
      );
      if (Date.now() - lastFetchRef.current < REVALIDATE_MIN_MS) return;
      void loadFromNetwork(uid);
    }

    document.addEventListener("visibilitychange", onVisibilityOrFocus);
    window.addEventListener("focus", onVisibilityOrFocus);

    return () => {
      active = false;
      authSub.subscription.unsubscribe();
      document.removeEventListener("visibilitychange", onVisibilityOrFocus);
      window.removeEventListener("focus", onVisibilityOrFocus);
    };
  }, [applyUser, loadFromNetwork]);

  useEffect(() => {
    const uid = userIdRef.current;
    if (!uid || state.status !== "ready") return;
    writeCachedSnapshot(uid, {
      config: state.config,
      lancamentos: state.lancamentos,
      contasFixas: state.contasFixas,
      financiamentos: state.financiamentos,
    });
  }, [state]);

  const refetch = useCallback(async () => {
    const uid = userIdRef.current;
    if (!uid) {
      const { data } = await createClient().auth.getSession();
      const sessionUid = data.session?.user?.id;
      if (sessionUid) {
        await applyUser(sessionUid);
      }
      return;
    }
    await loadFromNetwork(uid);
  }, [applyUser, loadFromNetwork]);

  /* ---------------------------- Saldo inicial ---------------------------- */

  const setSaldoInicial = useCallback(
    async (valor: number) => {
      const uid = userIdRef.current;
      if (!uid) return;
      const prevConfig = stateRef.current.config;
      const rounded = roundMoney(valor);
      const atualizadoEm = new Date().toISOString();

      setState((prev) => ({
        ...prev,
        config: {
          user_id: uid,
          saldo_inicial: rounded,
          atualizado_em: atualizadoEm,
        },
      }));

      const { error } = await createClient()
        .from("fin_config")
        .upsert(
          {
            user_id: uid,
            saldo_inicial: rounded,
            atualizado_em: atualizadoEm,
          },
          { onConflict: "user_id" },
        );

      if (error) {
        setState((prev) => ({ ...prev, config: prevConfig }));
        showToast("Não foi possível atualizar o saldo inicial.");
        return;
      }

      showToast("Saldo inicial atualizado");
    },
    [showToast],
  );

  /* ----------------------------- Lançamentos ----------------------------- */

  const addLancamento = useCallback(
    async (input: FinLancamentoInput) => {
      const uid = userIdRef.current;
      if (!uid) return;
      const prevList = stateRef.current.lancamentos;
      const id = crypto.randomUUID();
      const pago = Boolean(input.pago);
      const valor = roundMoney(input.valor);
      const pagoEm = pago
        ? (input.pago_em ?? (stateRef.current.today || todayISO()))
        : null;
      const valorPago = pago
        ? input.valor_pago !== undefined && input.valor_pago !== null
          ? roundMoney(input.valor_pago)
          : valor
        : null;
      const categoria = input.categoria?.trim() || null;
      const observacao = input.observacao?.trim() || null;
      const competencia = input.competencia ?? input.data.slice(0, 7);

      const novoItem: FinLancamento = {
        id,
        user_id: uid,
        titulo: input.titulo.trim(),
        tipo: input.tipo,
        valor,
        valor_pago: valorPago,
        data: input.data,
        pago,
        pago_em: pagoEm,
        categoria,
        observacao,
        competencia,
        conta_fixa_id: input.conta_fixa_id ?? null,
        financiamento_id: input.financiamento_id ?? null,
        parcela_numero: input.parcela_numero ?? null,
        criado_em: new Date().toISOString(),
      };

      setState((prev) => ({
        ...prev,
        lancamentos: sortLancamentos([...prev.lancamentos, novoItem]),
      }));

      const { error } = await createClient()
        .from("fin_lancamentos")
        .insert(lancamentoToDbRow(novoItem, uid));

      if (error) {
        setState((prev) => ({ ...prev, lancamentos: prevList }));
        showToast("Não foi possível salvar o lançamento.");
        return;
      }

      showToast("Lançamento salvo");
    },
    [showToast],
  );

  const updateLancamento = useCallback(
    async (id: string, edit: FinLancamentoEdit) => {
      const prevList = stateRef.current.lancamentos;
      const existing = prevList.find((item) => item.id === id);
      if (!existing) return;

      const nextPago = edit.pago !== undefined ? edit.pago : existing.pago;
      const nextValor =
        edit.valor !== undefined ? roundMoney(edit.valor) : existing.valor;
      const nextData = edit.data !== undefined ? edit.data : existing.data;

      let nextPagoEm =
        edit.pago_em !== undefined ? edit.pago_em : existing.pago_em;
      let nextValorPago =
        edit.valor_pago !== undefined ? edit.valor_pago : existing.valor_pago;

      if (nextPago) {
        if (!nextPagoEm) {
          nextPagoEm = stateRef.current.today || todayISO();
        }
        if (nextValorPago === null || nextValorPago === undefined) {
          nextValorPago = nextValor;
        } else {
          nextValorPago = roundMoney(nextValorPago);
        }
      } else {
        nextPagoEm = null;
        nextValorPago = null;
      }

      const nextItem: FinLancamento = {
        ...existing,
        titulo: edit.titulo !== undefined ? edit.titulo.trim() : existing.titulo,
        tipo: edit.tipo !== undefined ? edit.tipo : existing.tipo,
        valor: nextValor,
        valor_pago: nextValorPago,
        data: nextData,
        pago: nextPago,
        pago_em: nextPagoEm,
        categoria:
          edit.categoria !== undefined
            ? edit.categoria?.trim() || null
            : existing.categoria,
        observacao:
          edit.observacao !== undefined
            ? edit.observacao?.trim() || null
            : existing.observacao,
        competencia:
          edit.competencia !== undefined
            ? edit.competencia
            : existing.conta_fixa_id || existing.financiamento_id
              ? existing.competencia
              : nextData.slice(0, 7),
      };

      setState((prev) => ({
        ...prev,
        lancamentos: sortLancamentos(
          prev.lancamentos.map((item) => (item.id === id ? nextItem : item)),
        ),
      }));

      const { error } = await createClient()
        .from("fin_lancamentos")
        .update({
          titulo: nextItem.titulo,
          tipo: nextItem.tipo,
          valor: nextItem.valor,
          valor_pago: nextItem.valor_pago,
          data: nextItem.data,
          pago: nextItem.pago,
          pago_em: nextItem.pago_em,
          categoria: nextItem.categoria,
          observacao: nextItem.observacao,
          competencia: nextItem.competencia,
        })
        .eq("id", id);

      if (error) {
        setState((prev) => ({ ...prev, lancamentos: prevList }));
        showToast("Não foi possível atualizar o lançamento.");
        return;
      }

      showToast("Lançamento atualizado");
    },
    [showToast],
  );

  const togglePago = useCallback(
    async (item: FinLancamento) => {
      const prevList = stateRef.current.lancamentos;
      const markingPaid = !item.pago;
      const today = stateRef.current.today || todayISO();
      const nextPagoEm = markingPaid ? today : null;
      const nextValorPago = markingPaid
        ? (item.valor_pago ?? item.valor)
        : null;

      setState((prev) => ({
        ...prev,
        lancamentos: prev.lancamentos.map((entry) =>
          entry.id === item.id
            ? {
                ...entry,
                pago: markingPaid,
                pago_em: nextPagoEm,
                valor_pago: nextValorPago,
              }
            : entry,
        ),
      }));

      const { error } = await createClient()
        .from("fin_lancamentos")
        .update({
          pago: markingPaid,
          pago_em: nextPagoEm,
          valor_pago: nextValorPago,
        })
        .eq("id", item.id);

      if (error) {
        setState((prev) => ({ ...prev, lancamentos: prevList }));
        showToast("Não foi possível atualizar o pagamento.");
        return;
      }

      if (markingPaid && nextValorPago !== null) {
        const prefixo = item.tipo === "entrada" ? "Recebido" : "Pago";
        showToast(`${prefixo} ${formatMoney(nextValorPago, { discreet })}`);
      }
    },
    [discreet, showToast],
  );

  const removeLancamento = useCallback(
    async (id: string) => {
      const prevList = stateRef.current.lancamentos;
      setState((prev) => ({
        ...prev,
        lancamentos: prev.lancamentos.filter((item) => item.id !== id),
      }));

      const { error } = await createClient()
        .from("fin_lancamentos")
        .delete()
        .eq("id", id);

      if (error) {
        setState((prev) => ({ ...prev, lancamentos: prevList }));
        showToast("Não foi possível excluir o lançamento.");
        return;
      }

      showToast("Lançamento excluído");
    },
    [showToast],
  );

  /* ----------------------------- Contas fixas ---------------------------- */

  const addContaFixa = useCallback(
    async (input: FinContaFixaInput) => {
      const uid = userIdRef.current;
      if (!uid) return;
      const prevContas = stateRef.current.contasFixas;
      const id = crypto.randomUUID();
      const novaConta: FinContaFixa = {
        id,
        user_id: uid,
        titulo: input.titulo.trim(),
        tipo: input.tipo,
        valor: roundMoney(input.valor),
        categoria: input.categoria?.trim() || null,
        dia_vencimento: Math.max(
          1,
          Math.min(31, Math.trunc(input.dia_vencimento)),
        ),
        data_inicio: input.data_inicio,
        data_fim: input.data_fim?.trim() || null,
        ativo: input.ativo ?? true,
        criado_em: new Date().toISOString(),
      };

      const nextContas = sortContasFixas([...prevContas, novaConta]);
      setState((prev) => ({
        ...prev,
        contasFixas: nextContas,
      }));

      const { error } = await createClient().from("fin_contas_fixas").insert({
        id: novaConta.id,
        user_id: uid,
        titulo: novaConta.titulo,
        tipo: novaConta.tipo,
        valor: novaConta.valor,
        categoria: novaConta.categoria,
        dia_vencimento: novaConta.dia_vencimento,
        data_inicio: novaConta.data_inicio,
        data_fim: novaConta.data_fim,
        ativo: novaConta.ativo,
      });

      if (error) {
        setState((prev) => ({ ...prev, contasFixas: prevContas }));
        showToast("Não foi possível salvar a conta fixa.");
        return;
      }

      showToast("Conta fixa salva");

      if (novaConta.ativo) {
        const today = stateRef.current.today || todayISO();
        const alvo = addMonthsFinYM(
          today.slice(0, 7),
          AUTO_GEN_DEFAULT_MONTHS,
        );
        await ensureContasFixasAte(alvo, {
          contasFixas: nextContas,
          lancamentos: stateRef.current.lancamentos,
          today,
        });
      }
    },
    [ensureContasFixasAte, showToast],
  );

  const updateContaFixa = useCallback(
    async (id: string, edit: FinContaFixaEdit) => {
      const uid = userIdRef.current;
      if (!uid) return;
      const prevContas = stateRef.current.contasFixas;
      const prevLancamentos = stateRef.current.lancamentos;
      const existing = prevContas.find((item) => item.id === id);
      if (!existing) return;

      const today = stateRef.current.today || todayISO();
      const nextConta: FinContaFixa = {
        ...existing,
        titulo:
          edit.titulo !== undefined ? edit.titulo.trim() : existing.titulo,
        tipo: edit.tipo !== undefined ? edit.tipo : existing.tipo,
        valor:
          edit.valor !== undefined ? roundMoney(edit.valor) : existing.valor,
        categoria:
          edit.categoria !== undefined
            ? edit.categoria?.trim() || null
            : existing.categoria,
        dia_vencimento:
          edit.dia_vencimento !== undefined
            ? Math.max(1, Math.min(31, Math.trunc(edit.dia_vencimento)))
            : existing.dia_vencimento,
        data_inicio:
          edit.data_inicio !== undefined
            ? edit.data_inicio
            : existing.data_inicio,
        data_fim:
          edit.data_fim !== undefined
            ? edit.data_fim?.trim() || null
            : existing.data_fim,
        ativo: edit.ativo !== undefined ? edit.ativo : existing.ativo,
      };

      const scheduleChanged =
        nextConta.dia_vencimento !== existing.dia_vencimento ||
        nextConta.data_inicio !== existing.data_inicio ||
        nextConta.data_fim !== existing.data_fim;
      const metaChanged =
        nextConta.titulo !== existing.titulo ||
        nextConta.valor !== existing.valor ||
        nextConta.tipo !== existing.tipo ||
        nextConta.categoria !== existing.categoria;

      const nextContas = sortContasFixas(
        prevContas.map((item) => (item.id === id ? nextConta : item)),
      );

      let nextLancamentos = prevLancamentos;
      if (scheduleChanged) {
        nextLancamentos = prevLancamentos.filter(
          (item) =>
            !(item.conta_fixa_id === id && !item.pago && item.data >= today),
        );
      } else if (metaChanged) {
        nextLancamentos = prevLancamentos.map((item) =>
          item.conta_fixa_id === id && !item.pago && item.data >= today
            ? {
                ...item,
                titulo: nextConta.titulo,
                valor: nextConta.valor,
                tipo: nextConta.tipo,
                categoria: nextConta.categoria,
              }
            : item,
        );
      }

      setState((prev) => ({
        ...prev,
        contasFixas: nextContas,
        lancamentos: nextLancamentos,
      }));

      const supabase = createClient();
      let partialWrite = false;

      const { error: ruleError } = await supabase
        .from("fin_contas_fixas")
        .update({
          titulo: nextConta.titulo,
          tipo: nextConta.tipo,
          valor: nextConta.valor,
          categoria: nextConta.categoria,
          dia_vencimento: nextConta.dia_vencimento,
          data_inicio: nextConta.data_inicio,
          data_fim: nextConta.data_fim,
          ativo: nextConta.ativo,
        })
        .eq("id", id);

      if (ruleError) {
        setState((prev) => ({
          ...prev,
          contasFixas: prevContas,
          lancamentos: prevLancamentos,
        }));
        showToast("Não foi possível atualizar a conta fixa.");
        return;
      }

      partialWrite = true;

      if (scheduleChanged) {
        const { error: delError } = await supabase
          .from("fin_lancamentos")
          .delete()
          .eq("conta_fixa_id", id)
          .eq("pago", false)
          .gte("data", today);

        if (delError) {
          setState((prev) => ({
            ...prev,
            contasFixas: prevContas,
            lancamentos: prevLancamentos,
          }));
          showToast("Não foi possível atualizar os lançamentos futuros.");
          if (partialWrite) await refetch();
          return;
        }
      } else if (metaChanged) {
        const { error: updError } = await supabase
          .from("fin_lancamentos")
          .update({
            titulo: nextConta.titulo,
            valor: nextConta.valor,
            tipo: nextConta.tipo,
            categoria: nextConta.categoria,
          })
          .eq("conta_fixa_id", id)
          .eq("pago", false)
          .gte("data", today);

        if (updError) {
          setState((prev) => ({
            ...prev,
            contasFixas: prevContas,
            lancamentos: prevLancamentos,
          }));
          showToast("Não foi possível atualizar os lançamentos futuros.");
          if (partialWrite) await refetch();
          return;
        }
      }

      showToast("Conta fixa atualizada");

      if (
        nextConta.ativo &&
        (scheduleChanged || (!existing.ativo && nextConta.ativo))
      ) {
        const alvo = addMonthsFinYM(
          today.slice(0, 7),
          AUTO_GEN_DEFAULT_MONTHS,
        );
        await ensureContasFixasAte(alvo, {
          contasFixas: nextContas,
          lancamentos: nextLancamentos,
          today,
        });
      }
    },
    [ensureContasFixasAte, refetch, showToast],
  );

  const toggleContaFixaAtivo = useCallback(
    async (conta: FinContaFixa) => {
      const uid = userIdRef.current;
      if (!uid) return;
      const prevContas = stateRef.current.contasFixas;
      const nextAtivo = !conta.ativo;
      const nextContas = prevContas.map((item) =>
        item.id === conta.id ? { ...item, ativo: nextAtivo } : item,
      );

      setState((prev) => ({
        ...prev,
        contasFixas: nextContas,
      }));

      const { error } = await createClient()
        .from("fin_contas_fixas")
        .update({ ativo: nextAtivo })
        .eq("id", conta.id);

      if (error) {
        setState((prev) => ({ ...prev, contasFixas: prevContas }));
        showToast("Não foi possível atualizar a conta fixa.");
        return;
      }

      showToast(nextAtivo ? "Conta fixa ativada" : "Conta fixa pausada");

      if (nextAtivo) {
        const today = stateRef.current.today || todayISO();
        const alvo = addMonthsFinYM(
          today.slice(0, 7),
          AUTO_GEN_DEFAULT_MONTHS,
        );
        await ensureContasFixasAte(alvo, {
          contasFixas: nextContas,
          lancamentos: stateRef.current.lancamentos,
          today,
        });
      }
    },
    [ensureContasFixasAte, showToast],
  );

  const removeContaFixa = useCallback(
    async (id: string, removerPendentesFuturos: boolean) => {
      const prevContas = stateRef.current.contasFixas;
      const prevLancamentos = stateRef.current.lancamentos;
      const today = stateRef.current.today || todayISO();

      const nextContas = prevContas.filter((item) => item.id !== id);
      const nextLancamentos = prevLancamentos
        .filter(
          (item) =>
            !(
              removerPendentesFuturos &&
              item.conta_fixa_id === id &&
              !item.pago &&
              item.data >= today
            ),
        )
        .map((item) =>
          item.conta_fixa_id === id ? { ...item, conta_fixa_id: null } : item,
        );

      setState((prev) => ({
        ...prev,
        contasFixas: nextContas,
        lancamentos: nextLancamentos,
      }));

      const supabase = createClient();
      let partialWrite = false;

      if (removerPendentesFuturos) {
        const { error: delPendingError } = await supabase
          .from("fin_lancamentos")
          .delete()
          .eq("conta_fixa_id", id)
          .eq("pago", false)
          .gte("data", today);

        if (delPendingError) {
          setState((prev) => ({
            ...prev,
            contasFixas: prevContas,
            lancamentos: prevLancamentos,
          }));
          showToast("Não foi possível excluir a conta fixa.");
          return;
        }
        partialWrite = true;
      }

      const { error } = await supabase
        .from("fin_contas_fixas")
        .delete()
        .eq("id", id);

      if (error) {
        setState((prev) => ({
          ...prev,
          contasFixas: prevContas,
          lancamentos: prevLancamentos,
        }));
        showToast("Não foi possível excluir a conta fixa.");
        if (partialWrite) await refetch();
        return;
      }

      showToast("Conta fixa excluída");
    },
    [refetch, showToast],
  );

  /* --------------------------- Financiamentos ---------------------------- */

  const addFinanciamento = useCallback(
    async (input: FinFinanciamentoInput) => {
      const uid = userIdRef.current;
      if (!uid) return;
      const prevFins = stateRef.current.financiamentos;
      const prevLancamentos = stateRef.current.lancamentos;

      const id = crypto.randomUUID();
      const totalParcelas = Math.max(
        1,
        Math.min(FIN_MAX_PARCELAS, Math.trunc(input.total_parcelas)),
      );
      const numeroInicial = Math.max(
        1,
        Math.min(totalParcelas, Math.trunc(input.numero_inicial ?? 1)),
      );
      const diaVencimento = Math.max(
        1,
        Math.min(31, Math.trunc(input.dia_vencimento)),
      );
      const nowISO = new Date().toISOString();

      const novoFin: FinFinanciamento = {
        id,
        user_id: uid,
        titulo: input.titulo.trim(),
        categoria: input.categoria?.trim() || "Financiamento",
        valor_parcela: roundMoney(input.valor_parcela),
        total_parcelas: totalParcelas,
        numero_inicial: numeroInicial,
        dia_vencimento: diaVencimento,
        data_inicial: input.data_inicial,
        ativo: input.ativo ?? true,
        quitado_em: null,
        valor_quitacao: null,
        criado_em: nowISO,
      };

      const novasParcelas: FinLancamento[] = gerarParcelasFin(novoFin).map(
        (parcela) => ({
          id: crypto.randomUUID(),
          user_id: uid,
          titulo: parcela.titulo,
          tipo: "saida",
          valor: parcela.valor,
          valor_pago: null,
          data: parcela.data,
          pago: false,
          pago_em: null,
          categoria: parcela.categoria ?? "Financiamento",
          observacao: null,
          competencia: null,
          conta_fixa_id: null,
          financiamento_id: id,
          parcela_numero: parcela.parcela_numero ?? null,
          criado_em: nowISO,
        }),
      );

      setState((prev) => ({
        ...prev,
        financiamentos: sortFinanciamentos([...prev.financiamentos, novoFin]),
        lancamentos: sortLancamentos([...prev.lancamentos, ...novasParcelas]),
      }));

      const supabase = createClient();
      const { error: finError } = await supabase
        .from("fin_financiamentos")
        .insert({
          id: novoFin.id,
          user_id: uid,
          titulo: novoFin.titulo,
          categoria: novoFin.categoria,
          valor_parcela: novoFin.valor_parcela,
          total_parcelas: novoFin.total_parcelas,
          numero_inicial: novoFin.numero_inicial,
          dia_vencimento: novoFin.dia_vencimento,
          data_inicial: novoFin.data_inicial,
          ativo: novoFin.ativo,
        });

      if (finError) {
        setState((prev) => ({
          ...prev,
          financiamentos: prevFins,
          lancamentos: prevLancamentos,
        }));
        showToast("Não foi possível salvar o financiamento.");
        return;
      }

      let batchFailed = false;
      for (let i = 0; i < novasParcelas.length; i += BATCH_SIZE) {
        const batch = novasParcelas
          .slice(i, i + BATCH_SIZE)
          .map((item) => lancamentoToDbRow(item, uid));
        const { error: batchError } = await supabase
          .from("fin_lancamentos")
          .upsert(batch, {
            onConflict: "financiamento_id,parcela_numero",
            ignoreDuplicates: true,
          });
        if (batchError) {
          batchFailed = true;
          break;
        }
      }

      if (batchFailed) {
        try {
          await supabase
            .from("fin_lancamentos")
            .delete()
            .eq("financiamento_id", id);
          await supabase.from("fin_financiamentos").delete().eq("id", id);
        } catch {
          // Melhor esforço; próxima recarga reconcilia o estado
        }
        setState((prev) => ({
          ...prev,
          financiamentos: prevFins,
          lancamentos: prevLancamentos,
        }));
        showToast("Não foi possível gerar as parcelas do financiamento.");
        return;
      }

      showToast("Financiamento salvo");
    },
    [showToast],
  );

  const updateFinanciamento = useCallback(
    async (id: string, edit: FinFinanciamentoEdit) => {
      const uid = userIdRef.current;
      if (!uid) return;
      const prevFins = stateRef.current.financiamentos;
      const prevLancamentos = stateRef.current.lancamentos;
      const existing = prevFins.find((item) => item.id === id);
      if (!existing) return;

      const minTotal = totalMinimoFinanciamento(existing, prevLancamentos);
      const nextTotal =
        edit.total_parcelas !== undefined
          ? Math.max(
              minTotal,
              Math.min(FIN_MAX_PARCELAS, Math.trunc(edit.total_parcelas)),
            )
          : existing.total_parcelas;

      const nextFin: FinFinanciamento = {
        ...existing,
        titulo:
          edit.titulo !== undefined ? edit.titulo.trim() : existing.titulo,
        categoria:
          edit.categoria !== undefined
            ? edit.categoria?.trim() || "Financiamento"
            : existing.categoria,
        valor_parcela:
          edit.valor_parcela !== undefined
            ? roundMoney(edit.valor_parcela)
            : existing.valor_parcela,
        total_parcelas: nextTotal,
        dia_vencimento:
          edit.dia_vencimento !== undefined
            ? Math.max(1, Math.min(31, Math.trunc(edit.dia_vencimento)))
            : existing.dia_vencimento,
        ativo: edit.ativo !== undefined ? edit.ativo : existing.ativo,
      };

      const titleChanged =
        nextFin.titulo !== existing.titulo ||
        nextFin.total_parcelas !== existing.total_parcelas;
      const categoriaChanged = nextFin.categoria !== existing.categoria;
      const valorChanged = nextFin.valor_parcela !== existing.valor_parcela;
      const diaChanged = nextFin.dia_vencimento !== existing.dia_vencimento;

      const existingNumbers = new Set<number>();
      const removedIds = new Set<string>();
      const updatedMap = new Map<string, FinLancamento>();

      for (const item of prevLancamentos) {
        if (item.financiamento_id !== id || item.parcela_numero === null) {
          continue;
        }
        existingNumbers.add(item.parcela_numero);
        if (item.pago) continue;

        if (item.parcela_numero > nextFin.total_parcelas) {
          removedIds.add(item.id);
          continue;
        }

        let changed = false;
        let titulo = item.titulo;
        let categoria = item.categoria;
        let valor = item.valor;
        let data = item.data;

        if (titleChanged) {
          const nextTitulo = tituloParcelaFin(
            nextFin.titulo,
            item.parcela_numero,
            nextFin.total_parcelas,
          );
          if (nextTitulo !== titulo) {
            titulo = nextTitulo;
            changed = true;
          }
        }
        if (categoriaChanged) {
          const nextCat = nextFin.categoria || "Financiamento";
          if (nextCat !== categoria) {
            categoria = nextCat;
            changed = true;
          }
        }
        if (
          valorChanged &&
          roundMoney(item.valor) === roundMoney(existing.valor_parcela)
        ) {
          if (nextFin.valor_parcela !== valor) {
            valor = nextFin.valor_parcela;
            changed = true;
          }
        }
        if (diaChanged) {
          const nextData = dataParcelaFin(
            nextFin,
            item.parcela_numero,
            nextFin.dia_vencimento,
          );
          if (nextData !== data) {
            data = nextData;
            changed = true;
          }
        }

        if (changed) {
          updatedMap.set(item.id, {
            ...item,
            titulo,
            categoria,
            valor,
            data,
          });
        }
      }

      const nowISO = new Date().toISOString();
      const addedParcelas: FinLancamento[] =
        nextFin.total_parcelas > existing.total_parcelas
          ? gerarParcelasFin(nextFin)
              .filter(
                (p) =>
                  p.parcela_numero !== undefined &&
                  p.parcela_numero !== null &&
                  p.parcela_numero > existing.total_parcelas &&
                  !existingNumbers.has(p.parcela_numero),
              )
              .map((p) => ({
                id: crypto.randomUUID(),
                user_id: uid,
                titulo: p.titulo,
                tipo: "saida",
                valor: p.valor,
                valor_pago: null,
                data: p.data,
                pago: false,
                pago_em: null,
                categoria: p.categoria ?? "Financiamento",
                observacao: null,
                competencia: null,
                conta_fixa_id: null,
                financiamento_id: id,
                parcela_numero: p.parcela_numero ?? null,
                criado_em: nowISO,
              }))
          : [];

      const nextLancamentos = sortLancamentos([
        ...prevLancamentos
          .filter((item) => !removedIds.has(item.id))
          .map((item) => updatedMap.get(item.id) ?? item),
        ...addedParcelas,
      ]);

      setState((prev) => ({
        ...prev,
        financiamentos: sortFinanciamentos(
          prev.financiamentos.map((item) => (item.id === id ? nextFin : item)),
        ),
        lancamentos: nextLancamentos,
      }));

      const supabase = createClient();
      let partialWrite = false;

      try {
        const { error: finError } = await supabase
          .from("fin_financiamentos")
          .update({
            titulo: nextFin.titulo,
            categoria: nextFin.categoria,
            valor_parcela: nextFin.valor_parcela,
            total_parcelas: nextFin.total_parcelas,
            dia_vencimento: nextFin.dia_vencimento,
            ativo: nextFin.ativo,
          })
          .eq("id", id);

        if (finError) throw finError;
        partialWrite = true;

        if (removedIds.size > 0) {
          const { error: delError } = await supabase
            .from("fin_lancamentos")
            .delete()
            .eq("financiamento_id", id)
            .eq("pago", false)
            .gt("parcela_numero", nextFin.total_parcelas);
          if (delError) throw delError;
        }

        const updatedRows = [...updatedMap.values()].map((item) =>
          lancamentoToDbRow(item, uid),
        );
        for (let i = 0; i < updatedRows.length; i += BATCH_SIZE) {
          const { error: updError } = await supabase
            .from("fin_lancamentos")
            .upsert(updatedRows.slice(i, i + BATCH_SIZE), {
              onConflict: "id",
            });
          if (updError) throw updError;
        }

        if (addedParcelas.length > 0) {
          for (let i = 0; i < addedParcelas.length; i += BATCH_SIZE) {
            const batch = addedParcelas
              .slice(i, i + BATCH_SIZE)
              .map((item) => lancamentoToDbRow(item, uid));
            const { error: addError } = await supabase
              .from("fin_lancamentos")
              .upsert(batch, {
                onConflict: "financiamento_id,parcela_numero",
                ignoreDuplicates: true,
              });
            if (addError) throw addError;
          }
        }
      } catch {
        setState((prev) => ({
          ...prev,
          financiamentos: prevFins,
          lancamentos: prevLancamentos,
        }));
        showToast("Não foi possível atualizar o financiamento.");
        if (partialWrite) await refetch();
        return;
      }

      showToast("Financiamento atualizado");
    },
    [refetch, showToast],
  );

  const quitarFinanciamento = useCallback(
    async (
      id: string,
      valorPago: number,
      dataISO: string,
    ): Promise<boolean> => {
      const { error } = await createClient().rpc("fin_quitar_financiamento", {
        p_id: id,
        p_valor: roundMoney(valorPago),
        p_data: dataISO,
      });

      if (error) {
        showToast("Não foi possível quitar o financiamento.");
        return false;
      }

      showToast("Financiamento quitado");
      await refetch();
      return true;
    },
    [refetch, showToast],
  );

  const removeFinanciamento = useCallback(
    async (id: string, removerPendentes: boolean) => {
      const prevFins = stateRef.current.financiamentos;
      const prevLancamentos = stateRef.current.lancamentos;

      const nextFins = prevFins.filter((item) => item.id !== id);
      const nextLancamentos = prevLancamentos
        .filter(
          (item) =>
            !(removerPendentes && item.financiamento_id === id && !item.pago),
        )
        .map((item) =>
          item.financiamento_id === id
            ? { ...item, financiamento_id: null }
            : item,
        );

      setState((prev) => ({
        ...prev,
        financiamentos: nextFins,
        lancamentos: nextLancamentos,
      }));

      const supabase = createClient();
      let partialWrite = false;

      if (removerPendentes) {
        const { error: delPendingError } = await supabase
          .from("fin_lancamentos")
          .delete()
          .eq("financiamento_id", id)
          .eq("pago", false);

        if (delPendingError) {
          setState((prev) => ({
            ...prev,
            financiamentos: prevFins,
            lancamentos: prevLancamentos,
          }));
          showToast("Não foi possível excluir o financiamento.");
          return;
        }
        partialWrite = true;
      }

      const { error } = await supabase
        .from("fin_financiamentos")
        .delete()
        .eq("id", id);

      if (error) {
        setState((prev) => ({
          ...prev,
          financiamentos: prevFins,
          lancamentos: prevLancamentos,
        }));
        showToast("Não foi possível excluir o financiamento.");
        if (partialWrite) await refetch();
        return;
      }

      showToast("Financiamento excluído");
    },
    [refetch, showToast],
  );

  return {
    config: state.config,
    lancamentos: state.lancamentos,
    contasFixas: state.contasFixas,
    financiamentos: state.financiamentos,
    status: state.status,
    today: state.today,
    toast,
    setSaldoInicial,
    addLancamento,
    updateLancamento,
    togglePago,
    removeLancamento,
    ensureContasFixasAte,
    addContaFixa,
    updateContaFixa,
    toggleContaFixaAtivo,
    removeContaFixa,
    addFinanciamento,
    updateFinanciamento,
    quitarFinanciamento,
    removeFinanciamento,
    refetch,
  };
}
