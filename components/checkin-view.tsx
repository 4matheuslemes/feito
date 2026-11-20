"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckIcon, ExpandMoreIcon, TaskAltIcon } from "@/components/icons";
import { Money } from "@/components/privacy-provider";
import { TaskListSkeleton } from "@/components/task-list-skeleton";
import { TextField } from "@/components/text-field";
import { useTasks } from "@/components/use-tasks";
import {
  escolherPlanoDoCheckin,
  pendentesAte,
  projetadoNaSemana,
  proximaSegundaParaAdiar,
  realizadoNaSemana,
  semanaDoCheckin,
} from "@/lib/checkin";
import {
  addDaysISO,
  endOfWeekISO,
  formatDateRange,
  formatShortBR,
  isValidISODate,
  startOfWeekISO,
} from "@/lib/dates";
import { parseMoney, roundMoney } from "@/lib/money";
import { hasValue, isPlanEnded, sortPlansForDisplay } from "@/lib/plans";
import type { Checkin, Plan, Task } from "@/lib/types";

function formatInitialBalance(valor: number | undefined): string {
  if (valor === undefined || !Number.isFinite(valor)) return "";
  return valor.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function CheckinView() {
  return (
    <Suspense fallback={<TaskListSkeleton />}>
      <CheckinViewContent />
    </Suspense>
  );
}

function CheckinViewContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    tasks,
    plans,
    checkins,
    today,
    status,
    toggle,
    updateTask,
    saveCheckin,
    refetch,
  } = useTasks();

  const planoParam = searchParams.get("plano") ?? "";
  const semanaParam = searchParams.get("semana") ?? "";

  const activePlans = useMemo(() => {
    if (!today) return [];
    const sorted = sortPlansForDisplay(plans, today);
    const ativos = sorted.filter((p) => !isPlanEnded(p, today));
    return ativos.length > 0 ? ativos : sorted;
  }, [plans, today]);

  const selectedPlan = useMemo<Plan | null>(() => {
    if (!today || plans.length === 0) return null;
    if (planoParam) {
      const found = plans.find((p) => p.id === planoParam);
      if (found) return found;
    }
    return (
      escolherPlanoDoCheckin(plans, tasks, today, {
        requireValueTasks: false,
      }) ??
      activePlans[0] ??
      plans[0] ??
      null
    );
  }, [today, plans, tasks, planoParam, activePlans]);

  const semanaInicio = useMemo(() => {
    if (!today) return "";
    if (semanaParam && isValidISODate(semanaParam)) {
      return startOfWeekISO(semanaParam);
    }
    if (selectedPlan) {
      const sugerida = semanaDoCheckin(today, checkins, selectedPlan.id);
      if (sugerida) return sugerida;
    }
    return startOfWeekISO(today);
  }, [today, semanaParam, selectedPlan, checkins]);

  const fimSemana = useMemo(
    () => (semanaInicio ? endOfWeekISO(semanaInicio) : ""),
    [semanaInicio],
  );

  const existingCheckin = useMemo<Checkin | null>(() => {
    if (!selectedPlan || !semanaInicio) return null;
    return (
      checkins.find(
        (c) =>
          c.plano_id === selectedPlan.id && c.semana_inicio === semanaInicio,
      ) ?? null
    );
  }, [checkins, selectedPlan, semanaInicio]);

  const history = useMemo(() => {
    if (!selectedPlan) return [];
    return checkins
      .filter((c) => c.plano_id === selectedPlan.id)
      .sort((a, b) =>
        a.semana_inicio > b.semana_inicio
          ? -1
          : a.semana_inicio < b.semana_inicio
            ? 1
            : 0,
      )
      .slice(0, 8);
  }, [checkins, selectedPlan]);

  if (status === "loading" || !today) {
    return <TaskListSkeleton />;
  }

  if (status === "error") {
    return (
      <div className="rounded-lg bg-surface-container-low p-6 text-center">
        <p className="type-body-medium mb-4 text-on-surface-variant">
          Não foi possível carregar o check-in. Verifique a conexão e tente de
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

  if (!selectedPlan) {
    return (
      <div className="space-y-3 pb-24">
        <header className="pb-2">
          <h1 className="type-headline-medium text-on-surface">Check-in</h1>
          <p className="type-body-medium mt-0.5 text-on-surface-variant">
            Compare o saldo projetado do plano com a sua conta.
          </p>
        </header>
        <section className="flex flex-col items-center rounded-lg bg-surface-container-low px-6 py-8 text-center">
          <TaskAltIcon size={48} className="text-outline" />
          <h2 className="type-title-medium mt-3 text-on-surface">
            Nenhum plano cadastrado
          </h2>
          <p className="type-body-medium mt-1 max-w-sm text-on-surface-variant">
            Crie um plano para fazer o acompanhamento semanal de saldo.
          </p>
          <div className="mt-4">
            <Link
              href="/planos"
              className="state-layer type-label-large inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-6 text-on-primary"
            >
              Ir para planos
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const rangeLabel = formatDateRange(semanaInicio, fimSemana);

  function selectPlan(nextPlanId: string) {
    router.replace(`/checkin?semana=${semanaInicio}&plano=${nextPlanId}`);
  }

  function selectWeek(nextSemana: string) {
    if (!selectedPlan) return;
    router.replace(`/checkin?semana=${nextSemana}&plano=${selectedPlan.id}`);
  }

  const formKey = `${selectedPlan.id}:${semanaInicio}:${existingCheckin?.id ?? "novo"}:${existingCheckin?.saldo_informado ?? ""}`;

  return (
    <div className="space-y-3 pb-24">
      <header className="pb-1">
        <h1 className="type-headline-medium text-on-surface">Check-in</h1>
        <p className="type-body-medium mt-0.5 text-on-surface-variant">
          {rangeLabel}
        </p>
      </header>

      {activePlans.length > 1 && (
        <div className="rounded-lg bg-surface-container-low p-4">
          <div className="relative">
            <select
              id="checkin-plano-select"
              aria-label="Plano do check-in"
              value={selectedPlan.id}
              onChange={(event) => selectPlan(event.target.value)}
              className="m3-field-input type-body-large h-14 w-full cursor-pointer appearance-none rounded-xs border border-outline bg-transparent pr-11 pl-4 text-on-surface focus:border-primary focus:shadow-[inset_0_0_0_1px_var(--md-primary)] focus:outline-none"
            >
              {activePlans.map((plan) => (
                <option
                  key={plan.id}
                  value={plan.id}
                  className="bg-surface-container-low text-on-surface"
                >
                  {plan.nome}
                </option>
              ))}
            </select>
            <label
              htmlFor="checkin-plano-select"
              className="type-body-large pointer-events-none absolute top-0 left-3 origin-left -translate-y-1/2 scale-75 bg-surface-container-low px-1 text-on-surface-variant"
            >
              Plano
            </label>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 right-3 flex size-6 -translate-y-1/2 items-center justify-center text-on-surface-variant"
            >
              <ExpandMoreIcon size={24} />
            </span>
          </div>
        </div>
      )}

      <CheckinFormCards
        key={formKey}
        plan={selectedPlan}
        semanaInicio={semanaInicio}
        fimSemana={fimSemana}
        today={today}
        tasks={tasks}
        existing={existingCheckin}
        onToggleTask={toggle}
        onPostponeTask={(task, targetDate) =>
          updateTask(task.id, { data: targetDate })
        }
        onSave={(payload) => {
          saveCheckin(payload);
          router.push("/");
        }}
      />

      {history.length > 0 && (
        <section
          aria-label="Histórico"
          className="rounded-lg bg-surface-container-low p-4 text-on-surface"
        >
          <h2 className="type-title-medium text-on-surface">Histórico</h2>
          <ul className="mt-2 divide-y divide-outline-variant">
            {history.map((item) => {
              const diff = roundMoney(
                item.saldo_informado - item.saldo_projetado,
              );
              const isCurrent = item.semana_inicio === semanaInicio;
              const diffClass =
                diff > 0
                  ? "text-primary"
                  : diff < 0
                    ? "text-error"
                    : "text-on-surface-variant";

              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => selectWeek(item.semana_inicio)}
                    className={`state-layer -mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-lg px-2 py-2 text-left ${
                      isCurrent ? "bg-secondary-container/40" : ""
                    }`}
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
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

function CheckinFormCards({
  plan,
  semanaInicio,
  fimSemana,
  today,
  tasks,
  existing,
  onToggleTask,
  onPostponeTask,
  onSave,
}: {
  plan: Plan;
  semanaInicio: string;
  fimSemana: string;
  today: string;
  tasks: readonly Task[];
  existing: Checkin | null;
  onToggleTask: (task: Task) => void;
  onPostponeTask: (task: Task, targetDate: string) => void;
  onSave: (payload: {
    plano_id: string;
    semana_inicio: string;
    saldo_informado: number;
    saldo_projetado: number;
    saldo_realizado: number;
    observacao: string | null;
  }) => void;
}) {
  const [saldoText, setSaldoText] = useState(() =>
    formatInitialBalance(existing?.saldo_informado),
  );
  const [observacao, setObservacao] = useState(existing?.observacao ?? "");
  const [openMenuTaskId, setOpenMenuTaskId] = useState<string | null>(null);

  const pendentes = useMemo(
    () => pendentesAte(plan, tasks, fimSemana),
    [plan, tasks, fimSemana],
  );
  const projetado = useMemo(
    () => projetadoNaSemana(plan, tasks, fimSemana),
    [plan, tasks, fimSemana],
  );
  const realizado = useMemo(
    () => realizadoNaSemana(plan, tasks, fimSemana),
    [plan, tasks, fimSemana],
  );

  const trimmedSaldo = saldoText.trim();
  const parsedSaldo = trimmedSaldo === "" ? null : parseMoney(trimmedSaldo);
  const hasValidSaldo = parsedSaldo !== null;
  const diferenca =
    parsedSaldo !== null ? roundMoney(parsedSaldo - projetado) : null;

  const nextMonday = proximaSegundaParaAdiar(today, fimSemana);
  const tomorrow = addDaysISO(today, 1);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (parsedSaldo === null) return;
    onSave({
      plano_id: plan.id,
      semana_inicio: semanaInicio,
      saldo_informado: parsedSaldo,
      saldo_projetado: projetado,
      saldo_realizado: realizado,
      observacao: observacao.trim() === "" ? null : observacao.trim(),
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3" noValidate>
      {/* a) Pendentes da semana */}
      <section
        aria-label="Pendentes da semana"
        className="rounded-lg bg-surface-container-low p-4 text-on-surface"
      >
        <h2 className="type-title-medium text-on-surface">
          Pendentes da semana
        </h2>

        {pendentes.length === 0 ? (
          <div className="mt-3 flex items-center gap-2 text-primary">
            <CheckIcon size={20} className="shrink-0" />
            <p className="type-body-medium text-on-surface">
              Tudo feito nesta semana.
            </p>
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-outline-variant">
            {pendentes.map((task) => {
              const menuOpen = openMenuTaskId === task.id;
              const comValor = hasValue(task);

              return (
                <li
                  key={task.id}
                  className="relative flex min-h-14 items-center gap-2 py-2"
                >
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={task.feito}
                    aria-label={`Marcar “${task.titulo}”`}
                    onClick={() => onToggleTask(task)}
                    className="-ml-3 flex size-12 shrink-0 items-center justify-center rounded-full"
                  >
                    <span className="state-layer flex size-10 items-center justify-center rounded-full">
                      <span className="m3-check-circle flex size-6 items-center justify-center rounded-full border-2 border-outline bg-transparent text-transparent" />
                    </span>
                  </button>

                  <div className="min-w-0 flex-1 pr-1">
                    <p className="type-body-large break-words text-on-surface">
                      {task.titulo}
                    </p>
                    <p className="type-body-small text-on-surface-variant tabular-nums">
                      {formatShortBR(task.data)}
                    </p>
                  </div>

                  {comValor && (
                    <span
                      className={`type-label-large shrink-0 whitespace-nowrap tabular-nums ${
                        task.tipo === "entrada"
                          ? "text-primary"
                          : "text-on-surface-variant"
                      }`}
                    >
                      <Money value={task.valor} tipo={task.tipo} />
                    </span>
                  )}

                  <div className="relative shrink-0">
                    <button
                      type="button"
                      aria-expanded={menuOpen}
                      aria-haspopup="menu"
                      onClick={() =>
                        setOpenMenuTaskId((prev) =>
                          prev === task.id ? null : task.id,
                        )
                      }
                      className="state-layer type-label-large flex min-h-10 items-center justify-center rounded-full px-3 text-primary"
                    >
                      Adiar
                    </button>

                    {menuOpen && (
                      <div
                        role="menu"
                        aria-label={`Adiar ${task.titulo}`}
                        className="elevation-m3 absolute right-0 top-full z-20 mt-1 min-w-[168px] rounded-md bg-surface-container-high py-1 text-on-surface"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuTaskId(null);
                            onPostponeTask(task, nextMonday);
                          }}
                          className="state-layer type-body-medium flex h-11 w-full items-center px-4 text-left text-on-surface"
                        >
                          Para segunda ({formatShortBR(nextMonday)})
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuTaskId(null);
                            onPostponeTask(task, tomorrow);
                          }}
                          className="state-layer type-body-medium flex h-11 w-full items-center px-4 text-left text-on-surface"
                        >
                          Para amanhã ({formatShortBR(tomorrow)})
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* b) Saldo na conta */}
      <section
        aria-label="Saldo na conta"
        className="rounded-lg bg-surface-container-low p-4 text-on-surface"
      >
        <h2 className="type-title-medium pb-3 text-on-surface">
          Saldo na conta
        </h2>
        <TextField
          id="checkin-saldo"
          label="Quanto você tem hoje?"
          prefix="R$"
          inputMode="decimal"
          placeholder="0,00"
          value={saldoText}
          supportingText="Some o que estiver disponível na conta."
          error={
            trimmedSaldo !== "" && !hasValidSaldo
              ? "Informe um valor válido."
              : undefined
          }
          onChange={(event) => setSaldoText(event.target.value)}
        />
      </section>

      {/* c) Comparação */}
      <section
        aria-label="Comparação"
        className="rounded-lg bg-surface-container-low p-4 text-on-surface"
      >
        <h2 className="type-title-medium text-on-surface">Comparação</h2>
        <div className="mt-3 space-y-2 tabular-nums">
          <div className="flex items-baseline justify-between gap-2">
            <span className="type-body-medium text-on-surface-variant">
              Projetado ao fim da semana
            </span>
            <span
              className={`type-title-small ${
                projetado < 0 ? "text-error" : "text-on-surface"
              }`}
            >
              <Money value={projetado} />
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <span className="type-body-medium text-on-surface-variant">
              Realizado (itens marcados)
            </span>
            <span
              className={`type-title-small ${
                realizado < 0 ? "text-error" : "text-on-surface"
              }`}
            >
              <Money value={realizado} />
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <span className="type-body-medium text-on-surface-variant">
              Informado (sua conta)
            </span>
            <span
              className={`type-title-small ${
                parsedSaldo !== null && parsedSaldo < 0
                  ? "text-error"
                  : "text-on-surface"
              }`}
            >
              {parsedSaldo !== null ? <Money value={parsedSaldo} /> : "—"}
            </span>
          </div>
        </div>

        <div className="mt-3 border-t border-outline-variant pt-3 tabular-nums">
          <p className="type-body-small text-on-surface-variant">
            Diferença: informado menos projetado
          </p>
          {diferenca === null ? (
            <p className="type-title-small mt-0.5 text-on-surface-variant">
              Informe o saldo da conta para comparar.
            </p>
          ) : diferenca > 0 ? (
            <p className="type-title-medium mt-0.5 text-primary">
              <Money value={diferenca} /> acima do projetado
            </p>
          ) : diferenca < 0 ? (
            <p className="type-title-medium mt-0.5 text-error">
              <Money value={Math.abs(diferenca)} /> abaixo do projetado
            </p>
          ) : (
            <p className="type-title-medium mt-0.5 text-on-surface">
              Exatamente como projetado
            </p>
          )}
        </div>
      </section>

      {/* d) Observação */}
      <section
        aria-label="Observação"
        className="rounded-lg bg-surface-container-low p-4 text-on-surface"
      >
        <TextField
          id="checkin-observacao"
          label="Observação"
          multiline
          rows={3}
          maxLength={300}
          showCount
          placeholder="Opcional: anote o que explicou a diferença"
          value={observacao}
          onChange={(event) => setObservacao(event.target.value)}
        />
      </section>

      {/* e) Botão preenchido Salvar/Atualizar check-in */}
      <button
        type="submit"
        disabled={!hasValidSaldo}
        className="flex min-h-12 w-full items-center justify-center py-1 disabled:pointer-events-none"
      >
        <span
          className={`state-layer type-label-large flex h-10 w-full items-center justify-center rounded-full px-6 ${
            !hasValidSaldo
              ? "bg-on-surface/12 text-on-surface/38"
              : "bg-primary text-on-primary"
          }`}
        >
          {existing ? "Atualizar check-in" : "Salvar check-in"}
        </span>
      </button>
    </form>
  );
}
