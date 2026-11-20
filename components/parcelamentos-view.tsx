"use client";

import { useMemo, useState } from "react";
import { AddIcon, ExpandMoreIcon } from "@/components/icons";
import { ParcelamentoDetailSheet } from "@/components/parcelamento-detail-sheet";
import { ParcelamentoSheet } from "@/components/parcelamento-sheet";
import { Money } from "@/components/privacy-provider";
import { TagIcon } from "@/components/tag-icons";
import { TaskListSkeleton } from "@/components/task-list-skeleton";
import { useTasks } from "@/components/use-tasks";
import { formatShortBR } from "@/lib/dates";
import {
  formatDataCompleta,
  resumo,
  totalGeral,
  type ResumoParcelamento,
} from "@/lib/installments";
import { economiaTotal } from "@/lib/plans";
import type { Etiqueta, Parcelamento } from "@/lib/types";

type Card = {
  parcelamento: Parcelamento;
  summary: ResumoParcelamento;
  etiqueta: Etiqueta | null;
};

function ParcelamentoCard({
  card,
  onOpen,
}: {
  card: Card;
  onOpen: () => void;
}) {
  const { parcelamento: parc, summary, etiqueta } = card;
  const percent = Math.round(summary.progresso * 100);

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="state-layer block w-full rounded-lg bg-surface-container-low p-4 text-left text-on-surface"
      >
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="type-title-medium flex min-w-0 items-center gap-1.5 text-on-surface">
            {etiqueta && (
              <span
                className="shrink-0 self-center"
                style={{ color: `var(--md-on-tag-${etiqueta.cor}-container)` }}
                aria-label={etiqueta.nome}
                title={etiqueta.nome}
              >
                <TagIcon name={etiqueta.icone} size={16} />
              </span>
            )}
            <span className="min-w-0 break-words">{parc.titulo}</span>
          </h2>
          <span className="type-body-medium shrink-0 text-on-surface-variant tabular-nums">
            {summary.pagas} de {parc.total_parcelas}{" "}
            {parc.total_parcelas === 1 ? "paga" : "pagas"}
          </span>
        </div>

        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={parc.total_parcelas}
          aria-valuenow={summary.pagas}
          aria-label={`Progresso de ${parc.titulo}`}
          className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-surface-container-highest"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-250"
            style={{ width: `${percent}%` }}
          />
        </div>

        {!summary.quitado ? (
          <>
            <p className="type-body-medium mt-2.5 text-on-surface tabular-nums">
              {summary.restantes === 1
                ? "Resta 1 parcela, "
                : `Restam ${summary.restantes} parcelas, `}
              <Money value={summary.valorRestante} />
            </p>
            <div className="type-body-small mt-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-on-surface-variant tabular-nums">
              {summary.ultimaData ? (
                <span>Última em {formatDataCompleta(summary.ultimaData)}</span>
              ) : (
                <span />
              )}
              {summary.proxima && (
                <span>
                  Próxima: {formatShortBR(summary.proxima.data)},{" "}
                  <Money value={summary.proxima.valor} />
                </span>
              )}
            </div>
          </>
        ) : (
          <>
            <p className="type-body-small mt-2.5 text-on-surface-variant tabular-nums">
              {summary.quitadoEm
                ? `Quitado em ${formatDataCompleta(summary.quitadoEm)}`
                : `Quitado${
                    summary.ultimaData
                      ? ` · última em ${formatDataCompleta(summary.ultimaData)}`
                      : ""
                  }`}
            </p>
            {summary.pagou !== null &&
              summary.previsto !== null &&
              summary.pagou < summary.previsto && (
                <p className="type-body-small mt-0.5 text-on-surface-variant tabular-nums">
                  Pagou <Money value={summary.pagou} /> de{" "}
                  <Money value={summary.previsto} />
                </p>
              )}
          </>
        )}
      </button>
    </li>
  );
}

