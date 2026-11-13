"use client";

import { useMemo, useState } from "react";
import { AddIcon, ChevronRightIcon, LabelIcon } from "@/components/icons";
import { EtiquetaSheet } from "@/components/etiqueta-sheet";
import { TagChip } from "@/components/tag-chip";
import { TaskListSkeleton } from "@/components/task-list-skeleton";
import { useTasks } from "@/components/use-tasks";
import type { Etiqueta } from "@/lib/types";

export function EtiquetasView() {
  const { etiquetas, tasks, status, refetch } = useTasks();
  const [creating, setCreating] = useState(false);
  const [editingEtiqueta, setEditingEtiqueta] = useState<Etiqueta | null>(null);

  const itemCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const task of tasks) {
      if (task.etiqueta_id) {
        map.set(task.etiqueta_id, (map.get(task.etiqueta_id) ?? 0) + 1);
      }
    }
    return map;
  }, [tasks]);

  const sortedEtiquetas = useMemo(() => {
    return [...etiquetas].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [etiquetas]);

  if (status === "loading") {
    return <TaskListSkeleton />;
  }

  if (status === "error") {
    return (
      <div className="rounded-lg bg-surface-container-low p-6 text-center">
        <p className="type-body-medium mb-4 text-on-surface-variant">
          Não foi possível carregar as etiquetas. Verifique a conexão e tente de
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
          <h1 className="type-headline-medium text-on-surface">Etiquetas</h1>
          <p className="type-body-medium mt-0.5 text-on-surface-variant">
            Organize seus itens por categoria.
          </p>
        </div>

        {etiquetas.length > 0 && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex min-h-12 shrink-0 items-center justify-center py-1"
          >
            <span className="state-layer type-label-large flex h-10 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-on-primary">
              <AddIcon size={20} />
              <span>Nova etiqueta</span>
            </span>
          </button>
        )}
      </header>

      {etiquetas.length === 0 ? (
        <section className="flex flex-col items-center rounded-lg bg-surface-container-low px-6 py-8 text-center">
          <LabelIcon size={48} className="text-on-surface-variant/60" />
          <h2 className="type-title-medium mt-3 text-on-surface">
            Nenhuma etiqueta cadastrada
          </h2>
          <p className="type-body-medium mt-1 max-w-sm text-on-surface-variant">
            Crie etiquetas para organizar suas tarefas por categoria.
          </p>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="mt-6 flex min-h-12 items-center justify-center py-1"
          >
            <span className="state-layer type-label-large flex h-10 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-on-primary">
              <AddIcon size={20} />
              <span>Nova etiqueta</span>
            </span>
          </button>
        </section>
      ) : (
        <ul className="divide-y divide-outline-variant overflow-hidden rounded-xl bg-surface-container-low">
          {sortedEtiquetas.map((etiqueta) => {
            const count = itemCounts.get(etiqueta.id) ?? 0;
            const countText =
              count === 0
                ? "Nenhum item"
                : count === 1
                  ? "1 item"
                  : `${count} itens`;

            return (
              <li key={etiqueta.id}>
                <button
                  type="button"
                  onClick={() => setEditingEtiqueta(etiqueta)}
                  className="state-layer flex min-h-16 w-full items-center justify-between gap-3 px-4 py-3 text-left"
                >
                  <TagChip
                    cor={etiqueta.cor}
                    icone={etiqueta.icone}
                    nome={etiqueta.nome}
                    size="lg"
                  />
                  <div className="flex items-center gap-2">
                    <span className="type-body-medium text-on-surface-variant tabular-nums">
                      {countText}
                    </span>
                    <ChevronRightIcon
                      size={24}
                      className="shrink-0 text-on-surface-variant"
                    />
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {creating && <EtiquetaSheet onClose={() => setCreating(false)} />}
      {editingEtiqueta && (
        <EtiquetaSheet
          etiqueta={editingEtiqueta}
          onClose={() => setEditingEtiqueta(null)}
        />
      )}
    </div>
  );
}

