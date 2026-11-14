"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AddIcon, CheckIcon, ExpandMoreIcon } from "@/components/icons";
import { EtiquetaSelectField } from "@/components/etiqueta-select-field";
import {
  PlanSelectField,
  ValueTypeSegmented,
} from "@/components/edit-task-sheet";
import { usePrivacy } from "@/components/privacy-provider";
import { TextField } from "@/components/text-field";
import { useTasksActions, useTasksState } from "@/components/tasks-provider";
import {
  DAY_LETTERS,
  DAY_NAMES,
  MAX_ITEMS_PER_ENTRY,
  formatShortBR,
  formatWithWeekdayBR,
  generateWeeklyDates,
  isValidISODate,
  parseISODate,
  todayISO,
} from "@/lib/dates";
import { parseMoney } from "@/lib/money";
import { mapTaskRow } from "@/lib/plans";
import { proximaOcorrenciaMensal } from "@/lib/recurrence";
import { createClient } from "@/lib/supabase/client";
import type { InterpretedItem, ItemKind, TipoValor } from "@/lib/types";

type Draft = {
  key: string;
  titulo: string;
  tipo: ItemKind;
  data: string;
  dias: number[];
  inicio: string;
  fim: string;
  metaSemanal: number;
  diaDoMes: number;
  valor: string;
  tipoValor: TipoValor;
  planoId: string;
  etiquetaId: string;
  aiSuggestedEtiqueta?: boolean;
  aiSuggestedValor?: boolean;
  aiSuggestedTipoValor?: boolean;
  aiSuggestedMeta?: boolean;
  aiSuggestedDiaDoMes?: boolean;
  aiSuggestedFim?: boolean;
};

type Phase = "input" | "preview";

const GENERIC_ERROR = "Não foi possível interpretar agora.";

function newKey(): string {
  return crypto.randomUUID();
}

function normalizeString(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function formatSuggestedMoney(valor: number | null | undefined): string {
  if (
    valor === null ||
    valor === undefined ||
    !Number.isFinite(valor) ||
    valor <= 0
  ) {
    return "";
  }
  return valor.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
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
    metaSemanal: 3,
    diaDoMes: parseISODate(today).getDate(),
    valor: "",
    tipoValor: "saida",
    planoId: "",
    etiquetaId: "",
    aiSuggestedEtiqueta: false,
    aiSuggestedValor: false,
    aiSuggestedTipoValor: false,
    aiSuggestedMeta: false,
    aiSuggestedDiaDoMes: false,
    aiSuggestedFim: false,
  };
}

