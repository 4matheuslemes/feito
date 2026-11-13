"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CheckIcon, ExpandMoreIcon } from "@/components/icons";
import { TagChip } from "@/components/tag-chip";
import type { Etiqueta } from "@/lib/types";

export type EtiquetaSelectFieldProps = {
  id?: string;
  value: string;
  onChange: (nextId: string) => void;
  etiquetas: readonly Etiqueta[];
  containerClass?: string;
  className?: string;
};

export function EtiquetaSelectField({
  id,
  value,
  onChange,
  etiquetas,
  containerClass = "bg-surface-container-low",
  className = "",
}: EtiquetaSelectFieldProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = etiquetas.find((e) => e.id === value);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const borderStateClass = open
    ? "border-primary shadow-[inset_0_0_0_1px_var(--md-primary)]"
    : "border-outline hover:border-on-surface";

  const labelColorClass = open ? "text-primary" : "text-on-surface-variant";

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative mt-1">
        <button
          type="button"
          id={selectId}
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className={`m3-field-input type-body-large flex h-14 w-full cursor-pointer items-center justify-between rounded-xs border bg-transparent pr-3 pl-4 text-left text-on-surface transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none focus:outline-none focus-visible:outline-none ${borderStateClass}`}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {selected ? (
              <TagChip etiqueta={selected} />
            ) : (
              <span className="type-body-large text-on-surface-variant">
                Sem etiqueta
              </span>
            )}
          </div>

          <span
            aria-hidden="true"
            className={`pointer-events-none flex size-6 shrink-0 items-center justify-center text-on-surface-variant transition-transform duration-200 motion-reduce:transition-none ${
              open ? "rotate-180" : ""
            }`}
          >
            <ExpandMoreIcon size={24} />
          </span>
        </button>

        <label
          htmlFor={selectId}
          className={`type-body-large pointer-events-none absolute top-0 left-3 origin-left -translate-y-1/2 scale-75 px-1 transition-[transform,color,background-color] duration-150 motion-reduce:transition-none ${containerClass} ${labelColorClass}`}
        >
          Etiqueta
        </label>
      </div>

      {open && (
        <div
          role="listbox"
          aria-labelledby={selectId}
          className="absolute z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-outline-variant bg-surface-container-high p-1 shadow-lg"
        >
          <button
            type="button"
            role="option"
            aria-selected={!value}
            onClick={() => {
              onChange("");
              setOpen(false);
            }}
            className="state-layer flex h-12 w-full items-center justify-between rounded-md px-3 text-left text-on-surface"
          >
            <span className="type-body-large text-on-surface">
              Sem etiqueta
            </span>
            {!value && (
              <CheckIcon size={20} className="shrink-0 text-primary" />
            )}
          </button>

          {etiquetas.map((e) => {
            const isSelected = e.id === value;
            return (
              <button
                key={e.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(e.id);
                  setOpen(false);
                }}
                className="state-layer flex h-12 w-full items-center justify-between rounded-md px-3 text-left text-on-surface"
              >
                <TagChip etiqueta={e} />
                {isSelected && (
                  <CheckIcon size={20} className="shrink-0 text-primary" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

