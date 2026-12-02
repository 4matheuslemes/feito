const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const TIMEOUT_MS = 15_000; // Groq é rápido o suficiente para 15s cobrirem a chamada com folga
const MAX_TRANSIENT_ATTEMPTS = 2;

export type AIErrorKind = "auth" | "model" | "rate" | "other";

export const GEMINI_ERROR_MESSAGES: Record<AIErrorKind, string> = {
  auth: "A chave do Groq é inválida.",
  model: "O modelo configurado em GROQ_MODEL não foi encontrado.",
  rate: "Limite gratuito do Groq atingido. Tente novamente mais tarde.",
  other: "Não foi possível interpretar agora.",
};

export class GeminiError extends Error {
  readonly kind: AIErrorKind;
  constructor(kind: AIErrorKind) {
    super(GEMINI_ERROR_MESSAGES[kind]);
    this.kind = kind;
  }
}

function isPlainJsonObject(value: unknown): boolean {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Varre o texto procurando o primeiro objeto `{ ... }` balanceado e parseável
 * como JSON, ignorando chaves dentro de strings (inclusive com `\"` e `\\`).
 */
function findFirstValidJsonObject(text: string): string | null {
  for (
    let start = text.indexOf("{");
    start !== -1;
    start = text.indexOf("{", start + 1)
  ) {
    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let i = start; i < text.length; i += 1) {
      const ch = text[i];

      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }

      if (ch === '"') {
        inString = true;
        continue;
      }

      if (ch === "{") {
        depth += 1;
      } else if (ch === "}") {
        depth -= 1;
        if (depth === 0) {
          const candidate = text.slice(start, i + 1);
          try {
            const parsed: unknown = JSON.parse(candidate);
            if (isPlainJsonObject(parsed)) {
              return candidate;
            }
          } catch {
            // Pode haver texto com chaves antes do JSON real; tenta a próxima `{`.
          }
          break;
        }
      }
    }
  }

  return null;
}

/**
 * Extrai e limpa o objeto JSON da resposta textual da LLM.
 * Lida com blocos markdown (```json ... ```), texto extra antes/depois,
 * chaves aninhadas e strings contendo `{` ou `}` sem quebrar o recorte.
 */
export function extractJsonObject(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (isPlainJsonObject(parsed)) {
        return trimmed;
      }
    } catch {
      // Pode haver múltiplos objetos ou texto com chaves; segue para os fallbacks.
    }
  }

  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return null;
    } catch {
      // Não é um array JSON puro; segue para os fallbacks.
    }
  }

  const fenceRegex = /```(?:json)?\s*([\s\S]*?)```/gi;
  for (const match of trimmed.matchAll(fenceRegex)) {
    const fenced = (match[1] ?? "").trim();
    if (fenced.startsWith("[") && fenced.endsWith("]")) {
      try {
        if (Array.isArray(JSON.parse(fenced))) continue;
      } catch {
        // segue para extração dentro do bloco
      }
    }
    const extracted = findFirstValidJsonObject(fenced);
    if (extracted) return extracted;
  }

  return findFirstValidJsonObject(trimmed);
}

