/** Dinheiro em reais (pt-BR). Funções puras, sem React. */

const NUMBER_FORMAT = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Arredonda para centavos, sem ruído de ponto flutuante (0,1 + 0,2 vira 0,3). */
export function roundMoney(value: number): number {
  const rounded = Math.sign(value) * Math.round(Math.abs(value) * 100 + 1e-7) / 100;
  return rounded === 0 ? 0 : rounded;
}

/**
 * "R$ 1.400,50". Negativo sempre com "− " na frente; `signed` coloca "+ " nos positivos.
 * Quando `discreet: true`, vira "R$ ••••".
 */
export const DISCREET_MASK = "R$ ••••";

export function formatMoney(
  value: number,
  options?: { signed?: boolean; discreet?: boolean },
): string {
  if (options?.discreet) {
    return DISCREET_MASK;
  }
  const rounded = roundMoney(value);
  const body = `R$ ${NUMBER_FORMAT.format(Math.abs(rounded))}`;
  if (rounded < 0) return `− ${body}`;
  if (options?.signed && rounded > 0) return `+ ${body}`;
  return body;
}

/** Grupos de milhar válidos: 1 a 3 dígitos, depois grupos de exatamente 3. */
function validThousands(text: string, separator: string): boolean {
  const groups = text.split(separator);
  if (groups.length < 2) return /^\d+$/.test(text);
  if (!/^\d{1,3}$/.test(groups[0])) return false;
  return groups.slice(1).every((group) => /^\d{3}$/.test(group));
}

/**
 * Lê valores como "1.400,50", "1400,5", "1400.50", "1,400.50" e "R$ 350".
 * Devolve null quando não dá para entender. O sinal "-" é aceito (saldo inicial negativo).
 */
export function parseMoney(input: string): number | null {
  let text = input.replace(/R\$/gi, "").replace(/[\s\u00a0]/g, "");
  if (text === "") return null;

  let negative = false;
  if (text.startsWith("-") || text.startsWith("−")) {
    negative = true;
    text = text.slice(1);
  }
  if (!/^[\d.,]+$/.test(text) || !/\d/.test(text)) return null;

  const lastComma = text.lastIndexOf(",");
  const lastDot = text.lastIndexOf(".");
  let integer: string;
  let fraction = "";

  if (lastComma !== -1 && lastDot !== -1) {
    // Os dois separadores: o último é o decimal, o outro é o de milhar.
    const decimal = lastComma > lastDot ? "," : ".";
    const thousands = decimal === "," ? "." : ",";
    const index = text.lastIndexOf(decimal);
    const head = text.slice(0, index);
    fraction = text.slice(index + 1);
    if (head.includes(decimal) || !validThousands(head, thousands)) return null;
    integer = head.split(thousands).join("");
  } else if (lastComma !== -1) {
    // Só vírgula: decimal (pt-BR). Mais de uma vírgula é inválido.
    if (text.indexOf(",") !== lastComma) return null;
    integer = text.slice(0, lastComma);
    fraction = text.slice(lastComma + 1);
  } else if (lastDot !== -1) {
    const dots = text.split(".").length - 1;
    const after = text.slice(lastDot + 1);
    if (dots === 1 && after.length >= 1 && after.length <= 2) {
      integer = text.slice(0, lastDot); // "1400.50": decimal
      fraction = after;
    } else if (validThousands(text, ".")) {
      integer = text.split(".").join(""); // "1.400": milhar
    } else {
      return null;
    }
  } else {
    integer = text;
  }

  if (!/^\d*$/.test(integer) || !/^\d*$/.test(fraction) || fraction.length > 2) {
    return null;
  }
  const number = Number(`${integer === "" ? "0" : integer}.${fraction === "" ? "0" : fraction}`);
  if (!Number.isFinite(number)) return null;
  return roundMoney(negative ? -number : number);
}

