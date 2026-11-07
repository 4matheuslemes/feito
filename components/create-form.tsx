"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DAY_LETTERS,
  DAY_NAMES,
  MAX_ITEMS_PER_ENTRY,
  formatShortBR,
  formatWithWeekdayBR,
  generateWeeklyDates,
  isValidISODate,
  todayISO,
} from "@/lib/dates";
import { createClient } from "@/lib/supabase/client";
import type { InterpretedItem, ItemKind } from "@/lib/types";

type Draft = {
  key: string;
  titulo: string;
  tipo: ItemKind;
  data: string;
  dias: number[];
  inicio: string;
  fim: string;
};

type Phase = "input" | "preview";

const GENERIC_ERROR = "Não foi possível interpretar agora.";

function newKey(): string {
  return crypto.randomUUID();
}

function blankDraft(today: string): Draft {
  return {
    key: newKey(),
    titulo: "",
    tipo: "unica",
    data: today,
    dias: [],
    inicio: today,
    fim: "",
  };
}

function fromInterpreted(item: InterpretedItem, today: string): Draft {
  if (item.tipo === "unica") {
    return { ...blankDraft(today), titulo: item.titulo, data: item.data };
  }
  return {
    key: newKey(),
    titulo: item.titulo,
    tipo: "semanal",
    data: today,
    dias: item.dias_da_semana,
    inicio: item.data_inicio,
    fim: item.data_fim,
  };
}

/** Datas que o rascunho vai gerar, ou a mensagem do que falta corrigir. */
function computeDates(draft: Draft): { dates: string[]; error: string | null } {
  if (draft.titulo.trim() === "") {
    return { dates: [], error: "Informe o título." };
  }
  if (draft.tipo === "unica") {
    return isValidISODate(draft.data)
      ? { dates: [draft.data], error: null }
      : { dates: [], error: "Informe a data." };
  }
  if (draft.dias.length === 0) {
    return { dates: [], error: "Selecione ao menos um dia da semana." };
  }
  if (!isValidISODate(draft.inicio)) {
    return { dates: [], error: "Informe a data inicial." };
  }
  if (!isValidISODate(draft.fim)) {
    return { dates: [], error: "Informe a data final." };
  }
  if (draft.fim < draft.inicio) {
    return {
      dates: [],
      error: "A data final deve ser igual ou posterior à inicial.",
    };
  }
  const dates = generateWeeklyDates(draft.inicio, draft.fim, draft.dias);
  if (dates.length > MAX_ITEMS_PER_ENTRY) {
    return {
      dates: [],
      error: `Isso geraria mais de ${MAX_ITEMS_PER_ENTRY} itens. Escolha uma data final mais próxima.`,
    };
  }
  if (dates.length === 0) {
    return {
      dates: [],
      error: "Nenhuma data no período corresponde aos dias escolhidos.",
    };
  }
  return { dates, error: null };
}

function summarize(dates: string[]): string {
  if (dates.length === 1) {
    return `Será criado 1 item, em ${formatShortBR(dates[0])}`;
  }
  return `Serão criados ${dates.length} itens, de ${formatShortBR(dates[0])} a ${formatShortBR(dates[dates.length - 1])}`;
}

const inputClass =
  "min-h-11 w-full rounded-sq border border-line bg-bg px-3 text-base text-fg placeholder:text-muted";

