"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { FeitoMark } from "@/components/feito-mark";
import {
  ArrowBackIcon,
  CheckIcon,
  LogoutIcon,
  SettingsIcon,
} from "@/components/icons";
import { createClient } from "@/lib/supabase/client";

const THEME_OPTIONS = [
  { value: "system", label: "Automático" },
  { value: "light", label: "Claro" },
  { value: "dark", label: "Escuro" },
] as const;

export function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const isMainTab = pathname === "/" || pathname === "/agenda";
  const screenTitle = pathname === "/criar" ? "Criar" : "Feito";

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function signOut() {
    setLeaving(true);
    await createClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  const currentTheme = theme ?? "system";

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between bg-surface px-4 text-on-surface">
      {isMainTab ? (
        <div className="flex items-center gap-3">
          <FeitoMark size={24} className="text-primary" />
          <span className="type-title-large text-on-surface">Feito</span>
        </div>
      ) : (
        <div className="flex items-center gap-1">
          <Link
            href="/"
            aria-label="Voltar"
            className="state-layer -ml-2 flex size-12 items-center justify-center rounded-full text-on-surface"
          >
            <ArrowBackIcon size={24} />
          </Link>
          <span className="type-title-large text-on-surface">{screenTitle}</span>
        </div>
      )}

      <div className="-mr-2">
        <button
          type="button"
          aria-label="Ajustes"
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          className="state-layer flex size-12 items-center justify-center rounded-full text-on-surface-variant"
        >
          <SettingsIcon size={24} />
        </button>
      </div>

      {open && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-scrim/32"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Ajustes"
            className="animate-sheet-in w-full max-w-[600px] rounded-t-xl bg-surface-container-high pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex justify-center py-4">
              <div
                aria-hidden="true"
                className="h-1 w-8 rounded-full bg-outline-variant"
              />
            </div>

            <p className="type-title-small px-6 pb-2 text-on-surface-variant">
              Tema
            </p>

            <div role="radiogroup" aria-label="Tema">
              {THEME_OPTIONS.map((option) => {
                const active = currentTheme === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setTheme(option.value)}
                    className="state-layer flex h-14 w-full items-center justify-between px-6 text-left text-on-surface"
                  >
                    <span className="type-body-large">{option.label}</span>
                    {active && (
                      <CheckIcon size={24} className="text-primary" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mx-4 my-2 border-t border-outline-variant" />

            <button
              type="button"
              onClick={signOut}
              disabled={leaving}
              className="state-layer flex h-14 w-full items-center gap-4 px-6 text-left text-on-surface disabled:opacity-38"
            >
              <LogoutIcon size={24} className="text-on-surface-variant" />
              <span className="type-body-large">
                {leaving ? "Saindo…" : "Sair"}
              </span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
