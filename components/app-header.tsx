"use client";

import { Suspense, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { FeitoMark } from "@/components/feito-mark";
import { ExportSheet } from "@/components/export-sheet";
import {
  CheckIcon,
  DownloadIcon,
  EventRepeatIcon,
  LabelIcon,
  LogoutIcon,
  SettingsIcon,
  StarIcon,
  TaskAltIcon,
  VisibilityIcon,
  VisibilityOffIcon,
  WalletIcon,
} from "@/components/icons";
import { usePrivacy } from "@/components/privacy-provider";
import { PushSettings } from "@/components/push-settings";
import { TagIcon } from "@/components/tag-icons";
import { createClient } from "@/lib/supabase/client";

function KeyIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 -960 960 960"
      fill="currentColor"
      aria-hidden="true"
      className="text-on-surface-variant"
    >
      <path d="M280-400q-33 0-56.5-23.5T200-480q0-33 23.5-56.5T280-560q33 0 56.5 23.5T360-480q0 33-23.5 56.5T280-400Zm0 160q-100 0-170-70T40-480q0-100 70-170t170-70q67 0 121.5 33t86.5 87h352l120 120-180 180-80-60-80 60-85-60h-47q-32 54-86.5 87T280-240Zm0-80q56 0 98.5-34t56.5-86h125l58 41 82-61 71 55 75-75-40-40H435q-14-52-56.5-86T280-640q-66 0-113 47t-47 113q0 66 47 113t113 47Z" />
    </svg>
  );
}

const THEME_OPTIONS = [
  { value: "system", label: "Automático" },
  { value: "light", label: "Claro" },
  { value: "dark", label: "Escuro" },
] as const;

function FinanceiroHeaderButton() {
  const pathname = usePathname();
  const isFinanceiro =
    pathname === "/financeiro" || pathname.startsWith("/financeiro/");

  return (
    <Link
      href="/financeiro"
      prefetch
      aria-label="Financeiro"
      aria-current={isFinanceiro ? "page" : undefined}
      className={`state-layer flex size-12 items-center justify-center rounded-full ${
        isFinanceiro
          ? "bg-secondary-container text-on-secondary-container"
          : "text-on-surface-variant"
      }`}
    >
      <WalletIcon size={24} />
    </Link>
  );
}

function FinanceiroMenuLink({ onClose }: { onClose: () => void }) {
  const pathname = usePathname();
  const isFinanceiro =
    pathname === "/financeiro" || pathname.startsWith("/financeiro/");

  return (
    <Link
      href="/financeiro"
      onClick={onClose}
      aria-current={isFinanceiro ? "page" : undefined}
      className="state-layer flex h-14 w-full items-center gap-4 rounded-lg bg-primary-container px-4 text-left text-on-primary-container"
    >
      <WalletIcon size={24} />
      <span className="type-title-small">Financeiro</span>
    </Link>
  );
}

