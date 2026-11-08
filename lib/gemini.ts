const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const TIMEOUT_MS = 15_000; // Groq é tão rápido que 15s é mais que suficiente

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

function buildSystemInstruction(today: string, weekdayName: string): string {
  return [
    `Você interpreta pedidos para um app de checklist pessoal. A data de hoje é ${today} (${weekdayName}).`,
    "Interprete o texto do usuário e responda SOMENTE JSON no formato exato abaixo, sem markdown ou explicações:",
    '{ "itens": [ { "titulo": "string", "tipo": "unica" | "semanal", "data": "YYYY-MM-DD", "dias_da_semana": [0,1,2,3,4,5,6], "data_inicio": "YYYY-MM-DD", "data_fim": "YYYY-MM-DD" } ] }',
    "Regras:",
    "- Cada tarefa distinta vira um item no array. O título deve ser curto e em português.",
    "- Tarefa em data específica: tipo 'unica' com o campo 'data'.",
    "- Tarefa repetida: tipo 'semanal' com 'dias_da_semana', 'data_inicio' e 'data_fim'. Não crie as datas finais em si.",
    "- Dias da semana: 0 é domingo, 6 é sábado. Distribua bem se não especificado (ex: 3x na semana = [1, 3, 5]).",
    "- Se um item semanal não tiver data final, use o último dia do mês seguinte ao de hoje.",
    "- Saída DEVE ser um JSON válido contendo a raiz 'itens'."
  ].join("\n");
}

export async function callGemini(
  text: string,
  today: string,
  weekdayName: string,
): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  const modelName = process.env.GROQ_MODEL?.trim() || "gpt-oss-20b";

  if (!apiKey) throw new GeminiError("auth");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: modelName,
        messages: [
          { role: "system", "content": buildSystemInstruction(today, weekdayName) },
          { role: "user", "content": text }
        ],
        // response_format: { type: "json_object" }, // <-- COMENTE OU APAGUE ESTA LINHA
        temperature: 0.1
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      const status = response.status;
      console.error(`ERRO GROQ (${status}):`, errText);

      if (status === 401 || status === 403) throw new GeminiError("auth");
      if (status === 404) throw new GeminiError("model");
      if (status === 429) throw new GeminiError("rate");
      throw new GeminiError("other");
    }

    const data = await response.json();
    return data.choices?.[0]?.message?.content || "";

  } catch (err: unknown) {
    if (err instanceof GeminiError) throw err;
    if (err instanceof Error) {
      console.error("ERRO DE REDE/TIMEOUT GROQ:", err.message);
    } else {
      console.error("ERRO DE REDE/TIMEOUT GROQ:", err);
    }
    throw new GeminiError("other");
  } finally {
    clearTimeout(timer);
  }
}