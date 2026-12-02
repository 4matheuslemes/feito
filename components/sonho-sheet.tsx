"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { EtiquetaSelectField } from "@/components/etiqueta-select-field";
import { AddIcon, CloseIcon } from "@/components/icons";
import { TextField } from "@/components/text-field";
import { useTasks } from "@/components/use-tasks";
import { isValidISODate } from "@/lib/dates";
import { parseMoney } from "@/lib/money";
import type { Sonho, SonhoEtapa } from "@/lib/types";

function formatInitialMoney(valor: number | null): string {
  if (valor === null || !Number.isFinite(valor) || valor < 0) return "";
  return valor.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function SonhoSheet({
  sonho,
  onClose,
}: {
  /** Se informado, edita o sonho existente; caso contrário, cria um novo. */
  sonho?: Sonho;
  onClose: () => void;
}) {
  const { etiquetas, addSonho, updateSonho } = useTasks();

  const isEditing = Boolean(sonho);

  const [titulo, setTitulo] = useState(sonho?.titulo ?? "");
  const [descricao, setDescricao] = useState(sonho?.descricao ?? "");
  const [valorText, setValorText] = useState(() =>
    sonho ? formatInitialMoney(sonho.valor_estimado) : "",
  );
  const [prazo, setPrazo] = useState(sonho?.prazo ?? "");
  const [etiquetaId, setEtiquetaId] = useState(sonho?.etiqueta_id ?? "");
  const [etapas, setEtapas] = useState<SonhoEtapa[]>(() =>
    sonho ? sonho.etapas.map((etapa) => ({ ...etapa })) : [],
  );
  const [draftEtapa, setDraftEtapa] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  if (typeof document === "undefined") return null;

  const trimmedTitulo = titulo.trim();
  const valorTrimmed = valorText.trim();
  const parsedValor = valorTrimmed === "" ? null : parseMoney(valorTrimmed);
  const validValor =
    valorTrimmed === "" || (parsedValor !== null && parsedValor >= 0);
  const validPrazo = prazo === "" || isValidISODate(prazo);
  const canSave = trimmedTitulo !== "" && validValor && validPrazo;

  function addDraftEtapa() {
    const trimmed = draftEtapa.trim();
    if (!trimmed) return;
    setEtapas((prev) => [
      ...prev,
      { id: crypto.randomUUID(), titulo: trimmed, feito: false },
    ]);
    setDraftEtapa("");
  }

  function removeDraftEtapa(id: string) {
    setEtapas((prev) => prev.filter((item) => item.id !== id));
  }

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!canSave) return;

    const trimmedDraft = draftEtapa.trim();
    const finalEtapas: SonhoEtapa[] = trimmedDraft
      ? [
          ...etapas,
          { id: crypto.randomUUID(), titulo: trimmedDraft, feito: false },
        ]
      : etapas;

    const trimmedDesc = descricao.trim();
    const payload = {
      titulo: trimmedTitulo,
      descricao: trimmedDesc === "" ? null : trimmedDesc,
      valor_estimado: valorTrimmed === "" ? null : parsedValor,
      prazo: prazo === "" ? null : prazo,
      etiqueta_id: etiquetaId === "" ? null : etiquetaId,
      etapas: finalEtapas,
    };

    if (sonho) {
      updateSonho(sonho.id, payload);
    } else {
      addSonho(payload);
    }
    onClose();
  }

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center">
      <div
        className="animate-fade-in fixed inset-0 z-[60] bg-scrim/32"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sonho-sheet-title"
        className="animate-sheet-in relative z-[70] max-h-[90dvh] w-full max-w-[600px] overflow-y-auto rounded-t-xl bg-surface-container-low px-6 pb-[calc(1rem+env(safe-area-inset-bottom))] text-on-surface"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex justify-center py-4">
          <div
            aria-hidden="true"
            className="h-1 w-8 rounded-full bg-outline-variant"
          />
        </div>

        <h2
          id="sonho-sheet-title"
          className="type-title-large pb-3 text-on-surface"
        >
          {isEditing ? "Editar sonho" : "Novo sonho"}
        </h2>

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <TextField
            id="sonho-titulo"
            label="Título"
            placeholder="Ex.: Viagem em família"
            value={titulo}
            maxLength={120}
            required
            error={
              (submitted || titulo.length > 0) && trimmedTitulo === ""
                ? "Informe o título."
                : undefined
            }
            onChange={(event) => setTitulo(event.target.value)}
          />

          <TextField
            id="sonho-descricao"
            label="Nota ou descrição (opcional)"
            placeholder="Detalhes, motivação ou ideias"
            multiline
            rows={3}
            maxLength={500}
            showCount
            value={descricao}
            onChange={(event) => setDescricao(event.target.value)}
          />

          <TextField
            id="sonho-valor"
            label="Valor estimado (opcional)"
            prefix="R$"
            inputMode="decimal"
            placeholder="0,00"
            value={valorText}
            error={
              (submitted || valorTrimmed !== "") && !validValor
                ? "Informe um valor válido."
                : undefined
            }
            onChange={(event) => setValorText(event.target.value)}
          />

          <div>
            <TextField
              id="sonho-prazo"
              type="date"
              label="Prazo (opcional)"
              value={prazo}
              error={!validPrazo ? "Informe uma data válida." : undefined}
              onChange={(event) => setPrazo(event.target.value)}
            />
            {prazo !== "" && (
              <div className="mt-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => setPrazo("")}
                  className="state-layer type-label-large inline-flex min-h-12 items-center justify-center rounded-full px-3 text-primary"
                >
                  Limpar prazo
                </button>
              </div>
            )}
          </div>

          <EtiquetaSelectField
            id="sonho-etiqueta"
            value={etiquetaId}
            onChange={setEtiquetaId}
            etiquetas={etiquetas}
          />

          {/* Passos opcionais */}
          <div className="space-y-2 pt-1">
            <p className="type-title-small text-on-surface-variant">
              Passos (opcional)
            </p>

            {etapas.length > 0 && (
              <ul className="divide-y divide-outline-variant rounded-lg bg-surface-container">
                {etapas.map((etapa) => (
                  <li
                    key={etapa.id}
                    className="flex min-h-12 items-center justify-between gap-2 pl-4 pr-1"
                  >
                    <span
                      className={`type-body-medium min-w-0 flex-1 break-words py-2 ${
                        etapa.feito
                          ? "text-on-surface-variant line-through"
                          : "text-on-surface"
                      }`}
                    >
                      {etapa.titulo}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remover passo ${etapa.titulo}`}
                      onClick={() => removeDraftEtapa(etapa.id)}
                      className="state-layer flex size-12 shrink-0 items-center justify-center rounded-full text-on-surface-variant"
                    >
                      <CloseIcon size={20} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div
              className="flex items-start gap-2"
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addDraftEtapa();
                }
              }}
            >
              <TextField
                id="sonho-novo-passo"
                label="Novo passo"
                placeholder="Ex.: Pesquisar opções"
                maxLength={140}
                value={draftEtapa}
                onChange={(event) => setDraftEtapa(event.target.value)}
                className="min-w-0 flex-1"
              />
              <button
                type="button"
                onClick={addDraftEtapa}
                disabled={draftEtapa.trim() === ""}
                className="mt-1 flex min-h-14 shrink-0 items-center justify-center disabled:pointer-events-none"
              >
                <span
                  className={`state-layer type-label-large flex h-10 items-center justify-center gap-1 rounded-full px-4 ${
                    draftEtapa.trim() === ""
                      ? "bg-on-surface/12 text-on-surface/38"
                      : "bg-secondary-container text-on-secondary-container"
                  }`}
                >
                  <AddIcon size={18} />
                  <span>Adicionar</span>
                </span>
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-4 text-primary"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!canSave}
              className="flex min-h-12 items-center justify-center py-1 disabled:pointer-events-none"
            >
              <span
                className={`state-layer type-label-large flex h-10 items-center justify-center rounded-full px-6 ${
                  !canSave
                    ? "bg-on-surface/12 text-on-surface/38"
                    : "bg-primary text-on-primary"
                }`}
              >
                Salvar
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
