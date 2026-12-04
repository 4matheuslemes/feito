"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { FinanceiroChart } from "@/components/financeiro/financeiro-chart";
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
  SearchIcon,
  TaskAltIcon,
  WalletIcon,
} from "@/components/icons";
import { Money } from "@/components/privacy-provider";
import { TextField } from "@/components/text-field";
import { formatShortBR } from "@/lib/dates";
import {
  addMonthsFinYM,
  filtrarLancamentos,
  formatMonthYearFinBR,
  gastosPorCategoria,
  mesDoLancamento,
  resumoMesFin,
  saldoAcumuladoAte,
  serieUltimosMeses,
  valorEfetivoFin,
  type FinLancamento,
  type FinLancamentoEdit,
  type FinLancamentoInput,
  type FinTipo,
} from "@/lib/financeiro";
import { roundMoney } from "@/lib/money";

type FinTabId = "visao-geral" | "lancamentos";

const FIN_TABS: ReadonlyArray<{ id: FinTabId; label: string }> = [
  { id: "visao-geral", label: "Visão geral" },
  { id: "lancamentos", label: "Lançamentos" },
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
    status,
    today,
    toast,
    setSaldoInicial,
    addLancamento,
    updateLancamento,
    togglePago,
    removeLancamento,
    refetch,
  } = useFinanceiro();

  const [activeTab, setActiveTab] = useState<FinTabId>("visao-geral");
  const [mesOverride, setMesOverride] = useState<string | null>(null);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<FinLancamento | undefined>(
    undefined,
  );
  const [saldoSheetOpen, setSaldoSheetOpen] = useState(false);
  const [deletingItem, setDeletingItem] = useState<FinLancamento | null>(null);

  const [filtroTipo, setFiltroTipo] = useState<"todos" | FinTipo>("todos");
  const [filtroStatus, setFiltroStatus] = useState<
    "todos" | "pago" | "pendente"
  >("todos");
  const [busca, setBusca] = useState("");

  const mesAtual = today ? today.slice(0, 7) : "";
  const mesSelecionado = mesOverride ?? mesAtual;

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

        {/* Barra de seleção de mês + Abas internas */}
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center justify-between gap-1 rounded-lg bg-surface-container-low px-1 py-1 md:min-w-[320px]">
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
            className="flex items-center gap-2 rounded-full bg-surface-container-low p-1.5"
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
                  className={`state-layer type-label-large flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-full px-5 transition-colors md:flex-initial ${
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

      {activeTab === "visao-geral" ? (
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
                          <p className="type-body-large truncate text-on-surface">
                            {item.titulo}
                          </p>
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
          </div>
        </div>
      ) : (
        /* Aba Lançamentos */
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
                            <p
                              className={`type-body-large ${
                                item.pago
                                  ? "text-on-surface-variant line-through"
                                  : "text-on-surface"
                              }`}
                            >
                              {item.titulo}
                            </p>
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
                          <p
                            className={`type-body-large truncate ${
                              item.pago
                                ? "text-on-surface-variant line-through"
                                : "text-on-surface"
                            }`}
                          >
                            {item.titulo}
                          </p>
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

      {toast}
    </div>
  );
}
