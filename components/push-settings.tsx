"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useBadgePreference } from "@/components/app-badge";
import { useToast } from "@/components/toast";
import { createClient } from "@/lib/supabase/client";

type PushStatus =
  | "loading"
  | "unsupported"
  | "not-standalone"
  | "denied"
  | "off"
  | "on";

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  return window.matchMedia?.("(display-mode: standalone)")?.matches ?? false;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function upsertSubscriptionInDb(
  subscription: PushSubscription,
): Promise<boolean> {
  const json = subscription.toJSON();
  const endpoint = json.endpoint || subscription.endpoint;
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!endpoint || !p256dh || !auth) return false;

  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const userId = session?.user?.id;
  if (!userId) return false;

  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      user_id: userId,
      endpoint,
      p256dh,
      auth,
      user_agent:
        typeof navigator !== "undefined" ? navigator.userAgent : null,
    },
    { onConflict: "endpoint" },
  );
  return !error;
}

let swRegisteredOnce = false;

/**
 * Registra /sw.js uma única vez no layout autenticado e, se a permissão já
 * estiver concedida com assinatura existente, regrava a linha em silêncio.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (swRegisteredOnce) return;
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }
    swRegisteredOnce = true;

    void (async () => {
      try {
        const registration = await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
        });
        if (
          "PushManager" in window &&
          "Notification" in window &&
          Notification.permission === "granted" &&
          registration.pushManager
        ) {
          const existing = await registration.pushManager.getSubscription();
          if (existing) {
            await upsertSubscriptionInDb(existing);
          }
        }
      } catch {
        // Falha silenciosa se o navegador não suportar ou bloquear service workers.
      }
    })();
  }, []);

  return null;
}

export function PushSettings() {
  const { toast, showToast } = useToast();
  const { badgeEnabled, setBadgeEnabled } = useBadgePreference();
  const [status, setStatus] = useState<PushStatus>("loading");
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const mountedRef = useRef(true);

  const detectStatus = useCallback(async () => {
    await Promise.resolve();
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      if (mountedRef.current) {
        setPermissionGranted(false);
        setStatus("unsupported");
      }
      return;
    }

    const grantedNow =
      "Notification" in window && Notification.permission === "granted";
    if (mountedRef.current) setPermissionGranted(grantedNow);

    if (!isStandaloneMode()) {
      if (mountedRef.current) setStatus("not-standalone");
      return;
    }

    if (!("PushManager" in window) || !("Notification" in window)) {
      if (mountedRef.current) setStatus("unsupported");
      return;
    }

    if (Notification.permission === "denied") {
      if (mountedRef.current) setStatus("denied");
      return;
    }

    try {
      const registration =
        (await navigator.serviceWorker.getRegistration("/")) ??
        (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
      const sub = await registration.pushManager.getSubscription();
      if (!mountedRef.current) return;
      if (sub && Notification.permission === "granted") {
        setStatus("on");
      } else {
        setStatus("off");
      }
    } catch {
      if (mountedRef.current) setStatus("unsupported");
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const timer = setTimeout(() => {
      void detectStatus();
    }, 0);
    return () => {
      mountedRef.current = false;
      clearTimeout(timer);
    };
  }, [detectStatus]);

  async function handleToggle() {
    if (busy || (status !== "off" && status !== "on")) return;
    setBusy(true);

    try {
      if (status === "off") {
        // Notification.requestPermission() precisa ser o primeiro passo dentro do toque do usuário.
        const permission = await Notification.requestPermission();
        if (permission === "denied") {
          if (mountedRef.current) setStatus("denied");
          return;
        }
        if (permission !== "granted") {
          if (mountedRef.current) setStatus("off");
          return;
        }
        if (mountedRef.current) setPermissionGranted(true);

        const vapidPublicKey =
          process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
        if (!vapidPublicKey) {
          showToast("Chave de notificações não configurada.");
          return;
        }

        const registration =
          (await navigator.serviceWorker.getRegistration("/")) ??
          (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));

        let subscription = await registration.pushManager.getSubscription();
        if (!subscription) {
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
          });
        }

        const saved = await upsertSubscriptionInDb(subscription);
        if (!saved) {
          await subscription.unsubscribe().catch(() => undefined);
          showToast("Não foi possível salvar a assinatura de notificação.");
          if (mountedRef.current) setStatus("off");
          return;
        }

        if (mountedRef.current) setStatus("on");
      } else {
        const registration =
          await navigator.serviceWorker.getRegistration("/");
        const subscription =
          await registration?.pushManager.getSubscription();

        if (subscription) {
          const endpoint = subscription.endpoint;
          await subscription.unsubscribe().catch(() => undefined);
          const { error } = await createClient()
            .from("push_subscriptions")
            .delete()
            .eq("endpoint", endpoint);
          if (error) {
            showToast("Não foi possível remover a assinatura no servidor.");
          }
        }
        if (mountedRef.current) setStatus("off");
      }
    } catch {
      showToast("Não foi possível alterar o lembrete diário.");
      await detectStatus();
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }

  async function handleSendTest() {
    if (sendingTest || status !== "on") return;
    setSendingTest(true);
    try {
      const response = await fetch("/api/lembrete/teste", {
        method: "POST",
      });
      const data = (await response.json().catch(() => null)) as {
        enviados?: number;
        removidos?: number;
        falhas?: number;
        error?: string;
      } | null;

      if (!response.ok) {
        showToast(data?.error || "Não foi possível enviar o teste agora.");
        return;
      }

      if ((data?.enviados ?? 0) > 0) {
        showToast("Teste enviado");
      } else if ((data?.removidos ?? 0) > 0) {
        showToast("Assinatura expirada. Ative o lembrete novamente.");
        await detectStatus();
      } else {
        showToast("Nenhuma assinatura ativa para receber o teste.");
      }
    } catch {
      showToast("Erro de rede ao enviar o teste.");
    } finally {
      if (mountedRef.current) setSendingTest(false);
    }
  }

  const isChecked = status === "on";
  const canToggle = !busy && (status === "off" || status === "on");

  let statusText = "";
  if (status === "loading") {
    statusText = "Carregando…";
  } else if (status === "unsupported") {
    statusText = "Sem suporte a notificações neste navegador.";
  } else if (status === "not-standalone") {
    statusText = "Precisa abrir pelo ícone da tela inicial.";
  } else if (status === "denied") {
    statusText =
      "As notificações estão bloqueadas. Ative em Ajustes do iPhone, Notificações, Feito.";
  } else if (status === "off") {
    statusText = "Desligado.";
  } else if (status === "on") {
    statusText = "Ativo. Você recebe o resumo de manhã.";
  }

  return (
    <div className="px-6 py-2">
      <div className="flex min-h-14 items-center justify-between gap-4">
        <div className="min-w-0 flex-1 py-1">
          <p className="type-body-large text-on-surface">Lembrete diário</p>
          <p className="type-body-small mt-0.5 text-on-surface-variant">
            {statusText}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isChecked}
          aria-label="Lembrete diário"
          disabled={!canToggle}
          onClick={() => void handleToggle()}
          className="state-layer -mr-2 flex size-12 shrink-0 items-center justify-center rounded-full disabled:pointer-events-none disabled:opacity-38"
        >
          <span
            className={`relative inline-flex h-8 w-[52px] items-center rounded-full border-2 transition-colors duration-150 motion-reduce:transition-none ${
              isChecked
                ? "border-primary bg-primary"
                : "border-outline bg-surface-container-highest"
            }`}
          >
            <span
              className={`inline-block rounded-full transition-all duration-150 motion-reduce:transition-none ${
                isChecked
                  ? "size-6 translate-x-5 bg-on-primary"
                  : "size-4 translate-x-1.5 bg-outline"
              }`}
            />
          </span>
        </button>
      </div>

      {status === "on" && (
        <div className="mt-1 pb-1">
          <button
            type="button"
            disabled={sendingTest}
            onClick={() => void handleSendTest()}
            className="flex min-h-12 items-center justify-center py-1 disabled:pointer-events-none"
          >
            <span
              className={`state-layer type-label-large flex h-10 items-center justify-center rounded-full px-4 ${
                sendingTest
                  ? "bg-on-surface/12 text-on-surface/38"
                  : "bg-secondary-container text-on-secondary-container"
              }`}
            >
              {sendingTest ? "Enviando…" : "Enviar teste agora"}
            </span>
          </button>
        </div>
      )}

      {permissionGranted && (
        <div className="mt-1 flex min-h-14 items-center justify-between gap-4">
          <div className="min-w-0 flex-1 py-1">
            <p className="type-body-large text-on-surface">
              Selo no ícone do app
            </p>
            <p className="type-body-small mt-0.5 text-on-surface-variant">
              {badgeEnabled
                ? "Mostra a contagem de itens de hoje e atrasados."
                : "Desligado."}
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={badgeEnabled}
            aria-label="Selo no ícone do app"
            onClick={() => setBadgeEnabled(!badgeEnabled)}
            className="state-layer -mr-2 flex size-12 shrink-0 items-center justify-center rounded-full"
          >
            <span
              className={`relative inline-flex h-8 w-[52px] items-center rounded-full border-2 transition-colors duration-150 motion-reduce:transition-none ${
                badgeEnabled
                  ? "border-primary bg-primary"
                  : "border-outline bg-surface-container-highest"
              }`}
            >
              <span
                className={`inline-block rounded-full transition-all duration-150 motion-reduce:transition-none ${
                  badgeEnabled
                    ? "size-6 translate-x-5 bg-on-primary"
                    : "size-4 translate-x-1.5 bg-outline"
                }`}
              />
            </span>
          </button>
        </div>
      )}

      {toast && (
        <div className="pointer-events-none fixed inset-0 z-[80]">
          <div className="pointer-events-auto">{toast}</div>
        </div>
      )}
    </div>
  );
}
