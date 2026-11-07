"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CircleAlert } from "lucide-react";

/** Aviso temporário no topo da tela. Retorna o elemento e a função para exibir. */
export function useToast() {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((text: string) => {
    if (timer.current) clearTimeout(timer.current);
    setMessage(text);
    timer.current = setTimeout(() => setMessage(null), 4000);
  }, []);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const element = message ? (
    <div
      role="alert"
      className="animate-sheet-in fixed inset-x-0 top-3 z-50 mx-auto flex w-[calc(100%-2rem)] max-w-[528px] items-start gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg shadow-lg"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
      <span>{message}</span>
    </div>
  ) : null;

  return { toast: element, showToast: show };
}
