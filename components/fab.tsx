"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AddIcon,
  CalendarFilledIcon,
  CalendarIcon,
  HomeFilledIcon,
  HomeIcon,
} from "@/components/icons";

function CloseIcon({ size = 24 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 -960 960 960"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M480-438 270-228q-9 9-21 9t-21-9q-9-9-9-21t9-21l210-210-210-210q-9-9-9-21t9-21q9-9 21-9t21 9l210 210 210-210q9-9 21-9t21 9q9 9 9 21t-9 21L522-480l210 210q9 9 9 21t-9 21q-9 9-21 9t-21-9L480-438Z" />
    </svg>
  );
}

const MENU_ITEMS = [
  {
    href: "/",
    label: "Home",
    ActiveIcon: HomeFilledIcon,
    InactiveIcon: HomeIcon,
  },
  {
    href: "/agenda",
    label: "Agenda",
    ActiveIcon: CalendarFilledIcon,
    InactiveIcon: CalendarIcon,
  },
  {
    href: "/criar",
    label: "Criar",
    ActiveIcon: AddIcon,
    InactiveIcon: AddIcon,
  },
] as const;

export function Fab() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const [entering, setEntering] = useState(false);
  const [closing, setClosing] = useState(false);

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const itemRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);

  const visible = pathname === "/" || pathname === "/agenda";

  const clearTimers = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const closeMenu = useCallback(
    (restoreFocus: boolean, immediate = false) => {
      clearTimers();
      const reducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      setOpen(false);
      setEntering(false);

      if (immediate || reducedMotion) {
        setClosing(false);
      } else {
        setClosing(true);
        closeTimerRef.current = setTimeout(() => {
          setClosing(false);
          closeTimerRef.current = null;
        }, 150);
      }

      if (restoreFocus) {
        requestAnimationFrame(() => {
          buttonRef.current?.focus();
        });
      }
    },
    [clearTimers],
  );

  const openMenu = useCallback(() => {
    clearTimers();
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    setClosing(false);
    setOpen(true);

    if (reducedMotion) {
      setEntering(false);
      requestAnimationFrame(() => {
        itemRefs.current[0]?.focus();
      });
      return;
    }

    setEntering(true);
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = requestAnimationFrame(() => {
        setEntering(false);
        itemRefs.current[0]?.focus();
        rafRef.current = null;
      });
    });
  }, [clearTimers]);

  // Fecha imediatamente ao mudar a rota (pathname)
  useEffect(() => {
    return () => {
      clearTimers();
      setOpen(false);
      setEntering(false);
      setClosing(false);
    };
  }, [pathname, clearTimers]);

  // Recolhe o FAB ao rolar para baixo e expande ao rolar para cima ou no topo
  useEffect(() => {
    if (!visible) return;
    let lastY = window.scrollY;

    function onScroll() {
      const currentY = window.scrollY;
      const delta = currentY - lastY;
      if (currentY <= 16) {
        setCollapsed(false);
      } else if (delta > 6) {
        setCollapsed(true);
      } else if (delta < -6) {
        setCollapsed(false);
      }
      lastY = currentY;
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [visible]);

  // Navegação por teclado e armadilha de foco quando o menu está aberto
  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu(true);
        return;
      }

      const items = itemRefs.current.filter(
        (el): el is HTMLAnchorElement => el !== null,
      );
      if (items.length === 0) return;

      const activeEl = document.activeElement;
      const currentIndex = items.findIndex((el) => el === activeEl);

      if (event.key === "ArrowDown") {
        event.preventDefault();
        const nextIndex =
          currentIndex >= 0 ? (currentIndex + 1) % items.length : 0;
        items[nextIndex]?.focus();
        return;
      }

      if (event.key === "ArrowUp") {
        event.preventDefault();
        const prevIndex =
          currentIndex >= 0
            ? (currentIndex - 1 + items.length) % items.length
            : items.length - 1;
        items[prevIndex]?.focus();
        return;
      }

      if (event.key === "Home") {
        event.preventDefault();
        items[0]?.focus();
        return;
      }

      if (event.key === "End") {
        event.preventDefault();
        items[items.length - 1]?.focus();
        return;
      }

      if (event.key === "Tab") {
        const focusables: HTMLElement[] = [...items];
        if (buttonRef.current) focusables.push(buttonRef.current);
        const idx = focusables.indexOf(activeEl as HTMLElement);
        event.preventDefault();
        if (event.shiftKey) {
          const prev =
            idx > 0 ? focusables[idx - 1] : focusables[focusables.length - 1];
          prev?.focus();
        } else {
          const next =
            idx >= 0 && idx < focusables.length - 1
              ? focusables[idx + 1]
              : focusables[0];
          next?.focus();
        }
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, closeMenu]);

  if (!visible) return null;

  const isAgenda = pathname === "/agenda";
  const CurrentIcon = isAgenda ? CalendarFilledIcon : HomeFilledIcon;
  const currentLabel = isAgenda ? "Agenda" : "Home";
  const showMenu = open || closing;

  return (
    <>
      {showMenu && (
        <div
          aria-hidden="true"
          onClick={() => closeMenu(true)}
          className="fixed inset-0 z-40 bg-scrim/32 transition-opacity"
          style={{
            opacity: open && !entering ? 1 : 0,
            transitionDuration: open ? "250ms" : "150ms",
            transitionTimingFunction: open
              ? "var(--md-ease-standard)"
              : "var(--md-ease-exit)",
          }}
        />
      )}

      <div className="pointer-events-none fixed right-[calc(16px+env(safe-area-inset-right))] bottom-[calc(16px+env(safe-area-inset-bottom))] z-50 flex flex-col items-end">
        {showMenu && (
          <div
            role="menu"
            aria-label="Destinos"
            className="pointer-events-auto mb-2 flex flex-col items-end gap-2"
          >
            {MENU_ITEMS.map(({ href, label, ActiveIcon, InactiveIcon }, idx) => {
              const isCurrent = pathname === href;
              const Icon = isCurrent ? ActiveIcon : InactiveIcon;
              // Escalonado de baixo (Criar, idx 2) para cima (Home, idx 0) de 40ms em 40ms ao abrir
              const staggerMs = open ? (MENU_ITEMS.length - 1 - idx) * 40 : 0;
              const isHiddenState = entering || closing || !open;

              return (
                <Link
                  key={href}
                  ref={(el) => {
                    itemRefs.current[idx] = el;
                  }}
                  href={href}
                  prefetch
                  role="menuitem"
                  aria-current={isCurrent ? "page" : undefined}
                  onClick={() => closeMenu(false, true)}
                  className={`state-layer elevation-m3 type-label-large inline-flex h-14 items-center gap-3 rounded-full px-5 ${
                    isCurrent
                      ? "bg-primary text-on-primary"
                      : "bg-secondary-container text-on-secondary-container"
                  }`}
                  style={{
                    opacity: isHiddenState ? 0 : 1,
                    transform: isHiddenState
                      ? "translateY(8px)"
                      : "translateY(0)",
                    transitionProperty: "transform, opacity",
                    transitionDuration: open ? "250ms" : "150ms",
                    transitionTimingFunction: open
                      ? "var(--md-ease-spring)"
                      : "var(--md-ease-exit)",
                    transitionDelay: `${staggerMs}ms`,
                  }}
                >
                  <Icon size={24} className="shrink-0" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </div>
        )}

        <button
          ref={buttonRef}
          type="button"
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label={open ? "Fechar menu" : "Abrir menu"}
          onClick={() => {
            if (open) {
              closeMenu(true);
            } else {
              openMenu();
            }
          }}
          className={`state-layer elevation-m3 m3-fab pointer-events-auto inline-flex h-14 items-center justify-center rounded-lg ${
            open
              ? "w-14 bg-primary px-0 text-on-primary"
              : collapsed
                ? "w-14 bg-primary-container px-0 text-on-primary-container"
                : "gap-3 bg-primary-container px-4 text-on-primary-container"
          }`}
        >
          {open ? (
            <CloseIcon size={24} />
          ) : (
            <>
              <CurrentIcon size={24} className="shrink-0" />
              {!collapsed && (
                <span className="m3-fab-label type-label-large pr-1">
                  {currentLabel}
                </span>
              )}
            </>
          )}
        </button>
      </div>
    </>
  );
}
