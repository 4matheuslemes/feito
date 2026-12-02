"use client";

import { useMemo, useState } from "react";
import { AddIcon, ExpandMoreIcon, StarIcon } from "@/components/icons";
import { Money } from "@/components/privacy-provider";
import { SonhoDetailSheet } from "@/components/sonho-detail-sheet";
import { SonhoSheet } from "@/components/sonho-sheet";
import { TagChip } from "@/components/tag-chip";
import { TaskListSkeleton } from "@/components/task-list-skeleton";
import { useTasks } from "@/components/use-tasks";
import { formatFullBR } from "@/lib/dates";
import { ordenarSonhos, progressoSonho, resumoSonhos } from "@/lib/sonhos";
import type { Etiqueta, Sonho } from "@/lib/types";

function SonhoCard({
  sonho,
  etiqueta,
  onOpen,
  onToggleRealizado,
}: {
  sonho: Sonho;
  etiqueta: Etiqueta | null;
  onOpen: () => void;
  onToggleRealizado: () => void;
}) {
  const progresso = progressoSonho(sonho);

  return (
    <li className="flex items-start rounded-lg bg-surface-container-low text-on-surface">
      <button
        type="button"
        role="checkbox"
        aria-checked={sonho.realizado}
        aria-label={
          sonho.realizado
            ? `Reabrir sonho ${sonho.titulo}`
            : `Marcar sonho ${sonho.titulo} como realizado`
        }
        onClick={onToggleRealizado}
        className="mt-1 ml-1 flex size-12 shrink-0 items-center justify-center rounded-full"
      >
        <span className="state-layer flex size-10 items-center justify-center rounded-full">
          <span
            data-checked={sonho.realizado ? "true" : "false"}
            className={`m3-check-circle flex size-6 items-center justify-center rounded-full border-2 ${
              sonho.realizado
                ? "border-primary bg-primary text-on-primary"
                : "border-outline bg-transparent text-transparent"
            }`}
          >
            <svg
              viewBox="0 0 20 20"
              className="size-3.5"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M4 10.5L8.2 14.5L16 5.5"
                pathLength={1}
                stroke="currentColor"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="m3-check-path"
              />
            </svg>
          </span>
        </span>
      </button>

      <button
        type="button"
        onClick={onOpen}
        className="state-layer min-w-0 flex-1 rounded-r-lg py-3.5 pr-4 pl-1 text-left"
      >
        <div className="flex items-baseline justify-between gap-2">
          <h2
            className={`type-title-medium min-w-0 break-words ${
              sonho.realizado
                ? "text-on-surface-variant line-through"
                : "text-on-surface"
            }`}
          >
            {sonho.titulo}
          </h2>
          {sonho.valor_estimado !== null && (
            <span className="type-label-large shrink-0 whitespace-nowrap text-on-surface-variant tabular-nums">
              <Money value={sonho.valor_estimado} />
            </span>
          )}
        </div>

        {(etiqueta || sonho.prazo || (sonho.realizado && sonho.realizado_em)) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            {etiqueta && <TagChip etiqueta={etiqueta} />}
            {!sonho.realizado && sonho.prazo && (
              <span className="type-body-small text-on-surface-variant tabular-nums">
                Prazo {formatFullBR(sonho.prazo)}
              </span>
            )}
            {sonho.realizado && (
              <span className="type-body-small text-on-surface-variant tabular-nums">
                {sonho.realizado_em
                  ? `Realizado em ${formatFullBR(sonho.realizado_em)}`
                  : "Realizado"}
              </span>
            )}
          </div>
        )}

        {!sonho.realizado && progresso.total > 0 && (
          <div className="mt-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="type-body-small text-on-surface-variant tabular-nums">
                {progresso.feitas} de {progresso.total}{" "}
                {progresso.total === 1 ? "passo" : "passos"}
              </span>
              {progresso.feitas === progresso.total && (
                <span className="type-label-medium text-primary">
                  Pronto para realizar
                </span>
              )}
            </div>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={progresso.total}
              aria-valuenow={progresso.feitas}
              aria-label={`Progresso de ${sonho.titulo}`}
              className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-surface-container-highest"
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-250 motion-reduce:transition-none"
                style={{ width: `${progresso.percentual}%` }}
              />
            </div>
          </div>
        )}
      </button>
    </li>
  );
}

