"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type ToastAction = {
  /** Rótulo da ação de texto (ex.: "Corrigir"). */
  label: string;
  onAction: () => void;
};

export type ToastOptions = {
  action?: ToastAction;
  /** Duração em ms (padrão 4000). */
  durationMs?: number;
};

type ToastState = {
  text: string;
  action?: ToastAction;
};

const DEFAULT_DURATION_MS = 4000;

/**
 * Aviso (snackbar) M3: inverse-surface, texto inverse-on-surface, ação opcional em inverse-primary
 * (botão focável por teclado), canto 4px, min 48px, acima da barra flutuante
 * (24px + 64px + 12px = 100px mais a área segura), z-index 40.
 */
export function useToast() {
  const [toastState, setToastState] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((text: string, options?: ToastOptions) => {
    if (timer.current) clearTimeout(timer.current);
    setToastState({ text, action: options?.action });
    timer.current = setTimeout(
      () => setToastState(null),
      options?.durationMs ?? DEFAULT_DURATION_MS,
    );
  }, []);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const element = toastState ? (
    <div
      role="alert"
      className="animate-sheet-in elevation-m3 fixed inset-x-0 bottom-[calc(100px+env(safe-area-inset-bottom))] z-40 mx-auto flex min-h-12 w-[calc(100%-2rem)] max-w-[568px] items-center justify-between gap-2 rounded-xs bg-inverse-surface py-1 pl-4 pr-2 text-inverse-on-surface"
    >
      <span className="type-body-medium py-2">{toastState.text}</span>
      {toastState.action && (
        <button
          type="button"
          onClick={() => {
            const action = toastState.action;
            if (timer.current) clearTimeout(timer.current);
            setToastState(null);
            action?.onAction();
          }}
          className="state-layer type-label-large flex min-h-12 shrink-0 items-center justify-center rounded-full px-3 text-inverse-primary"
        >
          {toastState.action.label}
        </button>
      )}
    </div>
  ) : null;

  return { toast: element, showToast: show };
}
