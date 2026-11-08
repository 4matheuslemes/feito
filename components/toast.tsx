"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type ToastState = {
  text: string;
  onUndo?: () => void;
};

/** Aviso (snackbar) M3: inverse-surface, texto inverse-on-surface, ação em inverse-primary, canto 4px, min 48px, acima da barra flutuante (24px + 64px + 12px = 100px mais a área segura), z-index 40. */
export function useToast() {
  const [toastState, setToastState] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((text: string, onUndo?: () => void) => {
    if (timer.current) clearTimeout(timer.current);
    setToastState({ text, onUndo });
    timer.current = setTimeout(() => setToastState(null), 4000);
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
      {toastState.onUndo && (
        <button
          type="button"
          onClick={() => {
            const action = toastState.onUndo;
            setToastState(null);
            action?.();
          }}
          className="state-layer type-label-large flex min-h-12 shrink-0 items-center justify-center rounded-full px-3 text-inverse-primary"
        >
          Desfazer
        </button>
      )}
    </div>
  ) : null;

  return { toast: element, showToast: show };
}
