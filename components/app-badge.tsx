"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useTasksState } from "@/components/tasks-provider";
import { todayISO } from "@/lib/dates";

const BADGE_PREF_KEY = "feito:selo-icone";
const BADGE_PREF_EVENT = "feito:selo-icone-change";

function subscribeBadgePref(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(BADGE_PREF_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(BADGE_PREF_EVENT, callback);
  };
}

function getBadgePrefSnapshot(): boolean {
  try {
    return window.localStorage.getItem(BADGE_PREF_KEY) !== "false";
  } catch {
    return true;
  }
}

function getBadgePrefServerSnapshot(): boolean {
  return true;
}

export function clearAppBadgeSafe(): void {
  try {
    if (
      typeof navigator !== "undefined" &&
      "clearAppBadge" in navigator &&
      typeof navigator.clearAppBadge === "function"
    ) {
      void navigator.clearAppBadge().catch(() => undefined);
    }
  } catch {
    // Nunca quebra a interface se a Badging API falhar ou não for suportada.
  }
}

export function setAppBadgeSafe(count: number): void {
  try {
    if (typeof navigator === "undefined") return;
    if (count > 0) {
      if (
        "setAppBadge" in navigator &&
        typeof navigator.setAppBadge === "function"
      ) {
        void navigator.setAppBadge(count).catch(() => undefined);
      }
    } else {
      clearAppBadgeSafe();
    }
  } catch {
    // Nunca quebra a interface se a Badging API falhar ou não for suportada.
  }
}

export function useBadgePreference() {
  const enabled = useSyncExternalStore(
    subscribeBadgePref,
    getBadgePrefSnapshot,
    getBadgePrefServerSnapshot,
  );

  const setEnabled = useCallback((next: boolean) => {
    try {
      window.localStorage.setItem(BADGE_PREF_KEY, String(next));
      window.dispatchEvent(new Event(BADGE_PREF_EVENT));
    } catch {
      // Ignora erro de acesso ao localStorage
    }
    if (!next) {
      clearAppBadgeSafe();
    }
  }, []);

  return { badgeEnabled: enabled, setBadgeEnabled: setEnabled };
}

/**
 * Hook que sincroniza o selo do ícone do app (Badging API) com a contagem de
 * tarefas pendentes de hoje mais atrasadas.
 */
export function useAppBadge(): void {
  const { tasks, status, today } = useTasksState();
  const { badgeEnabled } = useBadgePreference();

  const syncBadge = useCallback(() => {
    if (typeof window === "undefined" || typeof navigator === "undefined") {
      return;
    }
    if (!("setAppBadge" in navigator)) return;
    if (!("Notification" in window) || Notification.permission !== "granted") {
      return;
    }
    if (!badgeEnabled) {
      clearAppBadgeSafe();
      return;
    }
    if (status !== "ready") return;
    const refToday = today ?? todayISO();
    let count = 0;
    for (const task of tasks) {
      if (!task.feito && task.data <= refToday) {
        count += 1;
      }
    }
    setAppBadgeSafe(count);
  }, [badgeEnabled, status, tasks, today]);

  useEffect(() => {
    syncBadge();
  }, [syncBadge]);

  useEffect(() => {
    function onVisibilityChange() {
      // Atualiza ao voltar a ficar visível e uma última vez ao ficar oculta.
      syncBadge();
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [syncBadge]);
}

/** Componente sem UI para montar o hook useAppBadge no layout autenticado. */
export function AppBadge() {
  useAppBadge();
  return null;
}
