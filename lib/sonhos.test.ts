import { describe, expect, it } from "vitest";
import {
  mapSonhoRow,
  normalizeSonhoEtapas,
  ordenarSonhos,
  progressoSonho,
  resumoSonhos,
} from "./sonhos";
import type { Sonho } from "./types";

function makeSonho(overrides: Partial<Sonho> = {}): Sonho {
  return {
    id: "s1",
    titulo: "Viagem ao Japão",
    descricao: null,
    valor_estimado: null,
    prazo: null,
    etiqueta_id: null,
    etapas: [],
    realizado: false,
    realizado_em: null,
    criado_em: "2026-04-01T12:00:00Z",
    ...overrides,
  };
}

describe("mapSonhoRow", () => {
  it("converte numeric como string com arredondamento e normaliza etapas", () => {
    const sonho = mapSonhoRow({
      id: "s1",
      titulo: "Comprar bicicleta",
      descricao: "Para pedalar no parque",
      valor_estimado: "1250.345",
      prazo: "2026-09-15",
      etiqueta_id: "e1",
      etapas: [
        { id: "p1", titulo: "Pesquisar modelos", feito: true },
        { id: "p2", titulo: "  Guardar entrada  ", feito: false },
        { id: "", titulo: "Sem id", feito: false },
        { id: "p3", titulo: "   ", feito: true },
        null,
        "invalido",
      ],
      realizado: false,
      realizado_em: "2026-05-01",
      criado_em: "2026-04-01T10:00:00Z",
    });

    expect(sonho).toEqual({
      id: "s1",
      titulo: "Comprar bicicleta",
      descricao: "Para pedalar no parque",
      valor_estimado: 1250.35,
      prazo: "2026-09-15",
      etiqueta_id: "e1",
      etapas: [
        { id: "p1", titulo: "Pesquisar modelos", feito: true },
        { id: "p2", titulo: "Guardar entrada", feito: false },
      ],
      realizado: false,
      // Invariante: realizado_em deve ser null quando realizado === false
      realizado_em: null,
      criado_em: "2026-04-01T10:00:00Z",
    });
  });

  it("trata valores nulos, negativos e etapas não-array com segurança", () => {
    const negativo = mapSonhoRow({
      id: "s2",
      titulo: "Teste",
      descricao: "",
      valor_estimado: -50,
      prazo: "",
      etiqueta_id: "",
      etapas: { broken: true },
      realizado: true,
      realizado_em: "2026-05-20",
      criado_em: "2026-04-01T10:00:00Z",
    });

    expect(negativo.valor_estimado).toBeNull();
    expect(negativo.descricao).toBeNull();
    expect(negativo.prazo).toBeNull();
    expect(negativo.etiqueta_id).toBeNull();
    expect(negativo.etapas).toEqual([]);
    expect(negativo.realizado).toBe(true);
    expect(negativo.realizado_em).toBe("2026-05-20");
    expect(normalizeSonhoEtapas(null)).toEqual([]);
  });

  it("aceita valor_estimado igual a zero", () => {
    const gratuito = mapSonhoRow({
      id: "s3",
      titulo: "Aprender xadrez",
      valor_estimado: "0",
      etapas: [],
      realizado: false,
      criado_em: "2026-04-01T10:00:00Z",
    });
    expect(gratuito.valor_estimado).toBe(0);
  });
});

describe("progressoSonho", () => {
  it("retorna 0% para sonho sem etapas em andamento e 100% quando realizado", () => {
    expect(progressoSonho(makeSonho({ etapas: [], realizado: false }))).toEqual({
      feitas: 0,
      total: 0,
      percentual: 0,
    });
    expect(progressoSonho(makeSonho({ etapas: [], realizado: true }))).toEqual({
      feitas: 0,
      total: 0,
      percentual: 100,
    });
  });

  it("calcula progresso parcial e completo arredondado", () => {
    const parcial = makeSonho({
      etapas: [
        { id: "1", titulo: "A", feito: true },
        { id: "2", titulo: "B", feito: false },
        { id: "3", titulo: "C", feito: false },
      ],
    });
    expect(progressoSonho(parcial)).toEqual({
      feitas: 1,
      total: 3,
      percentual: 33,
    });

    const completo = makeSonho({
      etapas: [
        { id: "1", titulo: "A", feito: true },
        { id: "2", titulo: "B", feito: true },
      ],
      realizado: false,
    });
    expect(progressoSonho(completo)).toEqual({
      feitas: 2,
      total: 2,
      percentual: 100,
    });
  });
});

describe("ordenarSonhos", () => {
  it("ordena em andamento (prazo asc, depois sem prazo por criado_em desc) antes de realizados (realizado_em desc)", () => {
    const lista = [
      makeSonho({
        id: "r-antigo",
        titulo: "Realizado antigo",
        realizado: true,
        realizado_em: "2026-01-10",
        criado_em: "2025-12-01T00:00:00Z",
      }),
      makeSonho({
        id: "sem-prazo-antigo",
        titulo: "Sem prazo antigo",
        prazo: null,
        criado_em: "2026-03-01T10:00:00Z",
      }),
      makeSonho({
        id: "prazo-longe",
        titulo: "Prazo longe",
        prazo: "2026-12-01",
        criado_em: "2026-04-01T10:00:00Z",
      }),
      makeSonho({
        id: "r-fallback",
        titulo: "Realizado sem data",
        realizado: true,
        realizado_em: null,
        criado_em: "2026-03-15T10:00:00Z",
      }),
      makeSonho({
        id: "sem-prazo-novo",
        titulo: "Sem prazo novo",
        prazo: null,
        criado_em: "2026-04-05T10:00:00Z",
      }),
      makeSonho({
        id: "prazo-perto",
        titulo: "Prazo perto",
        prazo: "2026-06-01",
        criado_em: "2026-02-01T10:00:00Z",
      }),
      makeSonho({
        id: "r-recente",
        titulo: "Realizado recente",
        realizado: true,
        realizado_em: "2026-04-10",
        criado_em: "2026-01-01T00:00:00Z",
      }),
    ];

    const originalIds = lista.map((s) => s.id);
    const ordered = ordenarSonhos(lista);

    // Não muta o array original
    expect(lista.map((s) => s.id)).toEqual(originalIds);

    expect(ordered.map((s) => s.id)).toEqual([
      "prazo-perto",
      "prazo-longe",
      "sem-prazo-novo",
      "sem-prazo-antigo",
      "r-recente",
      "r-fallback",
      "r-antigo",
    ]);
  });
});

describe("resumoSonhos", () => {
  it("conta em andamento, realizados e soma valor_estimado apenas dos em andamento sem ruído de ponto flutuante", () => {
    const resumo = resumoSonhos([
      makeSonho({ id: "1", valor_estimado: 0.1, realizado: false }),
      makeSonho({ id: "2", valor_estimado: 0.2, realizado: false }),
      makeSonho({ id: "3", valor_estimado: null, realizado: false }),
      makeSonho({ id: "4", valor_estimado: 5000, realizado: true, realizado_em: "2026-04-01" }),
    ]);

    expect(resumo).toEqual({
      emAndamento: 3,
      realizados: 1,
      valorEstimadoEmAndamento: 0.3,
    });
  });

  it("retorna zeros para lista vazia", () => {
    expect(resumoSonhos([])).toEqual({
      emAndamento: 0,
      realizados: 0,
      valorEstimadoEmAndamento: 0,
    });
  });
});
