"use client";

import { useMemo, useState } from "react";
import { GastoEtiquetaSheet } from "@/components/gasto-etiqueta-sheet";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  LabelIcon,
} from "@/components/icons";
import { Money, usePrivacy } from "@/components/privacy-provider";
import { TagChip } from "@/components/tag-chip";
import { TaskListSkeleton } from "@/components/task-list-skeleton";
import { useTasks } from "@/components/use-tasks";
import {
  addMonthsYM,
  formatMonthLabelBR,
  gastosDoMes,
  situacaoDoLimite,
  totaisDoMes,
  type LinhaGasto,
} from "@/lib/gastos";
import { formatMoney } from "@/lib/money";

export function GastosView() {
  const { tasks, etiquetas, limites, status, today, refetch } = useTasks();
  const { discreet } = usePrivacy();

  const mesAtual = today ? today.slice(0, 7) : null;
  const [mesOverride, setMesOverride] = useState<string | null>(null);
  const mesSelecionado = mesOverride ?? mesAtual ?? "";

  const [selectedEtiquetaId, setSelectedEtiquetaId] = useState<
    string | null | undefined
  >(undefined);

  const linhas = useMemo(() => {
    if (!mesSelecionado) return [];
    return gastosDoMes(tasks, etiquetas, mesSelecionado);
  }, [tasks, etiquetas, mesSelecionado]);

  const totais = useMemo(() => totaisDoMes(linhas), [linhas]);

  const limitePorEtiqueta = useMemo(() => {
    const map = new Map<string, number>();
    for (const lim of limites) {
      map.set(lim.etiqueta_id, lim.valor_mensal);
    }
    return map;
  }, [limites]);

  if (status === "loading" || !today || !mesAtual) {
    return (
      <div className="pt-4 pb-32">
        <TaskListSkeleton />
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="rounded-lg bg-surface-container-low p-6 text-center">
        <p className="type-body-medium mb-4 text-on-surface-variant">
          Não foi possível carregar os gastos. Verifique a conexão e tente de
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

  const foraDoMesAtual = mesSelecionado !== mesAtual;

  function buildBarAriaLabel(linha: LinhaGasto, limite: number | null): string {
    const nome = linha.etiqueta ? linha.etiqueta.nome : "Sem etiqueta";
    const pagoFmt = formatMoney(linha.pago, { discreet });
    const prevFmt = formatMoney(linha.previsto, { discreet });
    if (limite !== null && limite > 0) {
      const limFmt = formatMoney(limite, { discreet });
      return `${nome}: pago ${pagoFmt}, previsto ${prevFmt}, limite ${limFmt}`;
    }
    return `${nome}: pago ${pagoFmt}, previsto ${prevFmt}, sem limite definido`;
  }

  return (
    <div className="pt-2 pb-32">
      {/* Cabeçalho */}
      <div className="mb-3 flex items-center justify-between gap-3">
        <h1 className="type-headline-medium text-on-surface">Gastos</h1>
        {foraDoMesAtual && (
          <button
            type="button"
            onClick={() => setMesOverride(null)}
            className="state-layer inline-flex h-12 items-center justify-center rounded-full px-4 type-label-large text-primary"
          >
            Este mês
          </button>
        )}
      </div>

      {/* Seletor de mês */}
      <div className="mb-3 flex items-center justify-between rounded-lg bg-surface-container-low px-2 py-1">
        <button
          type="button"
          aria-label="Mês anterior"
          onClick={() => setMesOverride(addMonthsYM(mesSelecionado, -1))}
          className="state-layer flex size-12 shrink-0 items-center justify-center rounded-full text-on-surface-variant"
        >
          <ChevronLeftIcon size={24} />
        </button>

        <span className="type-title-medium text-center text-on-surface">
          {formatMonthLabelBR(mesSelecionado)}
        </span>

        <button
          type="button"
          aria-label="Próximo mês"
          onClick={() => setMesOverride(addMonthsYM(mesSelecionado, 1))}
          className="state-layer flex size-12 shrink-0 items-center justify-center rounded-full text-on-surface-variant"
        >
          <ChevronRightIcon size={24} />
        </button>
      </div>

      {/* Cartão de totais */}
      <div className="mb-3 grid grid-cols-2 gap-3 rounded-lg bg-surface-container-low p-4">
        <div>
          <p className="type-body-small text-on-surface-variant">Pago no mês</p>
          <p className="type-title-medium mt-0.5 text-on-surface tabular-nums">
            <Money value={totais.pago} />
          </p>
        </div>
        <div>
          <p className="type-body-small text-on-surface-variant">
            Previsto a pagar
          </p>
          <p className="type-title-medium mt-0.5 text-on-surface-variant tabular-nums">
            <Money value={totais.previsto} />
          </p>
        </div>
      </div>

      {/* Lista de etiquetas ou estado vazio */}
      {linhas.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg bg-surface-container-low px-6 py-12 text-center">
          <LabelIcon size={48} className="mb-3 text-outline" />
          <p className="type-title-medium text-on-surface">
            Nenhum gasto neste mês.
          </p>
          <p className="type-body-medium mt-1 text-on-surface-variant">
            As saídas com valor deste mês aparecerão agrupadas por etiqueta.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {linhas.map((linha) => {
            const key = linha.etiquetaId ?? "__sem_etiqueta__";
            const limite =
              linha.etiquetaId !== null
                ? (limitePorEtiqueta.get(linha.etiquetaId) ?? null)
                : null;
            const temLimite = limite !== null && limite > 0;
            const sit = temLimite ? situacaoDoLimite(linha, limite) : null;

            const maxBase = temLimite
              ? Math.max(limite, linha.total, 1)
              : Math.max(linha.total, 1);
            const pctPago = Math.min(100, (linha.pago / maxBase) * 100);
            const pctPrevisto = Math.min(
              100 - pctPago,
              (linha.previsto / maxBase) * 100,
            );
            const pctLimite = temLimite
              ? Math.min(100, (limite / maxBase) * 100)
              : null;

            const barColor = linha.etiqueta
              ? `var(--md-on-tag-${linha.etiqueta.cor}-container)`
              : "var(--md-on-surface-variant)";

            return (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => setSelectedEtiquetaId(linha.etiquetaId)}
                  className="state-layer flex w-full flex-col gap-2.5 rounded-lg bg-surface-container-low p-4 text-left"
                >
                  {/* Topo: chip ou "Sem etiqueta" + total */}
                  <div className="flex items-center justify-between gap-3">
                    {linha.etiqueta ? (
                      <TagChip etiqueta={linha.etiqueta} size="sm" />
                    ) : (
                      <span className="inline-flex h-6 items-center rounded-full bg-surface-container-highest px-2.5 type-label-medium text-on-surface-variant">
                        Sem etiqueta
                      </span>
                    )}
                    <span className="type-title-medium shrink-0 text-on-surface tabular-nums">
                      <Money value={linha.total} />
                    </span>
                  </div>

                  {/* Barra horizontal de 12px */}
                  <div
                    role="img"
                    aria-label={buildBarAriaLabel(linha, limite)}
                    className="relative flex h-3 w-full overflow-hidden rounded-full bg-surface-container-highest"
                  >
                    {pctPago > 0 && (
                      <div
                        className="h-full shrink-0"
                        style={{
                          width: `${pctPago}%`,
                          backgroundColor: barColor,
                        }}
                      />
                    )}
                    {pctPrevisto > 0 && (
                      <div
                        className="h-full shrink-0"
                        style={{
                          width: `${pctPrevisto}%`,
                          backgroundColor: barColor,
                          opacity: 0.35,
                        }}
                      />
                    )}
                    {pctLimite !== null && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-on-surface"
                        style={{
                          left: `calc(${pctLimite}% - 1px)`,
                        }}
                      />
                    )}
                  </div>

                  {/* Rodapé textual */}
                  {!temLimite || !sit ? (
                    <p className="type-body-small text-on-surface-variant tabular-nums">
                      Pago <Money value={linha.pago} />, previsto{" "}
                      <Money value={linha.previsto} />
                    </p>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="type-body-small text-on-surface-variant tabular-nums">
                        <Money value={linha.total} /> de{" "}
                        <Money value={limite} />
                      </span>
                      {sit.passouNoPago ? (
                        <span className="type-body-small text-error tabular-nums">
                          Limite estourado em <Money value={sit.excesso} />
                        </span>
                      ) : sit.passouNoPrevisto ? (
                        <span className="type-body-small text-error tabular-nums">
                          Previsto passa <Money value={sit.excesso} /> do limite
                        </span>
                      ) : (
                        <span className="type-body-small text-on-surface-variant tabular-nums">
                          Restam <Money value={sit.restante} />
                        </span>
                      )}
                    </div>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {selectedEtiquetaId !== undefined && (
        <GastoEtiquetaSheet
          key={`${selectedEtiquetaId ?? "null"}:${mesSelecionado}`}
          etiquetaId={selectedEtiquetaId}
          mesISO={mesSelecionado}
          onClose={() => setSelectedEtiquetaId(undefined)}
        />
      )}
    </div>
  );
}
