"use client";

import { useCallback, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { CheckinHomeCard } from "@/components/checkin-home-card";
import { DayCard } from "@/components/day-card";
import { DebtsHomeCard } from "@/components/debts-home-card";
import { HabitsHomeCard } from "@/components/habits-home-card";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  TaskAltIcon,
} from "@/components/icons";
import { TaskListSkeleton } from "@/components/task-list-skeleton";
import { useTasks } from "@/components/use-tasks";
import { WeekSummary } from "@/components/week-summary";
import {
  addDaysISO,
  formatDateRange,
  formatLongBR,
  formatShortBR,
  parseISODate,
} from "@/lib/dates";
import {
  buildLedger,
  countdownLabel,
  isPlanEnded,
  planProgress,
  projectionsForRange,
  sortPlansForDisplay,
} from "@/lib/plans";
import type { Task } from "@/lib/types";

const WEEK_DAYS = 7;
const SHORT_WEEKDAYS = [
  "dom",
  "seg",
  "ter",
  "qua",
  "qui",
  "sex",
  "sáb",
] as const;

/** Ex.: "sáb 7", "dom 8", "ter 3". */
function formatShortWeekdayDay(iso: string): string {
  const d = parseISODate(iso);
  return `${SHORT_WEEKDAYS[d.getDay()]} ${d.getDate()}`;
}

/** Ordem da Home dentro do dia: a de criação (a mesma de antes), depois título e id. */
function compareForHome(a: Task, b: Task): number {
  if (a.data !== b.data) return a.data < b.data ? -1 : 1;
  const byCreated = (a.criado_em ?? "").localeCompare(b.criado_em ?? "");
  if (byCreated !== 0) return byCreated;
  const byTitle = a.titulo.localeCompare(b.titulo, "pt-BR");
  if (byTitle !== 0) return byTitle;
  return a.id.localeCompare(b.id);
}

