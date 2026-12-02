import { describe, expect, it } from "vitest";
import { DISCREET_MASK, formatMoney, parseMoney, roundMoney } from "@/lib/money";

describe("lib/money", () => {
  it("roundMoney elimina ruído de ponto flutuante e evita -0", () => {
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
    expect(roundMoney(1.005)).toBe(1.01);
    expect(roundMoney(-12.346)).toBe(-12.35);
    expect(Object.is(roundMoney(-0.001), 0)).toBe(true);
    expect(Object.is(roundMoney(-0), 0)).toBe(true);
  });

  it("parseMoney interpreta formatos pt-BR, decimais com ponto e negativos", () => {
    expect(parseMoney("1.400,50")).toBe(1400.5);
    expect(parseMoney("1400,5")).toBe(1400.5);
    expect(parseMoney("R$ 350")).toBe(350);
    expect(parseMoney("R$ 1.234.567,89")).toBe(1234567.89);
    expect(parseMoney("1.400")).toBe(1400);
    expect(parseMoney(",50")).toBe(0.5);
    expect(parseMoney("1400.50")).toBe(1400.5);
    expect(parseMoney("1,400.50")).toBe(1400.5);

    expect(parseMoney("-150,25")).toBe(-150.25);
    expect(parseMoney("− 150,25")).toBe(-150.25);
    expect(parseMoney("-R$ 50")).toBe(-50);
  });

  it("parseMoney devolve null para entradas inválidas", () => {
    const invalidInputs = [
      "",
      "   ",
      "R$",
      "abc",
      "12,345",
      "1.23.456,00",
      "12,34,56",
      "12.3456",
      "-",
      "--10",
    ];
    for (const input of invalidInputs) {
      expect(parseMoney(input)).toBeNull();
    }
  });

  it("formatMoney formata modo normal, signed e modo discreto", () => {
    expect(formatMoney(1400.5)).toBe("R$ 1.400,50");
    expect(formatMoney(0)).toBe("R$ 0,00");
    expect(formatMoney(-50)).toBe("− R$ 50,00");

    expect(formatMoney(50, { signed: true })).toBe("+ R$ 50,00");
    expect(formatMoney(0, { signed: true })).toBe("R$ 0,00");
    expect(formatMoney(-50, { signed: true })).toBe("− R$ 50,00");

    expect(formatMoney(1400.5, { discreet: true })).toBe(DISCREET_MASK);
    expect(formatMoney(-50, { discreet: true, signed: true })).toBe(DISCREET_MASK);
  });
});
