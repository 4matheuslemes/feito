"use client";

import { useMemo, useState } from "react";
import { Money, usePrivacy } from "@/components/privacy-provider";
import {
  formatMonthYearFinBR,
  type PontoMesFin,
} from "@/lib/financeiro";
import { DISCREET_MASK, formatMoney } from "@/lib/money";

const VIEW_W = 560;
const VIEW_H = 212;
const PAD_LEFT = 62;
const PAD_RIGHT = 14;
const PAD_TOP = 16;
const PAD_BOTTOM = 30;
const PLOT_W = VIEW_W - PAD_LEFT - PAD_RIGHT;
const PLOT_H = VIEW_H - PAD_TOP - PAD_BOTTOM;

function formatCompactAxisMoney(value: number): string {
  if (value === 0) return "R$ 0";
  const abs = Math.abs(value);
  if (abs >= 1000) {
    const k = abs / 1000;
    const formatted = Number.isInteger(k)
      ? String(k)
      : k.toLocaleString("pt-BR", {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        });
    return `R$ ${formatted} mil`;
  }
  return `R$ ${Math.round(abs).toLocaleString("pt-BR")}`;
}

function niceStep(maxVal: number): number {
  if (maxVal <= 0) return 100;
  const rough = maxVal / 3;
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const norm = rough / pow;
  if (norm <= 1) return pow;
  if (norm <= 2) return 2 * pow;
  if (norm <= 2.5) return 2.5 * pow;
  if (norm <= 5) return 5 * pow;
  return 10 * pow;
}

