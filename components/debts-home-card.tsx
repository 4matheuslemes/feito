"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ChevronRightIcon } from "@/components/icons";
import { Money } from "@/components/privacy-provider";
import { useTasks } from "@/components/use-tasks";
import { totalGeral } from "@/lib/installments";

/** Linha-cartão compacta da Home: aparece só com ao menos um parcelamento não quitado. */
export function DebtsHomeCard() {
  const { parcelamentos, tasks } = useTasks();
  const total = useMemo(() => totalGeral(parcelamentos, tasks), [parcelamentos, tasks]);

  if (total.quantidade === 0) return null;

  return (
    <Link
      href="/parcelamentos"
      className="state-layer flex min-h-14 items-center justify-between gap-2 rounded-lg bg-surface-container-low px-4 py-2 text-on-surface"
    >
      <span className="type-title-medium min-w-0 tabular-nums">
        Dívidas: restam <Money value={total.totalDevido} />
      </span>
      <ChevronRightIcon size={24} className="shrink-0 text-on-surface-variant" />
    </Link>
  );
}
