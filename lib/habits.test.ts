import { describe, expect, it } from "vitest";
import {
  contagemNaSemana,
  habitosParaHoje,
  melhorSequenciaDeSemanas,
  sequenciaDeSemanas,
  ultimasSemanas,
} from "@/lib/habits";
import type { Habito, RegistroHabito } from "@/lib/types";

function makeHabito(overrides: Partial<Habito> = {}): Habito {
  return {
    id: "h1",
    titulo: "Correr",
    meta_semanal: 3,
    data_inicio: "2026-03-02", // segunda-feira
    data_fim: null,
    etiqueta_id: null,
    ativo: true,
    ...overrides,
  };
}

function makeRegistros(habitoId: string, datas: readonly string[]): RegistroHabito[] {
  return datas.map((data, idx) => ({
    id: `${habitoId}-${idx}-${data}`,
    habito_id: habitoId,
    data,
  }));
}

describe("lib/habits", () => {
  it("semana atual em andamento conta se cumprida, mas NÃO quebra a sequência se ainda não cumprida", () => {
    const habito = makeHabito({ data_inicio: "2026-03-02", meta_semanal: 2 });
    // Semanas cumpridas: 2026-03-02 e 2026-03-09. Semana atual: 2026-03-16 (quarta 2026-03-18)
    const regsBase = makeRegistros("h1", [
      "2026-03-02",
      "2026-03-04",
      "2026-03-09",
      "2026-03-11",
      "2026-03-16", // apenas 1 registro na semana atual (meta = 2)
    ]);

    expect(sequenciaDeSemanas(habito, regsBase, "2026-03-18")).toBe(2);
    expect(melhorSequenciaDeSemanas(habito, regsBase, "2026-03-18")).toBe(2);

    // Ao cumprir a meta na semana atual em andamento, passa a contar (+1)
    const regsCumprida = [...regsBase, ...makeRegistros("h1", ["2026-03-18"])];
    expect(sequenciaDeSemanas(habito, regsCumprida, "2026-03-18")).toBe(3);
    expect(melhorSequenciaDeSemanas(habito, regsCumprida, "2026-03-18")).toBe(3);
  });

  it("semana de data_inicio conta se cumprida, mas NÃO quebra a sequência se não cumprida", () => {
    // Hábito começou na sexta-feira 2026-03-06 (semana de 2026-03-02..2026-03-08), meta = 3
    const habito = makeHabito({ data_inicio: "2026-03-06", meta_semanal: 3 });

    // Na semana inicial fez apenas 1 registro (06/03), mas cumpriu as duas seguintes (09/03 e 16/03)
    const regsIncompleta = makeRegistros("h1", [
      "2026-03-06",
      "2026-03-09",
      "2026-03-10",
      "2026-03-12",
      "2026-03-16",
      "2026-03-17",
      "2026-03-19",
    ]);
    // Hoje = sexta 2026-03-20
    expect(sequenciaDeSemanas(habito, regsIncompleta, "2026-03-20")).toBe(2);
    expect(melhorSequenciaDeSemanas(habito, regsIncompleta, "2026-03-20")).toBe(2);

    // Se cumprir os 3 dias ainda na semana inicial (sex, sáb, dom), a semana de início conta (+1)
    const regsCompleta = [
      ...regsIncompleta,
      ...makeRegistros("h1", ["2026-03-07", "2026-03-08"]),
    ];
    expect(sequenciaDeSemanas(habito, regsCompleta, "2026-03-20")).toBe(3);
    expect(melhorSequenciaDeSemanas(habito, regsCompleta, "2026-03-20")).toBe(3);
  });

  it("semana intermediária não cumprida quebra sequenciaDeSemanas e preserva melhorSequenciaDeSemanas", () => {
    const habito = makeHabito({ data_inicio: "2026-03-02", meta_semanal: 2 });
    const registros = makeRegistros("h1", [
      // Semana 02/03: cumprida
      "2026-03-02",
      "2026-03-03",
      // Semana 09/03: cumprida
      "2026-03-09",
      "2026-03-10",
      // Semana 16/03: falhou (só 1 registro)
      "2026-03-16",
      // Semana 23/03: cumprida
      "2026-03-23",
      "2026-03-24",
      // Semana 30/03 (atual em 2026-04-01): ainda com 0
    ]);

    expect(sequenciaDeSemanas(habito, registros, "2026-04-01")).toBe(1);
    expect(melhorSequenciaDeSemanas(habito, registros, "2026-04-01")).toBe(2);
  });

  it("ignora registros duplicados no mesmo dia, fora da vigência e avalia data_fim e hábito futuro", () => {
    const habito = makeHabito({
      data_inicio: "2026-03-04", // quarta-feira da semana 2026-03-02..2026-03-08
      data_fim: "2026-03-15",
      meta_semanal: 2,
    });
    const registros = makeRegistros("h1", [
      "2026-03-02", // mesma semana, mas antes de data_inicio
      "2026-03-04",
      "2026-03-04", // duplicado no mesmo dia
      "2026-03-09",
      "2026-03-10",
      "2026-03-16", // após data_fim
      "2026-03-17", // após data_fim
    ]);

    // contagemNaSemana não filtra vigência: conta 02/03 e 04/03 únicos = 2
    expect(contagemNaSemana("h1", registros, "2026-03-04")).toBe(2);
    // Em sequenciaDeSemanas, registros fora de vigência e duplicados são ignorados:
    // Semana 02/03 é inicial incompleta (apenas 04/03 válido); semana 09/03 cumprida (2 dias).
    expect(sequenciaDeSemanas(habito, registros, "2026-03-25")).toBe(1);

    const futuro = makeHabito({ data_inicio: "2026-04-01" });
    expect(sequenciaDeSemanas(futuro, registros, "2026-03-25")).toBe(0);
    expect(melhorSequenciaDeSemanas(futuro, registros, "2026-03-25")).toBe(0);

    const resumoSemanas = ultimasSemanas(habito, registros, "2026-03-25", 2);
    expect(resumoSemanas).toHaveLength(2);
    expect(resumoSemanas[0]).toMatchObject({ inicio: "2026-03-02", contagem: 1, cumprida: false });
    expect(resumoSemanas[1]).toMatchObject({ inicio: "2026-03-09", contagem: 2, cumprida: true });
  });

  it("habitosParaHoje conta apenas hábitos ativos, vigentes, sem registro hoje e sem meta batida", () => {
    const hoje = "2026-03-18"; // quarta-feira (semana 2026-03-16..2026-03-22)
    const habitos: Habito[] = [
      makeHabito({ id: "conta", meta_semanal: 3, data_inicio: "2026-03-02" }),
      makeHabito({ id: "inativo", ativo: false }),
      makeHabito({ id: "futuro", data_inicio: "2026-03-19" }),
      makeHabito({ id: "encerrado", data_fim: "2026-03-17" }),
      makeHabito({ id: "ja-feito-hoje", meta_semanal: 3 }),
      makeHabito({ id: "meta-batida", meta_semanal: 2 }),
    ];

    const registros: RegistroHabito[] = [
      ...makeRegistros("conta", ["2026-03-16"]),
      ...makeRegistros("ja-feito-hoje", ["2026-03-18"]),
      ...makeRegistros("meta-batida", ["2026-03-16", "2026-03-17"]),
    ];

    expect(habitosParaHoje(habitos, registros, hoje)).toBe(1);
    expect(habitosParaHoje(habitos, registros, "")).toBe(0);
  });
});
