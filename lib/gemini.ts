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
    "- Saída DEVE ser um JSON válido contendo a raiz 'itens'."
  ].join("\n");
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
          { role: "system", "content": buildSystemInstruction(today, weekdayName, etiquetas) },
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