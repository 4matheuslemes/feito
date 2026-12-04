"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { TextField } from "@/components/text-field";
import { parseMoney } from "@/lib/money";

function formatSaldoInicialInput(value: number): string {
  const formatted = Math.abs(value).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return value < 0 ? `-${formatted}` : formatted;
}

export function SaldoInicialSheet({
  saldoAtual,
  onSave,
  onClose,
}: {
  saldoAtual: number;
  onSave: (valor: number) => Promise<void> | void;
  onClose: () => void;
}) {
  const [valorText, setValorText] = useState(() =>
    formatSaldoInicialInput(saldoAtual),
  );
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

  const parsed = parseMoney(valorText);
  const valid = parsed !== null;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (parsed === null) return;
    await onSave(parsed);
    onClose();
  }

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center px-4">
      <div
        className="animate-fade-in fixed inset-0 z-[60] bg-scrim/32"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="saldo-inicial-title"
        className="animate-dialog-in relative z-[70] w-full max-w-[420px] rounded-xl bg-surface-container-high p-6 text-on-surface"
        onClick={(event) => event.stopPropagation()}
      >
        <h2
          id="saldo-inicial-title"
          className="type-headline-small text-on-surface"
        >
          Saldo inicial
        </h2>
        <p className="type-body-medium mt-2 text-on-surface-variant">
          Valor de partida na conta antes dos lançamentos registrados. Aceita
          zero ou saldo negativo (ex.: -500,00).
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
          <TextField
            id="fin-saldo-inicial-input"
            label="Saldo inicial"
            prefix="R$"
            inputMode="text"
            placeholder="0,00"
            autoFocus
            containerClass="bg-surface-container-high"
            value={valorText}
            error={
              (submitted || valorText.trim() !== "") && !valid
                ? "Informe um valor válido."
                : undefined
            }
            onChange={(event) => setValorText(event.target.value)}
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-4 text-primary"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!valid}
              className="flex min-h-12 items-center justify-center py-1 disabled:pointer-events-none"
            >
              <span
                className={`state-layer type-label-large flex h-10 items-center justify-center rounded-full px-6 ${
                  !valid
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