function fromInterpreted(
  item: InterpretedItem,
  today: string,
  etiquetas: readonly import("@/lib/types").Etiqueta[],
): Draft {
  let matchedEtiquetaId = "";
  if (item.etiqueta) {
    const target = normalizeString(item.etiqueta);
    const found = etiquetas.find((e) => normalizeString(e.nome) === target);
    if (found) {
      matchedEtiquetaId = found.id;
    }
  }

  const aiSuggestedEtiqueta = Boolean(matchedEtiquetaId);
  const defaultDiaDoMes = parseISODate(today).getDate();

  if (item.tipo === "habito") {
    const meta = Math.max(1, Math.min(7, Math.round(item.meta_semanal || 3)));
    const fim = item.data_fim ?? "";
    return {
      key: newKey(),
      titulo: item.titulo,
      tipo: "habito",
      data: today,
      dias: [],
      inicio: today,
      fim,
      metaSemanal: meta,
      diaDoMes: defaultDiaDoMes,
      valor: "",
      tipoValor: "saida",
      planoId: "",
      etiquetaId: matchedEtiquetaId,
      aiSuggestedEtiqueta,
      aiSuggestedValor: false,
      aiSuggestedTipoValor: false,
      aiSuggestedMeta: true,
      aiSuggestedDiaDoMes: false,
      aiSuggestedFim: Boolean(fim),
    };
  }

  const hasValor =
    typeof item.valor === "number" &&
    Number.isFinite(item.valor) &&
    item.valor > 0;
  const valorStr = hasValor ? formatSuggestedMoney(item.valor) : "";
  const tipoValor: TipoValor = item.fluxo ?? "saida";

  const aiSuggestedValor = hasValor;
  const aiSuggestedTipoValor =
    hasValor && item.fluxo !== null && item.fluxo !== undefined;

  if (item.tipo === "mensal") {
    const dia = Math.max(
      1,
      Math.min(31, Math.round(item.dia_do_mes || defaultDiaDoMes)),
    );
    const fim = item.data_fim ?? "";
    return {
      key: newKey(),
      titulo: item.titulo,
      tipo: "mensal",
      data: today,
      dias: [],
      inicio: today,
      fim,
      metaSemanal: 3,
      diaDoMes: dia,
      valor: valorStr,
      tipoValor,
      planoId: "",
      etiquetaId: matchedEtiquetaId,
      aiSuggestedEtiqueta,
      aiSuggestedValor,
      aiSuggestedTipoValor,
      aiSuggestedMeta: false,
      aiSuggestedDiaDoMes: true,
      aiSuggestedFim: Boolean(fim),
    };
  }

  if (item.tipo === "unica") {
    return {
      key: newKey(),
      titulo: item.titulo,
      tipo: "unica",
      data: item.data,
      dias: [],
      inicio: today,
      fim: "",
      metaSemanal: 3,
      diaDoMes: isValidISODate(item.data)
        ? parseISODate(item.data).getDate()
        : defaultDiaDoMes,
      valor: valorStr,
      tipoValor,
      planoId: "",
      etiquetaId: matchedEtiquetaId,
      aiSuggestedEtiqueta,
      aiSuggestedValor,
      aiSuggestedTipoValor,
      aiSuggestedMeta: false,
      aiSuggestedDiaDoMes: false,
      aiSuggestedFim: false,
    };
  }
  return {
    key: newKey(),
    titulo: item.titulo,
    tipo: "semanal",
    data: today,
    dias: item.dias_da_semana,
    inicio: item.data_inicio,
    fim: item.data_fim,
    metaSemanal: 3,
    diaDoMes: defaultDiaDoMes,
    valor: valorStr,
    tipoValor,
    planoId: "",
    etiquetaId: matchedEtiquetaId,
    aiSuggestedEtiqueta,
    aiSuggestedValor,
    aiSuggestedTipoValor,
    aiSuggestedMeta: false,
    aiSuggestedDiaDoMes: false,
    aiSuggestedFim: false,
  };
}

