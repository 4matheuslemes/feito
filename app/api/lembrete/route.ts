import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import * as webpush from "web-push";

const SIX_HOURS_SECONDS = 6 * 60 * 60;

type SubscriptionRow = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

export function isValidBearer(authHeader: string, secret: string): boolean {
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(authHeader, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Calcula a data local (YYYY-MM-DD) em America/Campo_Grande usando Intl. */
export function todayInCampoGrandeISO(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Campo_Grande",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  return `${year}-${month}-${day}`;
}

/** Monta a frase de contagens em pt-BR com concordância correta, ou null se zero. */
export function buildReminderBody(
  hojeCount: number,
  atrasadasCount: number,
): string | null {
  if (hojeCount <= 0 && atrasadasCount <= 0) return null;

  if (hojeCount > 0 && atrasadasCount > 0) {
    const hojePart = hojeCount === 1 ? "1 item" : `${hojeCount} itens`;
    const atrasadoPart =
      atrasadasCount === 1 ? "1 atrasado" : `${atrasadasCount} atrasados`;
    return `Hoje: ${hojePart} e ${atrasadoPart}.`;
  }

  if (hojeCount > 0) {
    const hojePart = hojeCount === 1 ? "1 item" : `${hojeCount} itens`;
    return `Hoje: ${hojePart}.`;
  }

  const atrasadoPart =
    atrasadasCount === 1
      ? "1 item atrasado"
      : `${atrasadasCount} itens atrasados`;
  return `${atrasadoPart}.`;
}

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }

  const authHeader = request.headers.get("authorization") ?? "";
  if (!isValidBearer(authHeader, cronSecret)) {
    return new NextResponse(null, { status: 401 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const vapidSubject = process.env.VAPID_SUBJECT?.trim();

  const isDry = request.nextUrl.searchParams.get("dry") === "1";

  if (
    !supabaseUrl ||
    !serviceRoleKey ||
    (!isDry && (!vapidPublicKey || !vapidPrivateKey || !vapidSubject))
  ) {
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }

  if (!isDry && vapidSubject && vapidPublicKey && vapidPrivateKey) {
    try {
      webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
    } catch {
      return NextResponse.json({ error: "Erro interno." }, { status: 500 });
    }
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const { data: subData, error: subError } = await supabaseAdmin
    .from("push_subscriptions")
    .select("id, user_id, endpoint, p256dh, auth");

  if (subError) {
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }

  const subscriptions = (subData ?? []) as SubscriptionRow[];
  const byUser = new Map<string, SubscriptionRow[]>();
  for (const sub of subscriptions) {
    const list = byUser.get(sub.user_id);
    if (list) list.push(sub);
    else byUser.set(sub.user_id, [sub]);
  }

  const hoje = todayInCampoGrandeISO();
  const usuarios = byUser.size;
  let enviados = 0;
  let pulados = 0;
  let removidos = 0;
  let falhas = 0;
  const dryPorUsuario: {
    hoje: number;
    atrasados: number;
    assinaturas: number;
    enviaria: boolean;
  }[] = [];

  for (const [userId, userSubs] of byUser.entries()) {
    const [hojeRes, atrasadasRes] = await Promise.all([
      supabaseAdmin
        .from("tarefas")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("feito", false)
        .eq("data", hoje),
      supabaseAdmin
        .from("tarefas")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("feito", false)
        .lt("data", hoje),
    ]);

    if (hojeRes.error || atrasadasRes.error) {
      falhas += 1;
      continue;
    }

    const hojeCount = hojeRes.count ?? 0;
    const atrasadasCount = atrasadasRes.count ?? 0;
    const body = buildReminderBody(hojeCount, atrasadasCount);

    if (isDry) {
      dryPorUsuario.push({
        hoje: hojeCount,
        atrasados: atrasadasCount,
        assinaturas: userSubs.length,
        enviaria: body !== null,
      });
      if (!body) pulados += 1;
      continue;
    }

    if (!body) {
      pulados += 1;
      continue;
    }

    const { error: logError } = await supabaseAdmin
      .from("lembretes_log")
      .insert({
        user_id: userId,
        data: hoje,
      });

    if (logError) {
      const code = (logError as { code?: string }).code;
      if (code === "23505") {
        pulados += 1;
      } else {
        falhas += 1;
      }
      continue;
    }

    const payload = JSON.stringify({
      title: "Feito",
      body,
      url: "/",
    });

    let userSent = 0;
    let userOtherErrors = 0;
    const expiredIds: string[] = [];

    await Promise.all(
      userSubs.map(async (sub) => {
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
              TTL: SIX_HOURS_SECONDS,
              urgency: "normal",
            },
          );
          enviados += 1;
          userSent += 1;
        } catch (err: unknown) {
          const statusCode = (err as { statusCode?: number } | null)
            ?.statusCode;
          if (statusCode === 404 || statusCode === 410) {
            expiredIds.push(sub.id);
            removidos += 1;
          } else {
            falhas += 1;
            userOtherErrors += 1;
          }
        }
      }),
    );

    if (expiredIds.length > 0) {
      await supabaseAdmin
        .from("push_subscriptions")
        .delete()
        .in("id", expiredIds);
    }

    if (userSent === 0 && userOtherErrors > 0) {
      await supabaseAdmin
        .from("lembretes_log")
        .delete()
        .eq("user_id", userId)
        .eq("data", hoje);
    }
  }

  if (isDry) {
    return NextResponse.json({
      usuarios,
      enviados,
      pulados,
      removidos,
      falhas,
      hoje,
      por_usuario: dryPorUsuario,
    });
  }

  return NextResponse.json({
    usuarios,
    enviados,
    pulados,
    removidos,
    falhas,
  });
}
