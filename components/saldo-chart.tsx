"use client";

import { useId, useMemo, useRef, useState } from "react";
import { Money, usePrivacy } from "@/components/privacy-provider";
import {
  addDaysISO,
  diffDaysISO,
  formatShortBR,
  parseISODate,
} from "@/lib/dates";
import { DISCREET_MASK, formatMoney } from "@/lib/money";
import {
  resumoDaSerie,
  serieDeSaldo,
  type PontoSaldo,
} from "@/lib/saldo-series";
import type { Plan, Task } from "@/lib/types";

const VIEW_W = 640;
const VIEW_H = 240;
const PAD_LEFT = 64;
const PAD_RIGHT = 20;
const PAD_TOP = 24;
const PAD_BOTTOM = 28;
const PLOT_W = VIEW_W - PAD_LEFT - PAD_RIGHT;
const PLOT_H = VIEW_H - PAD_TOP - PAD_BOTTOM;

const MESES_CURTOS = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
] as const;

function formatCompactAxisMoney(value: number): string {
  if (value === 0) return "R$ 0";
  const sign = value < 0 ? "−" : "";
  const abs = Math.abs(value);
  if (abs >= 1000) {
    const k = abs / 1000;
    const formatted = Number.isInteger(k)
      ? String(k)
      : k.toLocaleString("pt-BR", {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        });
    return `${sign}R$ ${formatted} mil`;
  }
  return `${sign}R$ ${Math.round(abs).toLocaleString("pt-BR")}`;
}

function niceStep(range: number): number {
  if (range <= 0) return 100;
  const rough = range / 3;
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const norm = rough / pow;
  if (norm <= 1) return pow;
  if (norm <= 2) return 2 * pow;
  if (norm <= 2.5) return 2.5 * pow;
  if (norm <= 5) return 5 * pow;
  return 10 * pow;
}

function computeYScale(serie: readonly PontoSaldo[]) {
  let minVal = 0;
  let maxVal = 0;
  for (const p of serie) {
    if (p.previsto < minVal) minVal = p.previsto;
    if (p.atualizado < minVal) minVal = p.atualizado;
    if (p.previsto > maxVal) maxVal = p.previsto;
    if (p.atualizado > maxVal) maxVal = p.atualizado;
  }

  const rawRange = maxVal - minVal;
  const step = niceStep(rawRange === 0 ? Math.max(Math.abs(maxVal), 100) : rawRange);
  let domainMin = Math.floor(minVal / step) * step;
  let domainMax = Math.ceil(maxVal / step) * step;
  if (domainMin === domainMax) {
    domainMin -= step;
    domainMax += step;
  }

  const ticks: number[] = [];
  for (let v = domainMin; v <= domainMax + step * 0.01; v += step) {
    ticks.push(Math.round(v * 100) / 100);
  }
  if (!ticks.includes(0)) {
    ticks.push(0);
    ticks.sort((a, b) => a - b);
  }

  // Reduz para 3 ou 4 marcas arredondadas mantendo sempre o zero
  let selectedTicks = ticks;
  if (ticks.length > 4) {
    const set = new Set<number>([domainMin, 0, domainMax]);
    const mid =
      Math.abs(domainMax) >= Math.abs(domainMin)
        ? Math.round(domainMax / 2 / step) * step
        : Math.round(domainMin / 2 / step) * step;
    if (mid !== 0) set.add(mid);
    selectedTicks = [...set].sort((a, b) => a - b);
  }

  const pad = (domainMax - domainMin) * 0.08;
  const yMin = domainMin - pad;
  const yMax = domainMax + pad;

  const toY = (v: number): number => {
    const ratio = (v - yMin) / (yMax - yMin);
    return PAD_TOP + PLOT_H - ratio * PLOT_H;
  };

  return { ticks: selectedTicks, toY };
}

function buildStepPath(coords: readonly { x: number; y: number }[]): string {
  if (coords.length === 0) return "";
  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 1; i < coords.length; i += 1) {
    d += ` H ${coords[i].x.toFixed(1)} V ${coords[i].y.toFixed(1)}`;
  }
  return d;
}

function buildStepAreaToZeroPath(
  coords: readonly { x: number; y: number }[],
  zeroY: number,
): string {
  if (coords.length === 0) return "";
  const first = coords[0];
  const last = coords[coords.length - 1];
  let d = `M ${first.x.toFixed(1)} ${zeroY.toFixed(1)} L ${first.x.toFixed(1)} ${first.y.toFixed(1)}`;
  for (let i = 1; i < coords.length; i += 1) {
    d += ` H ${coords[i].x.toFixed(1)} V ${coords[i].y.toFixed(1)}`;
  }
  d += ` L ${last.x.toFixed(1)} ${zeroY.toFixed(1)} Z`;
  return d;
}