export function SonhosView() {
  const {
    sonhos,
    etiquetas,
    today,
    status,
    toggleSonhoRealizado,
    refetch,
  } = useTasks();

  const [creating, setCreating] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [realizadosOpen, setRealizadosOpen] = useState(false);

  const { emAndamento, realizados, resumo, etiquetaPorId } = useMemo(() => {
    const ordered = ordenarSonhos(sonhos);
    const map = new Map<string, Etiqueta>();
    for (const etiqueta of etiquetas) map.set(etiqueta.id, etiqueta);
    return {
      emAndamento: ordered.filter((s) => !s.realizado),
      realizados: ordered.filter((s) => s.realizado),
      resumo: resumoSonhos(ordered),
      etiquetaPorId: map,
    };
  }, [sonhos, etiquetas]);

  if (status === "loading" || !today) {
    return <TaskListSkeleton />;
  }

  if (status === "error") {
    return (
      <div className="rounded-lg bg-surface-container-low p-6 text-center">
        <p className="type-body-medium mb-4 text-on-surface-variant">
          Não foi possível carregar os sonhos. Verifique a conexão e tente de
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

  const newButton = (
    <button
      type="button"
      onClick={() => setCreating(true)}
      className="flex min-h-12 shrink-0 items-center justify-center py-1"
    >
      <span className="state-layer type-label-large flex h-10 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-on-primary">
        <AddIcon size={20} />
        <span>Novo sonho</span>
      </span>
    </button>
  );

  return (
    <div className="space-y-3 pb-24">
      <header className="flex items-start justify-between gap-3 pb-2">
        <div>
          <h1 className="type-headline-medium text-on-surface">Sonhos</h1>
          <p className="type-body-medium mt-0.5 text-on-surface-variant">
            Planos pessoais e conquistas no seu ritmo.
          </p>
        </div>
        {sonhos.length > 0 && newButton}
      </header>

      {sonhos.length === 0 ? (
        <section className="flex flex-col items-center rounded-lg bg-surface-container-low px-6 py-8 text-center">
          <StarIcon size={48} className="text-outline" />
          <h2 className="type-title-medium mt-3 text-on-surface">
            Nenhum sonho cadastrado
          </h2>
          <p className="type-body-medium mt-1 max-w-sm text-on-surface-variant">
            Registre objetivos pessoais, divida em passos opcionais e acompanhe
            cada realização.
          </p>
          <div className="mt-4">{newButton}</div>
        </section>
      ) : (
        <>
          {/* Resumo superior enxuto */}
          <section
            aria-label="Resumo dos sonhos"
            className="rounded-lg bg-surface-container-low p-4 text-on-surface"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <p className="type-title-medium text-on-surface tabular-nums">
                {resumo.emAndamento} em andamento
              </p>
              <p className="type-body-medium text-on-surface-variant tabular-nums">
                {resumo.realizados}{" "}
                {resumo.realizados === 1 ? "realizado" : "realizados"}
              </p>
            </div>
            {resumo.valorEstimadoEmAndamento > 0 && (
              <p className="type-body-medium mt-2 border-t border-outline-variant/60 pt-2 text-on-surface-variant tabular-nums">
                Valor estimado em andamento:{" "}
                <span className="type-label-large text-on-surface">
                  <Money value={resumo.valorEstimadoEmAndamento} />
                </span>
              </p>
            )}
          </section>

          {/* Em andamento */}
          {emAndamento.length > 0 ? (
            <section aria-label="Em andamento">
              <ul className="space-y-3">
                {emAndamento.map((sonho) => (
                  <SonhoCard
                    key={sonho.id}
                    sonho={sonho}
                    etiqueta={
                      sonho.etiqueta_id
                        ? (etiquetaPorId.get(sonho.etiqueta_id) ?? null)
                        : null
                    }
                    onOpen={() => setDetailId(sonho.id)}
                    onToggleRealizado={() => toggleSonhoRealizado(sonho)}
                  />
                ))}
              </ul>
            </section>
          ) : (
            <section className="rounded-lg bg-surface-container-low px-6 py-6 text-center">
              <p className="type-body-medium text-on-surface-variant">
                Nenhum sonho em andamento no momento.
              </p>
            </section>
          )}

          {/* Realizados (seção recolhível) */}
          {realizados.length > 0 && (
            <section aria-label="Realizados" className="pt-1">
              <button
                type="button"
                aria-expanded={realizadosOpen}
                aria-controls="sonhos-realizados"
                onClick={() => setRealizadosOpen((value) => !value)}
                className="state-layer flex h-14 w-full items-center justify-between rounded-lg px-4 text-left"
              >
                <span className="type-title-medium text-on-surface tabular-nums">
                  Realizados ({realizados.length})
                </span>
                <ExpandMoreIcon
                  size={24}
                  className={`shrink-0 text-on-surface-variant transition-transform duration-200 motion-reduce:transition-none ${
                    realizadosOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
              {realizadosOpen && (
                <ul id="sonhos-realizados" className="mt-2 space-y-3">
                  {realizados.map((sonho) => (
                    <SonhoCard
                      key={sonho.id}
                      sonho={sonho}
                      etiqueta={
                        sonho.etiqueta_id
                          ? (etiquetaPorId.get(sonho.etiqueta_id) ?? null)
                          : null
                      }
                      onOpen={() => setDetailId(sonho.id)}
                      onToggleRealizado={() => toggleSonhoRealizado(sonho)}
                    />
                  ))}
                </ul>
              )}
            </section>
          )}
        </>
      )}

      {creating && <SonhoSheet onClose={() => setCreating(false)} />}
      {detailId && (
        <SonhoDetailSheet
          sonhoId={detailId}
          onClose={() => setDetailId(null)}
        />
      )}
    </div>
  );
}
