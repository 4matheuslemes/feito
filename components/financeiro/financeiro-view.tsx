"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ContaFixaSheet } from "@/components/financeiro/conta-fixa-sheet";
import { FinanceiroChart } from "@/components/financeiro/financeiro-chart";
import { FinanciamentoDetailSheet } from "@/components/financeiro/financiamento-detail-sheet";
import { FinanciamentoSheet } from "@/components/financeiro/financiamento-sheet";
import { LancamentoSheet } from "@/components/financeiro/lancamento-sheet";
import { SaldoInicialSheet } from "@/components/financeiro/saldo-inicial-sheet";
import { useFinanceiro } from "@/components/financeiro/use-financeiro";
import {
  AddIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  DeleteIcon,
  EditIcon,
  EventRepeatIcon,
  ExpandMoreIcon,
  SearchIcon,
  TaskAltIcon,
  WalletIcon,
} from "@/components/icons";
import { Money } from "@/components/privacy-provider";
import { TextField } from "@/components/text-field";
import { formatFullBR, formatShortBR } from "@/lib/dates";
import {
  addMonthsFinYM,
  filtrarLancamentos,
  formatMonthYearFinBR,
  gastosPorCategoria,
  mesDoLancamento,
  proximaCompetenciaConta,
  resumoContasFixasFin,
  resumoFinanciamento,
  resumoGeralFinanciamentos,
  resumoMesFin,
  saldoAcumuladoAte,
  serieUltimosMeses,
  valorEfetivoFin,
  type FinContaFixa,
  type FinContaFixaEdit,
  type FinContaFixaInput,
  type FinFinanciamento,
  type FinFinanciamentoEdit,
  type FinFinanciamentoInput,
  type FinLancamento,
  type FinLancamentoEdit,
  type FinLancamentoInput,
  type FinTipo,
} from "@/lib/financeiro";
import { roundMoney } from "@/lib/money";

type FinTabId = "visao-geral" | "lancamentos" | "contas-fixas" | "financiamentos";

const FIN_TABS: ReadonlyArray<{ id: FinTabId; label: string }> = [
  { id: "visao-geral", label: "Visão geral" },
  { id: "lancamentos", label: "Lançamentos" },
  { id: "contas-fixas", label: "Contas fixas" },
  { id: "financiamentos", label: "Financiamentos" },
];

function FinCheckCircle({
  checked,
  label,
  onToggle,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className="flex size-12 shrink-0 items-center justify-center rounded-full"
    >
      <span className="state-layer flex size-10 items-center justify-center rounded-full">
        <span
          data-checked={checked ? "true" : "false"}
          className={`m3-check-circle flex size-6 items-center justify-center rounded-full border-2 ${
            checked
              ? "border-primary bg-primary text-on-primary"
              : "border-outline bg-transparent text-transparent"
          }`}
        >
          <svg
            viewBox="0 0 20 20"
            className="size-3.5"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M4 10.5L8.2 14.5L16 5.5"
              pathLength={1}
              stroke="currentColor"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="m3-check-path"
            />
          </svg>
        </span>
      </span>
    </button>
  );
}

function OrigemBadge({ item }: { item: FinLancamento }) {
  if (item.conta_fixa_id) {
    return (
      <span className="type-label-medium inline-flex h-5 shrink-0 items-center rounded-xs bg-surface-container-high px-1.5 text-on-surface-variant">
        Fixa
      </span>
    );
  }
  if (item.financiamento_id) {
    return (
      <span className="type-label-medium inline-flex h-5 shrink-0 items-center rounded-xs bg-surface-container-high px-1.5 text-on-surface-variant">
        Parcela
      </span>
    );
  }
  return null;
}

