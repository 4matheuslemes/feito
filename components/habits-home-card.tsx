"use client";

import Link from "next/link";
import { CheckIcon, FireIcon } from "@/components/icons";
import { TagIcon } from "@/components/tag-icons";
import { useTasks } from "@/components/use-tasks";
import { addDaysISO } from "@/lib/dates";
import {
  contagemNaSemana,
  inicioDaSemana,
  metaCumprida,
  sequenciaDeSemanas,
} from "@/lib/habits";

const WEEKDAY_LETTERS = ["S", "T", "Q", "Q", "S", "S", "D"] as const;
const WEEKDAY_NAMES = [
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
  "Domingo",
] as const;

export function HabitsHomeCard() {
  const { habitos, registros, etiquetas, today, toggleRegistro } = useTasks();

  if (!today) return null;

  const activeHabitos = habitos.filter(
    (h) => h.ativo && (!h.data_fim || h.data_fim >= today),
  );

  if (activeHabitos.length === 0) return null;

  const visibleHabitos = activeHabitos.slice(0, 3);
  const hasMore = activeHabitos.length > 3;
  const weekStart = inicioDaSemana(today);
  const weekDays = WEEKDAY_LETTERS.map((letter, idx) => ({
    letter,
    name: WEEKDAY_NAMES[idx],
    iso: addDaysISO(weekStart, idx),
  }));

  return (
    <section
      aria-label="Hábitos"
      className="rounded-lg bg-surface-container-low p-4 text-on-surface"
    >
      <div className="flex items-center justify-between gap-2 pb-2">
        <h2 className="type-title-medium text-on-surface">Hábitos</h2>
        {hasMore && (
          <Link
            href="/habitos"
            className="state-layer type-label-large -mr-2 inline-flex min-h-12 items-center justify-center rounded-full px-3 text-primary"
          >
            Ver todos
          </Link>
        )}
      </div>

      <div className="divide-y divide-outline-variant">
        {visibleHabitos.map((habito) => {
          const etiqueta = habito.etiqueta_id
            ? etiquetas.find((e) => e.id === habito.etiqueta_id)
            : null;

          const contagem = contagemNaSemana(
            habito.id,
            registros,
            today,
            today,
          );
          const cumprida = metaCumprida(contagem, habito.meta_semanal);
          const streak = sequenciaDeSemanas(habito, registros, today);

          const doneSet = new Set<string>();
          for (const reg of registros) {
            if (reg.habito_id === habito.id) {
              doneSet.add(reg.data);
            }
          }

          return (
            <div key={habito.id} className="py-3 first:pt-1 last:pb-0">
              {/* Topo: título + ícone da etiqueta + sequência ao lado | "2/3" à direita */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="type-title-small truncate text-on-surface">
                    {habito.titulo}
                  </span>
                  {etiqueta && (
                    <span
                      className="shrink-0"
                      style={{
                        color: `var(--md-on-tag-${etiqueta.cor}-container)`,
                      }}
                      aria-label={etiqueta.nome}
                      title={etiqueta.nome}
                    >
                      <TagIcon name={etiqueta.icone} size={16} />
                    </span>
                  )}
                  {streak >= 1 && (
                    <span className="type-body-small inline-flex shrink-0 items-center gap-0.5 text-on-surface-variant tabular-nums">
                      <FireIcon size={14} className="shrink-0 text-primary" />
                      <span>
                        {streak === 1 ? "1 sem." : `${streak} sem.`}
                      </span>
                    </span>
                  )}
                </div>

                <span
                  className={`type-label-large inline-flex shrink-0 items-center gap-1 tabular-nums ${
                    cumprida ? "text-primary" : "text-on-surface-variant"
                  }`}
                >
                  {cumprida && (
                    <CheckIcon size={16} className="shrink-0 text-primary" />
                  )}
                  <span>
                    {contagem}/{habito.meta_semanal}
                  </span>
                </span>
              </div>

              {/* Fila dos 7 dias de segunda a domingo (S T Q Q S S D) */}
              <div className="mt-2.5 flex items-center justify-between gap-1">
                {weekDays.map((day) => {
                  const done = doneSet.has(day.iso);
                  const isToday = day.iso === today;
                  const isFuture = day.iso > today;
                  const beforeStart = day.iso < habito.data_inicio;
                  const afterEnd =
                    habito.data_fim !== null && day.iso > habito.data_fim;
                  const disabled = isFuture || beforeStart || afterEnd;

                  return (
                    <button
                      key={day.iso}
                      type="button"
                      disabled={disabled}
                      aria-pressed={done}
                      aria-label={`${habito.titulo} — ${day.name}`}
                      onClick={() => toggleRegistro(habito.id, day.iso)}
                      className={`state-layer flex size-10 shrink-0 items-center justify-center rounded-full transition-colors duration-150 motion-reduce:transition-none ${
                        done
                          ? "border-2 border-primary bg-primary text-on-primary"
                          : isToday
                            ? "border-2 border-primary bg-transparent text-primary"
                            : "border border-outline-variant bg-transparent text-on-surface-variant"
                      } ${disabled ? "pointer-events-none opacity-38" : ""}`}
                    >
                      {done ? (
                        <CheckIcon size={18} />
                      ) : (
                        <span className="type-label-medium">{day.letter}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
