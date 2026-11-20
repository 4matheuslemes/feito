import { NextResponse } from "next/server";
import * as webpush from "web-push";
import { createClient } from "@/lib/supabase/server";

const RATE_LIMIT_MS = 10_000;
const lastCallByUser = new Map<string, number>();

type SubscriptionRow = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Sessão expirada. Entre novamente." },
      { status: 401 },
    );
  }

  const now = Date.now();
  const lastAt = lastCallByUser.get(user.id) ?? 0;
  if (now - lastAt < RATE_LIMIT_MS) {
    return NextResponse.json(
      { error: "Aguarde 10 segundos antes de enviar outro teste." },
      { status: 429 },
    );
  }
  lastCallByUser.set(user.id, now);

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim();

  if (!publicKey || !privateKey || !subject) {
    return NextResponse.json(
      { error: "Configuração de notificações ausente no servidor." },
      { status: 500 },
    );
  }

  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
  } catch {
    return NextResponse.json(
      { error: "Configuração VAPID inválida no servidor." },
      { status: 500 },
    );
  }

  const { data, error } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", user.id);

  if (error) {
    return NextResponse.json(
      { error: "Não foi possível consultar as assinaturas." },
      { status: 500 },
    );
  }

  const subscriptions = (data ?? []) as SubscriptionRow[];
  const payload = JSON.stringify({
    title: "Feito",
    body: "Teste: o lembrete diário está funcionando.",
    url: "/",
    badge: 1,
  });

  let enviados = 0;
  let removidos = 0;
  let falhas = 0;
  const expiredIds: string[] = [];

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          payload,
          {
            TTL: 3600,
            urgency: "normal",
          },
        );
        enviados += 1;
      } catch (err: unknown) {
        const statusCode = (err as { statusCode?: number } | null)?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(sub.id);
          removidos += 1;
        } else {
          falhas += 1;
        }
      }
    }),
  );

  if (expiredIds.length > 0) {
    await supabase.from("push_subscriptions").delete().in("id", expiredIds);
  }

  return NextResponse.json({ enviados, removidos, falhas });
}
