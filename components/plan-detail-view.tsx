"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { DayCard } from "@/components/day-card";
import {
  ArrowBackIcon,
  DeleteIcon,
  EditIcon,
  ExpandMoreIcon,
  MoreVertIcon,
  TaskAltIcon,
} from "@/components/icons";
import { DeletePlanDialog, PlanSheet } from "@/components/plan-sheet";
import { Money } from "@/components/privacy-provider";
import { SaldoChart } from "@/components/saldo-chart";
import { TaskListSkeleton } from "@/components/task-list-skeleton";
import { useTasks } from "@/components/use-tasks";
import { WeekSummary } from "@/components/week-summary";
import { semanaDoCheckin } from "@/lib/checkin";
import {
  addDaysISO,
  endOfWeekISO,
  formatDateRange,
  formatLongBR,
  parseISODate,
  startOfWeekISO,
} from "@/lib/dates";
import { roundMoney } from "@/lib/money";
import {
  buildLedger,
  countdownLabel,
  economiaTotal,
  groupByWeek,
  hasFeitoComValor,
  ledgerBalance,
  planProgress,
  projecaoAtualizada,
  saldoRealizado,
  summarizeTasks,
} from "@/lib/plans";

const SHORT_WEEKDAYS = [
  "dom",
  "seg",
  "ter",
  "qua",
  "qui",
  "sex",
  "sáb",
] as const;

function formatShortWeekdayDay(iso: string): string {
  const d = parseISODate(iso);
  return `${SHORT_WEEKDAYS[d.getDay()]} ${d.getDate()}`;
}

