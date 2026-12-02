import { NextResponse } from "next/server";
import {
  GEMINI_ERROR_MESSAGES,
  GeminiError,
  callGemini,
  extractJsonObject,
} from "@/lib/gemini";
import {
  MAX_ITEMS_PER_ENTRY,
  DAY_NAMES,
  generateWeeklyDates,
  parseISODate,
} from "@/lib/dates";
import { interpretRequestSchema, parseInterpretation } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";
import type { InterpretedItem } from "@/lib/types";

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return fail("Sessão expirada. Entre novamente.", 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Requisição inválida.", 400);
  }

  const input = interpretRequestSchema.safeParse(body);
  if (!input.success) {
    return fail("Informe um texto de 1 a 500 caracteres.", 400);
  }

  const { texto, hoje, etiquetas } = input.data;
  const weekdayName = DAY_NAMES[parseISODate(hoje).getDay()];

  try {
    let items: InterpretedItem[] | null = null;
    let lastError: unknown = null;

    // Até 2 tentativas caso a resposta da IA venha fora do formato JSON esperado.
    // Retries de erros transitórios HTTP/rede (5xx) ficam encapsulados em callGemini.
    for (let attempt = 0; attempt < 2 && !items; attempt += 1) {
      try {
        const output = await callGemini(texto, hoje, weekdayName, etiquetas);
        const jsonStr = extractJsonObject(output);
        if (!jsonStr) {
          lastError = new Error("Resposta da IA sem objeto JSON válido.");
          console.warn(
            `[interpretar] Tentativa ${attempt + 1} sem objeto JSON válido. Retentando...`,
          );
          continue;
        }

        items = parseInterpretation(jsonStr, hoje, etiquetas);
        if (!items) {
          lastError = new Error("JSON da IA não passou na validação de schema.");
          console.warn(
            `[interpretar] Tentativa ${attempt + 1} falhou na validação do JSON. Retentando...`,
          );
        }
      } catch (err) {
        if (err instanceof GeminiError) {
          throw err;
        }
        lastError = err;
        console.warn(
          `[interpretar] Tentativa ${attempt + 1} falhou no parse do JSON. Retentando...`,
        );
      }
    }

    if (!items) {
      if (lastError instanceof GeminiError) throw lastError;
      // Se quebrou nas duas tentativas, logamos o erro real (o que causou a falha no parse)
      console.error(`[interpretar] Falha após 2 tentativas. Último erro:`, lastError);
      return fail("Não foi possível interpretar agora.", 502);
    }

    for (const item of items) {
      if (item.tipo === "habito") {
        item.meta_semanal = Math.max(1, Math.min(7, Math.round(item.meta_semanal)));
        if (item.data_fim && item.data_fim < hoje) {
          return fail(
            "A data final do hábito deve ser igual ou posterior a hoje.",
            422,
          );
        }
        continue;
      }
      if (item.tipo === "mensal") {
        item.dia_do_mes = Math.max(1, Math.min(31, Math.round(item.dia_do_mes)));
        if (item.data_fim && item.data_fim < hoje) {
          return fail(
            "A data final da conta mensal deve ser igual ou posterior a hoje.",
            422,
          );
        }
        continue;
      }
      if (item.tipo !== "semanal") continue;
      const total = generateWeeklyDates(
        item.data_inicio,
        item.data_fim,
        item.dias_da_semana,
      ).length;
      if (total === 0) {
        return fail(
          "O período interpretado não contém nenhum dia válido. Informe uma data final mais distante.",
          422,
        );
      }
      if (total > MAX_ITEMS_PER_ENTRY) {
        return fail(
          `Um item geraria mais de ${MAX_ITEMS_PER_ENTRY} itens. Informe uma data final mais próxima.`,
          422,
        );
      }
    }

    return NextResponse.json({ itens: items });
  } catch (error) {
    // Este catch agora pega apenas erros críticos (como falhas de rede na callGemini ou o rate limit 429)
    const kind = error instanceof GeminiError ? error.kind : "other";
    console.error(`[interpretar] falha crítica na IA: ${kind}`);
    return fail(GEMINI_ERROR_MESSAGES[kind] || "Ocorreu um erro ao processar a requisição.", kind === "rate" ? 429 : 502);
  }
}