export function FinanceiroChart({ serie }: { serie: readonly PontoMesFin[] }) {
  const { discreet } = usePrivacy();
  const [selectedYm, setSelectedYm] = useState<string | null>(null);

  const activeYm =
    selectedYm && serie.some((item) => item.ym === selectedYm)
      ? selectedYm
      : (serie[serie.length - 1]?.ym ?? null);

  const hasAnyValue = useMemo(
    () => serie.some((item) => item.entradas > 0 || item.saidas > 0),
    [serie],
  );

  const scale = useMemo(() => {
    let maxVal = 0;
    for (const item of serie) {
      if (item.entradas > maxVal) maxVal = item.entradas;
      if (item.saidas > maxVal) maxVal = item.saidas;
    }

    const step = niceStep(maxVal > 0 ? maxVal : 100);
    const domainMax = Math.max(step, Math.ceil(maxVal / step) * step);
    const ticks: number[] = [];
    for (let v = 0; v <= domainMax + step * 0.01; v += step) {
      ticks.push(Math.round(v * 100) / 100);
    }

    const toY = (v: number) => PAD_TOP + PLOT_H - (v / domainMax) * PLOT_H;
    return { domainMax, ticks, toY };
  }, [serie]);

  if (serie.length === 0 || !hasAnyValue) {
    return (
      <div className="flex min-h-40 items-center justify-center rounded-md bg-surface-container px-4 py-8 text-center">
        <p className="type-body-medium text-on-surface-variant">
          Ainda não há lançamentos nos últimos 6 meses para exibir no gráfico.
        </p>
      </div>
    );
  }

  const activeItem = serie.find((item) => item.ym === activeYm) ?? serie[serie.length - 1];
  const groupW = PLOT_W / serie.length;
  const barW = Math.min(20, Math.max(12, groupW * 0.24));
  const barGap = 4;
  const baseY = PAD_TOP + PLOT_H;

  const activeEntradasFmt = discreet
    ? DISCREET_MASK
    : formatMoney(activeItem.entradas);
  const activeSaidasFmt = discreet
    ? DISCREET_MASK
    : formatMoney(activeItem.saidas);
  const activeSaldoFmt = discreet
    ? DISCREET_MASK
    : formatMoney(activeItem.saldo, { signed: true });

  const ariaLabel = `Gráfico de entradas e saídas dos últimos 6 meses. Selecionado ${formatMonthYearFinBR(
    activeItem.ym,
  )}: entradas ${activeEntradasFmt}, saídas ${activeSaidasFmt}, resultado ${activeSaldoFmt}.`;

  return (
    <div className="space-y-3">
      {/* Legenda + leitura do mês selecionado */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="type-body-small flex items-center gap-4 text-on-surface-variant">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block size-2.5 rounded-xs bg-primary"
            />
            <span>Entradas</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block size-2.5 rounded-xs bg-on-surface-variant/75"
            />
            <span>Saídas</span>
          </span>
        </div>

        <span className="type-body-small text-on-surface-variant">
          Toque em um mês para detalhar
        </span>
      </div>

      {/* Painel do mês selecionado */}
      <div
        role="status"
        aria-live="polite"
        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-md bg-surface-container-high px-3 py-2 text-on-surface tabular-nums"
      >
        <span className="type-title-small text-on-surface">
          {formatMonthYearFinBR(activeItem.ym)}
        </span>
        <div className="type-body-small flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="text-on-surface-variant">
            Entradas:{" "}
            <span className="type-label-medium text-primary">
              <Money value={activeItem.entradas} />
            </span>
          </span>
          <span className="text-on-surface-variant">
            Saídas:{" "}
            <span className="type-label-medium text-on-surface">
              <Money value={activeItem.saidas} />
            </span>
          </span>
          <span className="text-on-surface-variant">
            Resultado:{" "}
            <span
              className={`type-label-medium ${
                activeItem.saldo < 0 ? "text-error" : "text-primary"
              }`}
            >
              <Money value={activeItem.saldo} signed />
            </span>
          </span>
        </div>
      </div>

      {/* SVG inline responsivo */}
      <div className="w-full">
        <svg
          role="img"
          aria-label={ariaLabel}
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          className="h-auto w-full select-none"
        >
          {/* Linhas horizontais e marcas do eixo Y */}
          {scale.ticks.map((tick) => {
            const isZero = tick === 0;
            if (discreet && !isZero) return null;
            const y = scale.toY(tick);
            return (
              <g key={tick}>
                <line
                  x1={PAD_LEFT}
                  y1={y}
                  x2={VIEW_W - PAD_RIGHT}
                  y2={y}
                  stroke={
                    isZero ? "var(--md-outline)" : "var(--md-outline-variant)"
                  }
                  strokeWidth={isZero ? 1.5 : 1}
                  strokeOpacity={isZero ? 0.7 : 0.38}
                />
                {!discreet && (
                  <text
                    x={PAD_LEFT - 8}
                    y={y + 4}
                    textAnchor="end"
                    fill="var(--md-on-surface-variant)"
                    fontSize="11"
                  >
                    {formatCompactAxisMoney(tick)}
                  </text>
                )}
              </g>
            );
          })}

          {/* Grupos de barras por mês */}
          {serie.map((item, idx) => {
            const centerX = PAD_LEFT + groupW * idx + groupW / 2;
            const isSelected = item.ym === activeItem.ym;
            const entH =
              item.entradas > 0
                ? Math.max(3, baseY - scale.toY(item.entradas))
                : 0;
            const saiH =
              item.saidas > 0
                ? Math.max(3, baseY - scale.toY(item.saidas))
                : 0;

            const entX = centerX - barW - barGap / 2;
            const saiX = centerX + barGap / 2;
            const highlightW = Math.min(groupW - 6, barW * 2 + barGap + 16);

            return (
              <g
                key={item.ym}
                role="button"
                tabIndex={0}
                aria-label={`${formatMonthYearFinBR(item.ym)}: entradas ${
                  discreet ? DISCREET_MASK : formatMoney(item.entradas)
                }, saídas ${
                  discreet ? DISCREET_MASK : formatMoney(item.saidas)
                }`}
                onClick={() => setSelectedYm(item.ym)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setSelectedYm(item.ym);
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                {/* Área clicável cobrindo toda a coluna do mês */}
                <rect
                  x={PAD_LEFT + groupW * idx}
                  y={PAD_TOP}
                  width={groupW}
                  height={PLOT_H + PAD_BOTTOM - 2}
                  fill="transparent"
                />

                {isSelected && (
                  <rect
                    x={centerX - highlightW / 2}
                    y={PAD_TOP - 4}
                    width={highlightW}
                    height={PLOT_H + 8}
                    rx={8}
                    fill="var(--md-secondary-container)"
                    fillOpacity={0.55}
                  />
                )}

                {/* Barra de Entradas */}
                {entH > 0 && (
                  <rect
                    x={entX}
                    y={baseY - entH}
                    width={barW}
                    height={entH}
                    rx={4}
                    fill="var(--md-primary)"
                    fillOpacity={isSelected ? 1 : 0.82}
                  />
                )}

                {/* Barra de Saídas */}
                {saiH > 0 && (
                  <rect
                    x={saiX}
                    y={baseY - saiH}
                    width={barW}
                    height={saiH}
                    rx={4}
                    fill="var(--md-on-surface-variant)"
                    fillOpacity={isSelected ? 0.85 : 0.6}
                  />
                )}

                {/* Rótulo do mês no eixo X */}
                <text
                  x={centerX}
                  y={VIEW_H - 8}
                  textAnchor="middle"
                  fill={
                    isSelected
                      ? "var(--md-primary)"
                      : "var(--md-on-surface-variant)"
                  }
                  fontSize="12"
                  fontWeight={isSelected ? "600" : "400"}
                >
                  {item.labelCurto}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