export function SaldoChart({
  plan,
  tasks,
  today,
}: {
  plan: Plan;
  tasks: readonly Task[];
  today: string;
}) {
  const { discreet } = usePrivacy();
  const clipId = useId();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const serie = useMemo(
    () => serieDeSaldo(plan, tasks, today),
    [plan, tasks, today],
  );
  const resumo = useMemo(() => resumoDaSerie(serie), [serie]);

  const layout = useMemo(() => {
    if (serie.length < 2) return null;

    // Se o ponto inicial tiver a mesma data do primeiro item, recua 1 dia virtual para o degrau inicial aparecer.
    const startISO =
      serie[0].inicial && serie[0].data === serie[1].data
        ? addDaysISO(serie[0].data, -1)
        : serie[0].data;
    const endISO = serie[serie.length - 1].data;
    const totalDays = Math.max(1, diffDaysISO(startISO, endISO));

    const toX = (iso: string, isInitial = false): number => {
      const effectiveISO = isInitial ? startISO : iso;
      const days = diffDaysISO(startISO, effectiveISO);
      const clamped = Math.max(0, Math.min(totalDays, days));
      return PAD_LEFT + (clamped / totalDays) * PLOT_W;
    };

    const { ticks, toY } = computeYScale(serie);
    const zeroY = toY(0);

    const coordsPrevisto = serie.map((p) => ({
      x: toX(p.data, Boolean(p.inicial)),
      y: toY(p.previsto),
    }));
    const coordsAtualizado = serie.map((p) => ({
      x: toX(p.data, Boolean(p.inicial)),
      y: toY(p.atualizado),
    }));

    // Rótulos do eixo X: poucos meses ("nov", "dez") ou datas curtas se dentro do mesmo mês
    const monthLabels: { key: string; label: string; x: number }[] = [];
    const seenMonths = new Set<string>();
    for (const p of serie) {
      if (p.inicial && serie.length > 2) continue;
      const ym = p.data.slice(0, 7);
      if (seenMonths.has(ym)) continue;
      seenMonths.add(ym);
      const d = parseISODate(p.data);
      monthLabels.push({
        key: ym,
        label: MESES_CURTOS[d.getMonth()],
        x: toX(p.data, Boolean(p.inicial)),
      });
    }

    let xLabels = monthLabels;
    if (monthLabels.length <= 1) {
      const firstPt = serie[0];
      const lastPt = serie[serie.length - 1];
      xLabels = [
        {
          key: "first",
          label: formatShortBR(firstPt.data),
          x: toX(firstPt.data, Boolean(firstPt.inicial)),
        },
        {
          key: "last",
          label: formatShortBR(lastPt.data),
          x: toX(lastPt.data, false),
        },
      ];
    } else if (monthLabels.length > 5) {
      const step = Math.ceil(monthLabels.length / 4);
      xLabels = monthLabels.filter(
        (_, idx) => idx % step === 0 || idx === monthLabels.length - 1,
      );
    }
    // Evita rótulos de mês muito colados horizontalmente (< 44px no viewBox)
    const filteredXLabels: typeof xLabels = [];
    for (const item of xLabels) {
      const prev = filteredXLabels[filteredXLabels.length - 1];
      if (!prev || Math.abs(item.x - prev.x) >= 44) {
        filteredXLabels.push(item);
      }
    }

    const showToday = today >= startISO && today <= endISO;
    const todayX = showToday ? toX(today, false) : null;

    // Ponto de menor saldo da série Atualizado
    let minIndex = serie.length > 1 ? 1 : 0;
    for (let i = minIndex; i < serie.length; i += 1) {
      if (serie[i].atualizado < serie[minIndex].atualizado) {
        minIndex = i;
      }
    }
    const minPoint = serie[minIndex];
    const minCoord = coordsAtualizado[minIndex];

    return {
      startISO,
      endISO,
      ticks,
      zeroY,
      toX,
      toY,
      coordsPrevisto,
      coordsAtualizado,
      pathPrevisto: buildStepPath(coordsPrevisto),
      pathAtualizado: buildStepPath(coordsAtualizado),
      areaNegativaPath: buildStepAreaToZeroPath(coordsAtualizado, zeroY),
      xLabels: filteredXLabels,
      todayX,
      minPoint,
      minCoord,
    };
  }, [serie, today]);

  if (!layout || serie.length < 2 || !resumo.menorAtualizado) {
    return (
      <p className="type-body-medium mt-2 text-on-surface-variant">
        Adicione itens com valor para ver o gráfico.
      </p>
    );
  }

  function pickNearestPoint(clientX: number) {
    const svg = svgRef.current;
    if (!svg || !layout) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * VIEW_W;

    // Prioriza os pontos de datas de itens (índices >= 1)
    const startIdx = serie.length > 1 ? 1 : 0;
    let bestIdx = startIdx;
    let bestDist = Infinity;
    for (let i = startIdx; i < serie.length; i += 1) {
      const dist = Math.abs(layout.coordsAtualizado[i].x - svgX);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    setSelectedIndex(bestIdx);
  }

  const activePoint =
    selectedIndex !== null && serie[selectedIndex]
      ? {
          point: serie[selectedIndex],
          x: layout.coordsAtualizado[selectedIndex].x,
          yPrev: layout.coordsPrevisto[selectedIndex].y,
          yAtu: layout.coordsAtualizado[selectedIndex].y,
        }
      : null;

  const menorFmt = discreet
    ? DISCREET_MASK
    : formatMoney(resumo.menorAtualizado.valor);
  const finalFmt = discreet
    ? DISCREET_MASK
    : formatMoney(resumo.saldoFinalAtualizado);
  const ariaLabel = `Gráfico do saldo ao longo do plano. Menor saldo atualizado: ${menorFmt} em ${formatShortBR(
    resumo.menorAtualizado.data,
  )}. Saldo final atualizado: ${finalFmt}. Dias abaixo de zero: ${
    resumo.diasAbaixoDeZero
  }.`;

  // Posição segura do rótulo "menor: DD/MM" dentro do viewBox
  const minLabelAnchor =
    layout.minCoord.x < PAD_LEFT + 70
      ? "start"
      : layout.minCoord.x > VIEW_W - PAD_RIGHT - 70
        ? "end"
        : "middle";
  const minLabelY =
    layout.minCoord.y + 18 <= PAD_TOP + PLOT_H + 4
      ? layout.minCoord.y + 16
      : layout.minCoord.y - 10;

  return (
    <div className="mt-2 space-y-2">
      {/* Legenda e cartão de leitura ao tocar/passar o ponteiro */}
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-2">
        <div className="type-body-small flex flex-wrap items-center gap-4 text-on-surface-variant">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-0.5 w-4 bg-primary"
            />
            <span>Atualizado</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-0.5 w-4 border-t-2 border-dashed border-on-surface-variant opacity-70"
            />
            <span>Previsto</span>
          </span>
        </div>

        {activePoint && (
          <div
            role="status"
            aria-live="polite"
            className="type-body-small flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded-sm bg-surface-container-high px-2.5 py-1 text-on-surface tabular-nums"
          >
            <span className="type-label-medium text-on-surface">
              {formatShortBR(activePoint.point.data)}
            </span>
            <span className="text-on-surface-variant">
              Previsto:{" "}
              <span className="text-on-surface">
                <Money value={activePoint.point.previsto} />
              </span>
            </span>
            <span className="text-on-surface-variant">
              Atualizado:{" "}
              <span
                className={`type-label-medium ${
                  activePoint.point.atualizado < 0
                    ? "text-error"
                    : "text-primary"
                }`}
              >
                <Money value={activePoint.point.atualizado} />
              </span>
            </span>
          </div>
        )}
      </div>

      {/* SVG responsivo com touch-action: pan-y para preservar rolagem vertical */}
      <div className="relative w-full">
        <svg
          ref={svgRef}
          role="img"
          aria-label={ariaLabel}
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          style={{ touchAction: "pan-y" }}
          onPointerDown={(e) => pickNearestPoint(e.clientX)}
          onPointerMove={(e) => {
            if (e.pointerType === "mouse" || e.buttons > 0) {
              pickNearestPoint(e.clientX);
            }
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setSelectedIndex(null);
          }}
          className="h-auto w-full cursor-crosshair select-none"
        >
          <defs>
            <clipPath id={clipId}>
              <rect
                x={PAD_LEFT}
                y={layout.zeroY}
                width={PLOT_W}
                height={Math.max(0, PAD_TOP + PLOT_H - layout.zeroY)}
              />
            </clipPath>
          </defs>

          {/* Marcas horizontais do eixo Y (no modo discreto, só a linha do zero) */}
          {layout.ticks.map((tick) => {
            const isZero = tick === 0;
            if (discreet && !isZero) return null;
            const y = layout.toY(tick);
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
                  strokeOpacity={isZero ? 0.75 : 0.4}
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

          {/* Área abaixo de zero da série Atualizado (error a 20%) */}
          <path
            d={layout.areaNegativaPath}
            clipPath={`url(#${clipId})`}
            fill="var(--md-error)"
            fillOpacity={0.2}
          />

          {/* Linha vertical de HOJE */}
          {layout.todayX !== null && (
            <g>
              <line
                x1={layout.todayX}
                y1={PAD_TOP}
                x2={layout.todayX}
                y2={PAD_TOP + PLOT_H}
                stroke="var(--md-primary)"
                strokeWidth={1}
                strokeDasharray="3 3"
                strokeOpacity={0.65}
              />
              <text
                x={layout.todayX}
                y={PAD_TOP - 6}
                textAnchor="middle"
                fill="var(--md-primary)"
                fontSize="11"
                fontWeight="500"
              >
                hoje
              </text>
            </g>
          )}

          {/* Série Previsto (tracejada de 2px em on-surface-variant a 70%) */}
          <path
            d={layout.pathPrevisto}
            fill="none"
            stroke="var(--md-on-surface-variant)"
            strokeWidth={2}
            strokeDasharray="5 4"
            strokeOpacity={0.7}
            strokeLinejoin="round"
          />

          {/* Série Atualizado (sólida de 2px em primary) */}
          <path
            d={layout.pathAtualizado}
            fill="none"
            stroke="var(--md-primary)"
            strokeWidth={2}
            strokeLinejoin="round"
          />

          {/* Marcador do ponto de MENOR saldo da série Atualizado */}
          <g>
            <circle
              cx={layout.minCoord.x}
              cy={layout.minCoord.y}
              r={4}
              fill="var(--md-surface-container-low)"
              stroke={
                layout.minPoint.atualizado < 0
                  ? "var(--md-error)"
                  : "var(--md-primary)"
              }
              strokeWidth={2}
            />
            <text
              x={layout.minCoord.x}
              y={minLabelY}
              textAnchor={minLabelAnchor}
              fill={
                layout.minPoint.atualizado < 0
                  ? "var(--md-error)"
                  : "var(--md-on-surface-variant)"
              }
              fontSize="11"
              fontWeight="500"
            >
              menor: {formatShortBR(layout.minPoint.data)}
            </text>
          </g>

          {/* Linha de leitura interativa */}
          {activePoint && (
            <g>
              <line
                x1={activePoint.x}
                y1={PAD_TOP}
                x2={activePoint.x}
                y2={PAD_TOP + PLOT_H}
                stroke="var(--md-on-surface)"
                strokeWidth={1}
                strokeOpacity={0.45}
              />
              <circle
                cx={activePoint.x}
                cy={activePoint.yPrev}
                r={3.5}
                fill="var(--md-on-surface-variant)"
              />
              <circle
                cx={activePoint.x}
                cy={activePoint.yAtu}
                r={4}
                fill="var(--md-primary)"
                stroke="var(--md-surface-container-low)"
                strokeWidth={1.5}
              />
            </g>
          )}

          {/* Rótulos de data no eixo X */}
          {layout.xLabels.map((item) => (
            <text
              key={item.key}
              x={item.x}
              y={VIEW_H - 6}
              textAnchor="middle"
              fill="var(--md-on-surface-variant)"
              fontSize="11"
            >
              {item.label}
            </text>
          ))}
        </svg>
      </div>

      {/* Resumo textual visível abaixo do gráfico */}
      <div className="type-body-small flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pt-1 text-on-surface-variant tabular-nums">
        <p>
          Menor saldo:{" "}
          <span
            className={`type-label-medium ${
              resumo.menorAtualizado.valor < 0
                ? "text-error"
                : "text-on-surface"
            }`}
          >
            <Money value={resumo.menorAtualizado.valor} />
          </span>{" "}
          em {formatShortBR(resumo.menorAtualizado.data)}.
        </p>

        {resumo.diasAbaixoDeZero > 0 ? (
          <p className="type-label-medium text-error">
            {resumo.diasAbaixoDeZero === 1
              ? "Atenção: 1 dia abaixo de zero."
              : `Atenção: ${resumo.diasAbaixoDeZero} dias abaixo de zero.`}
          </p>
        ) : (
          <p>Dias abaixo de zero: 0.</p>
        )}
      </div>
    </div>
  );
}
