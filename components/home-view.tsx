"use client";

import { useCallback, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { CheckinHomeCard } from "@/components/checkin-home-card";
import { HabitsHomeCard } from "@/components/habits-home-card";
import {
  ChevronRightIcon,
  ExpandMoreIcon,
  StarIcon,
} from "@/components/icons";
import { Money } from "@/components/privacy-provider";
import { TaskItem } from "@/components/task-item";
import { TaskListSkeleton } from "@/components/task-list-skeleton";
import { useTasks } from "@/components/use-tasks";
import { WeekSummary } from "@/components/week-summary";
import { escolherPlanoDoCheckin } from "@/lib/checkin";
import { addDaysISO, DAY_NAMES, parseISODate } from "@/lib/dates";
import {
  buildLedger,
  countdownLabel,
  planProgress,
  projectionsForRange,
  sortPlansForDisplay,
  summarizeTasks,
} from "@/lib/plans";
import { resumoSonhos } from "@/lib/sonhos";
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
const MONTH_NAMES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const;

/** Ex.: "sáb 7", "dom 8", "ter 3". */
function formatShortWeekdayDay(iso: string): string {
  const d = parseISODate(iso);
  return `${SHORT_WEEKDAYS[d.getDay()]} ${d.getDate()}`;
}

/** Ex.: "sexta-feira, 20 de novembro". */
function formatFullDatePtBR(iso: string): string {
  const d = parseISODate(iso);
  return `${DAY_NAMES[d.getDay()]}, ${d.getDate()} de ${MONTH_NAMES[d.getMonth()]}`;
}

/** Ex.: "Sábado, 21". */
function formatUpcomingDayLabel(iso: string): string {
  const d = parseISODate(iso);
  const shortWeekday = DAY_NAMES[d.getDay()].split("-")[0];
  const capitalized =
    shortWeekday.charAt(0).toUpperCase() + shortWeekday.slice(1);
  return `${capitalized}, ${d.getDate()}`;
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
    sonhos,
    status,
    today,
    toggle,
    remove,
    postponeTasksToToday,
    refetch,
  } = useTasks();

  const sonhosResumo = useMemo(() => resumoSonhos(sonhos), [sonhos]);

  const [openUpcomingDays, setOpenUpcomingDays] = useState<
    Record<string, boolean>
  >({});
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [confirmMoveOverdue, setConfirmMoveOverdue] = useState(false);

  const toggleUpcomingDay = useCallback((dateISO: string) => {
    setOpenUpcomingDays((prev) => ({
      ...prev,
      [dateISO]: !prev[dateISO],
    }));
  }, []);

  // Conta ocorrências por série para o menu de exclusão do TaskItem
  const seriesCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const task of tasks) {
      if (task.serie_id) {
        counts.set(task.serie_id, (counts.get(task.serie_id) ?? 0) + 1);
      }
    }
    return counts;
  }, [tasks]);

  // Janela fixa ancorada em hoje: hoje .. hoje + 6
  const {
    overdue,
    todayTasks,
    todayDone,
    todayTotal,
    upcomingDays,
    hasPendingInUpcoming,
    windowTasks,
  } = useMemo(() => {
    if (!today) {
      return {
        overdue: [] as Task[],
        todayTasks: [] as Task[],
        todayDone: 0,
        todayTotal: 0,
        upcomingDays: [] as [string, Task[]][],
        hasPendingInUpcoming: false,
        windowTasks: [] as Task[],
      };
    }
    const end = addDaysISO(today, WEEK_DAYS - 1);
    const late: Task[] = [];
    const forToday: Task[] = [];
    const upcomingMap = new Map<string, Task[]>();
    const inWindow: Task[] = [];
    let pendingUpcoming = false;

    for (const task of tasks) {
      if (task.data > end) break;
      if (task.data < today) {
        if (!task.feito) late.push(task);
      } else {
        inWindow.push(task);
        if (task.data === today) {
          forToday.push(task);
        } else {
          if (!task.feito) pendingUpcoming = true;
          const list = upcomingMap.get(task.data);
          if (list) list.push(task);
          else upcomingMap.set(task.data, [task]);
        }
      }
    }

    late.sort(compareForHome);
    forToday.sort(compareForHome);
    inWindow.sort(compareForHome);

    let doneTodayCount = 0;
    for (const task of forToday) {
      if (task.feito) doneTodayCount += 1;
    }

    const sortedUpcoming: [string, Task[]][] = [...upcomingMap.entries()].map(
      ([date, list]) => {
        const copy = [...list].sort(compareForHome);
        return [date, copy];
      },
    );

    return {
      overdue: late,
      todayTasks: forToday,
      todayDone: doneTodayCount,
      todayTotal: forToday.length,
      upcomingDays: sortedUpcoming,
      hasPendingInUpcoming: pendingUpcoming,
      windowTasks: inWindow,
    };
  }, [tasks, today]);

  // Plano em destaque (mesmo critério do check-in: ativo com mais itens com valor, desempate por data_fim) e projeções da janela
  const { featuredPlan, windowProjections, windowSummary } = useMemo(() => {
    const summary = summarizeTasks(windowTasks);
    if (!today || plans.length === 0) {
      return {
        featuredPlan: null,
        windowProjections: [],
        windowSummary: summary,
      };
    }

    const plansWithTasks = plans.filter((p) =>
      tasks.some((t) => t.plano_id === p.id),
    );
    const chosen = escolherPlanoDoCheckin(plansWithTasks, tasks, today, {
      requireValueTasks: false,
    });

    let featured: {
      id: string;
      nome: string;
      done: number;
      total: number;
      percent: number;
      countdown: string | null;
    } | null = null;

    if (chosen) {
      const ownTasks = tasks.filter((t) => t.plano_id === chosen.id);
      const prog = planProgress(ownTasks);
      if (prog.total > 0) {
        featured = {
          id: chosen.id,
          nome: chosen.nome,
          done: prog.done,
          total: prog.total,
          percent: Math.round((prog.done / prog.total) * 100),
          countdown: countdownLabel(chosen.data_fim, today),
        };
      }
    }

    const end = addDaysISO(today, WEEK_DAYS - 1);
    const sorted = sortPlansForDisplay(plans, today);
    const ledger = buildLedger(sorted, tasks);
    const projections = projectionsForRange(sorted, ledger, windowTasks, end);

    return {
      featuredPlan: featured,
      windowProjections: projections,
      windowSummary: summary,
    };
  }, [plans, tasks, windowTasks, today]);

  if (status === "loading" || !today) {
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

  const todayPercent =
    todayTotal === 0 ? 0 : Math.round((todayDone / todayTotal) * 100);
  const nothingForNow = overdue.length === 0 && todayTasks.length === 0;

  return (
    <div className="space-y-4">
      {/* 1) Cartão de check-in (domingo ou segunda quando pendente) */}
      <CheckinHomeCard />

      {/* 2) Cabeçalho da página */}
      <header>
        <h1 className="type-headline-medium text-on-surface">Hoje</h1>
        <p className="type-body-medium mt-0.5 text-on-surface-variant">
          {formatFullDatePtBR(today)}
        </p>
      </header>

      {/* 3) Cartão "Agora" */}
      <section
        aria-label="Agora"
        className="overflow-hidden rounded-lg bg-surface-container-low text-on-surface"
      >
        <div className="px-4 pt-4 pb-3">
          <div className="flex items-center justify-between">
            <span className="type-label-large text-on-surface-variant tabular-nums">
              {todayDone} de {todayTotal} feitos
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={todayTotal}
            aria-valuenow={todayDone}
            aria-label="Progresso de hoje"
            className="mt-2 h-1 w-full overflow-hidden rounded-full bg-surface-container-highest"
          >
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-250 motion-reduce:transition-none"
              style={{ width: `${todayPercent}%` }}
            />
          </div>
        </div>

        {nothingForNow ? (
          <div className="flex flex-col items-center px-6 pt-2 pb-6 text-center">
            <p className="type-body-medium text-on-surface-variant">
              Nada para hoje.
            </p>
            <div className="mt-3">
              <Link
                href="/criar"
                className="state-layer type-label-large inline-flex min-h-12 items-center justify-center rounded-full bg-secondary-container px-6 text-on-secondary-container"
              >
                Criar itens
              </Link>
            </div>
          </div>
        ) : (
          <div className="pb-1">
            {overdue.length > 0 && (
              <div>
                <div className="flex min-h-12 items-center justify-between px-4">
                  <h2 className="type-body-medium font-medium text-error">
                    Atrasados
                  </h2>
                  <button
                    type="button"
                    onClick={() => setConfirmMoveOverdue(true)}
                    className="state-layer type-label-large -mr-2 inline-flex min-h-12 items-center justify-center rounded-full px-3 text-primary"
                  >
                    Adiar para hoje
                  </button>
                </div>
                <ul>
                  {overdue.map((task) => (
                    <TaskItem
                      key={task.id}
                      task={task}
                      overdueDate={formatShortWeekdayDay(task.data)}
                      showDelete
                      seriesCount={
                        task.serie_id
                          ? (seriesCounts.get(task.serie_id) ?? 1)
                          : 1
                      }
                      onToggle={toggle}
                      onDelete={remove}
                    />
                  ))}
                </ul>
              </div>
            )}

            {todayTasks.length > 0 && (
              <div>
                <div className="flex min-h-10 items-center px-4 pt-2">
                  <h2 className="type-body-medium font-medium text-on-surface-variant">
                    Hoje
                  </h2>
                </div>
                <ul>
                  {todayTasks.map((task) => (
                    <TaskItem
                      key={task.id}
                      task={task}
                      showDelete
                      seriesCount={
                        task.serie_id
                          ? (seriesCounts.get(task.serie_id) ?? 1)
                          : 1
                      }
                      onToggle={toggle}
                      onDelete={remove}
                    />
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 4) Hábitos (somente se houver hábitos ativos) */}
      <HabitsHomeCard />

      {/* 5) "Próximos dias" (somente se houver ao menos um item pendente nos próximos 6 dias) */}
      {hasPendingInUpcoming && upcomingDays.length > 0 && (
        <section
          aria-label="Próximos dias"
          className="overflow-hidden rounded-lg bg-surface-container-low text-on-surface"
        >
          <div className="px-4 pt-4 pb-1">
            <h2 className="type-title-medium text-on-surface">Próximos dias</h2>
          </div>

          <div className="divide-y divide-outline-variant">
            {upcomingDays.map(([dateISO, items]) => {
              const expanded = Boolean(openUpcomingDays[dateISO]);
              const contentId = `home-upcoming-${dateISO}`;
              return (
                <div key={dateISO}>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={contentId}
                    onClick={() => toggleUpcomingDay(dateISO)}
                    className="state-layer flex min-h-14 w-full items-center justify-between gap-3 px-4 text-left"
                  >
                    <span className="type-body-large text-on-surface">
                      {formatUpcomingDayLabel(dateISO)}
                    </span>
                    <span className="type-body-small flex shrink-0 items-center gap-2 text-on-surface-variant tabular-nums">
                      <span>
                        {items.length} {items.length === 1 ? "item" : "itens"}
                      </span>
                      <ExpandMoreIcon
                        size={24}
                        className={`shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                          expanded ? "rotate-180" : ""
                        }`}
                      />
                    </span>
                  </button>

                  <div
                    id={contentId}
                    aria-hidden={!expanded}
                    inert={!expanded ? true : undefined}
                    className={`grid transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none ${
                      expanded
                        ? "grid-rows-[1fr] opacity-100"
                        : "grid-rows-[0fr] opacity-0"
                    }`}
                    style={{
                      transitionTimingFunction: "var(--md-ease-standard)",
                    }}
                  >
                    <div className="overflow-hidden">
                      <ul className="pb-1">
                        {items.map((task) => (
                          <TaskItem
                            key={task.id}
                            task={task}
                            showDelete
                            seriesCount={
                              task.serie_id
                                ? (seriesCounts.get(task.serie_id) ?? 1)
                                : 1
                            }
                            onToggle={toggle}
                            onDelete={remove}
                          />
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end border-t border-outline-variant px-4 py-1">
            <Link
              href="/agenda"
              className="state-layer type-label-large -mr-2 inline-flex min-h-12 items-center justify-center rounded-full px-3 text-primary"
            >
              Ver na Agenda
            </Link>
          </div>
        </section>
      )}

      {/* 6) Plano em destaque (somente se houver plano ativo com itens) */}
      {featuredPlan && (
        <Link
          href={`/planos/${featuredPlan.id}`}
          className="state-layer block rounded-lg bg-surface-container-low p-4 text-on-surface"
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="type-title-small min-w-0 truncate text-on-surface">
              {featuredPlan.nome}
            </span>
            <span className="type-body-small shrink-0 text-on-surface-variant tabular-nums">
              {featuredPlan.done} de {featuredPlan.total}
              {featuredPlan.countdown ? ` · ${featuredPlan.countdown}` : ""}
            </span>
          </div>

          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={featuredPlan.total}
            aria-valuenow={featuredPlan.done}
            aria-label={`Progresso de ${featuredPlan.nome}`}
            className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-surface-container-highest"
          >
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-250 motion-reduce:transition-none"
              style={{ width: `${featuredPlan.percent}%` }}
            />
          </div>
        </Link>
      )}

      {/* 7) Resumo da semana (somente se houver itens com valor nos próximos 7 dias) */}
      {windowSummary.comValor > 0 && (
        <section
          aria-label="Resumo financeiro dos próximos 7 dias"
          className="overflow-hidden rounded-lg bg-surface-container-low text-on-surface"
        >
          <button
            type="button"
            aria-expanded={summaryOpen}
            aria-controls="home-week-summary-content"
            onClick={() => setSummaryOpen((prev) => !prev)}
            className="state-layer flex min-h-14 w-full items-center justify-between gap-3 px-4 text-left"
          >
            <span className="type-body-large text-on-surface">
              Próximos 7 dias
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <span
                className={`type-label-large tabular-nums ${
                  windowSummary.saldo < 0
                    ? "text-error"
                    : "text-on-surface-variant"
                }`}
              >
                <Money value={windowSummary.saldo} signed />
              </span>
              <ExpandMoreIcon
                size={24}
                className={`shrink-0 text-on-surface-variant transition-transform duration-200 motion-reduce:transition-none ${
                  summaryOpen ? "rotate-180" : ""
                }`}
              />
            </span>
          </button>

          <div
            id="home-week-summary-content"
            aria-hidden={!summaryOpen}
            inert={!summaryOpen ? true : undefined}
            className={`grid transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none ${
              summaryOpen
                ? "grid-rows-[1fr] opacity-100"
                : "grid-rows-[0fr] opacity-0"
            }`}
            style={{
              transitionTimingFunction: "var(--md-ease-standard)",
            }}
          >
            <div className="overflow-hidden">
              <WeekSummary
                tasks={windowTasks}
                planProjections={windowProjections}
                className="rounded-none border-t border-outline-variant bg-transparent pt-3 pb-3"
              />
            </div>
          </div>
        </section>
      )}

      {/* 8) Atalho compacto para Sonhos */}
      <Link
        href="/sonhos"
        className="state-layer flex min-h-14 items-center justify-between gap-3 rounded-lg bg-surface-container-low px-4 py-3 text-on-surface"
      >
        <div className="flex min-w-0 items-center gap-3">
          <StarIcon size={24} className="shrink-0 text-primary" />
          <div className="min-w-0">
            <span className="type-title-small block text-on-surface">
              Sonhos
            </span>
            <span className="type-body-small block text-on-surface-variant tabular-nums">
              {sonhosResumo.emAndamento > 0
                ? `${sonhosResumo.emAndamento} em andamento`
                : sonhosResumo.realizados > 0
                  ? `${sonhosResumo.realizados} ${sonhosResumo.realizados === 1 ? "realizado" : "realizados"}`
                  : "Registrar primeiro sonho"}
            </span>
          </div>
        </div>
        <ChevronRightIcon
          size={24}
          className="shrink-0 text-on-surface-variant"
        />
      </Link>

      {/* Diálogo de confirmação para "Adiar para hoje" */}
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
    </div>
  );
}
