"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AddIcon,
  CalendarFilledIcon,
  CalendarIcon,
  HomeFilledIcon,
  HomeIcon,
} from "@/components/icons";

function isTextFieldElement(element: Element | null): boolean {
  if (!element) return false;
  if (element instanceof HTMLTextAreaElement) return true;
  if (element instanceof HTMLInputElement) {
    const nonTextTypes = new Set([
      "button",
      "checkbox",
      "color",
      "file",
      "hidden",
      "image",
      "radio",
      "range",
      "reset",
      "submit",
    ]);
    return !nonTextTypes.has(element.type);
  }
  if (
    element instanceof HTMLElement &&
    element.isContentEditable
  ) {
    return true;
  }
  return false;
}

export function FloatingNav() {
  return (
    <Suspense fallback={null}>
      <FloatingNavContent />
    </Suspense>
  );
}

function FloatingNavContent() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const isSetPassword = pathname === "/definir-senha";
  const isCreate = pathname === "/criar";
  const isPlans = pathname === "/planos" || pathname.startsWith("/planos/");
  const isEtiquetas =
    pathname === "/etiquetas" || pathname.startsWith("/etiquetas/");
  const isHabitos =
    pathname === "/habitos" || pathname.startsWith("/habitos/");
  const isContas =
    pathname === "/contas" || pathname.startsWith("/contas/");
  const isParcelamentos =
    pathname === "/parcelamentos" || pathname.startsWith("/parcelamentos/");
  const isCheckin =
    pathname === "/checkin" || pathname.startsWith("/checkin/");
  const isGastos =
    pathname === "/gastos" || pathname.startsWith("/gastos/");
  const isSonhos =
    pathname === "/sonhos" || pathname.startsWith("/sonhos/");
  const isFinanceiro =
    pathname === "/financeiro" || pathname.startsWith("/financeiro/");
  const isAgenda = pathname === "/agenda";
  const isHome = pathname === "/";
  const neverCollapse =
    isCreate ||
    isPlans ||
    isEtiquetas ||
    isHabitos ||
    isContas ||
    isParcelamentos ||
    isCheckin ||
    isGastos ||
    isSonhos ||
    isFinanceiro;

  const scrollState = useRef({
    lastY: 0,
    downAccum: 0,
    threshold: 24,
  });

  // Nas rotas /criar e /planos a barra nunca recolhe
  const effectiveCollapsed = neverCollapse ? false : collapsed;

  // Lógica de rolagem: recolhe ao acumular > 24px (ou > 48px após expandir manualmente) para baixo fora do topo
  useEffect(() => {
    if (neverCollapse || isSetPassword) return;

    scrollState.current.lastY = window.scrollY;
    scrollState.current.downAccum = 0;

    function onScroll() {
      const currentY = window.scrollY;
      const state = scrollState.current;
      const delta = currentY - state.lastY;

      if (currentY <= 16) {
        state.downAccum = 0;
        state.threshold = 24;
        setCollapsed(false);
      } else if (delta > 0) {
        state.downAccum += delta;
        if (state.downAccum > state.threshold) {
          setCollapsed(true);
          state.threshold = 24;
        }
      } else if (delta < -4) {
        state.downAccum = 0;
        state.threshold = 24;
        setCollapsed(false);
      }

      state.lastY = currentY;
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [neverCollapse, isSetPassword]);

  // Oculta a barra e o botão Criar enquanto um campo de texto estiver em foco
  useEffect(() => {
    let blurTimer: ReturnType<typeof setTimeout> | null = null;

    function onFocusIn() {
      if (blurTimer) {
        clearTimeout(blurTimer);
        blurTimer = null;
      }
      setKeyboardOpen(isTextFieldElement(document.activeElement));
    }

    function onFocusOut() {
      if (blurTimer) clearTimeout(blurTimer);
      blurTimer = setTimeout(() => {
        setKeyboardOpen(isTextFieldElement(document.activeElement));
      }, 0);
    }

    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      if (blurTimer) clearTimeout(blurTimer);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, []);

  function expandManually() {
    scrollState.current.downAccum = 0;
    scrollState.current.threshold = 48;
    setCollapsed(false);
  }

  if (isSetPassword || keyboardOpen) {
    return null;
  }

  const ActiveCollapsedIcon = isAgenda ? CalendarFilledIcon : HomeFilledIcon;
  const barWidth = effectiveCollapsed ? 64 : neverCollapse ? 116 : 188;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(24px+env(safe-area-inset-bottom))] z-30">
      <div className="mx-auto flex h-16 max-w-[600px] items-center justify-center gap-3 px-4">
        {/* Barra de destinos (à esquerda) */}
        <nav
          aria-label="Principal"
          className="elevation-m3 m3-floating-bar pointer-events-auto relative flex h-16 items-center overflow-hidden rounded-full bg-surface-container-high p-2"
          style={{ width: `${barWidth}px`, contain: "layout" }}
        >
          <div
            aria-hidden={effectiveCollapsed ? "true" : undefined}
            className={`flex items-center gap-1 transition-opacity duration-150 motion-reduce:transition-none ${
              effectiveCollapsed
                ? "pointer-events-none opacity-0"
                : "opacity-100"
            }`}
          >
            {/* Destino: Home */}
            <Link
              href="/"
              prefetch
              tabIndex={effectiveCollapsed ? -1 : undefined}
              aria-current={isHome ? "page" : undefined}
              aria-label={isHome ? undefined : "Home"}
              className={`state-layer flex h-12 shrink-0 items-center justify-center rounded-full ${
                isHome
                  ? "w-[116px] gap-2 bg-secondary-container px-4 text-on-secondary-container"
                  : "w-12 text-on-surface-variant"
              }`}
            >
              {isHome ? (
                <>
                  <HomeFilledIcon size={24} className="shrink-0" />
                  <span className="type-label-large">Home</span>
                </>
              ) : (
                <HomeIcon size={24} className="shrink-0" />
              )}
            </Link>

            {/* Destino: Agenda */}
            <Link
              href="/agenda"
              prefetch
              tabIndex={effectiveCollapsed ? -1 : undefined}
              aria-current={isAgenda ? "page" : undefined}
              aria-label={isAgenda ? undefined : "Agenda"}
              className={`state-layer flex h-12 shrink-0 items-center justify-center rounded-full ${
                isAgenda
                  ? "w-[116px] gap-2 bg-secondary-container px-4 text-on-secondary-container"
                  : "w-12 text-on-surface-variant"
              }`}
            >
              {isAgenda ? (
                <>
                  <CalendarFilledIcon size={24} className="shrink-0" />
                  <span className="type-label-large">Agenda</span>
                </>
              ) : (
                <CalendarIcon size={24} className="shrink-0" />
              )}
            </Link>
          </div>

          {/* Círculo recolhido de 64px quando a barra está recolhida */}
          <button
            type="button"
            aria-label="Expandir navegação"
            onClick={expandManually}
            tabIndex={effectiveCollapsed ? 0 : -1}
            aria-hidden={!effectiveCollapsed}
            className={`state-layer !absolute inset-0 z-10 flex size-16 items-center justify-center rounded-full bg-secondary-container text-on-secondary-container transition-opacity duration-150 motion-reduce:transition-none ${
              effectiveCollapsed
                ? "pointer-events-auto opacity-100"
                : "pointer-events-none opacity-0"
            }`}
          >
            <ActiveCollapsedIcon size={24} />
          </button>
        </nav>

        {/* Botão Criar (à direita, separado, sempre visível, nunca recolhe) */}
        {isCreate ? (
          <span
            role="link"
            aria-disabled="true"
            aria-current="page"
            className="elevation-m3 type-label-large pointer-events-auto inline-flex h-16 items-center gap-3 rounded-full bg-primary-container px-6 text-on-primary-container"
          >
            <AddIcon size={24} className="shrink-0" />
            <span>Criar</span>
          </span>
        ) : (
          <Link
            href="/criar"
            prefetch
            className="state-layer elevation-m3 m3-fab type-label-large pointer-events-auto inline-flex h-16 items-center gap-3 rounded-full bg-primary px-6 text-on-primary"
          >
            <AddIcon size={24} className="shrink-0" />
            <span>Criar</span>
          </Link>
        )}
      </div>
    </div>
  );
}

