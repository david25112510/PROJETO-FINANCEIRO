import { Prisma } from "@prisma/client";

type Regra = { valorPrevisto: number | Prisma.Decimal; reajustePercentual: number | Prisma.Decimal; primeiroReajusteMes: string | null };

export function deslocarMes(mes: string, distancia: number) {
  const [ano, numero] = mes.split("-").map(Number);
  return new Date(Date.UTC(ano, numero - 1 + distancia, 1)).toISOString().slice(0, 7);
}

/** Valor-base anterior ao primeiro reajuste, com arredondamento a cada aniversário. */
export function valorFixoNoMes(regra: Regra, mes: string) {
  let valor = new Prisma.Decimal(regra.valorPrevisto);
  if (!regra.primeiroReajusteMes || mes < regra.primeiroReajusteMes) return valor.toNumber();
  const [ano, m] = mes.split("-").map(Number);
  const [anoInicial, mInicial] = regra.primeiroReajusteMes.split("-").map(Number);
  const anos = Math.floor(((ano - anoInicial) * 12 + m - mInicial) / 12) + 1;
  const fator = new Prisma.Decimal(regra.reajustePercentual).div(100).plus(1);
  for (let i = 0; i < anos; i++) valor = valor.mul(fator).toDecimalPlaces(2);
  return valor.toNumber();
}