export function CreateForm() {
  const router = useRouter();

  const [phase, setPhase] = useState<Phase>("input");
  const [text, setText] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [interpreting, setInterpreting] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const computed = useMemo(() => drafts.map(computeDates), [drafts]);
  const allDates = useMemo(
    () => computed.flatMap((entry) => entry.dates).sort(),
    [computed],
  );
  const hasError = computed.some((entry) => entry.error !== null);
  const canSave = drafts.length > 0 && !hasError && !saving;

  function updateDraft(key: string, patch: Partial<Draft>) {
    setDrafts((list) =>
      list.map((draft) => (draft.key === key ? { ...draft, ...patch } : draft)),
    );
  }

  function toggleDay(draft: Draft, day: number) {
    const dias = draft.dias.includes(day)
      ? draft.dias.filter((d) => d !== day)
      : [...draft.dias, day].sort((a, b) => a - b);
    updateDraft(draft.key, { dias });
  }

  function openManual(message: string | null) {
    setAiError(message);
    setDrafts([blankDraft(todayISO())]);
    setPhase("preview");
  }

  async function interpret() {
    const trimmed = text.trim();
    if (!trimmed || interpreting) return;
    setInterpreting(true);
    setAiError(null);
    setSaveError(null);
    try {
      const response = await fetch("/api/interpretar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto: trimmed, hoje: todayISO() }),
      });
      const data: unknown = await response.json().catch(() => null);
      const items = (data as { itens?: InterpretedItem[] } | null)?.itens;
      if (response.ok && Array.isArray(items) && items.length > 0) {
        const today = todayISO();
        setDrafts(items.map((item) => fromInterpreted(item, today)));
        setPhase("preview");
      } else {
        const message = (data as { error?: string } | null)?.error;
        openManual(message ?? GENERIC_ERROR);
      }
    } catch {
      openManual(GENERIC_ERROR);
    } finally {
      setInterpreting(false);
    }
  }

  async function save() {
    if (!canSave) return;
    setSaving(true);
    setSaveError(null);
    const rows: { titulo: string; data: string; feito: boolean; serie_id: string | null }[] = [];
    drafts.forEach((draft, index) => {
      const titulo = draft.titulo.trim();
      if (draft.tipo === "unica") {
        rows.push({ titulo, data: draft.data, feito: false, serie_id: null });
        return;
      }
      const serieId = crypto.randomUUID();
      computed[index].dates.forEach((date) =>
        rows.push({ titulo, data: date, feito: false, serie_id: serieId }),
      );
    });
    const { error } = await createClient().from("tarefas").insert(rows);
    if (error) {
      setSaveError("Não foi possível salvar. Tente novamente.");
      setSaving(false);
      return;
    }
    router.push("/");
    router.refresh();
  }

  function startOver() {
    setPhase("input");
    setDrafts([]);
    setAiError(null);
    setSaveError(null);
  }

  return (
    <div>
      <h1 className="mb-4 text-2xl font-semibold">Criar</h1>

      {phase === "input" && (
        <section>
          <label htmlFor="texto" className="mb-2 block text-sm text-muted">
            O que você precisa fazer?
          </label>
          <textarea
            id="texto"
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={500}
            rows={5}
            placeholder="Ex.: exercício 3x por semana até 31/12, pagar a conta de luz dia 10"
            className="w-full rounded-sq border border-line bg-surface p-3 text-base text-fg placeholder:text-muted"
          />
          <div className="mt-1 flex justify-between gap-4 text-xs text-muted">
            <p>
              Evite dados sensíveis (números de conta, saldos, documentos). Na
              faixa gratuita, o Google pode usar os textos enviados à IA para
              melhorar seus produtos.
            </p>
            <span className="shrink-0">{text.length}/500</span>
          </div>
          <button
            type="button"
            onClick={interpret}
            disabled={interpreting || text.trim() === ""}
            className="mt-4 min-h-12 w-full rounded-sq bg-accent px-4 text-base font-semibold text-bg disabled:opacity-50"
          >
            {interpreting ? "Interpretando…" : "Interpretar"}
          </button>
        </section>
      )}

      {phase === "preview" && (
        <section>
          {aiError && (
            <div
              role="alert"
              className="mb-4 rounded-sq border border-danger bg-surface p-3 text-sm"
            >
              <p className="font-semibold">Não foi possível interpretar agora</p>
              {aiError !== GENERIC_ERROR && (
                <p className="mt-1 text-muted">{aiError}</p>
              )}
              <p className="mt-1 text-muted">
                Preencha manualmente: título, dias e data final.
              </p>
            </div>
          )}

          {drafts.length === 0 && (
            <p className="mb-4 rounded-sq border border-line bg-surface px-4 py-6 text-center text-muted">
              Nenhum item. Adicione um item ou comece de novo.
            </p>
          )}

          <ul className="space-y-4">
            {drafts.map((draft, index) => {
              const { dates, error } = computed[index];
              return (
                <li
                  key={draft.key}
                  className="rounded-sq border border-line bg-surface p-3"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm text-muted">Item {index + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDrafts((list) => list.filter((d) => d.key !== draft.key))
                      }
                      className="min-h-11 px-2 text-sm text-danger"
                    >
                      Remover
                    </button>
                  </div>

                  <label className="mb-1 block text-xs text-muted" htmlFor={`t-${draft.key}`}>
                    Título
                  </label>
                  <input
                    id={`t-${draft.key}`}
                    type="text"
                    value={draft.titulo}
                    maxLength={200}
                    onChange={(event) =>
                      updateDraft(draft.key, { titulo: event.target.value })
                    }
                    className={inputClass}
                  />

                  <div className="mt-3 grid grid-cols-2" role="group" aria-label="Tipo">
                    {(["unica", "semanal"] as const).map((kind) => (
                      <button
                        key={kind}
                        type="button"
                        aria-pressed={draft.tipo === kind}
                        onClick={() => updateDraft(draft.key, { tipo: kind })}
                        className={`min-h-11 border text-sm ${
                          draft.tipo === kind
                            ? "border-accent bg-accent font-semibold text-bg"
                            : "border-line bg-bg text-fg"
                        } ${kind === "unica" ? "rounded-l-sq" : "rounded-r-sq"}`}
                      >
                        {kind === "unica" ? "Única" : "Semanal"}
                      </button>
                    ))}
                  </div>

                  {draft.tipo === "unica" ? (
                    <div className="mt-3">
                      <label className="mb-1 block text-xs text-muted" htmlFor={`d-${draft.key}`}>
                        Data
                      </label>
                      <input
                        id={`d-${draft.key}`}
                        type="date"
                        value={draft.data}
                        onChange={(event) =>
                          updateDraft(draft.key, { data: event.target.value })
                        }
                        className={inputClass}
                      />
                    </div>
                  ) : (
                    <div className="mt-3 space-y-3">
                      <div>
                        <p className="mb-1 text-xs text-muted">Dias da semana</p>
                        <div className="grid grid-cols-7 gap-1">
                          {DAY_LETTERS.map((letter, day) => (
                            <button
                              key={day}
                              type="button"
                              aria-pressed={draft.dias.includes(day)}
                              aria-label={DAY_NAMES[day]}
                              onClick={() => toggleDay(draft, day)}
                              className={`aspect-square min-h-11 rounded-sq border text-sm font-semibold ${
                                draft.dias.includes(day)
                                  ? "border-accent bg-accent text-bg"
                                  : "border-line bg-bg text-fg"
                              }`}
                            >
                              {letter}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="mb-1 block text-xs text-muted" htmlFor={`i-${draft.key}`}>
                            Data inicial
                          </label>
                          <input
                            id={`i-${draft.key}`}
                            type="date"
                            value={draft.inicio}
                            onChange={(event) =>
                              updateDraft(draft.key, { inicio: event.target.value })
                            }
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs text-muted" htmlFor={`f-${draft.key}`}>
                            Data final
                          </label>
                          <input
                            id={`f-${draft.key}`}
                            type="date"
                            value={draft.fim}
                            onChange={(event) =>
                              updateDraft(draft.key, { fim: event.target.value })
                            }
                            className={inputClass}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {error ? (
                    <p className="mt-3 text-sm text-danger">{error}</p>
                  ) : (
                    <div className="mt-3">
                      <p className="text-sm text-accent">{summarize(dates)}</p>
                      {dates.length > 1 && (
                        <details className="mt-1">
                          <summary className="flex min-h-11 cursor-pointer items-center text-sm text-muted">
                            Ver datas
                          </summary>
                          <ul className="flex max-h-48 flex-wrap gap-x-3 gap-y-1 overflow-y-auto text-xs text-muted">
                            {dates.map((date) => (
                              <li key={date}>{formatWithWeekdayBR(date)}</li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <button
            type="button"
            onClick={() => setDrafts((list) => [...list, blankDraft(todayISO())])}
            className="mt-4 min-h-11 w-full rounded-sq border border-line bg-surface px-4 text-sm"
          >
            Adicionar item
          </button>

          {allDates.length > 0 && !hasError && (
            <p className="mt-4 text-sm text-muted">Total: {summarize(allDates)}.</p>
          )}
          {saveError && (
            <p role="alert" className="mt-3 text-sm text-danger">
              {saveError}
            </p>
          )}

          <button
            type="button"
            onClick={save}
            disabled={!canSave}
            className="mt-4 min-h-12 w-full rounded-sq bg-accent px-4 text-base font-semibold text-bg disabled:opacity-50"
          >
            {saving ? "Salvando…" : "Confirmar e salvar"}
          </button>
          <button
            type="button"
            onClick={startOver}
            disabled={saving}
            className="mt-2 min-h-11 w-full text-sm text-muted"
          >
            Voltar e editar o texto
          </button>
        </section>
      )}
    </div>
  );
}