/** Datas que o rascunho vai gerar, ou a mensagem do que falta corrigir. */
function computeDates(draft: Draft): { dates: string[]; error: string | null } {
  if (draft.titulo.trim() === "") {
    return { dates: [], error: "Informe o título." };
  }
  if (draft.tipo === "habito") {
    if (draft.metaSemanal < 1 || draft.metaSemanal > 7) {
      return { dates: [], error: "A meta semanal deve ser entre 1 e 7." };
    }
    if (draft.fim.trim() !== "") {
      if (!isValidISODate(draft.fim)) {
        return { dates: [], error: "Informe uma data final válida." };
      }
      if (draft.fim < todayISO()) {
        return {
          dates: [],
          error: "A data final deve ser igual ou posterior a hoje.",
        };
      }
    }
    return { dates: [], error: null };
  }
  if (draft.tipo === "mensal") {
    if (draft.diaDoMes < 1 || draft.diaDoMes > 31) {
      return { dates: [], error: "O dia do mês deve ser entre 1 e 31." };
    }
    if (draft.fim.trim() !== "") {
      if (!isValidISODate(draft.fim)) {
        return { dates: [], error: "Informe uma data final válida." };
      }
      if (draft.fim < todayISO()) {
        return {
          dates: [],
          error: "A data final deve ser igual ou posterior a hoje.",
        };
      }
    }
    if (draft.valor.trim() !== "") {
      const parsedValor = parseMoney(draft.valor);
      if (parsedValor === null || parsedValor <= 0) {
        return { dates: [], error: "Informe um valor válido." };
      }
    }
    return { dates: [], error: null };
  }
  if (draft.tipo === "unica") {
    if (!isValidISODate(draft.data)) {
      return { dates: [], error: "Informe a data." };
    }
    if (draft.valor.trim() !== "") {
      const parsedValor = parseMoney(draft.valor);
      if (parsedValor === null || parsedValor <= 0) {
        return { dates: [], error: "Informe um valor válido." };
      }
    }
    return { dates: [draft.data], error: null };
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
  if (draft.valor.trim() !== "") {
    const parsedValor = parseMoney(draft.valor);
    if (parsedValor === null || parsedValor <= 0) {
      return { dates: [], error: "Informe um valor válido." };
    }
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
  const { plans, etiquetas } = useTasksState();
  const { addMany, addHabito, addRecorrencia, refetch } = useTasksActions();
  const { discreet } = usePrivacy();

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
  const habitCount = useMemo(
    () => drafts.filter((draft) => draft.tipo === "habito").length,
    [drafts],
  );
  const mensalCount = useMemo(
    () => drafts.filter((draft) => draft.tipo === "mensal").length,
    [drafts],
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
      const etiquetaNames = etiquetas.map((e) => e.nome);
      const response = await fetch("/api/interpretar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          texto: trimmed,
          hoje: todayISO(),
          etiquetas: etiquetaNames,
        }),
      });
      const data: unknown = await response.json().catch(() => null);
      const items = (data as { itens?: InterpretedItem[] } | null)?.itens;
      if (response.ok && Array.isArray(items) && items.length > 0) {
        const today = todayISO();
        setDrafts(items.map((item) => fromInterpreted(item, today, etiquetas)));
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
    const today = todayISO();
    const rows: {
      titulo: string;
      data: string;
      feito: boolean;
      serie_id: string | null;
      valor: number | null;
      tipo: TipoValor | null;
      plano_id: string | null;
      etiqueta_id: string | null;
    }[] = [];
    const habitDrafts: Draft[] = [];
    const mensalDrafts: Draft[] = [];

    drafts.forEach((draft, index) => {
      if (draft.tipo === "habito") {
        habitDrafts.push(draft);
        return;
      }
      if (draft.tipo === "mensal") {
        mensalDrafts.push(draft);
        return;
      }
      const titulo = draft.titulo.trim();
      const rawValor = draft.valor.trim();
      const parsedValor = rawValor === "" ? null : parseMoney(rawValor);
      const valor =
        parsedValor !== null && parsedValor > 0 ? parsedValor : null;
      const tipo: TipoValor | null = valor !== null ? draft.tipoValor : null;
      const plano_id = draft.planoId || null;
      const etiqueta_id = draft.etiquetaId || null;

      if (draft.tipo === "unica") {
        rows.push({
          titulo,
          data: draft.data,
          feito: false,
          serie_id: null,
          valor,
          tipo,
          plano_id,
          etiqueta_id,
        });
        return;
      }
      const serieId = crypto.randomUUID();
      computed[index].dates.forEach((date) =>
        rows.push({
          titulo,
          data: date,
          feito: false,
          serie_id: serieId,
          valor,
          tipo,
          plano_id,
          etiqueta_id,
        }),
      );
    });

    if (rows.length > 0) {
      // Grava direto no Supabase e recebe as linhas criadas para o store (sem refresh da página).
      const { data, error } = await createClient()
        .from("tarefas")
        .insert(rows)
        .select();
      if (error) {
        setSaveError("Não foi possível salvar. Tente novamente.");
        setSaving(false);
        return;
      }
      const created = (data ?? []).map((row) =>
        mapTaskRow(row as Record<string, unknown>),
      );
      addMany(created);
      if (created.length < rows.length) void refetch();
    }

    habitDrafts.forEach((draft) => {
      addHabito({
        titulo: draft.titulo.trim(),
        meta_semanal: draft.metaSemanal,
        data_inicio: today,
        data_fim: draft.fim.trim() === "" ? null : draft.fim.trim(),
        etiqueta_id: draft.etiquetaId || null,
        ativo: true,
      });
    });

    mensalDrafts.forEach((draft) => {
      const rawValor = draft.valor.trim();
      const parsedValor = rawValor === "" ? null : parseMoney(rawValor);
      const valor =
        parsedValor !== null && parsedValor > 0 ? parsedValor : null;
      const tipo: TipoValor | null = valor !== null ? draft.tipoValor : null;

      addRecorrencia({
        titulo: draft.titulo.trim(),
        dia_do_mes: draft.diaDoMes,
        valor,
        tipo,
        plano_id: draft.planoId || null,
        etiqueta_id: draft.etiquetaId || null,
        data_inicio: today,
        data_fim: draft.fim.trim() === "" ? null : draft.fim.trim(),
        ativo: true,
      });
    });

    resetAllState();
    onSaved();
    router.push("/");
  }

  function startOver() {
    resetAllState();
  }

  const totalSummaryText = useMemo(() => {
    const parts: string[] = [];
    if (allDates.length > 0) {
      parts.push(summarize(allDates));
    }
    if (habitCount > 0) {
      const habitLabel =
        habitCount === 1
          ? parts.length > 0
            ? "1 hábito"
            : "Será criado 1 hábito"
          : parts.length > 0
            ? `${habitCount} hábitos`
            : `Serão criados ${habitCount} hábitos`;
      parts.push(habitLabel);
    }
    if (mensalCount > 0) {
      const mensalLabel =
        mensalCount === 1
          ? parts.length > 0
            ? "1 conta mensal"
            : "Será criada 1 conta mensal"
          : parts.length > 0
            ? `${mensalCount} contas mensais`
            : `Serão criadas ${mensalCount} contas mensais`;
      parts.push(mensalLabel);
    }
    return parts.length > 0 ? `${parts.join(" e ")}.` : "";
  }, [allDates, habitCount, mensalCount]);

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
          <TextField
            id="texto"
            multiline
            rows={5}
            label="O que você precisa fazer?"
            placeholder="Ex.: exercício 3x por semana até 31/12, pagar a conta de luz dia 10"
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={500}
            showCount
            supportingText="Evite dados sensíveis (números de conta, saldos, documentos). O texto é enviado a um serviço de IA externo para ser interpretado."
          />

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
              const nextMensalDate =
                draft.tipo === "mensal"
                  ? proximaOcorrenciaMensal(
                      {
                        dia_do_mes: draft.diaDoMes,
                        data_inicio: todayISO(),
                        data_fim:
                          draft.fim.trim() !== "" && isValidISODate(draft.fim)
                            ? draft.fim.trim()
                            : null,
                      },
                      todayISO(),
                    )
                  : null;

              return (
                <li
                  key={draft.key}
                  className="rounded-lg bg-surface-container-low p-4 text-on-surface"
                >
                  <TextField
                    id={`t-${draft.key}`}
                    label="Título"
                    placeholder="Ex.: Treino de força"
                    value={draft.titulo}
                    maxLength={200}
                    error={draft.titulo.trim() === ""}
                    onChange={(event) =>
                      updateDraft(draft.key, { titulo: event.target.value })
                    }
                  />

                  {/* Botão segmentado "Única | Semanal | Hábito | Mensal" (grade 2x2 no celular) */}
                  <div
                    className="mt-3 py-1"
                    role="group"
                    aria-label="Tipo"
                  >
                    <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-outline sm:grid-cols-4 sm:rounded-full">
                      {(["unica", "semanal", "habito", "mensal"] as const).map(
                        (kind, kindIdx) => {
                          const active = draft.tipo === kind;
                          const label =
                            kind === "unica"
                              ? "Única"
                              : kind === "semanal"
                                ? "Semanal"
                                : kind === "habito"
                                  ? "Hábito"
                                  : "Mensal";
                          const cellBorderClass =
                            kindIdx === 0
                              ? "border-r border-b border-outline sm:border-b-0"
                              : kindIdx === 1
                                ? "border-b border-outline sm:border-r sm:border-b-0"
                                : kindIdx === 2
                                  ? "border-r border-outline"
                                  : "";
                          return (
                            <button
                              key={kind}
                              type="button"
                              aria-pressed={active}
                              onClick={() =>
                                updateDraft(draft.key, { tipo: kind })
                              }
                              className={`state-layer type-label-large flex h-10 items-center justify-center gap-1.5 px-2 ${cellBorderClass} ${
                                active
                                  ? "bg-secondary-container text-on-secondary-container"
                                  : "bg-transparent text-on-surface"
                              }`}
                            >
                              {active && <CheckIcon size={18} />}
                              <span>{label}</span>
                            </button>
                          );
                        },
                      )}
                    </div>
                  </div>

                  {draft.tipo === "habito" ? (
                    <div className="mt-3 space-y-3">
                      <div>
                        <p className="type-body-small mb-1 text-on-surface-variant">
                          Meta por semana
                        </p>
                        <div className="flex h-14 items-center justify-between rounded-xs border border-outline px-2">
                          <button
                            type="button"
                            aria-label="Diminuir meta semanal"
                            disabled={draft.metaSemanal <= 1}
                            onClick={() =>
                              updateDraft(draft.key, {
                                metaSemanal: Math.max(1, draft.metaSemanal - 1),
                                aiSuggestedMeta: false,
                              })
                            }
                            className="state-layer type-title-large flex size-12 items-center justify-center rounded-full text-primary disabled:pointer-events-none disabled:text-on-surface/38"
                          >
                            −
                          </button>
                          <span
                            aria-live="polite"
                            className="type-title-medium text-on-surface tabular-nums"
                          >
                            {draft.metaSemanal}x por semana
                          </span>
                          <button
                            type="button"
                            aria-label="Aumentar meta semanal"
                            disabled={draft.metaSemanal >= 7}
                            onClick={() =>
                              updateDraft(draft.key, {
                                metaSemanal: Math.min(7, draft.metaSemanal + 1),
                                aiSuggestedMeta: false,
                              })
                            }
                            className="state-layer type-title-large flex size-12 items-center justify-center rounded-full text-primary disabled:pointer-events-none disabled:text-on-surface/38"
                          >
                            +
                          </button>
                        </div>
                        {draft.aiSuggestedMeta && (
                          <p className="type-body-small mt-1 px-4 text-on-surface-variant">
                            Sugerido pela IA
                          </p>
                        )}
                      </div>

                      <TextField
                        id={`hf-${draft.key}`}
                        type="date"
                        label="Data final (opcional)"
                        value={draft.fim}
                        supportingText={
                          draft.aiSuggestedFim ? "Sugerido pela IA" : undefined
                        }
                        error={
                          draft.fim.trim() !== "" &&
                          (!isValidISODate(draft.fim) ||
                            draft.fim < todayISO())
                        }
                        onChange={(event) =>
                          updateDraft(draft.key, {
                            fim: event.target.value,
                            aiSuggestedFim: false,
                          })
                        }
                      />
                    </div>
                  ) : draft.tipo === "mensal" ? (
                    <div className="mt-3 space-y-3">
                      <div>
                        <p className="type-body-small mb-1 text-on-surface-variant">
                          Dia do mês
                        </p>
                        <div className="flex h-14 items-center justify-between rounded-xs border border-outline px-2">
                          <button
                            type="button"
                            aria-label="Diminuir dia do mês"
                            disabled={draft.diaDoMes <= 1}
                            onClick={() =>
                              updateDraft(draft.key, {
                                diaDoMes: Math.max(1, draft.diaDoMes - 1),
                                aiSuggestedDiaDoMes: false,
                              })
                            }
                            className="state-layer type-title-large flex size-12 items-center justify-center rounded-full text-primary disabled:pointer-events-none disabled:text-on-surface/38"
                          >
                            −
                          </button>
                          <span
                            aria-live="polite"
                            className="type-title-medium text-on-surface tabular-nums"
                          >
                            Todo dia {draft.diaDoMes}
                          </span>
                          <button
                            type="button"
                            aria-label="Aumentar dia do mês"
                            disabled={draft.diaDoMes >= 31}
                            onClick={() =>
                              updateDraft(draft.key, {
                                diaDoMes: Math.min(31, draft.diaDoMes + 1),
                                aiSuggestedDiaDoMes: false,
                              })
                            }
                            className="state-layer type-title-large flex size-12 items-center justify-center rounded-full text-primary disabled:pointer-events-none disabled:text-on-surface/38"
                          >
                            +
                          </button>
                        </div>
                        {draft.aiSuggestedDiaDoMes && (
                          <p className="type-body-small mt-1 px-4 text-on-surface-variant">
                            Sugerido pela IA
                          </p>
                        )}
                      </div>

                      <TextField
                        id={`mf-${draft.key}`}
                        type="date"
                        label="Data final (opcional)"
                        value={draft.fim}
                        supportingText={
                          draft.aiSuggestedFim ? "Sugerido pela IA" : undefined
                        }
                        error={
                          draft.fim.trim() !== "" &&
                          (!isValidISODate(draft.fim) ||
                            draft.fim < todayISO())
                        }
                        onChange={(event) =>
                          updateDraft(draft.key, {
                            fim: event.target.value,
                            aiSuggestedFim: false,
                          })
                        }
                      />
                    </div>
                  ) : draft.tipo === "unica" ? (
                    <TextField
                      id={`d-${draft.key}`}
                      type="date"
                      label="Data"
                      value={draft.data}
                      error={!isValidISODate(draft.data)}
                      onChange={(event) =>
                        updateDraft(draft.key, { data: event.target.value })
                      }
                      className="mt-3"
                    />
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
                        <TextField
                          id={`i-${draft.key}`}
                          type="date"
                          label="Data inicial"
                          value={draft.inicio}
                          error={!isValidISODate(draft.inicio)}
                          onChange={(event) =>
                            updateDraft(draft.key, {
                              inicio: event.target.value,
                            })
                          }
                        />
                        <TextField
                          id={`f-${draft.key}`}
                          type="date"
                          label="Data final"
                          value={draft.fim}
                          error={
                            !isValidISODate(draft.fim) ||
                            (isValidISODate(draft.inicio) &&
                              draft.fim < draft.inicio)
                          }
                          onChange={(event) =>
                            updateDraft(draft.key, {
                              fim: event.target.value,
                            })
                          }
                        />
                      </div>
                    </div>
                  )}

                  {draft.tipo !== "habito" && (
                    <>
                      <TextField
                        id={`v-${draft.key}`}
                        label="Valor"
                        prefix="R$"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={draft.valor}
                        supportingText={
                          draft.aiSuggestedValor
                            ? "Sugerido pela IA"
                            : discreet
                              ? "Valores escondidos na tela"
                              : undefined
                        }
                        error={
                          draft.valor.trim() !== "" &&
                          (parseMoney(draft.valor) ?? 0) <= 0
                        }
                        onChange={(event) =>
                          updateDraft(draft.key, {
                            valor: event.target.value,
                            aiSuggestedValor: false,
                          })
                        }
                        className="mt-3"
                      />

                      {(draft.tipo === "mensal" ||
                        draft.valor.trim() !== "") && (
                        <div>
                          <ValueTypeSegmented
                            value={draft.tipoValor}
                            disabled={draft.valor.trim() === ""}
                            onChange={(next) =>
                              updateDraft(draft.key, {
                                tipoValor: next,
                                aiSuggestedTipoValor: false,
                              })
                            }
                            className="mt-2"
                          />
                          {draft.aiSuggestedTipoValor &&
                            draft.valor.trim() !== "" && (
                              <p className="type-body-small mt-0.5 px-4 text-on-surface-variant">
                                Sugerido pela IA
                              </p>
                            )}
                        </div>
                      )}

                      <PlanSelectField
                        id={`p-${draft.key}`}
                        value={draft.planoId}
                        onChange={(next) =>
                          updateDraft(draft.key, { planoId: next })
                        }
                        plans={plans}
                        className="mt-3"
                      />
                    </>
                  )}

                  <div className="mt-3">
                    <EtiquetaSelectField
                      id={`e-${draft.key}`}
                      value={draft.etiquetaId}
                      onChange={(next) =>
                        updateDraft(draft.key, {
                          etiquetaId: next,
                          aiSuggestedEtiqueta: false,
                        })
                      }
                      etiquetas={etiquetas}
                    />
                    {draft.aiSuggestedEtiqueta && (
                      <p className="type-body-small mt-1 px-4 text-on-surface-variant">
                        Sugerido pela IA
                      </p>
                    )}
                  </div>

                  {error ? (
                    <p className="type-body-small mt-3 text-error">{error}</p>
                  ) : draft.tipo === "habito" ? (
                    <div className="mt-3">
                      <p className="type-body-medium text-on-surface-variant tabular-nums">
                        Hábito: {draft.metaSemanal}x por semana
                      </p>
                    </div>
                  ) : draft.tipo === "mensal" ? (
                    <div className="mt-3">
                      <p className="type-body-medium text-on-surface-variant tabular-nums">
                        {nextMensalDate
                          ? `Todo dia ${draft.diaDoMes}, a partir de ${formatShortBR(nextMensalDate)}`
                          : `Todo dia ${draft.diaDoMes}`}
                      </p>
                    </div>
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
          {totalSummaryText !== "" && !hasError && (
            <div className="rounded-lg bg-surface-container-low p-4 text-on-surface">
              <p className="type-title-medium text-on-surface">Total</p>
              <p className="type-body-medium mt-1 text-on-surface-variant tabular-nums">
                {totalSummaryText}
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