export function HomeView() {
  const {
    tasks,
    plans,
    status,
    today,
    toggle,
    remove,
    postponeTasksToToday,
    refetch,
  } = useTasks();
  // Âncora da janela: null acompanha "hoje".
  const [anchorOverride, setAnchorOverride] = useState<string | null>(null);
  const [openOverrides, setOpenOverrides] = useState<Record<string, boolean>>(
    {},
  );
  const [confirmMoveOverdue, setConfirmMoveOverdue] = useState(false);

  const anchor = anchorOverride ?? today;
  const isCurrentWeek = anchor !== null && anchor === today;

  // Tudo vem do store: a janela é anchor .. anchor + 6; as atrasadas só valem na semana atual.
  const { overdue, windowTasks, days, done, total } = useMemo(() => {
    if (!anchor || !today) {
      return {
        overdue: [] as Task[],
        windowTasks: [] as Task[],
        days: [] as [string, Task[]][],
        done: 0,
        total: 0,
      };
    }
    const end = addDaysISO(anchor, WEEK_DAYS - 1);
    const late: Task[] = [];
    const inWindow: Task[] = [];
    // O store está ordenado por data: dá para parar ao passar do fim da janela.
    for (const task of tasks) {
      if (task.data > end) break;
      if (task.data >= anchor) inWindow.push(task);
      else if (anchor === today && !task.feito) late.push(task);
    }
    late.sort(compareForHome);
    inWindow.sort(compareForHome);

    const groups = new Map<string, Task[]>();
    let doneCount = 0;
    for (const task of inWindow) {
      if (task.feito) doneCount += 1;
      const list = groups.get(task.data);
      if (list) list.push(task);
      else groups.set(task.data, [task]);
    }
    return {
      overdue: late,
      windowTasks: inWindow,
      days: [...groups.entries()],
      done: doneCount,
      total: inWindow.length,
    };
  }, [tasks, anchor, today]);

  // Planos ativos (data_fim vazia ou futura, e com itens pendentes), no máximo 3, e projeções da janela.
  const { activePlans, windowProjections } = useMemo(() => {
    if (!today || !anchor || plans.length === 0) {
      return { activePlans: [], windowProjections: [] };
    }
    const sorted = sortPlansForDisplay(plans, today);
    const byPlan = new Map<string, Task[]>();
    for (const plan of sorted) byPlan.set(plan.id, []);
    for (const task of tasks) {
      if (task.plano_id) byPlan.get(task.plano_id)?.push(task);
    }

    const active = sorted
      .filter((plan) => !isPlanEnded(plan, today))
      .map((plan) => {
        const own = byPlan.get(plan.id) ?? [];
        const progress = planProgress(own);
        return {
          plan,
          done: progress.done,
          total: progress.total,
          countdown: countdownLabel(plan.data_fim, today),
        };
      })
      .filter((entry) => entry.total > entry.done)
      .slice(0, 3);

    const end = addDaysISO(anchor, WEEK_DAYS - 1);
    const ledger = buildLedger(sorted, tasks);
    const projections = projectionsForRange(sorted, ledger, windowTasks, end);

    return { activePlans: active, windowProjections: projections };
  }, [plans, tasks, windowTasks, today, anchor]);

  const allKeys = useMemo(() => {
    const keys: string[] = [];
    if (overdue.length > 0) keys.push("overdue");
    for (const [date] of days) {
      keys.push(date);
    }
    return keys;
  }, [overdue.length, days]);

  const toggleDay = useCallback(
    (key: string) => {
      setOpenOverrides((prev) => {
        const current =
          key in prev ? prev[key] : key === "overdue" || key === today;
        return { ...prev, [key]: !current };
      });
    },
    [today],
  );

  function isDayOpen(key: string): boolean {
    if (key in openOverrides) return openOverrides[key];
    return key === "overdue" || key === today;
  }

  const allOpen = allKeys.length > 0 && allKeys.every((key) => isDayOpen(key));

  function toggleAll() {
    const nextState = !allOpen;
    const nextOverrides: Record<string, boolean> = {};
    for (const key of allKeys) {
      nextOverrides[key] = nextState;
    }
    setOpenOverrides(nextOverrides);
  }

  function shiftWeek(direction: -1 | 1) {
    if (!anchor) return;
    const next = addDaysISO(anchor, direction * WEEK_DAYS);
    setAnchorOverride(next === today ? null : next);
  }

  // Esqueleto só na primeiríssima abertura (sem cópia local).
  if (status === "loading" || !today || !anchor) {
    return <TaskListSkeleton />;
  }

  if (status === "error") {
    return (
      <div className="rounded-lg bg-surface-container-low p-6 text-center">
        <p className="type-body-medium mb-4 text-on-surface-variant">
          Não foi possível carregar os itens. Verifique a conexão e tente de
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

  const tomorrow = addDaysISO(today, 1);
  const weekEnd = addDaysISO(anchor, WEEK_DAYS - 1);
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);

  return (
    <div className="space-y-3">
      {/* Cabeçalho da Home (item 7) */}
      <section aria-label="Progresso da semana" className="pb-1">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <h1 className="type-headline-medium text-on-surface">
              {isCurrentWeek ? "Esta semana" : "Semana"}
            </h1>
            <p className="type-body-medium mt-0.5 text-on-surface-variant tabular-nums">
              {formatShortBR(anchor)} a {formatShortBR(weekEnd)}
            </p>
          </div>
          <span className="type-label-large shrink-0 text-on-surface-variant tabular-nums">
            {done} de {total}
          </span>
        </div>

        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
          aria-label="Progresso da semana"
          className="mt-3 h-1 w-full overflow-hidden rounded-full bg-surface-container-highest"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-250"
            style={{ width: `${percent}%` }}
          />
        </div>

        <div className="mt-1 flex items-center justify-between gap-2">
          <div className="-ml-1 flex items-center">
            <button
              type="button"
              aria-label="Semana anterior"
              onClick={() => shiftWeek(-1)}
              className="flex size-12 items-center justify-center rounded-full text-on-surface-variant"
            >
              <span className="state-layer flex size-10 items-center justify-center rounded-full">
                <ChevronLeftIcon size={24} />
              </span>
            </button>
            <button
              type="button"
              aria-label="Próxima semana"
              onClick={() => shiftWeek(1)}
              className="flex size-12 items-center justify-center rounded-full text-on-surface-variant"
            >
              <span className="state-layer flex size-10 items-center justify-center rounded-full">
                <ChevronRightIcon size={24} />
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1">
            {!isCurrentWeek && (
              <button
                type="button"
                onClick={() => setAnchorOverride(null)}
                className="flex min-h-12 shrink-0 items-center justify-center py-1"
              >
                <span className="state-layer type-label-large flex h-10 items-center justify-center rounded-full bg-secondary-container px-4 text-on-secondary-container">
                  Hoje
                </span>
              </button>
            )}
            {allKeys.length > 0 && (
              <button
                type="button"
                onClick={toggleAll}
                className="state-layer type-label-large -mr-2 rounded-full px-3 py-1 text-primary"
              >
                {allOpen ? "Recolher tudo" : "Expandir tudo"}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Check-in semanal (domingo, ou segunda quando pendente) */}
      <CheckinHomeCard />

      {/* Hábitos ativos na semana atual */}
      <HabitsHomeCard />

      {/* Resumo financeiro da janela exibida */}
      <WeekSummary
        tasks={windowTasks}
        label={formatDateRange(anchor, weekEnd)}
        planProjections={windowProjections}
      />

      {/* Planos ativos (no máximo 3) + link para todos os planos */}
      {(activePlans.length > 0 || plans.length > 0) && (
        <section aria-label="Planos ativos" className="space-y-2">
          {activePlans.map(({ plan, done: planDone, total: planTotal, countdown }) => {
            const planPercent =
              planTotal === 0 ? 0 : Math.round((planDone / planTotal) * 100);
            return (
              <Link
                key={plan.id}
                href={`/planos/${plan.id}`}
                className="state-layer block rounded-lg bg-surface-container-low p-4 text-on-surface"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="type-title-medium min-w-0 break-words text-on-surface">
                    {plan.nome}
                  </span>
                  <span className="type-label-large shrink-0 text-on-surface-variant tabular-nums">
                    {planDone} de {planTotal}
                  </span>
                </div>

                {countdown && (
                  <p className="type-body-small mt-0.5 text-on-surface-variant tabular-nums">
                    {countdown}
                  </p>
                )}

                <div
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={planTotal}
                  aria-valuenow={planDone}
                  aria-label={`Progresso de ${plan.nome}`}
                  className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-surface-container-highest"
                >
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-250"
                    style={{ width: `${planPercent}%` }}
                  />
                </div>
              </Link>
            );
          })}

          <div className="flex justify-end">
            <Link
              href="/planos"
              className="state-layer type-label-large -mr-2 inline-flex min-h-10 items-center rounded-full px-3 text-primary"
            >
              Ver todos os planos
            </Link>
          </div>
        </section>
      )}

      {/* Dívidas: só aparece com parcelamento não quitado */}
      <DebtsHomeCard />

      {/* Estado vazio da semana (item 7) */}
      {total === 0 && overdue.length === 0 && (
        <section className="flex flex-col items-center rounded-lg bg-surface-container-low px-6 py-8 text-center">
          <TaskAltIcon size={48} className="text-outline" />
          <h2 className="type-title-medium mt-3 text-on-surface">
            Nada para esta semana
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
      )}

      {/* Atrasadas no topo em error-container (só na semana atual) */}
      {overdue.length > 0 && (
        <DayCard
          title="Atrasadas"
          tone="error"
          items={overdue}
          expanded={isDayOpen("overdue")}
          toggleKey="overdue"
          onToggle={toggleDay}
          onTaskToggle={toggle}
          onTaskDelete={remove}
          overdueDate={formatShortWeekdayDay}
          actionLabel="Adiar para hoje"
          onAction={() => setConfirmMoveOverdue(true)}
        />
      )}

      {confirmMoveOverdue &&
        overdue.length > 0 &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <div
              className="animate-fade-in fixed inset-0 z-[60] bg-scrim/32"
              onClick={() => setConfirmMoveOverdue(false)}
            />
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="confirm-overdue-title"
              aria-describedby="confirm-overdue-desc"
              className="animate-dialog-in relative z-[70] w-full max-w-[360px] rounded-xl bg-surface-container-high p-6 text-on-surface"
              onClick={(event) => event.stopPropagation()}
            >
              <h2 id="confirm-overdue-title" className="type-headline-small">
                {overdue.length === 1
                  ? "Mover 1 item atrasado para hoje?"
                  : `Mover ${overdue.length} itens atrasados para hoje?`}
              </h2>
              <p
                id="confirm-overdue-desc"
                className="type-body-medium mt-4 text-on-surface-variant"
              >
                As datas serão atualizadas para hoje e você poderá desfazer logo
                em seguida.
              </p>
              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmMoveOverdue(false)}
                  className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-3 text-primary"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmMoveOverdue(false);
                    postponeTasksToToday(overdue);
                  }}
                  className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-3 text-primary"
                >
                  Confirmar
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Cartões de grupo por dia (somente dias com itens) */}
      <div className="space-y-3">
        {days.map(([date, items]) => {
          const isToday = date === today;
          const isTomorrow = date === tomorrow;
          const dayHeading = isToday
            ? "Hoje"
            : isTomorrow
              ? "Amanhã"
              : formatLongBR(date);

          const shortDateLabel =
            isToday || isTomorrow ? formatShortWeekdayDay(date) : null;

          return (
            <DayCard
              key={date}
              title={dayHeading}
              dateLabel={shortDateLabel}
              tone={isToday ? "primary" : "default"}
              items={items}
              expanded={isDayOpen(date)}
              toggleKey={date}
              onToggle={toggleDay}
              onTaskToggle={toggle}
              onTaskDelete={remove}
            />
          );
        })}
      </div>
    </div>
  );
}
