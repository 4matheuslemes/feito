"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CheckIcon } from "@/components/icons";
import { TagChip } from "@/components/tag-chip";
import { TAG_ICON_NAMES, TagIcon } from "@/components/tag-icons";
import { useTasksActions, useTasksState } from "@/components/tasks-provider";
import { TextField } from "@/components/text-field";
import { CORES_ETIQUETA } from "@/lib/plans";
import type { CorEtiqueta, Etiqueta } from "@/lib/types";

const COR_NAMES: Record<CorEtiqueta, string> = {
  verde: "Verde",
  azul: "Azul",
  ciano: "Ciano",
  amarelo: "Amarelo",
  laranja: "Laranja",
  vermelho: "Vermelho",
  rosa: "Rosa",
  roxo: "Roxo",
};

const TAG_ICON_LABELS: Record<string, string> = {
  payments: "Pagamentos",
  savings: "Poupança",
  receipt_long: "Comprovante",
  shopping_cart: "Mercado e compras",
  home: "Casa",
  bolt: "Energia",
  water_drop: "Água",
  wifi: "Internet",
  directions_car: "Transporte",
  local_gas_station: "Combustível",
  favorite: "Saúde",
  fitness_center: "Treino",
  work: "Trabalho",
  school: "Educação",
  groups: "Pessoas",
  child_care: "Filhos",
  pets: "Pets",
  restaurant: "Alimentação",
  flight: "Viagem",
  build: "Manutenção",
};

export type EtiquetaSheetProps = {
  etiqueta?: Etiqueta | null;
  onClose: () => void;
};

export function EtiquetaSheet({ etiqueta, onClose }: EtiquetaSheetProps) {
  const isEditing = Boolean(etiqueta);
  const { etiquetas } = useTasksState();
  const { addEtiqueta, updateEtiqueta, removeEtiqueta } = useTasksActions();

  const [nome, setNome] = useState(etiqueta?.nome ?? "");
  const [cor, setCor] = useState<CorEtiqueta>(etiqueta?.cor ?? "verde");
  const [icone, setIcone] = useState(etiqueta?.icone ?? "payments");

  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (showDeleteConfirm) {
          setShowDeleteConfirm(false);
        } else {
          onClose();
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, showDeleteConfirm]);

  if (typeof document === "undefined") return null;

  const trimmedNome = nome.trim();
  const isNameEmpty = trimmedNome === "";
  const isTooLong = trimmedNome.length > 30;
  const isDuplicate = etiquetas.some(
    (e) =>
      e.id !== etiqueta?.id &&
      e.nome.trim().toLowerCase() === trimmedNome.toLowerCase(),
  );

  let errorText: string | undefined;
  if (submitted || nome.length > 0) {
    if (isNameEmpty) {
      errorText = "Informe o nome da etiqueta.";
    } else if (isTooLong) {
      errorText = "O nome deve ter no máximo 30 caracteres.";
    } else if (isDuplicate) {
      errorText = "Já existe uma etiqueta com este nome.";
    }
  }

  const canSave = !isNameEmpty && !isTooLong && !isDuplicate && !saving;

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!canSave) return;

    setSaving(true);
    try {
      if (etiqueta) {
        await updateEtiqueta(etiqueta.id, {
          nome: trimmedNome,
          cor,
          icone,
        });
      } else {
        await addEtiqueta({
          nome: trimmedNome,
          cor,
          icone,
        });
      }
      onClose();
    } catch (err) {
      console.error(err);
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!etiqueta || deleting) return;
    setDeleting(true);
    try {
      await removeEtiqueta(etiqueta.id);
      onClose();
    } catch (err) {
      console.error(err);
      setDeleting(false);
    }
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
        aria-labelledby="etiqueta-sheet-title"
        className="animate-sheet-in relative z-[70] max-h-[90dvh] w-full max-w-[600px] overflow-y-auto rounded-t-xl bg-surface-container-low px-6 pb-[calc(1rem+env(safe-area-inset-bottom))] text-on-surface"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex justify-center py-4">
          <div
            aria-hidden="true"
            className="h-1 w-8 rounded-full bg-outline-variant"
          />
        </div>

        <div className="flex items-center justify-between pb-3">
          <h2
            id="etiqueta-sheet-title"
            className="type-title-large text-on-surface"
          >
            {isEditing ? "Editar etiqueta" : "Nova etiqueta"}
          </h2>
          <TagChip
            cor={cor}
            icone={icone}
            nome={trimmedNome || "Exemplo"}
            size="lg"
          />
        </div>

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <TextField
            id="etiqueta-nome"
            label="Nome"
            value={nome}
            maxLength={30}
            showCount
            error={errorText}
            onChange={(event) => setNome(event.target.value)}
          />

          <div>
            <p className="type-title-small pb-2 text-on-surface-variant">Cor</p>
            <div
              role="group"
              aria-label="Cor da etiqueta"
              className="flex flex-wrap gap-2.5"
            >
              {CORES_ETIQUETA.map((c) => {
                const isSelected = cor === c;
                return (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={COR_NAMES[c]}
                    onClick={() => setCor(c)}
                    className={`state-layer flex size-12 items-center justify-center rounded-full tag-${c} transition-all duration-150 motion-reduce:transition-none ${
                      isSelected
                        ? "ring-2 ring-primary ring-offset-2 ring-offset-surface-container-low"
                        : "hover:scale-105"
                    }`}
                  >
                    {isSelected && <CheckIcon size={24} />}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="type-title-small pb-2 text-on-surface-variant">
              Ícone
            </p>
            <div
              role="group"
              aria-label="Ícone da etiqueta"
              className="grid grid-cols-5 gap-2 sm:grid-cols-10"
            >
              {TAG_ICON_NAMES.map((name) => {
                const isSelected = icone === name;
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={TAG_ICON_LABELS[name] ?? name}
                    onClick={() => setIcone(name)}
                    className={`state-layer flex size-12 items-center justify-center justify-self-center rounded-full transition-all duration-150 motion-reduce:transition-none ${
                      isSelected
                        ? "bg-secondary-container text-on-secondary-container ring-2 ring-primary"
                        : "border border-outline-variant text-on-surface hover:bg-surface-container"
                    }`}
                  >
                    <TagIcon name={name} size={24} />
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className={`flex items-center pt-2 ${
              isEditing ? "justify-between" : "justify-end"
            }`}
          >
            {isEditing && (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-3 text-error"
              >
                Excluir etiqueta
              </button>
            )}

            <div className="flex items-center gap-2">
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
                  {saving ? "Salvando…" : "Salvar"}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {showDeleteConfirm && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <div
            className="animate-fade-in fixed inset-0 bg-scrim/32"
            onClick={() => !deleting && setShowDeleteConfirm(false)}
          />
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-etiqueta-title"
            aria-describedby="delete-etiqueta-desc"
            className="animate-sheet-in relative z-[90] w-full max-w-sm rounded-xl bg-surface-container-high p-6 text-on-surface shadow-lg"
          >
            <h3
              id="delete-etiqueta-title"
              className="type-headline-small text-on-surface"
            >
              Excluir etiqueta?
            </h3>
            <p
              id="delete-etiqueta-desc"
              className="type-body-medium mt-3 text-on-surface-variant"
            >
              Os itens dessa etiqueta não serão apagados; apenas perderão a
              etiqueta.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setShowDeleteConfirm(false)}
                className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-4 text-primary"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-4 text-error"
              >
                {deleting ? "Excluindo…" : "Excluir"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}