function ConfirmDeleteDialog({
  item,
  onConfirm,
  onCancel,
}: {
  item: FinLancamento;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onCancel();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onCancel]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center px-4">
      <div
        className="animate-fade-in fixed inset-0 z-[60] bg-scrim/32"
        onClick={onCancel}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="fin-delete-title"
        className="animate-dialog-in relative z-[70] w-full max-w-[400px] rounded-xl bg-surface-container-high p-6 text-on-surface"
        onClick={(event) => event.stopPropagation()}
      >
        <h2
          id="fin-delete-title"
          className="type-headline-small text-on-surface"
        >
          Excluir lançamento
        </h2>
        <p className="type-body-medium mt-2 text-on-surface-variant">
          Deseja excluir “{item.titulo}” (<Money value={valorEfetivoFin(item)} />
          )? Essa ação não pode ser desfeita.
        </p>

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-4 text-primary"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-4 text-error"
          >
            Excluir
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function ConfirmDeleteContaFixaDialog({
  conta,
  onConfirm,
  onCancel,
}: {
  conta: FinContaFixa;
  onConfirm: (removerPendentesFuturos: boolean) => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onCancel();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onCancel]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center px-4">
      <div
        className="animate-fade-in fixed inset-0 z-[60] bg-scrim/32"
        onClick={onCancel}
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="fin-delete-conta-title"
        aria-describedby="fin-delete-conta-desc"
        className="animate-dialog-in relative z-[70] w-full max-w-[380px] rounded-xl bg-surface-container-high p-6 text-on-surface"
        onClick={(event) => event.stopPropagation()}
      >
        <h2
          id="fin-delete-conta-title"
          className="type-headline-small text-on-surface"
        >
          Excluir conta fixa
        </h2>
        <p
          id="fin-delete-conta-desc"
          className="type-body-medium mt-3 text-on-surface-variant"
        >
          Como deseja excluir “{conta.titulo}”? Lançamentos já pagos permanecem
          no histórico.
        </p>

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => onConfirm(false)}
            className="state-layer type-label-large flex min-h-12 w-full items-center justify-center rounded-full border border-outline px-4 text-center text-on-surface"
          >
            Excluir só a regra
          </button>
          <button
            type="button"
            onClick={() => onConfirm(true)}
            className="state-layer type-label-large flex min-h-12 w-full items-center justify-center rounded-full bg-error-container px-4 text-center text-on-error-container"
          >
            Excluir regra e pendentes futuros
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="state-layer type-label-large mt-1 flex min-h-12 w-full items-center justify-center rounded-full px-4 text-primary"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function FinanceiroSkeleton() {
  return (
    <div className="space-y-4 pt-2">
      <div className="h-12 w-48 rounded-lg bg-surface-container-highest" />
      <div className="h-14 rounded-lg bg-surface-container-highest" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <div className="h-28 rounded-lg bg-surface-container-highest" />
        <div className="h-28 rounded-lg bg-surface-container-highest" />
        <div className="h-28 rounded-lg bg-surface-container-highest" />
        <div className="h-28 rounded-lg bg-surface-container-highest" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="h-72 rounded-lg bg-surface-container-highest lg:col-span-7" />
        <div className="h-72 rounded-lg bg-surface-container-highest lg:col-span-5" />
      </div>
    </div>
  );
}

export function FinanceiroView() {
  const {
    config,
    lancamentos,
    contasFixas,
    financiamentos,
    status,
    today,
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
  } = useFinanceiro();

  const [activeTab, setActiveTab] = useState<FinTabId>("visao-geral");
  const [mesOverride, setMesOverride] = useState<string | null>(null);

  // Modais de lançamentos e saldo inicial
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<FinLancamento | undefined>(
    undefined,
  );
  const [saldoSheetOpen, setSaldoSheetOpen] = useState(false);
  const [deletingItem, setDeletingItem] = useState<FinLancamento | null>(null);

  // Modais de contas fixas
  const [contaSheetOpen, setContaSheetOpen] = useState(false);
  const [editingConta, setEditingConta] = useState<FinContaFixa | undefined>(
    undefined,
  );
  const [deletingConta, setDeletingConta] = useState<FinContaFixa | null>(null);

  // Modais de financiamentos
  const [finSheetOpen, setFinSheetOpen] = useState(false);
  const [editingFin, setEditingFin] = useState<FinFinanciamento | undefined>(
    undefined,
  );
  const [detailFinId, setDetailFinId] = useState<string | null>(null);
  const [quitadosOpen, setQuitadosOpen] = useState(false);

  // Filtros de lançamentos
  const [filtroTipo, setFiltroTipo] = useState<"todos" | FinTipo>("todos");
  const [filtroStatus, setFiltroStatus] = useState<
    "todos" | "pago" | "pendente"
  >("todos");
  const [busca, setBusca] = useState("");

  const mesAtual = today ? today.slice(0, 7) : "";
  const mesSelecionado = mesOverride ?? mesAtual;

  // Ao navegar para um mês futuro, garante contas fixas geradas até lá (máx. +12 meses no store)
  useEffect(() => {
    if (status !== "ready" || !mesAtual || !mesSelecionado) return;
    if (mesSelecionado > mesAtual) {
      void ensureContasFixasAte(mesSelecionado);
    }
  }, [status, mesAtual, mesSelecionado, ensureContasFixasAte]);

  const acumulado = useMemo(() => {
    if (!mesSelecionado) {
      return saldoAcumuladoAte(config.saldo_inicial, [], "0000-00");
    }
    return saldoAcumuladoAte(config.saldo_inicial, lancamentos, mesSelecionado);
  }, [config.saldo_inicial, lancamentos, mesSelecionado]);

  const resumoMes = useMemo(() => {
    if (!mesSelecionado) {
      return resumoMesFin([], "0000-00");
    }
    return resumoMesFin(lancamentos, mesSelecionado);
  }, [lancamentos, mesSelecionado]);

  const categorias = useMemo(() => {
    if (!mesSelecionado) return [];
    return gastosPorCategoria(lancamentos, mesSelecionado);
  }, [lancamentos, mesSelecionado]);

  const serie6Meses = useMemo(() => {
    if (!mesSelecionado) return [];
    return serieUltimosMeses(lancamentos, mesSelecionado, 6);
  }, [lancamentos, mesSelecionado]);

  const lancamentosDoMes = useMemo(() => {
    if (!mesSelecionado) return [];
    return lancamentos.filter((item) => mesDoLancamento(item) === mesSelecionado);
  }, [lancamentos, mesSelecionado]);

  const proximosPendentes = useMemo(
    () => lancamentosDoMes.filter((item) => !item.pago),
    [lancamentosDoMes],
  );

  const listaFiltrada = useMemo(
    () =>
      filtrarLancamentos(lancamentosDoMes, {
        tipo: filtroTipo,
        status: filtroStatus,
        busca,
      }),
    [lancamentosDoMes, filtroTipo, filtroStatus, busca],
  );

  const totaisFiltrados = useMemo(() => {
    let entradas = 0;
    let saidas = 0;
    for (const item of listaFiltrada) {
      const val = valorEfetivoFin(item);
      if (item.tipo === "entrada") {
        entradas = roundMoney(entradas + val);
      } else {
        saidas = roundMoney(saidas + val);
      }
    }
    return {
      entradas,
      saidas,
      saldo: roundMoney(entradas - saidas),
    };
  }, [listaFiltrada]);

  const resumoContasFixas = useMemo(
    () => resumoContasFixasFin(contasFixas),
    [contasFixas],
  );

  const resumoGeralFin = useMemo(
    () => resumoGeralFinanciamentos(financiamentos, lancamentos),
    [financiamentos, lancamentos],
  );

  const financiamentosComResumo = useMemo(
    () =>
      financiamentos.map((fin) => ({
        fin,
        resumo: resumoFinanciamento(fin, lancamentos),
      })),
    [financiamentos, lancamentos],
  );

  const financiamentosEmAndamento = useMemo(
    () => financiamentosComResumo.filter((item) => !item.resumo.quitado),
    [financiamentosComResumo],
  );

  const financiamentosQuitados = useMemo(
    () => financiamentosComResumo.filter((item) => item.resumo.quitado),
    [financiamentosComResumo],
  );

  const detailFin = useMemo(
    () =>
      detailFinId
        ? financiamentos.find((item) => item.id === detailFinId) ?? null
        : null,
    [detailFinId, financiamentos],
  );

  if (status === "loading" || !today || !mesAtual) {
    return (
      <div className="pb-24">
        <FinanceiroSkeleton />
        {toast}
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="pt-4 pb-24">
        <div className="rounded-lg bg-surface-container-low p-6 text-center">
          <WalletIcon size={48} className="mx-auto mb-3 text-outline" />
          <p className="type-title-medium text-on-surface">
            Não foi possível carregar o Financeiro
          </p>
          <p className="type-body-medium mt-1 mb-4 text-on-surface-variant">
            Verifique sua conexão e tente novamente.
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="state-layer type-label-large inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-6 text-on-primary"
          >
            Tentar novamente
          </button>
        </div>
        {toast}
      </div>
    );
  }

  const foraDoMesAtual = mesSelecionado !== mesAtual;
  const defaultLancDate =
    mesSelecionado === mesAtual ? today : `${mesSelecionado}-01`;

  function openNewSheet() {
    setEditingItem(undefined);
    setSheetOpen(true);
  }

  function openEditSheet(item: FinLancamento) {
    setEditingItem(item);
    setSheetOpen(true);
  }

  function openNewContaSheet() {
    setEditingConta(undefined);
    setContaSheetOpen(true);
  }

  function openEditContaSheet(conta: FinContaFixa) {
    setEditingConta(conta);
    setContaSheetOpen(true);
  }

  function openNewFinSheet() {
    setEditingFin(undefined);
    setFinSheetOpen(true);
  }

  function openEditFinSheet(fin: FinFinanciamento) {
    setEditingFin(fin);
    setFinSheetOpen(true);
  }

  async function handleSaveLancamento(
    payload: FinLancamentoInput | FinLancamentoEdit,
    existingId?: string,
  ) {
    if (existingId) {
      await updateLancamento(existingId, payload);
    } else {
      await addLancamento(payload as FinLancamentoInput);
    }
  }

  async function handleSaveContaFixa(
    payload: FinContaFixaInput | FinContaFixaEdit,
    existingId?: string,
  ) {
    if (existingId) {
      await updateContaFixa(existingId, payload);
    } else {
      await addContaFixa(payload as FinContaFixaInput);
    }
  }

  async function handleSaveFinanciamento(
    payload: FinFinanciamentoInput | FinFinanciamentoEdit,
    existingId?: string,
  ) {
    if (existingId) {
      await updateFinanciamento(existingId, payload);
    } else {
      await addFinanciamento(payload as FinFinanciamentoInput);
    }
  }

  return (
    <div className="space-y-4 pt-2 pb-28">
      {/* Cabeçalho do dashboard */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="type-headline-medium text-on-surface">Financeiro</h1>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSaldoSheetOpen(true)}
              className="state-layer type-label-large inline-flex min-h-12 items-center justify-center rounded-full border border-outline px-4 text-primary"
            >
              Saldo inicial
            </button>

            <button
              type="button"
              onClick={openNewSheet}
              className="state-layer type-label-large inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-5 text-on-primary"
            >
              <AddIcon size={20} />
              <span>Novo lançamento</span>
            </button>
          </div>
        </div>

        {/* Barra de seleção de mês + Abas internas (4 abas responsivas) */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center justify-between gap-1 rounded-lg bg-surface-container-low px-1 py-1 lg:min-w-[300px]">
            <button
              type="button"
              aria-label="Mês anterior"
              onClick={() => setMesOverride(addMonthsFinYM(mesSelecionado, -1))}
              className="state-layer flex size-12 shrink-0 items-center justify-center rounded-full text-on-surface-variant"
            >
              <ChevronLeftIcon size={24} />
            </button>

            <div className="flex items-center gap-2 px-2">
              <span className="type-title-medium text-center text-on-surface">
                {formatMonthYearFinBR(mesSelecionado)}
              </span>
              {foraDoMesAtual && (
                <button
                  type="button"
                  onClick={() => setMesOverride(null)}
                  className="state-layer type-label-medium inline-flex min-h-12 items-center justify-center rounded-full px-3 text-primary"
                >
                  Mês atual
                </button>
              )}
            </div>

            <button
              type="button"
              aria-label="Próximo mês"
              onClick={() => setMesOverride(addMonthsFinYM(mesSelecionado, 1))}
              className="state-layer flex size-12 shrink-0 items-center justify-center rounded-full text-on-surface-variant"
            >
              <ChevronRightIcon size={24} />
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Seções do Financeiro"
            className="no-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-full bg-surface-container-low p-1.5"
          >
            {FIN_TABS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`state-layer type-label-large flex min-h-12 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 whitespace-nowrap transition-colors ${
                    selected
                      ? "bg-secondary-container text-on-secondary-container"
                      : "text-on-surface-variant"
                  }`}
                >
                  {selected && <CheckIcon size={18} />}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* ========================= 1. VISÃO GERAL ========================= */}
      {activeTab === "visao-geral" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Linha de 4 KPIs */}
          <section
            aria-label="Indicadores principais"
            className="grid grid-cols-2 gap-3 lg:col-span-12 lg:grid-cols-4 lg:gap-4"
          >
            {/* 1. Saldo após tudo */}
            <div
              className={`flex flex-col justify-between rounded-lg p-4 ${
                acumulado.saldoAposTudo < 0
                  ? "bg-error-container text-on-error-container"
                  : "bg-primary-container text-on-primary-container"
              }`}
            >
              <div>
                <p className="type-label-medium opacity-85">Saldo após tudo</p>
                <p className="type-headline-small mt-1 tabular-nums">
                  <Money value={acumulado.saldoAposTudo} />
                </p>
              </div>
              <p className="type-body-small mt-2 tabular-nums opacity-90">
                Saldo pago hoje:{" "}
                <span className="type-label-medium">
                  <Money value={acumulado.saldoRealAtual} />
                </span>
              </p>
            </div>

            {/* 2. Entradas do mês */}
            <div className="flex flex-col justify-between rounded-lg bg-surface-container-low p-4 text-on-surface">
              <div>
                <p className="type-label-medium text-on-surface-variant">
                  Entradas do mês
                </p>
                <p className="type-headline-small mt-1 text-primary tabular-nums">
                  <Money value={resumoMes.entradasTotal} />
                </p>
              </div>
              <p className="type-body-small mt-2 text-on-surface-variant tabular-nums">
                Recebido <Money value={resumoMes.entradasPagas} /> · Falta{" "}
                <Money value={resumoMes.entradasPendentes} />
              </p>
            </div>

            {/* 3. Saídas do mês */}
            <div className="flex flex-col justify-between rounded-lg bg-surface-container-low p-4 text-on-surface">
              <div>
                <p className="type-label-medium text-on-surface-variant">
                  Saídas do mês
                </p>
                <p className="type-headline-small mt-1 text-on-surface tabular-nums">
                  <Money value={resumoMes.saidasTotal} />
                </p>
              </div>
              <p className="type-body-small mt-2 text-on-surface-variant tabular-nums">
                Pago <Money value={resumoMes.saidasPagas} /> · Falta{" "}
                <Money value={resumoMes.saidasPendentes} />
              </p>
            </div>

            {/* 4. Resultado do mês */}
            <div className="flex flex-col justify-between rounded-lg bg-surface-container-low p-4 text-on-surface">
              <div>
                <p className="type-label-medium text-on-surface-variant">
                  Resultado do mês
                </p>
                <p
                  className={`type-headline-small mt-1 tabular-nums ${
                    resumoMes.resultadoMes < 0 ? "text-error" : "text-primary"
                  }`}
                >
                  <Money value={resumoMes.resultadoMes} signed />
                </p>
              </div>
              <p className="type-body-small mt-2 text-on-surface-variant tabular-nums">
                {resumoMes.contagemPendentes === 0
                  ? "Nenhum item pendente no mês"
                  : resumoMes.contagemPendentes === 1
                    ? "1 item pendente no mês"
                    : `${resumoMes.contagemPendentes} itens pendentes no mês`}
              </p>
            </div>
          </section>

          {/* Coluna esquerda (lg:col-span-7) */}
          <div className="flex flex-col gap-4 lg:col-span-7">
            {/* Evolução (6 meses) */}
            <section className="rounded-lg bg-surface-container-low p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="type-title-medium text-on-surface">
                  Evolução (6 meses)
                </h2>
              </div>
              <FinanceiroChart serie={serie6Meses} />
            </section>

            {/* Próximos pendentes do mês */}
            <section className="rounded-lg bg-surface-container-low p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="type-title-medium text-on-surface">
                  Próximos pendentes do mês
                </h2>
                <span className="type-body-small text-on-surface-variant tabular-nums">
                  {proximosPendentes.length}
                </span>
              </div>

              {proximosPendentes.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-md bg-surface-container px-4 py-8 text-center">
                  <TaskAltIcon size={36} className="mb-2 text-primary" />
                  <p className="type-body-medium text-on-surface">
                    Tudo quitado neste mês.
                  </p>
                  <p className="type-body-small mt-1 text-on-surface-variant">
                    Todos os lançamentos previstos já foram marcados como
                    pagos ou recebidos.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-outline-variant">
                  {proximosPendentes.slice(0, 6).map((item) => (
                    <li
                      key={item.id}
                      className="flex min-h-14 items-center gap-2 py-1.5"
                    >
                      <FinCheckCircle
                        checked={item.pago}
                        label={`Marcar “${item.titulo}” como ${
                          item.tipo === "entrada" ? "recebido" : "pago"
                        }`}
                        onToggle={() => void togglePago(item)}
                      />

                      <button
                        type="button"
                        onClick={() => openEditSheet(item)}
                        className="state-layer flex min-h-12 min-w-0 flex-1 items-center justify-between gap-3 rounded-sm px-2 text-left"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="type-body-large truncate text-on-surface">
                              {item.titulo}
                            </p>
                            <OrigemBadge item={item} />
                          </div>
                          <p className="type-body-small truncate text-on-surface-variant tabular-nums">
                            {formatShortBR(item.data)}
                            {item.categoria ? ` · ${item.categoria}` : ""}
                          </p>
                        </div>

                        <span
                          className={`type-label-large shrink-0 tabular-nums ${
                            item.tipo === "entrada"
                              ? "text-primary"
                              : "text-on-surface"
                          }`}
                        >
                          <Money value={item.valor} tipo={item.tipo} />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-2 flex justify-end border-t border-outline-variant pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("lancamentos")}
                  className="state-layer type-label-large inline-flex min-h-12 items-center justify-center rounded-full px-4 text-primary"
                >
                  Ver todos os lançamentos
                </button>
              </div>
            </section>
          </div>

          {/* Coluna direita (lg:col-span-5) */}
          <div className="flex flex-col gap-4 lg:col-span-5">
            {/* Gastos por categoria */}
            <section className="rounded-lg bg-surface-container-low p-4">
              <h2 className="type-title-medium mb-3 text-on-surface">
                Gastos por categoria
              </h2>

              {categorias.length === 0 ? (
                <div className="flex min-h-32 items-center justify-center rounded-md bg-surface-container px-4 py-6 text-center">
                  <p className="type-body-medium text-on-surface-variant">
                    Nenhuma saída registrada neste mês.
                  </p>
                </div>
              ) : (
                <ul className="space-y-3">
                  {categorias.map((cat) => (
                    <li key={cat.categoria} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="type-body-medium truncate text-on-surface">
                          {cat.categoria}
                        </span>
                        <span className="type-label-large shrink-0 text-on-surface tabular-nums">
                          <Money value={cat.total} />{" "}
                          <span className="type-body-small text-on-surface-variant">
                            ({cat.percentual.toLocaleString("pt-BR")}%)
                          </span>
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-container-highest">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{
                            width: `${Math.min(100, Math.max(2, cat.percentual))}%`,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Resumo de saldo estilo planilha */}
            <section className="rounded-lg bg-surface-container-low p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="type-title-medium text-on-surface">
                  Resumo de saldo
                </h2>
                <button
                  type="button"
                  onClick={() => setSaldoSheetOpen(true)}
                  className="state-layer type-label-medium inline-flex min-h-12 items-center justify-center rounded-full px-3 text-primary"
                >
                  Ajustar inicial
                </button>
              </div>

              <dl className="space-y-2.5 tabular-nums">
                <div className="flex items-center justify-between gap-3">
                  <dt className="type-body-medium text-on-surface-variant">
                    Saldo inicial
                  </dt>
                  <dd
                    className={`type-label-large ${
                      acumulado.saldoInicial < 0
                        ? "text-error"
                        : "text-on-surface"
                    }`}
                  >
                    <Money value={acumulado.saldoInicial} />
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <dt className="type-body-medium text-on-surface-variant">
                    Entradas acumuladas até o mês
                  </dt>
                  <dd className="type-label-large text-primary">
                    <Money value={acumulado.entradasAcumuladas} signed />
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <dt className="type-body-medium text-on-surface-variant">
                    Saídas acumuladas até o mês
                  </dt>
                  <dd className="type-label-large text-on-surface-variant">
                    <Money value={-acumulado.saidasAcumuladas} />
                  </dd>
                </div>

                <div className="border-t border-outline-variant pt-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="type-title-small text-on-surface">
                      Saldo após tudo
                    </dt>
                    <dd
                      className={`type-title-medium ${
                        acumulado.saldoAposTudo < 0
                          ? "text-error"
                          : "text-primary"
                      }`}
                    >
                      <Money value={acumulado.saldoAposTudo} />
                    </dd>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-3">
                    <dt className="type-body-small text-on-surface-variant">
                      Saldo pago hoje
                    </dt>
                    <dd className="type-body-small text-on-surface-variant">
                      <Money value={acumulado.saldoRealAtual} />
                    </dd>
                  </div>
                </div>
              </dl>
            </section>

            {/* Compromissos fixos e financiamentos */}
            <section className="rounded-lg bg-surface-container-low p-4">
              <h2 className="type-title-medium mb-3 text-on-surface">
                Compromissos fixos e financiamentos
              </h2>

              <div className="divide-y divide-outline-variant tabular-nums">
                <div className="flex items-center justify-between gap-3 pb-3">
                  <div className="min-w-0">
                    <p className="type-body-medium text-on-surface">
                      Contas fixas ativas ({resumoContasFixas.ativas})
                    </p>
                    <p className="type-body-small text-on-surface-variant">
                      Saídas <Money value={resumoContasFixas.saidasMensais} />
                      /mês
                      {resumoContasFixas.entradasMensais > 0 && (
                        <>
                          {" · "}Entradas{" "}
                          <Money value={resumoContasFixas.entradasMensais} />
                        </>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("contas-fixas")}
                    className="state-layer type-label-large inline-flex min-h-12 shrink-0 items-center justify-center rounded-full px-3 text-primary"
                  >
                    Ver fixas
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 pt-3">
                  <div className="min-w-0">
                    <p className="type-body-medium text-on-surface">
                      Financiamentos ativos ({resumoGeralFin.ativos})
                    </p>
                    <p className="type-body-small text-on-surface-variant">
                      Saldo restante{" "}
                      <span className="type-label-medium text-on-surface">
                        <Money value={resumoGeralFin.totalRestante} />
                      </span>
                      {resumoGeralFin.parcelaMensalAtiva > 0 && (
                        <>
                          {" · "}
                          <Money value={resumoGeralFin.parcelaMensalAtiva} />
                          /mês
                        </>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("financiamentos")}
                    className="state-layer type-label-large inline-flex min-h-12 shrink-0 items-center justify-center rounded-full px-3 text-primary"
                  >
                    Ver parcelas
                  </button>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ========================= 2. LANÇAMENTOS ========================= */}
      {activeTab === "lancamentos" && (
        <section className="space-y-4">
          {/* Busca + filtros */}
          <div className="space-y-3 rounded-lg bg-surface-container-low p-4">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-5">
                <TextField
                  id="fin-busca-lancamentos"
                  type="search"
                  label="Buscar lançamentos"
                  placeholder="Título, categoria ou observação"
                  leadingIcon={<SearchIcon size={22} />}
                  containerClass="bg-surface-container-low"
                  value={busca}
                  onChange={(event) => setBusca(event.target.value)}
                  trailingSlot={
                    busca !== "" ? (
                      <button
                        type="button"
                        aria-label="Limpar busca"
                        onClick={() => setBusca("")}
                        className="state-layer flex size-11 items-center justify-center rounded-full text-on-surface-variant"
                      >
                        <CloseIcon size={20} />
                      </button>
                    ) : undefined
                  }
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 lg:col-span-7 lg:justify-end">
                {/* Filtro por tipo */}
                <div
                  role="group"
                  aria-label="Filtrar por tipo"
                  className="flex flex-wrap gap-1.5"
                >
                  {(
                    [
                      { id: "todos", label: "Todos" },
                      { id: "entrada", label: "Entradas" },
                      { id: "saida", label: "Saídas" },
                    ] as const
                  ).map((opt) => {
                    const active = filtroTipo === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setFiltroTipo(opt.id)}
                        className={`state-layer type-label-medium inline-flex min-h-12 items-center gap-1 rounded-sm px-3 ${
                          active
                            ? "bg-secondary-container text-on-secondary-container"
                            : "border border-outline text-on-surface-variant"
                        }`}
                      >
                        {active && <CheckIcon size={16} />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Filtro por status */}
                <div
                  role="group"
                  aria-label="Filtrar por status"
                  className="flex flex-wrap gap-1.5"
                >
                  {(
                    [
                      { id: "todos", label: "Todos status" },
                      { id: "pendente", label: "Pendentes" },
                      { id: "pago", label: "Pagos" },
                    ] as const
                  ).map((opt) => {
                    const active = filtroStatus === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setFiltroStatus(opt.id)}
                        className={`state-layer type-label-medium inline-flex min-h-12 items-center gap-1 rounded-sm px-3 ${
                          active
                            ? "bg-secondary-container text-on-secondary-container"
                            : "border border-outline text-on-surface-variant"
                        }`}
                      >
                        {active && <CheckIcon size={16} />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {listaFiltrada.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg bg-surface-container-low px-6 py-12 text-center">
              <WalletIcon size={48} className="mb-3 text-outline" />
              <p className="type-title-medium text-on-surface">
                {lancamentosDoMes.length === 0
                  ? "Nenhum lançamento neste mês."
                  : "Nenhum lançamento encontrado com esses filtros."}
              </p>
              <p className="type-body-medium mt-1 mb-4 text-on-surface-variant">
                {lancamentosDoMes.length === 0
                  ? "Adicione entradas ou saídas para acompanhar seu saldo mensal."
                  : "Tente limpar a busca ou alterar os filtros selecionados."}
              </p>
              {lancamentosDoMes.length === 0 ? (
                <button
                  type="button"
                  onClick={openNewSheet}
                  className="state-layer type-label-large inline-flex min-h-12 items-center justify-center rounded-full bg-secondary-container px-5 text-on-secondary-container"
                >
                  Novo lançamento
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setFiltroTipo("todos");
                    setFiltroStatus("todos");
                    setBusca("");
                  }}
                  className="state-layer type-label-large inline-flex min-h-12 items-center justify-center rounded-full bg-secondary-container px-5 text-on-secondary-container"
                >
                  Limpar filtros
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg bg-surface-container-low">
              {/* Tabela desktop */}
              <div className="hidden md:block">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-outline-variant text-on-surface-variant">
                      <th className="type-label-medium w-16 px-4 py-3">
                        Status
                      </th>
                      <th className="type-label-medium w-28 px-3 py-3">Data</th>
                      <th className="type-label-medium px-3 py-3">
                        Descrição / Categoria
                      </th>
                      <th className="type-label-medium px-3 py-3 text-right">
                        Valor
                      </th>
                      <th className="type-label-medium w-28 px-4 py-3 text-right">
                        Ações
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {listaFiltrada.map((item) => {
                      const effective = valorEfetivoFin(item);
                      const hasDiffPaid =
                        item.pago &&
                        item.valor_pago !== null &&
                        item.valor_pago !== item.valor;

                      return (
                        <tr key={item.id} className="align-middle">
                          <td className="px-2 py-1">
                            <FinCheckCircle
                              checked={item.pago}
                              label={`Marcar “${item.titulo}” como ${
                                item.tipo === "entrada" ? "recebido" : "pago"
                              }`}
                              onToggle={() => void togglePago(item)}
                            />
                          </td>

                          <td className="type-body-medium px-3 py-2 text-on-surface-variant tabular-nums">
                            {formatShortBR(item.data)}
                          </td>

                          <td className="px-3 py-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <p
                                className={`type-body-large ${
                                  item.pago
                                    ? "text-on-surface-variant line-through"
                                    : "text-on-surface"
                                }`}
                              >
                                {item.titulo}
                              </p>
                              <OrigemBadge item={item} />
                            </div>
                            {(item.categoria || item.observacao) && (
                              <p className="type-body-small text-on-surface-variant">
                                {item.categoria ?? ""}
                                {item.categoria && item.observacao ? " · " : ""}
                                {item.observacao ?? ""}
                              </p>
                            )}
                          </td>

                          <td className="px-3 py-2 text-right tabular-nums">
                            <span
                              className={`type-label-large ${
                                item.tipo === "entrada"
                                  ? "text-primary"
                                  : "text-on-surface"
                              }`}
                            >
                              <Money value={effective} tipo={item.tipo} />
                            </span>
                            {hasDiffPaid && (
                              <p className="type-body-small text-on-surface-variant">
                                previsto{" "}
                                <Money value={item.valor} tipo={item.tipo} />
                              </p>
                            )}
                          </td>

                          <td className="px-2 py-1 text-right">
                            <div className="inline-flex items-center justify-end">
                              <button
                                type="button"
                                aria-label={`Editar “${item.titulo}”`}
                                onClick={() => openEditSheet(item)}
                                className="state-layer flex size-12 items-center justify-center rounded-full text-on-surface-variant"
                              >
                                <EditIcon size={20} />
                              </button>
                              <button
                                type="button"
                                aria-label={`Excluir “${item.titulo}”`}
                                onClick={() => setDeletingItem(item)}
                                className="state-layer flex size-12 items-center justify-center rounded-full text-error"
                              >
                                <DeleteIcon size={20} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Lista mobile */}
              <ul className="divide-y divide-outline-variant md:hidden">
                {listaFiltrada.map((item) => {
                  const effective = valorEfetivoFin(item);
                  const hasDiffPaid =
                    item.pago &&
                    item.valor_pago !== null &&
                    item.valor_pago !== item.valor;

                  return (
                    <li
                      key={item.id}
                      className="flex min-h-14 items-center gap-1 px-2 py-2"
                    >
                      <FinCheckCircle
                        checked={item.pago}
                        label={`Marcar “${item.titulo}” como ${
                          item.tipo === "entrada" ? "recebido" : "pago"
                        }`}
                        onToggle={() => void togglePago(item)}
                      />

                      <button
                        type="button"
                        onClick={() => openEditSheet(item)}
                        className="state-layer flex min-h-12 min-w-0 flex-1 items-center justify-between gap-2 rounded-sm px-2 text-left"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p
                              className={`type-body-large truncate ${
                                item.pago
                                  ? "text-on-surface-variant line-through"
                                  : "text-on-surface"
                              }`}
                            >
                              {item.titulo}
                            </p>
                            <OrigemBadge item={item} />
                          </div>
                          <p className="type-body-small truncate text-on-surface-variant tabular-nums">
                            {formatShortBR(item.data)}
                            {item.categoria ? ` · ${item.categoria}` : ""}
                          </p>
                        </div>

                        <div className="shrink-0 text-right tabular-nums">
                          <span
                            className={`type-label-large block ${
                              item.tipo === "entrada"
                                ? "text-primary"
                                : "text-on-surface"
                            }`}
                          >
                            <Money value={effective} tipo={item.tipo} />
                          </span>
                          {hasDiffPaid && (
                            <span className="type-body-small block text-on-surface-variant">
                              previsto{" "}
                              <Money value={item.valor} tipo={item.tipo} />
                            </span>
                          )}
                        </div>
                      </button>

                      <button
                        type="button"
                        aria-label={`Excluir “${item.titulo}”`}
                        onClick={() => setDeletingItem(item)}
                        className="state-layer flex size-12 shrink-0 items-center justify-center rounded-full text-error"
                      >
                        <DeleteIcon size={20} />
                      </button>
                    </li>
                  );
                })}
              </ul>

              {/* Rodapé resumido da lista filtrada */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant bg-surface-container px-4 py-3 tabular-nums">
                <span className="type-body-small text-on-surface-variant">
                  {listaFiltrada.length}{" "}
                  {listaFiltrada.length === 1
                    ? "lançamento exibido"
                    : "lançamentos exibidos"}
                </span>

                <div className="type-body-small flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="text-on-surface-variant">
                    Entradas:{" "}
                    <span className="type-label-medium text-primary">
                      <Money value={totaisFiltrados.entradas} />
                    </span>
                  </span>
                  <span className="text-on-surface-variant">
                    Saídas:{" "}
                    <span className="type-label-medium text-on-surface">
                      <Money value={totaisFiltrados.saidas} />
                    </span>
                  </span>
                  <span className="text-on-surface-variant">
                    Saldo:{" "}
                    <span
                      className={`type-label-medium ${
                        totaisFiltrados.saldo < 0
                          ? "text-error"
                          : "text-primary"
                      }`}
                    >
                      <Money value={totaisFiltrados.saldo} signed />
                    </span>
                  </span>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ========================= 3. CONTAS FIXAS ========================= */}
      {activeTab === "contas-fixas" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="type-title-large text-on-surface">Contas fixas</h2>
              <p className="type-body-medium text-on-surface-variant">
                Entradas e saídas mensais geradas automaticamente nos
                lançamentos.
              </p>
            </div>
            <button
              type="button"
              onClick={openNewContaSheet}
              className="state-layer type-label-large inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-5 text-on-primary"
            >
              <AddIcon size={20} />
              <span>Nova conta fixa</span>
            </button>
          </div>

          {/* Resumo mensal */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:gap-4">
            <div className="rounded-lg bg-surface-container-low p-4">
              <p className="type-label-medium text-on-surface-variant">
                Entradas fixas / mês
              </p>
              <p className="type-headline-small mt-1 text-primary tabular-nums">
                <Money value={resumoContasFixas.entradasMensais} />
              </p>
            </div>

            <div className="rounded-lg bg-surface-container-low p-4">
              <p className="type-label-medium text-on-surface-variant">
                Saídas fixas / mês
              </p>
              <p className="type-headline-small mt-1 text-on-surface tabular-nums">
                <Money value={resumoContasFixas.saidasMensais} />
              </p>
            </div>

            <div className="rounded-lg bg-surface-container-low p-4">
              <p className="type-label-medium text-on-surface-variant">
                Saldo fixo mensal
              </p>
              <p
                className={`type-headline-small mt-1 tabular-nums ${
                  resumoContasFixas.saldoMensal < 0
                    ? "text-error"
                    : "text-primary"
                }`}
              >
                <Money value={resumoContasFixas.saldoMensal} signed />
              </p>
              <p className="type-body-small mt-1 text-on-surface-variant tabular-nums">
                {resumoContasFixas.ativas}{" "}
                {resumoContasFixas.ativas === 1 ? "ativa" : "ativas"}
                {resumoContasFixas.pausadas > 0
                  ? ` · ${resumoContasFixas.pausadas} ${
                      resumoContasFixas.pausadas === 1 ? "pausada" : "pausadas"
                    }`
                  : ""}
              </p>
            </div>
          </div>

          {contasFixas.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg bg-surface-container-low px-6 py-12 text-center">
              <EventRepeatIcon size={48} className="mb-3 text-outline" />
              <p className="type-title-medium text-on-surface">
                Nenhuma conta fixa cadastrada
              </p>
              <p className="type-body-medium mt-1 mb-4 text-on-surface-variant">
                Cadastre aluguel, salário, internet ou assinaturas para gerar os
                lançamentos todo mês automaticamente.
              </p>
              <button
                type="button"
                onClick={openNewContaSheet}
                className="state-layer type-label-large inline-flex min-h-12 items-center justify-center rounded-full bg-secondary-container px-5 text-on-secondary-container"
              >
                Nova conta fixa
              </button>
            </div>
          ) : (
            <ul className="space-y-3">
              {contasFixas.map((conta) => {
                const proximo = proximaCompetenciaConta(conta, today);
                const encerrada =
                  conta.ativo &&
                  conta.data_fim !== null &&
                  conta.data_fim < today;

                return (
                  <li
                    key={conta.id}
                    className={`rounded-lg bg-surface-container-low p-4 ${
                      !conta.ativo || encerrada ? "opacity-75" : ""
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="type-title-medium truncate text-on-surface">
                            {conta.titulo}
                          </p>
                          <span
                            className={`type-label-medium inline-flex h-6 items-center rounded-full px-2.5 ${
                              !conta.ativo
                                ? "bg-surface-container-highest text-on-surface-variant"
                                : encerrada
                                  ? "bg-surface-container-highest text-on-surface-variant"
                                  : "bg-secondary-container text-on-secondary-container"
                            }`}
                          >
                            {!conta.ativo
                              ? "Pausada"
                              : encerrada
                                ? "Encerrada"
                                : "Ativa"}
                          </span>
                        </div>

                        <p className="type-body-small mt-1 text-on-surface-variant tabular-nums">
                          Todo dia {conta.dia_vencimento}
                          {conta.categoria ? ` · ${conta.categoria}` : ""}
                          {proximo
                            ? ` · Próximo em ${formatFullBR(proximo)}`
                            : conta.data_fim
                              ? ` · Até ${formatFullBR(conta.data_fim)}`
                              : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 sm:gap-2">
                        <span
                          className={`type-title-medium mr-1 tabular-nums ${
                            conta.tipo === "entrada"
                              ? "text-primary"
                              : "text-on-surface"
                          }`}
                        >
                          <Money value={conta.valor} tipo={conta.tipo} />
                        </span>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={conta.ativo}
                          aria-label={`${
                            conta.ativo ? "Pausar" : "Ativar"
                          } “${conta.titulo}”`}
                          onClick={() => void toggleContaFixaAtivo(conta)}
                          className="flex min-h-12 items-center justify-center px-1"
                        >
                          <span
                            aria-hidden="true"
                            className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border-2 transition-colors ${
                              conta.ativo
                                ? "border-primary bg-primary"
                                : "border-outline bg-surface-container-highest"
                            }`}
                          >
                            <span
                              className={`inline-block rounded-full transition-transform ${
                                conta.ativo
                                  ? "size-6 translate-x-6 bg-on-primary"
                                  : "size-4 translate-x-1.5 bg-outline"
                              }`}
                            />
                          </span>
                        </button>

                        <button
                          type="button"
                          aria-label={`Editar “${conta.titulo}”`}
                          onClick={() => openEditContaSheet(conta)}
                          className="state-layer flex size-12 items-center justify-center rounded-full text-on-surface-variant"
                        >
                          <EditIcon size={20} />
                        </button>

                        <button
                          type="button"
                          aria-label={`Excluir “${conta.titulo}”`}
                          onClick={() => setDeletingConta(conta)}
                          className="state-layer flex size-12 items-center justify-center rounded-full text-error"
                        >
                          <DeleteIcon size={20} />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* ======================== 4. FINANCIAMENTOS ======================== */}
      {activeTab === "financiamentos" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="type-title-large text-on-surface">
                Financiamentos
              </h2>
              <p className="type-body-medium text-on-surface-variant">
                Acompanhe financiamentos longos, compras parceladas e quitação
                antecipada.
              </p>
            </div>
            <button
              type="button"
              onClick={openNewFinSheet}
              className="state-layer type-label-large inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-5 text-on-primary"
            >
              <AddIcon size={20} />
              <span>Novo financiamento</span>
            </button>
          </div>

          {/* Resumo superior */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:gap-4">
            <div className="rounded-lg bg-surface-container-low p-4">
              <p className="type-label-medium text-on-surface-variant">
                Total restante a pagar
              </p>
              <p className="type-headline-small mt-1 text-on-surface tabular-nums">
                <Money value={resumoGeralFin.totalRestante} />
              </p>
              <p className="type-body-small mt-1 text-on-surface-variant tabular-nums">
                {resumoGeralFin.ativos}{" "}
                {resumoGeralFin.ativos === 1
                  ? "financiamento ativo"
                  : "financiamentos ativos"}
              </p>
            </div>

            <div className="rounded-lg bg-surface-container-low p-4">
              <p className="type-label-medium text-on-surface-variant">
                Compromisso mensal ativo
              </p>
              <p className="type-headline-small mt-1 text-on-surface tabular-nums">
                <Money value={resumoGeralFin.parcelaMensalAtiva} />
              </p>
              <p className="type-body-small mt-1 text-on-surface-variant">
                Soma das parcelas mensais em andamento
              </p>
            </div>

            <div className="rounded-lg bg-surface-container-low p-4">
              <p className="type-label-medium text-on-surface-variant">
                Economia em descontos
              </p>
              <p
                className={`type-headline-small mt-1 tabular-nums ${
                  resumoGeralFin.economiaTotal > 0
                    ? "text-primary"
                    : "text-on-surface"
                }`}
              >
                <Money value={resumoGeralFin.economiaTotal} />
              </p>
              <p className="type-body-small mt-1 text-on-surface-variant tabular-nums">
                {resumoGeralFin.quitados}{" "}
                {resumoGeralFin.quitados === 1 ? "quitado" : "quitados"}
              </p>
            </div>
          </div>

          {financiamentos.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg bg-surface-container-low px-6 py-12 text-center">
              <WalletIcon size={48} className="mb-3 text-outline" />
              <p className="type-title-medium text-on-surface">
                Nenhum financiamento cadastrado
              </p>
              <p className="type-body-medium mt-1 mb-4 text-on-surface-variant">
                Adicione parcelas de compras ou financiamentos de até 420 meses
                para acompanhar saldo restante e descontos.
              </p>
              <button
                type="button"
                onClick={openNewFinSheet}
                className="state-layer type-label-large inline-flex min-h-12 items-center justify-center rounded-full bg-secondary-container px-5 text-on-secondary-container"
              >
                Novo financiamento
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Em andamento */}
              {financiamentosEmAndamento.length > 0 && (
                <div className="space-y-3">
                  <h3 className="type-title-small text-on-surface-variant">
                    Em andamento ({financiamentosEmAndamento.length})
                  </h3>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {financiamentosEmAndamento.map(({ fin, resumo }) => {
                      const ratio =
                        resumo.totalGeradas > 0
                          ? Math.min(
                              1,
                              resumo.parcelasPagas / resumo.totalGeradas,
                            )
                          : 0;
                      const pct = Math.round(ratio * 100);

                      return (
                        <button
                          key={fin.id}
                          type="button"
                          onClick={() => setDetailFinId(fin.id)}
                          className="state-layer flex w-full flex-col justify-between rounded-lg bg-surface-container-low p-4 text-left"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="type-title-medium truncate text-on-surface">
                                {fin.titulo}
                              </p>
                              <p className="type-body-small text-on-surface-variant tabular-nums">
                                {fin.categoria ?? "Financiamento"} · Todo dia{" "}
                                {fin.dia_vencimento}
                              </p>
                            </div>

                            <div className="shrink-0 text-right tabular-nums">
                              <p className="type-title-medium text-on-surface">
                                <Money value={resumo.valorRestante} />
                              </p>
                              <p className="type-body-small text-on-surface-variant">
                                restante
                              </p>
                            </div>
                          </div>

                          <div className="mt-4 space-y-1.5 tabular-nums">
                            <div className="flex items-center justify-between gap-2">
                              <span className="type-body-small text-on-surface-variant">
                                {resumo.parcelasPagas} de {resumo.totalGeradas}{" "}
                                {resumo.parcelasPagas === 1
                                  ? "paga"
                                  : "pagas"}
                              </span>
                              <span className="type-label-medium text-on-surface-variant">
                                {pct}%
                              </span>
                            </div>
                            <div className="h-1 w-full overflow-hidden rounded-full bg-surface-container-highest">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant pt-2.5 tabular-nums">
                            <span className="type-body-small text-on-surface-variant">
                              {resumo.proximaParcela ? (
                                <>
                                  Próxima:{" "}
                                  {formatFullBR(resumo.proximaParcela.data)} ·{" "}
                                  <Money value={resumo.proximaParcela.valor} />
                                </>
                              ) : (
                                "Sem parcelas pendentes"
                              )}
                            </span>
                            <span className="type-label-medium text-primary">
                              Ver parcelas
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Seção recolhível Quitados */}
              {financiamentosQuitados.length > 0 && (
                <div className="rounded-lg bg-surface-container-low">
                  <button
                    type="button"
                    aria-expanded={quitadosOpen}
                    onClick={() => setQuitadosOpen((prev) => !prev)}
                    className="state-layer flex min-h-14 w-full items-center justify-between rounded-lg px-4 text-left"
                  >
                    <span className="type-title-small text-on-surface-variant tabular-nums">
                      Quitados ({financiamentosQuitados.length})
                    </span>
                    <ExpandMoreIcon
                      size={24}
                      className={`text-on-surface-variant transition-transform ${
                        quitadosOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {quitadosOpen && (
                    <ul className="divide-y divide-outline-variant border-t border-outline-variant">
                      {financiamentosQuitados.map(({ fin, resumo }) => (
                        <li key={fin.id}>
                          <button
                            type="button"
                            onClick={() => setDetailFinId(fin.id)}
                            className="state-layer flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left"
                          >
                            <div className="min-w-0">
                              <p className="type-body-large truncate text-on-surface">
                                {fin.titulo}
                              </p>
                              <p className="type-body-small text-on-surface-variant tabular-nums">
                                {fin.quitado_em
                                  ? `Quitado em ${formatFullBR(fin.quitado_em)}`
                                  : "Todas as parcelas pagas"}
                                {resumo.economia > 0 && (
                                  <>
                                    {" · "}
                                    <span className="text-primary">
                                      Economia <Money value={resumo.economia} />
                                    </span>
                                  </>
                                )}
                              </p>
                            </div>

                            <div className="shrink-0 text-right tabular-nums">
                              <span className="type-label-large block text-on-surface">
                                <Money value={resumo.valorPago} />
                              </span>
                              <span className="type-body-small block text-on-surface-variant">
                                pago
                              </span>
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ========================= FOLHAS E DIÁLOGOS ========================= */}
      {detailFin && (
        <FinanciamentoDetailSheet
          key={detailFin.id}
          financiamento={detailFin}
          lancamentos={lancamentos}
          today={today}
          modalSuspended={sheetOpen || finSheetOpen}
          onTogglePago={togglePago}
          onEditParcela={(parcela) => openEditSheet(parcela)}
          onEditFinanciamento={(fin) => openEditFinSheet(fin)}
          onQuitar={quitarFinanciamento}
          onDelete={removeFinanciamento}
          onClose={() => setDetailFinId(null)}
        />
      )}

      {sheetOpen && (
        <LancamentoSheet
          key={editingItem?.id ?? "new"}
          lancamento={editingItem}
          defaultDate={defaultLancDate}
          onSave={handleSaveLancamento}
          onClose={() => {
            setSheetOpen(false);
            setEditingItem(undefined);
          }}
        />
      )}

      {contaSheetOpen && (
        <ContaFixaSheet
          key={editingConta?.id ?? "new-conta"}
          conta={editingConta}
          defaultDate={today}
          onSave={handleSaveContaFixa}
          onToggleAtivo={toggleContaFixaAtivo}
          onDelete={removeContaFixa}
          onClose={() => {
            setContaSheetOpen(false);
            setEditingConta(undefined);
          }}
        />
      )}

      {finSheetOpen && (
        <FinanciamentoSheet
          key={editingFin?.id ?? "new-fin"}
          financiamento={editingFin}
          lancamentos={lancamentos}
          defaultDate={today}
          onSave={handleSaveFinanciamento}
          onClose={() => {
            setFinSheetOpen(false);
            setEditingFin(undefined);
          }}
        />
      )}

      {saldoSheetOpen && (
        <SaldoInicialSheet
          saldoAtual={config.saldo_inicial}
          onSave={setSaldoInicial}
          onClose={() => setSaldoSheetOpen(false)}
        />
      )}

      {deletingItem && (
        <ConfirmDeleteDialog
          item={deletingItem}
          onCancel={() => setDeletingItem(null)}
          onConfirm={() => {
            const targetId = deletingItem.id;
            setDeletingItem(null);
            void removeLancamento(targetId);
          }}
        />
      )}

      {deletingConta && (
        <ConfirmDeleteContaFixaDialog
          conta={deletingConta}
          onCancel={() => setDeletingConta(null)}
          onConfirm={(removerPendentesFuturos) => {
            const targetId = deletingConta.id;
            setDeletingConta(null);
            void removeContaFixa(targetId, removerPendentesFuturos);
          }}
        />
      )}

      {toast}
    </div>
  );
}
