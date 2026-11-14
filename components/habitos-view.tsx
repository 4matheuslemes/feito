"use client";

import { useMemo, useState } from "react";
import { HabitoSheet } from "@/components/habito-sheet";
import {
  AddIcon,
  ChevronRightIcon,
  EventRepeatIcon,
  FireIcon,
} from "@/components/icons";
import { TagChip } from "@/components/tag-chip";
import { TaskListSkeleton } from "@/components/task-list-skeleton";
import { useTasks } from "@/components/use-tasks";
import { formatShortBR } from "@/lib/dates";
import {
  melhorSequenciaDeSemanas,
  sequenciaDeSemanas,
  ultimasSemanas,
} from "@/lib/habits";
import type { Habito } from "@/lib/types";

export function HabitosView() {
  const { habitos, registros, etiquetas, today, status, refetch } = useTasks();
  const [creating, setCreating] = useState(false);
  const [editingHabito, setEditingHabito] = useState<Habito | null>(null);

  const sortedHabitos = useMemo(() => {
    if (!today) return habitos;
    return [...habitos].sort((a, b) => {
      const aActive = a.ativo && (!a.data_fim || a.data_fim >= today);
      const bActive = b.ativo && (!b.data_fim || b.data_fim >= today);
      if (aActive !== bActive) return aActive ? -1 : 1;
      if (a.ativo !== b.ativo) return a.ativo ? -1 : 1;
      return a.titulo.localeCompare(b.titulo, "pt-BR");
    });
  }, [habitos, today]);

  if (status === "loading" || !today) {
    return <TaskListSkeleton />;
  }

  if (status === "error") {
    return (
      <div className="rounded-lg bg-surface-container-low p-6 text-center">
        <p className="type-body-medium mb-4 text-on-surface-variant">
          Não foi possível carregar os hábitos. Verifique a conexão e tente de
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
    <div className="space-y-3 pb-24">
      <header className="flex items-start justify-between gap-3 pb-2">
        <div>
          <h1 className="type-headline-medium text-on-surface">Hábitos</h1>
          <p className="type-body-medium mt-0.5 text-on-surface-variant">
            Acompanhe suas metas semanais e sequências.
          </p>
        </div>

        {habitos.length > 0 && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex min-h-12 shrink-0 items-center justify-center py-1"
          >
            <span className="state-layer type-label-large flex h-10 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-on-primary">
              <AddIcon size={20} />
              <span>Novo hábito</span>
            </span>
          </button>
        )}
      </header>

      {habitos.length === 0 ? (
        <section className="flex flex-col items-center rounded-lg bg-surface-container-low px-6 py-8 text-center">
          <EventRepeatIcon size={48} className="text-on-surface-variant/60" />
          <h2 className="type-title-medium mt-3 text-on-surface">
            Nenhum hábito cadastrado
          </h2>
          <p className="type-body-medium mt-1 max-w-sm text-on-surface-variant">
            Crie hábitos com meta semanal para acompanhar sua constância.
          </p>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="mt-6 flex min-h-12 items-center justify-center py-1"
          >
            <span className="state-layer type-label-large flex h-10 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-on-primary">
              <AddIcon size={20} />
              <span>Novo hábito</span>
            </span>
          </button>
        </section>
      ) : (
        <ul className="space-y-3">
          {sortedHabitos.map((habito) => {
            const etiqueta = habito.etiqueta_id
              ? etiquetas.find((e) => e.id === habito.etiqueta_id)
              : null;

            const isEnded =
              habito.data_fim !== null && habito.data_fim < today;
            const isArchived = !habito.ativo || isEnded;

            const streakAtual = sequenciaDeSemanas(habito, registros, today);
            const melhorStreak = melhorSequenciaDeSemanas(
              habito,
              registros,
              today,
            );
            const semanas = ultimasSemanas(habito, registros, today, 8);

            return (
              <li key={habito.id}>
                <button
                  type="button"
                  onClick={() => setEditingHabito(habito)}
                  className={`state-layer flex w-full flex-col gap-3 rounded-xl bg-surface-container-low p-4 text-left transition-opacity ${
                    isArchived ? "opacity-60" : ""
                  }`}
                >
                  {/* Topo: título, chip de etiqueta e status */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="type-title-medium text-on-surface">
                          {habito.titulo}
                        </h2>
                        {!habito.ativo && (
                          <span className="type-label-small rounded-full bg-surface-container-highest px-2 py-0.5 text-on-surface-variant">
                            Arquivado
                          </span>
                        )}
                        {habito.ativo && isEnded && (
                          <span className="type-label-small rounded-full bg-surface-container-highest px-2 py-0.5 text-on-surface-variant">
                            Encerrado
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="type-body-small text-on-surface-variant tabular-nums">
                          {habito.meta_semanal}x por semana
                        </span>
                        {etiqueta && <TagChip etiqueta={etiqueta} />}
                      </div>
                    </div>

                    <ChevronRightIcon
                      size={24}
                      className="shrink-0 text-on-surface-variant"
                    />
                  </div>

                  {/* Sequência atual, melhor sequência e Últimas 8 semanas */}
                  <div className="flex items-end justify-between gap-4 border-t border-outline-variant pt-3">
                    <div className="flex flex-wrap items-center gap-4">
                      <div>
                        <p className="type-label-small text-on-surface-variant">
                          Sequência atual
                        </p>
                        <p className="type-title-small mt-0.5 inline-flex items-center gap-1 text-on-surface tabular-nums">
                          {streakAtual >= 1 && (
                            <FireIcon
                              size={16}
                              className="shrink-0 text-primary"
                            />
                          )}
                          <span>
                            {streakAtual === 1
                              ? "1 semana"
                              : `${streakAtual} semanas`}
                          </span>
                        </p>
                      </div>

                      <div>
                        <p className="type-label-small text-on-surface-variant">
                          Melhor sequência
                        </p>
                        <p className="type-title-small mt-0.5 text-on-surface tabular-nums">
                          {melhorStreak === 1
                            ? "1 semana"
                            : `${melhorStreak} semanas`}
                        </p>
                      </div>
                    </div>

                    {/* Últimas 8 semanas (8 barrinhas verticais) */}
                    <div className="flex flex-col items-end">
                      <span className="type-label-small mb-1.5 text-on-surface-variant">
                        Últimas 8 semanas
                      </span>
                      <div
                        role="img"
                        aria-label={`Últimas 8 semanas: ${
                          semanas.filter((s) => s.cumprida).length
                        } de 8 cumpridas`}
                        className="flex h-8 items-end gap-1"
                      >
                        {semanas.map((semana) => {
                          const ratio =
                            semana.meta > 0
                              ? Math.min(1, semana.contagem / semana.meta)
                              : 0;
                          const heightPct =
                            semana.contagem === 0
                              ? 15
                              : Math.max(25, Math.round(ratio * 100));

                          return (
                            <span
                              key={semana.inicio}
                              title={`${formatShortBR(semana.inicio)} a ${formatShortBR(semana.fim)}: ${semana.contagem}/${semana.meta}`}
                              style={{ height: `${heightPct}%` }}
                              className={`w-2 rounded-full transition-all ${
                                semana.cumprida
                                  ? "bg-primary"
                                  : "bg-on-surface-variant/40"
                              }`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {creating && <HabitoSheet onClose={() => setCreating(false)} />}
      {editingHabito && (
        <HabitoSheet
          habito={editingHabito}
          onClose={() => setEditingHabito(null)}
        />
      )}
    </div>
  );
}