function buildSystemInstruction(
  today: string,
  weekdayName: string,
  etiquetas: readonly string[] = [],
): string {
  const etiquetasRule =
    etiquetas.length > 0
      ? `- Etiquetas disponíveis: [${etiquetas.map((e) => `"${e}"`).join(", ")}]. Escolha a etiqueta MAIS adequada estritamente entre esses nomes recebidos ou null. NUNCA invente nomes fora dessa lista.`
      : "- Como nenhuma etiqueta foi informada, use null no campo 'etiqueta'.";

  return [
    `Você interpreta pedidos para um app de checklist pessoal. A data de hoje é ${today} (${weekdayName}).`,
    "Interprete o texto do usuário e responda SOMENTE JSON no formato exato abaixo, sem markdown ou explicações:",
    '{ "itens": [ { "titulo": "string", "tipo": "unica" | "semanal" | "habito" | "mensal", "data": "YYYY-MM-DD" | null, "dias_da_semana": [0,1,2,3,4,5,6] | null, "meta_semanal": 1..7 | null, "dia_do_mes": 1..31 | null, "data_inicio": "YYYY-MM-DD" | null, "data_fim": "YYYY-MM-DD" | null, "etiqueta": "string" | null, "valor": number | null, "fluxo": "entrada" | "saida" | null } ] }',
    "Regras:",
    "- Cada tarefa, hábito ou conta mensal distinta vira um item no array. O título deve ser curto e em português.",
    "- Quando o texto indicar REPETIÇÃO MENSAL (ex: 'todo mês', 'todos os meses', 'mensal', 'mensalmente', 'todo dia 10') com um dia do mês, o item é 'mensal' com 'dia_do_mes' (inteiro de 1 a 31) e 'data_fim' apenas se o texto informar 'até ...' (caso contrário, use null em 'data_fim'). Atenção: frases como 'pagar luz dia 10' SEM ideia de repetição mensal continuam 'unica' com o campo 'data'.",
    "- Quando o texto disser uma FREQUÊNCIA semanal sem dias específicos (ex: '3x por semana', 'três vezes na semana', '5 vezes por semana') e NÃO houver valor em dinheiro, o item é 'habito' com 'meta_semanal' (inteiro de 1 a 7) igual à frequência, e 'data_fim' apenas se o texto informar 'até ...' (caso contrário, use null em 'data_fim').",
    "- Quando o texto nomear DIAS específicos da semana (ex: 'toda segunda e quarta', 'às terças e quintas'), continua 'semanal' com 'dias_da_semana', 'data_inicio' e 'data_fim'. Não crie as datas finais em si.",
    "- Itens com data específica ou valor SEM repetição semanal ou mensal continuam 'unica' com o campo 'data'.",
    "- Dias da semana: 0 é domingo, 6 é sábado.",
    "- Se um item 'semanal' não tiver data final, use o último dia do mês seguinte ao de hoje.",
    etiquetasRule,
    "- Extraia o valor em reais quando o texto trouxer um (aceite 'R$ 350', '350 reais', '1.400,50') como número decimal positivo (ex: 350 ou 1400.5) ou null se não houver valor. Não invente valores.",
    "- 'fluxo': 'entrada' para receber, salário, entrada, recebimento, venda ou reembolso; e 'saida' nos demais casos com valor. Sem valor, use null em 'fluxo'.",
    "- Em itens semanais, o valor se refere a cada ocorrência; em itens mensais, o valor se refere a cada mês.",
    "- Saída DEVE ser um JSON válido contendo a raiz 'itens'.",
  ].join("\n");
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === "AbortError";
}

function mapStatusToErrorKind(status: number): AIErrorKind {
  if (status === 401 || status === 403) return "auth";
  if (status === 404) return "model";
  if (status === 429) return "rate";
  return "other";
}

export async function callGemini(
  text: string,
  today: string,
  weekdayName: string,
  etiquetas: readonly string[] = [],
): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  const modelName = process.env.GROQ_MODEL?.trim() || "gpt-oss-20b";

  if (!apiKey) throw new GeminiError("auth");

  const payload = JSON.stringify({
    model: modelName,
    messages: [
      {
        role: "system",
        content: buildSystemInstruction(today, weekdayName, etiquetas),
      },
      { role: "user", content: text },
    ],
    // Mantemos `response_format` desativado de propósito: modelos como `gpt-oss-20b`
    // na Groq podem rejeitar `{ type: "json_object" }` ou falhar com HTTP 400
    // (`json_validate_failed`). A integridade do JSON é garantida por `extractJsonObject`
    // somado à validação estrita via Zod (`parseInterpretation`).
    temperature: 0.1,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    for (let attempt = 1; attempt <= MAX_TRANSIENT_ATTEMPTS; attempt += 1) {
      const canRetry = attempt < MAX_TRANSIENT_ATTEMPTS;

      try {
        const response = await fetch(GROQ_URL, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: payload,
          signal: controller.signal,
        });

        if (!response.ok) {
          const errText = await response.text().catch(() => "");
          const status = response.status;
          console.error(`ERRO GROQ (${status}):`, errText);

          // Erros 5xx são transitórios: tenta novamente antes de falhar.
          if (status >= 500 && status < 600 && canRetry) {
            continue;
          }

          throw new GeminiError(mapStatusToErrorKind(status));
        }

        const data = (await response.json()) as {
          choices?: Array<{ message?: { content?: unknown } }>;
        };
        const content = data.choices?.[0]?.message?.content;
        return typeof content === "string" ? content : "";
      } catch (err: unknown) {
        if (err instanceof GeminiError) throw err;

        if (err instanceof Error) {
          console.error("ERRO DE REDE/TIMEOUT GROQ:", err.message);
        } else {
          console.error("ERRO DE REDE/TIMEOUT GROQ:", err);
        }

        if (!isAbortError(err) && !controller.signal.aborted && canRetry) {
          continue;
        }
        throw new GeminiError("other");
      }
    }

    throw new GeminiError("other");
  } finally {
    clearTimeout(timer);
  }
}
