"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AddIcon, TaskAltIcon } from "@/components/icons";
import { PlanSheet } from "@/components/plan-sheet";
import { Money } from "@/components/privacy-provider";
import { TaskListSkeleton } from "@/components/task-list-skeleton";
import { useTasks } from "@/components/use-tasks";
import {
  buildLedger,
  countdownLabel,
  ledgerBalance,
  planProgress,
  sortPlansForDisplay,
  summarizeTasks,
} from "@/lib/plans";
import type { Task } from "@/lib/types";

export function PlansView() {
  const { tasks, plans, status, today, refetch } = useTasks();
  const [creating, setCreating] = useState(false);

  const planCards = useMemo(() => {
    if (!today) return [];
    const sorted = sortPlansForDisplay(plans, today);
    const byPlan = new Map<string, Task[]>();
    for (const plan of sorted) byPlan.set(plan.id, []);
    for (const task of tasks) {
      if (task.plano_id) byPlan.get(task.plano_id)?.push(task);
    }
    const ledger = buildLedger(sorted, tasks);

    return sorted.map((plan) => {
      const own = byPlan.get(plan.id) ?? [];
      const progress = planProgress(own);
      const summary = summarizeTasks(own);
      const countdown = countdownLabel(plan.data_fim, today);
      const hasMoney = summary.comValor > 0 || plan.saldo_inicial !== 0;
      const finalBalance = hasMoney
        ? ledgerBalance(ledger, plan, "9999-12-31")
        : null;
      return {
        plan,
        done: progress.done,
        total: progress.total,
        countdown,
        finalBalance,
      };
    });
  }, [plans, tasks, today]);

  if (status === "loading" || !today) {
    return <TaskListSkeleton />;
  }

  if (status === "error") {
    return (
      <div className="rounded-lg bg-surface-container-low p-6 text-center">
        <p className="type-body-medium mb-4 text-on-surface-variant">
          Não foi possível carregar os planos. Verifique a conexão e tente de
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

  return (
    <div className="space-y-3">
      <header className="flex items-start justify-between gap-3 pb-2">
        <div>
          <h1 className="type-headline-medium text-on-surface">Planos</h1>
          <p className="type-body-medium mt-0.5 text-on-surface-variant">
            Acompanhe seus objetivos e o saldo projetado.
          </p>
        </div>

        {planCards.length > 0 && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex min-h-12 shrink-0 items-center justify-center py-1"
          >
            <span className="state-layer type-label-large flex h-10 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-on-primary">
              <AddIcon size={20} />
              <span>Novo plano</span>
            </span>
          </button>
        )}
      </header>

      {planCards.length === 0 ? (
        <section className="flex flex-col items-center rounded-lg bg-surface-container-low px-6 py-8 text-center">
          <TaskAltIcon size={48} className="text-outline" />
          <h2 className="type-title-medium mt-3 text-on-surface">
            Nenhum plano cadastrado
          </h2>
          <p className="type-body-medium mt-1 text-on-surface-variant">
            Crie um plano para acompanhar o progresso e o saldo projetado.
          </p>
          <div className="mt-4">
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="flex min-h-12 items-center justify-center py-1"
            >
              <span className="state-layer type-label-large inline-flex h-10 items-center justify-center gap-2 rounded-full bg-primary px-6 text-on-primary">
                <AddIcon size={20} />
                <span>Novo plano</span>
              </span>
            </button>
          </div>
        </section>
      ) : (
        <div className="space-y-3">
          {planCards.map(({ plan, done, total, countdown, finalBalance }) => {
            const percent = total === 0 ? 0 : Math.round((done / total) * 100);
            return (
              <Link
                key={plan.id}
                href={`/planos/${plan.id}`}
                className="state-layer block rounded-lg bg-surface-container-low p-4 text-on-surface"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="type-title-medium min-w-0 break-words text-on-surface">
                    {plan.nome}
                  </h2>
                  <span className="type-label-large shrink-0 text-on-surface-variant tabular-nums">
                    {done} de {total}
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={total}
                  aria-valuenow={done}
                  aria-label={`Progresso de ${plan.nome}`}
                  className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-surface-container-highest"
                >
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-250"
                    style={{ width: `${percent}%` }}
                  />
                </div>

                {(countdown || finalBalance !== null) && (
                  <div className="type-body-small mt-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-on-surface-variant tabular-nums">
                    {countdown ? <span>{countdown}</span> : <span />}
                    {finalBalance !== null && (
                      <span>
                        {"Saldo projetado: "}
                        <span
                          className={`type-label-medium ${
                            finalBalance < 0 ? "text-error" : "text-on-surface"
                          }`}
                        >
                          <Money value={finalBalance} />
                        </span>
                      </span>
                    )}
                  </div>
                )}
              </Link>
            );
          })}
        </div>
      )}

      {creating && <PlanSheet onClose={() => setCreating(false)} />}
    </div>
  );
}

