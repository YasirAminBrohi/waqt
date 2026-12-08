import Decimal from "decimal.js";

export const DEFAULT_CURRENCY = "PKR";

const CURRENCY_SYMBOLS: Record<string, string> = {
  PKR: "Rs.",
  USD: "$",
  EUR: "€",
  GBP: "£",
  AED: "AED",
  SAR: "SAR",
};

export function toDecimal(value: Decimal.Value | null | undefined): Decimal {
  if (value === null || value === undefined || value === "") {
    return new Decimal(0);
  }
  return new Decimal(value.toString());
}

export function addMoney(
  ...values: Array<Decimal.Value | null | undefined>
): Decimal {
  return values.reduce<Decimal>(
    (acc, val) => acc.plus(toDecimal(val)),
    new Decimal(0)
  );
}

export function subtractMoney(
  a: Decimal.Value | null | undefined,
  b: Decimal.Value | null | undefined
): Decimal {
  return toDecimal(a).minus(toDecimal(b));
}

export function formatMoney(
  value: Decimal.Value | null | undefined,
  currency = DEFAULT_CURRENCY
): string {
  const dec = toDecimal(value);
  const symbol = CURRENCY_SYMBOLS[currency] ?? currency;
  const absFormatted = dec.abs().toNumber().toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const sign = dec.isNegative() ? "-" : "";
  return `${sign}${symbol} ${absFormatted}`;
}

export function percentageOf(
  part: Decimal.Value | null | undefined,
  total: Decimal.Value | null | undefined
): number {
  const t = toDecimal(total);
  if (t.lte(0)) return 0;
  return toDecimal(part).div(t).times(100).toDecimalPlaces(1).toNumber();
}
