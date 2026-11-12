"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";
import { formatMoney } from "@/lib/money";
import type { TipoValor } from "@/lib/types";

const PRIVACY_STORAGE_KEY = "feito:discreto";
const PRIVACY_EVENT = "feito:discreto-change";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(PRIVACY_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(PRIVACY_EVENT, callback);
  };
}

function getSnapshot(): boolean {
  try {
    return window.localStorage.getItem(PRIVACY_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function getServerSnapshot(): boolean {
  return false;
}

type PrivacyContextValue = {
  discreet: boolean;
  toggleDiscreet: () => void;
  formatMoney: (value: number, options?: { signed?: boolean }) => string;
};

const PrivacyContext = createContext<PrivacyContextValue | null>(null);

export function usePrivacy(): PrivacyContextValue {
  const context = useContext(PrivacyContext);
  if (!context) {
    throw new Error("usePrivacy precisa estar dentro de PrivacyProvider.");
  }
  return context;
}

export function PrivacyProvider({ children }: { children: React.ReactNode }) {
  const discreet = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const toggleDiscreet = useCallback(() => {
    try {
      const next = !getSnapshot();
      window.localStorage.setItem(PRIVACY_STORAGE_KEY, String(next));
      window.dispatchEvent(new Event(PRIVACY_EVENT));
    } catch {
      // Ignora erro de acesso ao localStorage (modo anônimo, cota)
    }
  }, []);

  const formatWithPrivacy = useCallback(
    (value: number, options?: { signed?: boolean }) => {
      return formatMoney(value, { ...options, discreet });
    },
    [discreet],
  );

  const value = useMemo<PrivacyContextValue>(
    () => ({
      discreet,
      toggleDiscreet,
      formatMoney: formatWithPrivacy,
    }),
    [discreet, toggleDiscreet, formatWithPrivacy],
  );

  return (
    <PrivacyContext.Provider value={value}>
      {children}
    </PrivacyContext.Provider>
  );
}

export type MoneyProps = {
  value: number;
  signed?: boolean;
  tipo?: TipoValor | null;
  className?: string;
};

export function Money({ value, signed, tipo, className }: MoneyProps) {
  const { discreet } = usePrivacy();
  const computedValue = tipo === "saida" ? -Math.abs(value) : value;
  const isSigned = signed ?? tipo === "entrada";
  const formatted = formatMoney(computedValue, { signed: isSigned, discreet });
  return <span className={className}>{formatted}</span>;
}
