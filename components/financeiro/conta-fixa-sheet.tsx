"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CheckIcon } from "@/components/icons";
import { usePrivacy } from "@/components/privacy-provider";
import { TextField } from "@/components/text-field";
import { isValidISODate, parseISODate } from "@/lib/dates";
import {
  FIN_CATEGORIAS_SUGERIDAS,
  type FinContaFixa,
  type FinContaFixaEdit,
  type FinContaFixaInput,
  type FinTipo,
} from "@/lib/financeiro";
import { parseMoney } from "@/lib/money";

function formatInitialMoney(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "";
  }
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function ContaFixaSheet({
  conta,
  defaultDate,
  onSave,
  onToggleAtivo,
  onDelete,
  onClose,
}: {
  conta?: FinContaFixa;
  defaultDate: string;
  onSave: (
    payload: FinContaFixaInput | FinContaFixaEdit,
    existingId?: string,
  ) => Promise<void> | void;
  onToggleAtivo?: (conta: FinContaFixa) => Promise<void> | void;
  onDelete?: (id: string, removerPendentesFuturos: boolean) => Promise<void> | void;
  onClose: () => void;
}) {
  const { discreet } = usePrivacy();
  const isEditing = Boolean(conta);

  const [tipo, setTipo] = useState<FinTipo>(conta?.tipo ?? "saida");
  const [titulo, setTitulo] = useState(conta?.titulo ?? "");
  const [valorText, setValorText] = useState(() =>
    conta ? formatInitialMoney(conta.valor) : "",
  );
  const [diaVencimento, setDiaVencimento] = useState(
    () => conta?.dia_vencimento ?? parseISODate(defaultDate).getDate(),
  );
  const [categoria, setCategoria] = useState(conta?.categoria ?? "");
  const [dataInicio, setDataInicio] = useState(
    () => conta?.data_inicio ?? defaultDate,
  );
  const [dataFim, setDataFim] = useState(() => conta?.data_fim ?? "");
  const [submitted, setSubmitted] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (showDeleteConfirm) {
        setShowDeleteConfirm(false);
      } else {
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, showDeleteConfirm]);

  if (typeof document === "undefined") return null;

  const trimmedTitulo = titulo.trim();
  const parsedValor = parseMoney(valorText);
  const validValor = parsedValor !== null && parsedValor > 0;
  const validDia = diaVencimento >= 1 && diaVencimento <= 31;
  const validInicio = isValidISODate(dataInicio);
  const validFim = dataFim === "" || isValidISODate(dataFim);
  const validOrder =
    !validInicio || !validFim || dataFim === "" || dataFim >= dataInicio;

  const canSave =
    trimmedTitulo !== "" &&
    validValor &&
    validDia &&
    validInicio &&
    validFim &&
    validOrder;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!canSave || parsedValor === null) return;

    const trimmedCat = categoria.trim();
    const payload: FinContaFixaInput = {
      titulo: trimmedTitulo,
      tipo,
      valor: parsedValor,
      categoria: trimmedCat === "" ? null : trimmedCat,
      dia_vencimento: diaVencimento,
      data_inicio: dataInicio,
      data_fim: dataFim === "" ? null : dataFim,
      ativo: conta ? conta.ativo : true,
    };

    await onSave(payload, conta?.id);
    onClose();
  }

  async function handleToggle() {
    if (!conta || !onToggleAtivo) return;
    await onToggleAtivo(conta);
    onClose();
  }

  async function handleConfirmDelete(removerPendentesFuturos: boolean) {
    if (!conta || !onDelete) return;
    setShowDeleteConfirm(false);
    onClose();
    await onDelete(conta.id, removerPendentesFuturos);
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
        aria-labelledby="conta-fixa-sheet-title"
        className="animate-sheet-in relative z-[70] max-h-[90dvh] w-full max-w-[600px] overflow-y-auto rounded-t-xl bg-surface-container-low px-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-on-surface"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex justify-center py-4">
          <div
            aria-hidden="true"
            className="h-1 w-8 rounded-full bg-outline-variant"
          />
        </div>

        <h2
          id="conta-fixa-sheet-title"
          className="type-title-large pb-3 text-on-surface"
        >
          {isEditing ? "Editar conta fixa" : "Nova conta fixa"}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {/* Botão segmentado M3: Saída | Entrada */}
          <div
            role="group"
            aria-label="Tipo da conta fixa"
            className="grid h-12 grid-cols-2 overflow-hidden rounded-full border border-outline"
          >
            {(
              [
                { value: "saida", label: "Saída" },
                { value: "entrada", label: "Entrada" },
              ] as const
            ).map((option) => {
              const active = tipo === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTipo(option.value)}
                  className={`state-layer type-label-large flex items-center justify-center gap-2 transition-colors ${
                    option.value === "saida" ? "border-r border-outline" : ""
                  } ${
                    active
                      ? "bg-secondary-container text-on-secondary-container"
                      : "bg-transparent text-on-surface"
                  }`}
                >
                  {active && <CheckIcon size={18} />}
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>

          <TextField
            id="fin-cf-titulo"
            label="Título"
            placeholder={
              tipo === "entrada"
                ? "Ex.: Salário, Aluguel recebido"
                : "Ex.: Aluguel, Internet, Energia"
            }
            value={titulo}
            maxLength={120}
            required
            error={
              (submitted || titulo.length > 0) && trimmedTitulo === ""
                ? "Informe o título da conta fixa."
                : undefined
            }
            onChange={(event) => setTitulo(event.target.value)}
          />

          <TextField
            id="fin-cf-valor"
            label="Valor mensal"
            prefix="R$"
            inputMode="decimal"
            placeholder="0,00"
            value={valorText}
            required
            supportingText={
              discreet ? "Valores escondidos na tela." : undefined
            }
            error={
              (submitted || valorText.trim() !== "") && !validValor
                ? "Informe um valor maior que zero."
                : undefined
            }
            onChange={(event) => setValorText(event.target.value)}
          />

          {/* Dia do vencimento (1..31) */}
          <div>
            <p className="type-title-small pb-1.5 text-on-surface-variant">
              Dia do vencimento
            </p>
            <div className="flex h-14 items-center justify-between rounded-xs border border-outline px-2">
              <button
                type="button"
                aria-label="Diminuir dia do vencimento"
                disabled={diaVencimento <= 1}
                onClick={() => setDiaVencimento((d) => Math.max(1, d - 1))}
                className="state-layer type-title-large flex size-12 items-center justify-center rounded-full text-primary disabled:pointer-events-none disabled:text-on-surface/38"
              >
                −
              </button>
              <span
                aria-live="polite"
                className="type-title-medium text-on-surface tabular-nums"
              >
                Todo dia {diaVencimento}
              </span>
              <button
                type="button"
                aria-label="Aumentar dia do vencimento"
                disabled={diaVencimento >= 31}
                onClick={() => setDiaVencimento((d) => Math.min(31, d + 1))}
                className="state-layer type-title-large flex size-12 items-center justify-center rounded-full text-primary disabled:pointer-events-none disabled:text-on-surface/38"
              >
                +
              </button>
            </div>
            <p className="type-body-small mt-1 px-4 text-on-surface-variant">
              Em meses mais curtos, ajusta para o último dia do mês.
            </p>
          </div>

          {/* Categoria com chips sugeridos */}
          <div className="space-y-2">
            <TextField
              id="fin-cf-categoria"
              label="Categoria (opcional)"
              placeholder="Ex.: Moradia"
              maxLength={60}
              value={categoria}
              onChange={(event) => setCategoria(event.target.value)}
            />

            <div className="flex flex-wrap gap-2">
              {FIN_CATEGORIAS_SUGERIDAS.map((sug) => {
                const selected =
                  categoria.trim().toLowerCase() === sug.toLowerCase();
                return (
                  <button
                    key={sug}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setCategoria(selected ? "" : sug)}
                    className={`state-layer type-label-medium inline-flex h-8 items-center gap-1 rounded-sm px-3 ${
                      selected
                        ? "bg-secondary-container text-on-secondary-container"
                        : "border border-outline-variant text-on-surface-variant"
                    }`}
                  >
                    {selected && <CheckIcon size={16} />}
                    <span>{sug}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              id="fin-cf-inicio"
              type="date"
              label="Data de início"
              value={dataInicio}
              required
              error={
                !validInicio ? "Informe uma data de início válida." : undefined
              }
              onChange={(event) => setDataInicio(event.target.value)}
            />

            <TextField
              id="fin-cf-fim"
              type="date"
              label="Data de fim (opcional)"
              value={dataFim}
              error={
                !validFim
                  ? "Informe uma data de fim válida."
                  : !validOrder
                    ? "Deve ser igual ou posterior ao início."
                    : undefined
              }
              onChange={(event) => setDataFim(event.target.value)}
            />
          </div>

          {isEditing && conta && (onToggleAtivo || onDelete) && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant pt-3">
              {onToggleAtivo ? (
                <button
                  type="button"
                  onClick={() => void handleToggle()}
                  className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-4 text-primary"
                >
                  {conta.ativo ? "Pausar conta fixa" : "Reativar conta fixa"}
                </button>
              ) : (
                <span />
              )}

              {onDelete && (
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(true)}
                  className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-4 text-error"
                >
                  Excluir
                </button>
              )}
            </div>
          )}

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

      {showDeleteConfirm && conta && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <div
            className="animate-fade-in fixed inset-0 bg-scrim/32"
            onClick={() => setShowDeleteConfirm(false)}
          />
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="fin-delete-cf-title"
            aria-describedby="fin-delete-cf-desc"
            className="animate-dialog-in relative z-[90] w-full max-w-[380px] rounded-xl bg-surface-container-high p-6 text-on-surface"
            onClick={(event) => event.stopPropagation()}
          >
            <h3
              id="fin-delete-cf-title"
              className="type-headline-small text-on-surface"
            >
              Excluir conta fixa
            </h3>
            <p
              id="fin-delete-cf-desc"
              className="type-body-medium mt-3 text-on-surface-variant"
            >
              Como deseja excluir “{conta.titulo}”? Lançamentos já pagos serão
              mantidos no histórico.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => void handleConfirmDelete(false)}
                className="state-layer type-label-large flex min-h-12 w-full items-center justify-center rounded-full border border-outline px-4 text-center text-on-surface"
              >
                Excluir só a regra
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete(true)}
                className="state-layer type-label-large flex min-h-12 w-full items-center justify-center rounded-full bg-error-container px-4 text-center text-on-error-container"
              >
                Excluir regra e pendentes futuros
              </button>
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="state-layer type-label-large mt-1 flex min-h-12 w-full items-center justify-center rounded-full px-4 text-primary"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
