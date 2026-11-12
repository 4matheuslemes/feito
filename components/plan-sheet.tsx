"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { usePrivacy } from "@/components/privacy-provider";
import { useTasksActions } from "@/components/tasks-provider";
import { TextField } from "@/components/text-field";
import { isValidISODate } from "@/lib/dates";
import { parseMoney } from "@/lib/money";
import type { Plan } from "@/lib/types";

function formatInitialBalance(saldo: number): string {
  if (!Number.isFinite(saldo) || saldo === 0) return "";
  return saldo.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function PlanSheet({
  plan,
  onClose,
}: {
  /** Se informado, edita o plano existente; caso contrário, cria um novo. */
  plan?: Plan;
  onClose: () => void;
}) {
  const { addPlan, updatePlan } = useTasksActions();
  const { discreet } = usePrivacy();

  const [nome, setNome] = useState(plan?.nome ?? "");
  const [dataInicio, setDataInicio] = useState(plan?.data_inicio ?? "");
  const [dataFim, setDataFim] = useState(plan?.data_fim ?? "");
  const [saldoText, setSaldoText] = useState(() =>
    plan ? formatInitialBalance(plan.saldo_inicial) : "",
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

  const trimmedNome = nome.trim();
  const validInicio = dataInicio === "" || isValidISODate(dataInicio);
  const validFim = dataFim === "" || isValidISODate(dataFim);
  const validOrder =
    !validInicio ||
    !validFim ||
    dataInicio === "" ||
    dataFim === "" ||
    dataFim >= dataInicio;

  const trimmedSaldo = saldoText.trim();
  const parsedSaldo = trimmedSaldo === "" ? 0 : parseMoney(trimmedSaldo);
  const invalidSaldo = trimmedSaldo !== "" && parsedSaldo === null;

  const canSave =
    trimmedNome !== "" &&
    validInicio &&
    validFim &&
    validOrder &&
    !invalidSaldo;

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!canSave) return;

    const payload = {
      nome: trimmedNome,
      data_inicio: dataInicio === "" ? null : dataInicio,
      data_fim: dataFim === "" ? null : dataFim,
      saldo_inicial: parsedSaldo ?? 0,
    };

    if (plan) {
      updatePlan(plan.id, payload);
    } else {
      addPlan(payload);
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
        aria-labelledby="plan-sheet-title"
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
          id="plan-sheet-title"
          className="type-title-large pb-3 text-on-surface"
        >
          {plan ? "Editar plano" : "Novo plano"}
        </h2>

        <form onSubmit={onSubmit} className="space-y-3" noValidate>
          <TextField
            id="plan-nome"
            label="Nome"
            placeholder="Ex.: Missão Zera Dívidas"
            value={nome}
            maxLength={120}
            error={
              (submitted || nome.length > 0) && trimmedNome === ""
                ? "Informe o nome do plano."
                : undefined
            }
            onChange={(event) => setNome(event.target.value)}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextField
              id="plan-inicio"
              type="date"
              label="Data inicial (opcional)"
              value={dataInicio}
              error={!validInicio ? "Data inicial inválida." : undefined}
              onChange={(event) => setDataInicio(event.target.value)}
            />

            <TextField
              id="plan-fim"
              type="date"
              label="Data final (opcional)"
              value={dataFim}
              error={
                !validFim
                  ? "Data final inválida."
                  : !validOrder
                    ? "Deve ser igual ou posterior à inicial."
                    : undefined
              }
              onChange={(event) => setDataFim(event.target.value)}
            />
          </div>

          <TextField
            id="plan-saldo"
            label="Saldo inicial (opcional)"
            prefix="R$"
            inputMode="decimal"
            placeholder="0,00"
            value={saldoText}
            supportingText={
              discreet ? "Valores escondidos na tela" : undefined
            }
            error={invalidSaldo ? "Informe um valor válido." : undefined}
            onChange={(event) => setSaldoText(event.target.value)}
          />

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

export function DeletePlanDialog({
  plan,
  onClose,
  onConfirm,
}: {
  plan: Plan;
  onClose: () => void;
  onConfirm: () => void;
}) {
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

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div
        className="animate-fade-in fixed inset-0 z-[60] bg-scrim/32"
        onClick={onClose}
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-delete-plan-title"
        aria-describedby="confirm-delete-plan-desc"
        className="animate-dialog-in relative z-[70] w-full max-w-[360px] rounded-xl bg-surface-container-high p-6 text-on-surface"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="confirm-delete-plan-title" className="type-headline-small">
          Excluir plano?
        </h2>
        <p
          id="confirm-delete-plan-desc"
          className="type-body-medium mt-4 text-on-surface-variant"
        >
          O plano “{plan.nome}” será excluído. Os itens vinculados a ele serão
          mantidos, apenas ficarão sem plano.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-3 text-primary"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="state-layer type-label-large flex min-h-12 items-center justify-center rounded-full px-3 text-error"
          >
            Excluir
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

