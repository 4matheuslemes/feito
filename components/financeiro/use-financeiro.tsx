"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { usePrivacy } from "@/components/privacy-provider";
import { useToast } from "@/components/toast";
import { todayISO } from "@/lib/dates";
import {
  mapFinConfigRow,
  mapFinContaFixaRow,
  mapFinFinanciamentoRow,
  mapFinLancamentoRow,
  type FinConfig,
  type FinContaFixa,
  type FinFinanciamento,
  type FinLancamento,
  type FinLancamentoEdit,
  type FinLancamentoInput,
} from "@/lib/financeiro";
import { formatMoney, roundMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/client";

const CACHE_PREFIX = "feito:financeiro:v1:";
const LAST_USER_KEY = "feito:financeiro:v1:lastUser";
const PAGE_SIZE = 1000;
const REVALIDATE_MIN_MS = 30_000;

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

export function useFinanceiro() {
  const [state, setState] = useState<FinState>(INITIAL_STATE);
  const stateRef = useRef<FinState>(state);
  const userIdRef = useRef<string | null>(null);
  const lastFetchRef = useRef<number>(0);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const { toast, showToast } = useToast();
  const { discreet } = usePrivacy();

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const loadFromNetwork = useCallback(async (userId: string) => {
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

      const sortedLancamentos = sortLancamentos(lancamentos);
      const snapshot: FinSnapshot = {
        config,
        lancamentos: sortedLancamentos,
        contasFixas,
        financiamentos,
      };
      lastFetchRef.current = Date.now();
      writeCachedSnapshot(userId, snapshot);

      setState({
        ...snapshot,
        status: "ready",
        today: todayISO(),
      });
    })().finally(() => {
      inFlightRef.current = null;
    });

    inFlightRef.current = promise;
    return promise;
  }, [showToast]);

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

  const addLancamento = useCallback(
    async (input: FinLancamentoInput) => {
      const uid = userIdRef.current;
      if (!uid) return;
      const prevList = stateRef.current.lancamentos;
      const id = crypto.randomUUID();
      const pago = Boolean(input.pago);
      const valor = roundMoney(input.valor);
      const pagoEm = pago ? (input.pago_em ?? (stateRef.current.today || todayISO())) : null;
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

      const { error } = await createClient().from("fin_lancamentos").insert({
        id: novoItem.id,
        user_id: uid,
        titulo: novoItem.titulo,
        tipo: novoItem.tipo,
        valor: novoItem.valor,
        valor_pago: novoItem.valor_pago,
        data: novoItem.data,
        pago: novoItem.pago,
        pago_em: novoItem.pago_em,
        categoria: novoItem.categoria,
        observacao: novoItem.observacao,
        competencia: novoItem.competencia,
        conta_fixa_id: novoItem.conta_fixa_id,
        financiamento_id: novoItem.financiamento_id,
        parcela_numero: novoItem.parcela_numero,
      });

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
    refetch,
  };
}
