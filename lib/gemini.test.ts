import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GeminiError, callGemini, extractJsonObject } from "./gemini";

describe("extractJsonObject", () => {
  it("retorna objeto JSON limpo sem alterações", () => {
    const raw = '{"itens":[{"titulo":"Pagar luz","tipo":"unica","data":"2026-04-10"}]}';
    expect(extractJsonObject(raw)).toBe(raw);
  });

  it("extrai JSON dentro de bloco markdown ```json ... ``` com texto antes e depois", () => {
    const raw = [
      "Claro, aqui está a interpretação solicitada:",
      "```json",
      '{ "itens": [ { "titulo": "Academia", "tipo": "habito", "meta_semanal": 3 } ] }',
      "```",
      "Espero ter ajudado.",
    ].join("\n");

    const extracted = extractJsonObject(raw);
    expect(extracted).not.toBeNull();
    expect(JSON.parse(extracted!)).toEqual({
      itens: [{ titulo: "Academia", tipo: "habito", meta_semanal: 3 }],
    });
  });

  it("extrai JSON cercado por texto com chaves extras e chave não fechada antes", () => {
    const raw =
      'Nota {sem fechar e {contexto}: {"itens":[{"titulo":"Mercado","tipo":"unica","data":"2026-04-11"}]} Observação final {extra}.';

    const extracted = extractJsonObject(raw);
    expect(extracted).toBe(
      '{"itens":[{"titulo":"Mercado","tipo":"unica","data":"2026-04-11"}]}',
    );
  });

  it("preserva strings com chaves, aspas escapadas e barras invertidas sem quebrar o recorte", () => {
    const raw =
      'Resultado: {"itens":[{"titulo":"Reunião {urgente} \\"A\\" } e \\\\","tipo":"unica","data":"2026-04-12"}]} fim {ignorar}';

    const extracted = extractJsonObject(raw);
    expect(extracted).not.toBeNull();
    expect(JSON.parse(extracted!)).toEqual({
      itens: [
        {
          titulo: 'Reunião {urgente} "A" } e \\',
          tipo: "unica",
          data: "2026-04-12",
        },
      ],
    });
  });

  it("lida com objetos aninhados em múltiplos níveis", () => {
    const raw = 'Texto {"itens":[{"titulo":"A","meta":{"a":{"b":1}}}]} depois';
    const extracted = extractJsonObject(raw);
    expect(extracted).toBe('{"itens":[{"titulo":"A","meta":{"a":{"b":1}}}]}');
  });

  it("retorna null para texto sem JSON, JSON inválido ou array puro", () => {
    expect(extractJsonObject("")).toBeNull();
    expect(extractJsonObject("   ")).toBeNull();
    expect(extractJsonObject("Sem nenhum objeto aqui")).toBeNull();
    expect(extractJsonObject('{"itens": [}')).toBeNull();
    expect(extractJsonObject('[{"titulo":"só array"}]')).toBeNull();
  });
});

describe("callGemini", () => {
  const originalKey = process.env.GROQ_API_KEY;
  const originalModel = process.env.GROQ_MODEL;

  beforeEach(() => {
    process.env.GROQ_API_KEY = "test-groq-key";
    process.env.GROQ_MODEL = "gpt-oss-20b";
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    if (originalKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = originalKey;

    if (originalModel === undefined) delete process.env.GROQ_MODEL;
    else process.env.GROQ_MODEL = originalModel;

    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("lança GeminiError('auth') sem chamar fetch quando GROQ_API_KEY está ausente", async () => {
    delete process.env.GROQ_API_KEY;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      callGemini("pagar luz amanhã", "2026-04-10", "sexta-feira"),
    ).rejects.toMatchObject({ name: "Error", kind: "auth" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("envia payload esperado sem response_format e retorna o conteúdo da resposta", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"itens":[]}' } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const output = await callGemini(
      "pagar luz amanhã",
      "2026-04-10",
      "sexta-feira",
      ["Casa"],
    );

    expect(output).toBe('{"itens":[]}');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.model).toBe("gpt-oss-20b");
    expect(body.temperature).toBe(0.1);
    expect(body.response_format).toBeUndefined();
  });

  it("retenta uma vez em HTTP 5xx transitório e retorna sucesso na segunda tentativa", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("bad gateway", { status: 502 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: '{"itens":[{"titulo":"Ok"}]}' } }],
          }),
          { status: 200 },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const output = await callGemini("teste", "2026-04-10", "sexta-feira");
    expect(output).toBe('{"itens":[{"titulo":"Ok"}]}');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("retenta uma vez em falha transitória de rede e falha com 'other' se persistir", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("network down"))
      .mockRejectedValueOnce(new TypeError("network still down"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      callGemini("teste", "2026-04-10", "sexta-feira"),
    ).rejects.toSatisfy(
      (err: unknown) => err instanceof GeminiError && err.kind === "other",
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("não retenta em 401, 404, 429 ou 400 e mapeia o tipo de erro corretamente", async () => {
    const cases: Array<{ status: number; expected: GeminiError["kind"] }> = [
      { status: 401, expected: "auth" },
      { status: 403, expected: "auth" },
      { status: 404, expected: "model" },
      { status: 429, expected: "rate" },
      { status: 400, expected: "other" },
    ];

    for (const { status, expected } of cases) {
      const fetchMock = vi
        .fn()
        .mockResolvedValue(new Response("err", { status }));
      vi.stubGlobal("fetch", fetchMock);

      await expect(
        callGemini("teste", "2026-04-10", "sexta-feira"),
      ).rejects.toSatisfy(
        (err: unknown) => err instanceof GeminiError && err.kind === expected,
      );
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }
  });

  it("não retenta em AbortError (timeout) e lança GeminiError('other')", async () => {
    const abortErr = new Error("Aborted");
    abortErr.name = "AbortError";
    const fetchMock = vi.fn().mockRejectedValue(abortErr);
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      callGemini("teste", "2026-04-10", "sexta-feira"),
    ).rejects.toSatisfy(
      (err: unknown) => err instanceof GeminiError && err.kind === "other",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
