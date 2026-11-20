"use client";

import { Money } from "@/components/privacy-provider";
import {
  hasFeitoComValor,
  somaRealizada,
  summarizeTasks,
  type PlanProjection,
} from "@/lib/plans";
import type { Plan, Task } from "@/lib/types";

export type WeekSummaryProps = {
  tasks: readonly Task[];
  /** Rótulo opcional do período (ex.: "9 a 15 de novembro"). */
  label?: string;
  /** Quando informado (detalhe do plano), mostra o saldo projetado do plano ao fim do período. */
  plan?: Plan;
  planProjectedBalance?: number;
  /** Saldos projetados por plano para os planos com itens com valor na janela (Home e Agenda). */
  planProjections?: readonly PlanProjection[];
  /** Detalhe do plano: acrescenta a linha "Realizado" quando há itens feitos com valor. */
  showRealized?: boolean;
  className?: string;
};

export function WeekSummary({
  tasks,
  label,
  plan,
  planProjectedBalance,
  planProjections,
  showRealized = false,
  className = "",
}: WeekSummaryProps) {
  const summary = summarizeTasks(tasks);
  if (summary.comValor === 0) return null;

  const realizado = showRealized && hasFeitoComValor(tasks) ? somaRealizada(tasks) : null;

  const saldoClass =
    summary.saldo < 0
      ? "text-error"
      : summary.saldo > 0
        ? "text-primary"
        : "text-on-surface";

  const showPlanBalance =
    Boolean(plan) && typeof planProjectedBalance === "number";
  const showProjections =
    !showPlanBalance &&
    Boolean(planProjections) &&
    (planProjections?.length ?? 0) > 0;

  return (
    <div
      className={`rounded-lg bg-surface-container-low px-4 py-3 text-on-surface ${className}`}
    >
      {label && (
        <p className="type-title-small mb-1.5 text-on-surface">{label}</p>
      )}

      <div className="type-body-small flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 tabular-nums">
        <span>
          <span className="text-on-surface-variant">Entradas: </span>
          <span className="type-label-medium text-primary">
            <Money value={summary.entradas} signed />
          </span>
        </span>

        <span>
          <span className="text-on-surface-variant">Saídas: </span>
          <span className="type-label-medium text-on-surface-variant">
            <Money value={-summary.saidas} />
          </span>
        </span>

        <span>
          <span className="text-on-surface-variant">Saldo do período: </span>
          <span className={`type-label-medium ${saldoClass}`}>
            <Money value={summary.saldo} signed />
          </span>
        </span>

        {realizado !== null && (
          <span>
            <span className="text-on-surface-variant">Realizado: </span>
            <span
              className={`type-label-medium ${
                realizado < 0 ? "text-error" : realizado > 0 ? "text-primary" : "text-on-surface"
              }`}
            >
              <Money value={realizado} signed />
            </span>
          </span>
        )}
      </div>

      {showPlanBalance && (
        <div className="type-body-small mt-2 border-t border-outline-variant/60 pt-2 tabular-nums">
          <span className="text-on-surface-variant">
            Saldo projetado ao fim do período:{" "}
          </span>
          <span
            className={`type-label-large ${
              planProjectedBalance! < 0 ? "text-error" : "text-on-surface"
            }`}
          >
            <Money value={planProjectedBalance!} />
          </span>
        </div>
      )}

      {showProjections && (
        <div className="type-body-small mt-2 space-y-1 border-t border-outline-variant/60 pt-2 tabular-nums">
          {planProjections!.map(({ plan: itemPlan, saldo }) => (
            <p
              key={itemPlan.id}
              className="break-words text-on-surface-variant"
            >
              <span className="text-on-surface">{itemPlan.nome}</span>
              {": saldo projetado "}
              <span
                className={`type-label-medium ${
                  saldo < 0 ? "text-error" : "text-on-surface"
                }`}
              >
                <Money value={saldo} />
              </span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