export function PlanDetailView() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const planId = params?.id ?? "";

  const {
    tasks,
    plans,
    checkins,
    status,
    today,
    toggle,
    remove,
    removePlan,
    refetch,
  } = useTasks();

  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [weekOverrides, setWeekOverrides] = useState<Record<string, boolean>>(
    {},
  );
  const [dayOverrides, setDayOverrides] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!menuOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const toggleDay = useCallback((date: string) => {
    setDayOverrides((prev) => ({
      ...prev,
      [date]: !(prev[date] ?? true),
    }));
  }, []);

  const plan = useMemo(
    () => plans.find((item) => item.id === planId) ?? null,
    [plans, planId],
  );

  const planTasks = useMemo(
    () => (plan ? tasks.filter((task) => task.plano_id === plan.id) : []),
    [tasks, plan],
  );

  const planCheckins = useMemo(
    () =>
      plan
        ? checkins
            .filter((item) => item.plano_id === plan.id)
            .sort((a, b) =>
              a.semana_inicio > b.semana_inicio
                ? -1
                : a.semana_inicio < b.semana_inicio
                  ? 1
                  : 0,
            )
            .slice(0, 8)
        : [],
    [checkins, plan],
  );

  const { progress, summary, ledger, finalBalance, weeks, realized } = useMemo(() => {
    if (!plan) {
      return {
        progress: { done: 0, total: 0 },
        summary: {
          entradas: 0,
          saidas: 0,
          saldo: 0,
          comValor: 0,
          semValor: 0,
        },
        ledger: new Map(),
        finalBalance: 0,
        weeks: [],
        realized: null,
      };
    }
    const builtLedger = buildLedger([plan], planTasks);
    const endLimit = plan.data_fim ?? "9999-12-31";
    const projecao = projecaoAtualizada(plan, planTasks, endLimit);
    const original = ledgerBalance(builtLedger, plan, endLimit);
    const economia = economiaTotal(planTasks);
    return {
      progress: planProgress(planTasks),
      summary: summarizeTasks(planTasks),
      ledger: builtLedger,
      finalBalance: ledgerBalance(builtLedger, plan, "9999-12-31"),
      weeks: groupByWeek(planTasks),
      // Previsto x realizado: só quando há ao menos um item feito com valor.
      realized: hasFeitoComValor(planTasks)
        ? {
            ate: saldoRealizado(plan, planTasks, "9999-12-31"),
            projecao,
            diferenca: Math.round((projecao - original) * 100) / 100,
            economia,
          }
        : null,
    };
  }, [plan, planTasks]);

  if (status === "loading" || !today) {
    return <TaskListSkeleton />;
  }

  if (status === "error") {
    return (
      <div className="rounded-lg bg-surface-container-low p-6 text-center">
        <p className="type-body-medium mb-4 text-on-surface-variant">
          Não foi possível carregar o plano. Verifique a conexão e tente de
          novo.
        </p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="state-layer type-label-large inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-6 text-on-primary"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  if (!plan) {
    return (
      <section className="flex flex-col items-center rounded-lg bg-surface-container-low px-6 py-8 text-center">
        <TaskAltIcon size={48} className="text-outline" />
        <h1 className="type-title-medium mt-3 text-on-surface">
          Plano não encontrado
        </h1>
        <div className="mt-4">
          <Link
            href="/planos"
            className="state-layer type-label-large inline-flex min-h-12 items-center justify-center rounded-full bg-secondary-container px-6 text-on-secondary-container"
          >
            Voltar para planos
          </Link>
        </div>
      </section>
    );
  }

  const countdown = countdownLabel(plan.data_fim, today);
  const percent =
    progress.total === 0
      ? 0
      : Math.round((progress.done / progress.total) * 100);
  const currentWeekStart = startOfWeekISO(today);
  const tomorrow = addDaysISO(today, 1);

  function isWeekOpen(weekStart: string): boolean {
    if (weekStart in weekOverrides) return weekOverrides[weekStart];
    return weekStart === currentWeekStart;
  }

  function toggleWeek(weekStart: string) {
    const current = isWeekOpen(weekStart);
    setWeekOverrides((prev) => ({ ...prev, [weekStart]: !current }));
  }

  const allWeeksOpen =
    weeks.length > 0 && weeks.every((week) => isWeekOpen(week.weekStart));

  function toggleAllWeeks() {
    const nextState = !allWeeksOpen;
    const nextOverrides: Record<string, boolean> = {};
    for (const week of weeks) {
      nextOverrides[week.weekStart] = nextState;
    }
    setWeekOverrides(nextOverrides);
  }

  return (
    <div className="space-y-3">
      {/* Cabeçalho da página de detalhe do plano */}
      <header className="pb-1">
        <div className="-mx-2 mb-1 flex items-center justify-between">
          <Link
            href="/planos"
            className="state-layer type-label-large inline-flex h-12 items-center gap-1.5 rounded-full px-3 text-on-surface-variant"
          >
            <ArrowBackIcon size={24} />
            <span>Planos</span>
          </Link>

          <button
            type="button"
            aria-label={`Opções de ${plan.nome}`}
            onClick={() => setMenuOpen(true)}
            className="state-layer flex size-12 items-center justify-center rounded-full text-on-surface-variant"
          >
            <MoreVertIcon size={24} />
          </button>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <div>
            <h1 className="type-headline-medium break-words text-on-surface">
              {plan.nome}
            </h1>
            {countdown && (
              <p className="type-body-medium mt-0.5 text-on-surface-variant tabular-nums">
                {countdown}
              </p>
            )}
          </div>
          <span className="type-label-large shrink-0 text-on-surface-variant tabular-nums">
            {progress.done} de {progress.total}
          </span>
        </div>

        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={progress.total}
          aria-valuenow={progress.done}
          aria-label={`Progresso de ${plan.nome}`}
          className="mt-3 h-1 w-full overflow-hidden rounded-full bg-surface-container-highest"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-250"
            style={{ width: `${percent}%` }}
          />
        </div>
      </header>

      {/* Totais financeiros do plano */}
      <section
        aria-label="Totais do plano"
        className="rounded-lg bg-surface-container-low p-4 text-on-surface"
      >
        <div className="type-body-medium grid grid-cols-2 gap-3 tabular-nums">
          <div>
            <p className="type-body-small text-on-surface-variant">
              Saldo inicial
            </p>
            <p
              className={`type-title-small mt-0.5 ${
                plan.saldo_inicial < 0 ? "text-error" : "text-on-surface"
              }`}
            >
              <Money value={plan.saldo_inicial} />
            </p>
          </div>

          <div>
            <p className="type-body-small text-on-surface-variant">
              Saldo final projetado
            </p>
            <p
              className={`type-title-small mt-0.5 ${
                finalBalance < 0 ? "text-error" : "text-on-surface"
              }`}
            >
              <Money value={finalBalance} />
            </p>
          </div>

          <div>
            <p className="type-body-small text-on-surface-variant">Entradas</p>
            <p className="type-title-small mt-0.5 text-primary">
              <Money value={summary.entradas} signed />
            </p>
          </div>

          <div>
            <p className="type-body-small text-on-surface-variant">Saídas</p>
            <p className="type-title-small mt-0.5 text-on-surface-variant">
              <Money value={-summary.saidas} />
            </p>
          </div>
        </div>

        {realized && (
          <div className="type-body-medium mt-3 grid grid-cols-2 gap-3 border-t border-outline-variant/60 pt-3 tabular-nums">
            <div>
              <p className="type-body-small text-on-surface-variant">
                Realizado até agora
              </p>
              <p
                className={`type-title-small mt-0.5 ${
                  realized.ate < 0 ? "text-error" : "text-on-surface"
                }`}
              >
                <Money value={realized.ate} />
              </p>
            </div>

            <div>
              <p className="type-body-small text-on-surface-variant">
                Projeção atualizada ao fim do plano
              </p>
              <p
                className={`type-title-small mt-0.5 ${
                  realized.projecao < 0 ? "text-error" : "text-on-surface"
                }`}
              >
                <Money value={realized.projecao} />
              </p>
              {realized.diferenca !== 0 && (
                <p
                  className={`type-body-small mt-0.5 ${
                    realized.diferenca > 0 ? "text-primary" : "text-error"
                  }`}
                >
                  <Money value={realized.diferenca} signed />{" "}
                  <span className="text-on-surface-variant">sobre o projetado</span>
                </p>
              )}
            </div>

            {realized.economia > 0 && (
              <div className="col-span-2">
                <p className="type-body-small text-on-surface-variant">
                  Economizado em descontos
                </p>
                <p className="type-title-small mt-0.5 text-primary">
                  <Money value={realized.economia} />
                </p>
              </div>
            )}
          </div>
        )}

        {summary.semValor > 0 && (
          <p className="type-body-small mt-3 border-t border-outline-variant/60 pt-2 text-on-surface-variant tabular-nums">
            {summary.semValor}{" "}
            {summary.semValor === 1 ? "item sem valor" : "itens sem valor"}
          </p>
        )}

        <div className="mt-3 flex justify-end border-t border-outline-variant/60 pt-3">
          <Link
            href={`/checkin?semana=${
              semanaDoCheckin(today, checkins, plan.id) ?? currentWeekStart
            }&plano=${plan.id}`}
            className="state-layer type-label-large inline-flex h-10 items-center justify-center rounded-full bg-secondary-container px-4 text-on-secondary-container"
          >
            Fazer check-in
          </Link>
        </div>
      </section>

      {/* Gráfico do saldo projetado (Previsto x Atualizado) */}
      <section
        aria-label="Saldo ao longo do plano"
        className="rounded-lg bg-surface-container-low p-4 text-on-surface"
      >
        <h2 className="type-title-medium text-on-surface">
          Saldo ao longo do plano
        </h2>
        <SaldoChart plan={plan} tasks={planTasks} today={today} />
      </section>

      {planCheckins.length > 0 && (
        <section
          aria-label="Histórico de check-ins"
          className="rounded-lg bg-surface-container-low p-4 text-on-surface"
        >
          <h2 className="type-title-medium text-on-surface">
            Histórico de check-ins
          </h2>
          <ul className="mt-2 divide-y divide-outline-variant">
            {planCheckins.map((item) => {
              const diff = roundMoney(
                item.saldo_informado - item.saldo_projetado,
              );
              const diffClass =
                diff > 0
                  ? "text-primary"
                  : diff < 0
                    ? "text-error"
                    : "text-on-surface-variant";
              return (
                <li key={item.id}>
                  <Link
                    href={`/checkin?semana=${item.semana_inicio}&plano=${plan.id}`}
                    className="state-layer -mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-lg px-2 py-2 text-left"
                  >
                    <div className="min-w-0">
                      <p className="type-body-large text-on-surface">
                        {formatDateRange(
                          item.semana_inicio,
                          endOfWeekISO(item.semana_inicio),
                        )}
                      </p>
                      <p className="type-body-small text-on-surface-variant tabular-nums">
                        Informado: <Money value={item.saldo_informado} />
                      </p>
                    </div>
                    <span
                      className={`type-label-large shrink-0 tabular-nums ${diffClass}`}
                    >
                      {diff === 0 ? (
                        "No projetado"
                      ) : (
                        <Money value={diff} signed />
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {weeks.length > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={toggleAllWeeks}
            className="state-layer type-label-large -mr-2 rounded-full px-3 py-1 text-primary"
          >
            {allWeeksOpen ? "Recolher tudo" : "Expandir tudo"}
          </button>
        </div>
      )}

      {weeks.length === 0 ? (
        <section className="flex flex-col items-center rounded-lg bg-surface-container-low px-6 py-8 text-center">
          <TaskAltIcon size={48} className="text-outline" />
          <h2 className="type-title-medium mt-3 text-on-surface">
            Nenhum item neste plano
          </h2>
          <div className="mt-4">
            <Link
              href="/criar"
              className="state-layer type-label-large inline-flex min-h-12 items-center justify-center rounded-full bg-secondary-container px-6 text-on-secondary-container"
            >
              Criar itens
            </Link>
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {weeks.map((week) => {
            const expanded = isWeekOpen(week.weekStart);
            const weekTitle = formatDateRange(week.weekStart, week.weekEnd);
            const weekDone = week.tasks.filter((task) => task.feito).length;
            const weekProjected = ledgerBalance(ledger, plan, week.weekEnd);

            return (
              <section
                key={week.weekStart}
                aria-label={weekTitle}
                className="space-y-2"
              >
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => toggleWeek(week.weekStart)}
                  className="state-layer flex min-h-12 w-full items-center justify-between rounded-lg px-2 text-left text-on-surface"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="type-title-medium">{weekTitle}</span>
                    <ExpandMoreIcon
                      size={20}
                      className={`text-on-surface-variant transition-transform duration-200 ${
                        expanded ? "rotate-180" : ""
                      }`}
                    />
                  </span>
                  <span className="type-body-small text-on-surface-variant tabular-nums">
                    {weekDone} de {week.tasks.length}
                  </span>
                </button>

                {expanded && (
                  <div className="space-y-3">
                    <WeekSummary
                      tasks={week.tasks}
                      plan={plan}
                      planProjectedBalance={weekProjected}
                      showRealized
                    />

                    {week.days.map(([date, items]) => {
                      const isToday = date === today;
                      const isTomorrow = date === tomorrow;
                      const hasUnfinishedOverdue =
                        date < today && items.some((task) => !task.feito);

                      const dayHeading = isToday
                        ? "Hoje"
                        : isTomorrow
                          ? "Amanhã"
                          : formatLongBR(date);

                      const shortDateLabel =
                        isToday || isTomorrow || hasUnfinishedOverdue
                          ? formatShortWeekdayDay(date)
                          : null;

                      const isDayExpanded = dayOverrides[date] ?? true;

                      return (
                        <DayCard
                          key={date}
                          title={dayHeading}
                          dateLabel={shortDateLabel}
                          tone={isToday ? "primary" : "default"}
                          headingDateClass={
                            hasUnfinishedOverdue ? "text-error" : undefined
                          }
                          items={items}
                          expanded={isDayExpanded}
                          toggleKey={date}
                          onToggle={toggleDay}
                          onTaskToggle={toggle}
                          onTaskDelete={remove}
                        />
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Folha inferior de opções do plano */}
      {menuOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[60] flex items-end justify-center">
            <div
              className="animate-fade-in fixed inset-0 z-[60] bg-scrim/32"
              onClick={() => setMenuOpen(false)}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Opções de ${plan.nome}`}
              className="animate-sheet-in relative z-[70] w-full max-w-[600px] rounded-t-xl bg-surface-container-low pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex justify-center py-4">
                <div
                  aria-hidden="true"
                  className="h-1 w-8 rounded-full bg-outline-variant"
                />
              </div>

              <div className="px-6 pb-2">
                <p className="type-title-small truncate text-on-surface-variant">
                  {plan.nome}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setEditOpen(true);
                }}
                className="state-layer flex h-14 w-full items-center gap-4 px-6 text-left text-on-surface"
              >
                <EditIcon size={24} className="shrink-0 text-on-surface" />
                <span className="type-body-large">Editar plano</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setDeleteOpen(true);
                }}
                className="state-layer flex h-14 w-full items-center gap-4 px-6 text-left text-error"
              >
                <DeleteIcon size={24} className="shrink-0 text-error" />
                <span className="type-body-large">Excluir plano</span>
              </button>
            </div>
          </div>,
          document.body,
        )}

      {editOpen && (
        <PlanSheet plan={plan} onClose={() => setEditOpen(false)} />
      )}

      {deleteOpen && (
        <DeletePlanDialog
          plan={plan}
          onClose={() => setDeleteOpen(false)}
          onConfirm={() => {
            setDeleteOpen(false);
            removePlan(plan.id);
            router.push("/planos");
          }}
        />
      )}
    </div>
  );
}

