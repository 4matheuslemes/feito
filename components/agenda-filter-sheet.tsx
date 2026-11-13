"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { CheckIcon } from "@/components/icons";
import { TagIcon } from "@/components/tag-icons";
import { useTasksState } from "@/components/tasks-provider";

export type FilterKind = "todos" | "pendentes" | "concluidos";

const STATUS_OPTIONS: { value: FilterKind; label: string }[] = [
  { value: "todos", label: "Todos" },
  { value: "pendentes", label: "Pendentes" },
  { value: "concluidos", label: "Concluídos" },
];

export type AgendaFilterSheetProps = {
  isOpen: boolean;
  onClose: () => void;
  statusFilter: FilterKind;
  onStatusFilterChange: (status: FilterKind) => void;
  etiquetaFilter: string | null;
  onEtiquetaFilterChange: (etiquetaId: string | null) => void;
  onClearFilters: () => void;
};

export function AgendaFilterSheet({
  isOpen,
  onClose,
  statusFilter,
  onStatusFilterChange,
  etiquetaFilter,
  onEtiquetaFilterChange,
  onClearFilters,
}: AgendaFilterSheetProps) {
  const { etiquetas } = useTasksState();

  useEffect(() => {
    if (!isOpen) return;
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
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === "undefined") return null;

  const hasActiveFilters =
    statusFilter !== "todos" || etiquetaFilter !== null;

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center">
      <div
        className="animate-fade-in fixed inset-0 z-[60] bg-scrim/32"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="filter-sheet-title"
        className="animate-sheet-in relative z-[70] max-h-[90dvh] w-full max-w-[600px] overflow-y-auto rounded-t-xl bg-surface-container-high px-6 pb-[calc(1rem+env(safe-area-inset-bottom))] text-on-surface"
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
            id="filter-sheet-title"
            className="type-title-large text-on-surface"
          >
            Filtros
          </h2>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="state-layer type-label-large -mr-2 rounded-full px-3 py-1 text-primary"
            >
              Limpar filtros
            </button>
          )}
        </div>

        <div className="space-y-4 py-2">
          {/* Seção Status */}
          <div>
            <p className="type-title-small pb-2 text-on-surface-variant">
              Status
            </p>
            <div
              role="group"
              aria-label="Filtrar por status"
              className="grid h-10 grid-cols-3 overflow-hidden rounded-full border border-outline"
            >
              {STATUS_OPTIONS.map((option) => {
                const active = statusFilter === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onStatusFilterChange(option.value)}
                    className={`state-layer type-label-large flex h-10 items-center justify-center gap-1.5 border-r border-outline px-2 last:border-r-0 ${
                      active
                        ? "bg-secondary-container text-on-secondary-container"
                        : "bg-transparent text-on-surface"
                    }`}
                  >
                    {active && <CheckIcon size={18} className="shrink-0" />}
                    <span className="truncate">{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Seção Etiqueta */}
          {etiquetas.length > 0 && (
            <div>
              <p className="type-title-small pb-2 text-on-surface-variant">
                Etiqueta
              </p>
              <div
                role="group"
                aria-label="Filtrar por etiqueta"
                className="flex flex-wrap gap-2"
              >
                <button
                  type="button"
                  aria-pressed={etiquetaFilter === null}
                  onClick={() => onEtiquetaFilterChange(null)}
                  className={`state-layer type-label-medium flex h-8 items-center gap-1.5 rounded-lg px-3 transition-colors ${
                    etiquetaFilter === null
                      ? "bg-secondary-container text-on-secondary-container"
                      : "border border-outline text-on-surface hover:bg-surface-container"
                  }`}
                >
                  {etiquetaFilter === null && (
                    <CheckIcon size={18} className="shrink-0" />
                  )}
                  <span>Todas</span>
                </button>

                {etiquetas.map((e) => {
                  const active = etiquetaFilter === e.id;
                  return (
                    <button
                      key={e.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        onEtiquetaFilterChange(active ? null : e.id)
                      }
                      className={`state-layer type-label-medium flex h-8 items-center gap-1.5 rounded-lg px-3 transition-colors ${
                        active
                          ? "bg-secondary-container text-on-secondary-container"
                          : "border border-outline text-on-surface hover:bg-surface-container"
                      }`}
                    >
                      {active && <CheckIcon size={18} className="shrink-0" />}
                      <TagIcon name={e.icone} size={18} className="shrink-0" />
                      <span className="truncate">{e.nome}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full bg-primary px-6 text-on-primary"
          >
            Concluir
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

