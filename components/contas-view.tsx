"use client";

import { useMemo, useState } from "react";
import { ContaSheet } from "@/components/conta-sheet";
import { AddIcon, EventRepeatIcon } from "@/components/icons";
import { Money } from "@/components/privacy-provider";
import { TagChip } from "@/components/tag-chip";
import { TaskListSkeleton } from "@/components/task-list-skeleton";
import { useTasks } from "@/components/use-tasks";
import { formatShortBR } from "@/lib/dates";
import { proximaOcorrenciaMensal } from "@/lib/recurrence";
import type { Recorrencia } from "@/lib/types";

export function ContasView() {
  const {
    recorrencias,
    plans,
    etiquetas,
    today,
    status,
    toggleRecorrencia,
    refetch,
  } = useTasks();
  const [creating, setCreating] = useState(false);
  const [editingConta, setEditingConta] = useState<Recorrencia | null>(null);

  const sortedRecorrencias = useMemo(() => {
    if (!today) return recorrencias;
    return [...recorrencias].sort((a, b) => {
      const aActive = a.ativo && (!a.data_fim || a.data_fim >= today);
      const bActive = b.ativo && (!b.data_fim || b.data_fim >= today);
      if (aActive !== bActive) return aActive ? -1 : 1;
      if (a.ativo !== b.ativo) return a.ativo ? -1 : 1;
      if (a.dia_do_mes !== b.dia_do_mes) return a.dia_do_mes - b.dia_do_mes;
      return a.titulo.localeCompare(b.titulo, "pt-BR");
    });
  }, [recorrencias, today]);

  if (status === "loading" || !today) {
    return <TaskListSkeleton />;
  }

  if (status === "error") {
    return (
      <div className="rounded-lg bg-surface-container-low p-6 text-center">
        <p className="type-body-medium mb-4 text-on-surface-variant">
          Não foi possível carregar as contas mensais. Verifique a conexão e
          tente de novo.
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
    <div className="space-y-3 pb-24">
      <header className="flex items-start justify-between gap-3 pb-2">
        <div>
          <h1 className="type-headline-medium text-on-surface">
            Contas mensais
          </h1>
          <p className="type-body-medium mt-0.5 text-on-surface-variant">
            Regras que repetem todo mês e geram itens para os próximos 3 meses.
          </p>
        </div>

        {recorrencias.length > 0 && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex min-h-12 shrink-0 items-center justify-center py-1"
          >
            <span className="state-layer type-label-large flex h-10 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-on-primary">
              <AddIcon size={20} />
              <span>Nova conta mensal</span>
            </span>
          </button>
        )}
      </header>

      {recorrencias.length === 0 ? (
        <section className="flex flex-col items-center rounded-lg bg-surface-container-low px-6 py-8 text-center">
          <EventRepeatIcon size={48} className="text-on-surface-variant/60" />
          <h2 className="type-title-medium mt-3 text-on-surface">
            Nenhuma conta mensal cadastrada
          </h2>
          <p className="type-body-medium mt-1 max-w-sm text-on-surface-variant">
            Cadastre aluguel, internet, salário ou assinaturas para gerar os
            itens automaticamente.
          </p>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="mt-6 flex min-h-12 items-center justify-center py-1"
          >
            <span className="state-layer type-label-large flex h-10 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-on-primary">
              <AddIcon size={20} />
              <span>Nova conta mensal</span>
            </span>
          </button>
        </section>
      ) : (
        <ul className="space-y-3">
          {sortedRecorrencias.map((rec) => {
            const etiqueta = rec.etiqueta_id
              ? etiquetas.find((e) => e.id === rec.etiqueta_id)
              : null;
            const plan = rec.plano_id
              ? plans.find((p) => p.id === rec.plano_id)
              : null;

            const isEnded = rec.data_fim !== null && rec.data_fim < today;
            const isInactive = !rec.ativo || isEnded;
            const nextDate =
              rec.ativo && !isEnded
                ? proximaOcorrenciaMensal(rec, today)
                : null;
            const hasValor =
              rec.valor !== null && Number.isFinite(rec.valor) && rec.valor > 0;

            return (
              <li
                key={rec.id}
                className={`flex items-center justify-between gap-2 rounded-xl bg-surface-container-low p-4 transition-opacity ${
                  isInactive ? "opacity-65" : ""
                }`}
              >
                <button
                  type="button"
                  onClick={() => setEditingConta(rec)}
                  className="state-layer -m-2 flex min-w-0 flex-1 flex-col gap-2 rounded-lg p-2 text-left"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <h2 className="type-title-medium truncate text-on-surface">
                        {rec.titulo}
                      </h2>
                      <span
                        className={`type-label-small rounded-full px-2 py-0.5 ${
                          !rec.ativo
                            ? "bg-surface-container-highest text-on-surface-variant"
                            : isEnded
                              ? "bg-surface-container-highest text-on-surface-variant"
                              : "bg-secondary-container text-on-secondary-container"
                        }`}
                      >
                        {!rec.ativo
                          ? "Pausada"
                          : isEnded
                            ? "Encerrada"
                            : "Ativa"}
                      </span>
                    </div>

                    {hasValor && rec.valor !== null && (
                      <Money
                        value={rec.valor}
                        tipo={rec.tipo}
                        className={`type-title-medium shrink-0 tabular-nums ${
                          rec.tipo === "entrada"
                            ? "text-primary"
                            : "text-on-surface"
                        }`}
                      />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="type-body-small text-on-surface-variant tabular-nums">
                      Todo dia {rec.dia_do_mes}
                    </span>

                    {nextDate && (
                      <span className="type-body-small text-on-surface-variant tabular-nums">
                        Próxima: {formatShortBR(nextDate)}
                      </span>
                    )}

                    {plan && (
                      <span className="type-label-small rounded-xs bg-surface-container-highest px-2 py-0.5 text-on-surface-variant">
                        {plan.nome}
                      </span>
                    )}

                    {etiqueta && <TagChip etiqueta={etiqueta} />}
                  </div>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={rec.ativo}
                  aria-label={
                    rec.ativo
                      ? `Pausar ${rec.titulo}`
                      : `Ativar ${rec.titulo}`
                  }
                  onClick={() => toggleRecorrencia(rec.id)}
                  className="state-layer flex size-12 shrink-0 items-center justify-center rounded-full"
                >
                  <span
                    className={`relative inline-flex h-8 w-[52px] items-center rounded-full border-2 transition-colors duration-150 motion-reduce:transition-none ${
                      rec.ativo
                        ? "border-primary bg-primary"
                        : "border-outline bg-surface-container-highest"
                    }`}
                  >
                    <span
                      className={`inline-block rounded-full transition-all duration-150 motion-reduce:transition-none ${
                        rec.ativo
                          ? "size-6 translate-x-5 bg-on-primary"
                          : "size-4 translate-x-1.5 bg-outline"
                      }`}
                    />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {creating && <ContaSheet onClose={() => setCreating(false)} />}
      {editingConta && (
        <ContaSheet
          recorrencia={editingConta}
          onClose={() => setEditingConta(null)}
        />
      )}
    </div>
  );
}
