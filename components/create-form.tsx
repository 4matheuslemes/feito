"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AddIcon, CheckIcon, ExpandMoreIcon } from "@/components/icons";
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

function M3Spinner() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-6 animate-spin text-primary"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="42 18"
      />
    </svg>
  );
}

const outlinedDateInputClass =
  "peer type-body-large h-14 w-full rounded-xs border border-outline bg-transparent px-4 text-on-surface tabular-nums focus:border-2 focus:border-primary focus:px-[15px] focus:outline-none";

const floatedCardLabelClass =
  "type-body-small pointer-events-none absolute -top-2 left-3 bg-surface-container-low px-1 text-on-surface-variant transition-colors duration-150 peer-focus:text-primary";

export function CreateForm() {
  const pathname = usePathname();
  const [sessionKey, setSessionKey] = useState(0);

  const resetSession = useCallback(() => {
    setSessionKey((prev) => prev + 1);
  }, []);

  useEffect(() => {
    return () => {
      setSessionKey((prev) => prev + 1);
    };
  }, [pathname]);

  return <CreateFormContent key={sessionKey} onSaved={resetSession} />;
}

function CreateFormContent({ onSaved }: { onSaved: () => void }) {
  const router = useRouter();

  const [phase, setPhase] = useState<Phase>("input");
  const [text, setText] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [interpreting, setInterpreting] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const resetAllState = useCallback(() => {
    setPhase("input");
    setText("");
    setDrafts([]);
    setInterpreting(false);
    setAiError(null);
    setSaving(false);
    setSaveError(null);
  }, []);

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
    resetAllState();
    onSaved();
    router.push("/");
    router.refresh();
  }

  function startOver() {
    resetAllState();
  }

  const textHasValue = text.length > 0;

  return (
    <div className="space-y-3">
      <header className="pb-2">
        <h1 className="type-headline-medium text-on-surface">Criar</h1>
        <p className="type-body-medium mt-0.5 text-on-surface-variant">
          Escreva o que precisa fazer e confira antes de salvar.
        </p>
      </header>

      {phase === "input" && (
        <section className="rounded-lg bg-surface-container-low p-4 text-on-surface">
          {/* Campo de contorno de várias linhas com rótulo flutuante */}
          <div className="relative mt-1">
            <textarea
              id="texto"
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={500}
              rows={5}
              placeholder="Ex.: exercício 3x por semana até 31/12, pagar a conta de luz dia 10"
              className={`peer type-body-large w-full resize-none rounded-xs border border-outline bg-transparent px-4 py-4 text-on-surface focus:border-2 focus:border-primary focus:px-[15px] focus:py-[15px] focus:outline-none ${
                textHasValue
                  ? "placeholder:text-on-surface-variant/60"
                  : "placeholder:text-transparent focus:placeholder:text-on-surface-variant/60"
              }`}
            />
            <label
              htmlFor="texto"
              className={`pointer-events-none absolute bg-surface-container-low px-1 transition-all duration-150 ${
                textHasValue
                  ? "type-body-small -top-2 left-3 text-on-surface-variant peer-focus:text-primary"
                  : "type-body-large top-4 left-3 text-on-surface-variant peer-focus:-top-2 peer-focus:text-[12px] peer-focus:leading-4 peer-focus:tracking-[0.4px] peer-focus:text-primary"
              }`}
            >
              O que você precisa fazer?
            </label>
          </div>

          <div className="mt-1.5 flex items-start justify-between gap-4 px-4">
            <p className="type-body-small text-on-surface-variant">
              Evite dados sensíveis (números de conta, saldos, documentos). O
              texto é enviado a um serviço de IA externo para ser interpretado.
            </p>
            <span className="type-body-small shrink-0 text-on-surface-variant tabular-nums">
              {text.length}/500
            </span>
          </div>

          <div className="mt-4">
            <button
              type="button"
              onClick={interpret}
              disabled={interpreting || text.trim() === ""}
              className="flex min-h-12 w-full items-center justify-center py-1 disabled:pointer-events-none"
            >
              <span
                className={`state-layer type-label-large flex h-10 w-full items-center justify-center gap-2 rounded-full px-6 ${
                  interpreting || text.trim() === ""
                    ? "bg-on-surface/12 text-on-surface/38"
                    : "bg-primary text-on-primary"
                }`}
              >
                {interpreting ? (
                  <>
                    <M3Spinner />
                    <span>Interpretando…</span>
                  </>
                ) : (
                  <span>Interpretar</span>
                )}
              </span>
            </button>
          </div>
        </section>
      )}

      {phase === "preview" && (
        <section className="space-y-3">
          {aiError && (
            <div
              role="alert"
              className="rounded-lg bg-error-container p-4 text-on-error-container"
            >
              <p className="type-title-small">
                Não foi possível interpretar agora
              </p>
              {aiError !== GENERIC_ERROR && (
                <p className="type-body-medium mt-1">{aiError}</p>
              )}
              <p className="type-body-small mt-1">
                Preencha manualmente: título, dias e data final.
              </p>
            </div>
          )}

          {drafts.length === 0 && (
            <div className="rounded-lg bg-surface-container-low p-4 text-center">
              <p className="type-body-medium text-on-surface-variant">
                Nenhum item. Adicione um item ou comece de novo.
              </p>
            </div>
          )}

          <ul className="space-y-3">
            {drafts.map((draft, index) => {
              const { dates, error } = computed[index];
              const titleHasValue = draft.titulo.length > 0;
              return (
                <li
                  key={draft.key}
                  className="rounded-lg bg-surface-container-low p-4 text-on-surface"
                >
                  {/* Campo de contorno "Título" com rótulo flutuante */}
                  <div className="relative mt-1">
                    <input
                      id={`t-${draft.key}`}
                      type="text"
                      value={draft.titulo}
                      maxLength={200}
                      placeholder="Ex.: Treino de força"
                      onChange={(event) =>
                        updateDraft(draft.key, { titulo: event.target.value })
                      }
                      className={`peer type-body-large h-14 w-full rounded-xs border border-outline bg-transparent px-4 text-on-surface focus:border-2 focus:border-primary focus:px-[15px] focus:outline-none ${
                        titleHasValue
                          ? "placeholder:text-on-surface-variant/60"
                          : "placeholder:text-transparent focus:placeholder:text-on-surface-variant/60"
                      }`}
                    />
                    <label
                      htmlFor={`t-${draft.key}`}
                      className={`pointer-events-none absolute bg-surface-container-low px-1 transition-all duration-150 ${
                        titleHasValue
                          ? "type-body-small -top-2 left-3 text-on-surface-variant peer-focus:text-primary"
                          : "type-body-large top-4 left-3 text-on-surface-variant peer-focus:-top-2 peer-focus:text-[12px] peer-focus:leading-4 peer-focus:tracking-[0.4px] peer-focus:text-primary"
                      }`}
                    >
                      Título
                    </label>
                  </div>

                  {/* Botão segmentado "Única | Semanal" */}
                  <div
                    className="mt-3 py-1"
                    role="group"
                    aria-label="Tipo"
                  >
                    <div className="grid h-10 grid-cols-2 overflow-hidden rounded-full border border-outline">
                      {(["unica", "semanal"] as const).map((kind) => {
                        const active = draft.tipo === kind;
                        return (
                          <button
                            key={kind}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              updateDraft(draft.key, { tipo: kind })
                            }
                            className={`state-layer type-label-large flex h-10 items-center justify-center gap-2 border-r border-outline last:border-r-0 ${
                              active
                                ? "bg-secondary-container text-on-secondary-container"
                                : "bg-transparent text-on-surface"
                            }`}
                          >
                            {active && <CheckIcon size={18} />}
                            <span>{kind === "unica" ? "Única" : "Semanal"}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {draft.tipo === "unica" ? (
                    <div className="relative mt-3">
                      <input
                        id={`d-${draft.key}`}
                        type="date"
                        value={draft.data}
                        onChange={(event) =>
                          updateDraft(draft.key, { data: event.target.value })
                        }
                        className={outlinedDateInputClass}
                      />
                      <label
                        htmlFor={`d-${draft.key}`}
                        className={floatedCardLabelClass}
                      >
                        Data
                      </label>
                    </div>
                  ) : (
                    <div className="mt-3 space-y-4">
                      <div>
                        <p className="type-body-small mb-1 text-on-surface-variant">
                          Dias da semana
                        </p>
                        {/* 7 botões circulares de 40px dentro de alvo de 48px */}
                        <div className="flex items-center justify-between">
                          {DAY_LETTERS.map((letter, day) => {
                            const selected = draft.dias.includes(day);
                            return (
                              <button
                                key={day}
                                type="button"
                                aria-pressed={selected}
                                aria-label={DAY_NAMES[day]}
                                onClick={() => toggleDay(draft, day)}
                                className="flex size-12 items-center justify-center rounded-full"
                              >
                                <span
                                  className={`state-layer type-label-large flex size-10 items-center justify-center rounded-full ${
                                    selected
                                      ? "bg-primary text-on-primary"
                                      : "border border-outline-variant bg-transparent text-on-surface"
                                  }`}
                                >
                                  {letter}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="relative">
                          <input
                            id={`i-${draft.key}`}
                            type="date"
                            value={draft.inicio}
                            onChange={(event) =>
                              updateDraft(draft.key, {
                                inicio: event.target.value,
                              })
                            }
                            className={outlinedDateInputClass}
                          />
                          <label
                            htmlFor={`i-${draft.key}`}
                            className={floatedCardLabelClass}
                          >
                            Data inicial
                          </label>
                        </div>
                        <div className="relative">
                          <input
                            id={`f-${draft.key}`}
                            type="date"
                            value={draft.fim}
                            onChange={(event) =>
                              updateDraft(draft.key, {
                                fim: event.target.value,
                              })
                            }
                            className={outlinedDateInputClass}
                          />
                          <label
                            htmlFor={`f-${draft.key}`}
                            className={floatedCardLabelClass}
                          >
                            Data final
                          </label>
                        </div>
                      </div>
                    </div>
                  )}

                  {error ? (
                    <p className="type-body-small mt-3 text-error">{error}</p>
                  ) : (
                    <div className="mt-3">
                      <p className="type-body-medium text-on-surface-variant tabular-nums">
                        {summarize(dates)}
                      </p>
                      {dates.length > 1 && (
                        <details className="group mt-1">
                          <summary className="state-layer type-label-large -ml-3 inline-flex min-h-12 cursor-pointer list-none items-center gap-1 rounded-full px-3 text-primary">
                            <span>Ver datas</span>
                            <ExpandMoreIcon
                              size={20}
                              className="transition-transform duration-250 group-open:rotate-180"
                            />
                          </summary>
                          <ul className="mt-1 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto pt-1">
                            {dates.map((date) => (
                              <li
                                key={date}
                                className="type-label-medium rounded-sm border border-outline-variant px-2.5 py-1 text-on-surface-variant tabular-nums"
                              >
                                {formatWithWeekdayBR(date)}
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </div>
                  )}

                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        setDrafts((list) =>
                          list.filter((d) => d.key !== draft.key),
                        )
                      }
                      className="-mr-3 flex min-h-12 items-center justify-center py-1"
                    >
                      <span className="state-layer type-label-large flex h-10 items-center justify-center rounded-full px-3 text-primary">
                        Remover
                      </span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Cartão de resumo com o total */}
          {allDates.length > 0 && !hasError && (
            <div className="rounded-lg bg-surface-container-low p-4 text-on-surface">
              <p className="type-title-medium text-on-surface">Total</p>
              <p className="type-body-medium mt-1 text-on-surface-variant tabular-nums">
                {summarize(allDates)}.
              </p>
            </div>
          )}

          {saveError && (
            <div
              role="alert"
              className="type-body-medium flex min-h-12 items-center rounded-lg bg-error-container p-4 text-on-error-container"
            >
              {saveError}
            </div>
          )}

          <div className="flex flex-col gap-1 pt-1">
            {/* Botão tonal "Adicionar item" */}
            <button
              type="button"
              onClick={() =>
                setDrafts((list) => [...list, blankDraft(todayISO())])
              }
              className="flex min-h-12 w-full items-center justify-center py-1"
            >
              <span className="state-layer type-label-large flex h-10 w-full items-center justify-center gap-2 rounded-full bg-secondary-container px-6 text-on-secondary-container">
                <AddIcon size={20} />
                <span>Adicionar item</span>
              </span>
            </button>

            {/* Botão de texto "Voltar e editar o texto" */}
            <button
              type="button"
              onClick={startOver}
              disabled={saving}
              className="flex min-h-12 w-full items-center justify-center py-1 disabled:pointer-events-none"
            >
              <span
                className={`state-layer type-label-large flex h-10 w-full items-center justify-center rounded-full px-6 ${
                  saving ? "text-on-surface/38" : "text-primary"
                }`}
              >
                Voltar e editar o texto
              </span>
            </button>

            {/* "Confirmar e salvar" como botão preenchido de largura total no fim do conteúdo (não fixo) */}
            <button
              type="button"
              onClick={save}
              disabled={!canSave}
              className="flex min-h-12 w-full items-center justify-center py-1 disabled:pointer-events-none"
            >
              <span
                className={`state-layer type-label-large flex h-10 w-full items-center justify-center gap-2 rounded-full px-6 ${
                  !canSave
                    ? "bg-on-surface/12 text-on-surface/38"
                    : "bg-primary text-on-primary"
                }`}
              >
                {saving ? (
                  <>
                    <M3Spinner />
                    <span>Salvando…</span>
                  </>
                ) : (
                  <span>Confirmar e salvar</span>
                )}
              </span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
