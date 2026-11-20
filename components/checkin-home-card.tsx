"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useTasks } from "@/components/use-tasks";
import { escolherPlanoDoCheckin, semanaDoCheckin } from "@/lib/checkin";
import { endOfWeekISO, formatDateRange } from "@/lib/dates";

/**
 * Cartão compacto e tonal exibido abaixo do cabeçalho da Home aos domingos
 * (e na segunda-feira quando o check-in da semana anterior ainda não foi feito).
 */
export function CheckinHomeCard() {
  const { plans, tasks, checkins, today } = useTasks();

  const target = useMemo(() => {
    if (!today) return null;
    const plan = escolherPlanoDoCheckin(plans, tasks, today, {
      requireValueTasks: true,
    });
    if (!plan) return null;
    const semana = semanaDoCheckin(today, checkins, plan.id);
    if (!semana) return null;
    return {
      plan,
      semana,
      rangeLabel: formatDateRange(semana, endOfWeekISO(semana)),
    };
  }, [plans, tasks, checkins, today]);

  if (!target) return null;

  return (
    <div className="flex min-h-14 items-center justify-between gap-3 rounded-lg bg-secondary-container px-4 py-2 text-on-secondary-container">
      <p className="type-title-small min-w-0">
        Check-in de {target.rangeLabel}
      </p>
      <Link
        href={`/checkin?semana=${target.semana}&plano=${target.plan.id}`}
        className="state-layer type-label-large -mr-2 inline-flex min-h-10 shrink-0 items-center justify-center rounded-full px-3 text-primary"
      >
        Fazer agora
      </Link>
    </div>
  );
}