export function ParcelamentosView() {
  const { parcelamentos, tasks, etiquetas, today, status, refetch } = useTasks();
  const [creating, setCreating] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [paidOpen, setPaidOpen] = useState(false);

  const { open, paid, total, economia } = useMemo(() => {
    const cards: Card[] = parcelamentos.map((parcelamento) => ({
      parcelamento,
      summary: resumo(parcelamento, tasks),
      etiqueta: parcelamento.etiqueta_id
        ? (etiquetas.find((e) => e.id === parcelamento.etiqueta_id) ?? null)
        : null,
    }));
    const byProxima = (a: Card, b: Card) => {
      const da = a.summary.proxima?.data ?? "9999-12-31";
      const db = b.summary.proxima?.data ?? "9999-12-31";
      if (da !== db) return da < db ? -1 : 1;
      return a.parcelamento.titulo.localeCompare(b.parcelamento.titulo, "pt-BR");
    };
    return {
      open: cards.filter((c) => !c.summary.quitado).sort(byProxima),
      paid: cards.filter((c) => c.summary.quitado).sort(byProxima),
      total: totalGeral(parcelamentos, tasks),
      economia: economiaTotal(tasks.filter((task) => task.parcelamento_id != null)),
    };
  }, [parcelamentos, tasks, etiquetas]);

  if (status === "loading" || !today) {
    return <TaskListSkeleton />;
  }

  if (status === "error") {
    return (
      <div className="rounded-lg bg-surface-container-low p-6 text-center">
        <p className="type-body-medium mb-4 text-on-surface-variant">
          Não foi possível carregar as dívidas. Verifique a conexão e tente de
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
        <span>Novo parcelamento</span>
      </span>
    </button>
  );

  return (
    <div className="space-y-3 pb-24">
      <header className="flex items-start justify-between gap-3 pb-2">
        <div>
          <h1 className="type-headline-medium text-on-surface">Dívidas</h1>
          <p className="type-body-medium mt-0.5 text-on-surface-variant">
            Parcelamentos e dívidas, parcela por parcela.
          </p>
        </div>
        {parcelamentos.length > 0 && newButton}
      </header>

      {open.length > 0 ? (
        <section
          aria-label="Quanto ainda devo"
          className="rounded-lg bg-surface-container-low p-4 text-on-surface"
        >
          <p className="type-body-medium text-on-surface-variant">
            Quanto ainda devo
          </p>
          <p className="type-headline-small mt-1 text-on-surface tabular-nums">
            <Money value={total.totalDevido} />
          </p>
          <p className="type-body-small mt-1 text-on-surface-variant tabular-nums">
            em {total.quantidade}{" "}
            {total.quantidade === 1 ? "parcelamento" : "parcelamentos"},{" "}
            {total.parcelasRestantes}{" "}
            {total.parcelasRestantes === 1
              ? "parcela restante"
              : "parcelas restantes"}
          </p>
          {economia > 0 && (
            <p className="type-body-medium mt-3 border-t border-outline-variant/60 pt-2 text-on-surface tabular-nums">
              Economizado em descontos:{" "}
              <span className="type-label-large text-primary">
                <Money value={economia} />
              </span>
            </p>
          )}
        </section>
      ) : (
        <section className="flex flex-col items-center rounded-lg bg-surface-container-low px-6 py-8 text-center">
          <TagIcon name="payments" size={48} className="text-outline" />
          <h2 className="type-title-medium mt-3 text-on-surface">
            Nenhuma dívida em aberto
          </h2>
          <p className="type-body-medium mt-1 max-w-sm text-on-surface-variant">
            Cadastre um parcelamento para acompanhar o que ainda falta pagar.
          </p>
          {parcelamentos.length === 0 && <div className="mt-4">{newButton}</div>}
          {economia > 0 && (
            <p className="type-body-medium mt-4 text-on-surface-variant tabular-nums">
              Economizado em descontos:{" "}
              <span className="type-label-large text-primary">
                <Money value={economia} />
              </span>
            </p>
          )}
        </section>
      )}

      {open.length > 0 && (
        <ul className="space-y-3">
          {open.map((card) => (
            <ParcelamentoCard
              key={card.parcelamento.id}
              card={card}
              onOpen={() => setDetailId(card.parcelamento.id)}
            />
          ))}
        </ul>
      )}

      {paid.length > 0 && (
        <section aria-label="Quitados" className="pt-1">
          <button
            type="button"
            aria-expanded={paidOpen}
            aria-controls="parcelamentos-quitados"
            onClick={() => setPaidOpen((value) => !value)}
            className="state-layer flex h-14 w-full items-center justify-between rounded-lg px-4 text-left"
          >
            <span className="type-title-medium text-on-surface">
              Quitados ({paid.length})
            </span>
            <ExpandMoreIcon
              size={24}
              className={`shrink-0 text-on-surface-variant transition-transform duration-200 ${
                paidOpen ? "rotate-180" : ""
              }`}
            />
          </button>
          {paidOpen && (
            <ul id="parcelamentos-quitados" className="mt-2 space-y-3">
              {paid.map((card) => (
                <ParcelamentoCard
                  key={card.parcelamento.id}
                  card={card}
                  onOpen={() => setDetailId(card.parcelamento.id)}
                />
              ))}
            </ul>
          )}
        </section>
      )}

      {creating && <ParcelamentoSheet onClose={() => setCreating(false)} />}
      {detailId && (
        <ParcelamentoDetailSheet
          parcelamentoId={detailId}
          onClose={() => setDetailId(null)}
        />
      )}
    </div>
  );
}