export function AppHeader() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function signOut() {
    setLeaving(true);
    await createClient().auth.signOut({ scope: "local" });
    router.replace("/login");
    router.refresh();
  }

  const currentTheme = theme ?? "system";
  const { discreet, toggleDiscreet } = usePrivacy();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between bg-surface px-4 text-on-surface">
      <div className="flex items-center gap-3">
        <FeitoMark size={24} className="text-primary" />
        <span className="type-title-large text-on-surface">Feito</span>
      </div>

      <div className="-mr-2 flex items-center">
        <Suspense
          fallback={
            <Link
              href="/financeiro"
              aria-label="Financeiro"
              className="state-layer flex size-12 items-center justify-center rounded-full text-on-surface-variant"
            >
              <WalletIcon size={24} />
            </Link>
          }
        >
          <FinanceiroHeaderButton />
        </Suspense>

        <button
          type="button"
          aria-label={discreet ? "Mostrar valores" : "Esconder valores"}
          aria-pressed={discreet}
          onClick={toggleDiscreet}
          className="state-layer flex size-12 items-center justify-center rounded-full text-on-surface-variant"
        >
          {discreet ? <VisibilityOffIcon /> : <VisibilityIcon />}
        </button>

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

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[60] flex items-end justify-center">
            <div
              className="animate-fade-in fixed inset-0 z-[60] bg-scrim/32"
              onClick={() => setOpen(false)}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Ajustes"
              className="animate-sheet-in relative z-[70] max-h-[90dvh] w-full max-w-[600px] overflow-y-auto rounded-t-xl bg-surface-container-high pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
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

              <PushSettings />

              <div className="mx-4 my-2 border-t border-outline-variant" />

              <div className="px-3 py-1">
                <Suspense fallback={null}>
                  <FinanceiroMenuLink onClose={() => setOpen(false)} />
                </Suspense>
              </div>

              <Link
                href="/planos"
                onClick={() => setOpen(false)}
                className="state-layer flex h-14 w-full items-center gap-4 px-6 text-left text-on-surface"
              >
                <TaskAltIcon size={24} className="text-on-surface-variant" />
                <span className="type-body-large">Planos</span>
              </Link>

              <Link
                href="/checkin"
                onClick={() => setOpen(false)}
                className="state-layer flex h-14 w-full items-center gap-4 px-6 text-left text-on-surface"
              >
                <TaskAltIcon size={24} className="text-on-surface-variant" />
                <span className="type-body-large">Check-in</span>
              </Link>

              <Link
                href="/habitos"
                onClick={() => setOpen(false)}
                className="state-layer flex h-14 w-full items-center gap-4 px-6 text-left text-on-surface"
              >
                <EventRepeatIcon
                  size={24}
                  className="text-on-surface-variant"
                />
                <span className="type-body-large">Hábitos</span>
              </Link>

              <Link
                href="/contas"
                onClick={() => setOpen(false)}
                className="state-layer flex h-14 w-full items-center gap-4 px-6 text-left text-on-surface"
              >
                <EventRepeatIcon
                  size={24}
                  className="text-on-surface-variant"
                />
                <span className="type-body-large">Contas mensais</span>
              </Link>

              <Link
                href="/parcelamentos"
                onClick={() => setOpen(false)}
                className="state-layer flex h-14 w-full items-center gap-4 px-6 text-left text-on-surface"
              >
                <TagIcon
                  name="payments"
                  size={24}
                  className="text-on-surface-variant"
                />
                <span className="type-body-large">Dívidas e parcelamentos</span>
              </Link>

              <Link
                href="/gastos"
                onClick={() => setOpen(false)}
                className="state-layer flex h-14 w-full items-center gap-4 px-6 text-left text-on-surface"
              >
                <TagIcon
                  name="receipt_long"
                  size={24}
                  className="text-on-surface-variant"
                />
                <span className="type-body-large">Gastos</span>
              </Link>

              <Link
                href="/etiquetas"
                onClick={() => setOpen(false)}
                className="state-layer flex h-14 w-full items-center gap-4 px-6 text-left text-on-surface"
              >
                <LabelIcon size={24} className="text-on-surface-variant" />
                <span className="type-body-large">Etiquetas</span>
              </Link>

              <Link
                href="/sonhos"
                onClick={() => setOpen(false)}
                className="state-layer flex h-14 w-full items-center gap-4 px-6 text-left text-on-surface"
              >
                <StarIcon size={24} className="text-on-surface-variant" />
                <span className="type-body-large">Sonhos</span>
              </Link>

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setExportOpen(true);
                }}
                className="state-layer flex h-14 w-full items-center gap-4 px-6 text-left text-on-surface"
              >
                <DownloadIcon size={24} className="text-on-surface-variant" />
                <span className="type-body-large">Exportar dados</span>
              </button>

              <Link
                href="/definir-senha"
                onClick={() => setOpen(false)}
                className="state-layer flex h-14 w-full items-center gap-4 px-6 text-left text-on-surface"
              >
                <KeyIcon />
                <span className="type-body-large">Definir ou trocar senha</span>
              </Link>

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
          </div>,
          document.body,
        )}

      {exportOpen && <ExportSheet onClose={() => setExportOpen(false)} />}
    </header>
  );
}
