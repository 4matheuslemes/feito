"use client";

import { TagIcon } from "@/components/tag-icons";
import type { CorEtiqueta, Etiqueta } from "@/lib/types";

export type TagChipProps = {
  etiqueta?: Etiqueta | null;
  cor?: CorEtiqueta;
  nome?: string;
  icone?: string;
  size?: "sm" | "lg";
  className?: string;
};

export function TagChip({
  etiqueta,
  cor = etiqueta?.cor ?? "verde",
  nome = etiqueta?.nome ?? "",
  icone = etiqueta?.icone ?? "label",
  size = "sm",
  className = "",
}: TagChipProps) {
  if (!nome) return null;

  const isLg = size === "lg";

  return (
    <span
      className={`tag-${cor} inline-flex max-w-full shrink-0 items-center gap-1.5 rounded-full ${
        isLg ? "h-8 px-3 type-title-small" : "h-6 px-2 type-label-medium"
      } ${className}`}
    >
      <TagIcon name={icone} size={isLg ? 20 : 16} className="shrink-0" />
      <span className="truncate">{nome}</span>
    </span>
  );
}
