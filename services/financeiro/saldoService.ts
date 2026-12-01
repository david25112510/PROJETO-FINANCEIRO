import { prisma } from "@/lib/prisma";

export function dataHojeBrasil() {
  const partes = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const parte = (tipo: string) => partes.find(p => p.type === tipo)!.value;
  return new Date(`${parte("year")}-${parte("month")}-${parte("day")}T00:00:00Z`);
}

export async function calcularSaldoAtual(userId: string) {
  const data = { lte: dataHojeBrasil() };
  const [receitas, despesas, pagamentos] = await Promise.all([
    prisma.receita.aggregate({ where: { userId, data }, _sum: { valor: true } }),
    prisma.despesa.aggregate({ where: { userId, data }, _sum: { valor: true } }),
    prisma.fatura.aggregate({ where: { cartao: { userId } }, _sum: { valorPago: true } }),
  ]);
  return (Math.round(Number(receitas._sum.valor ?? 0) * 100) - Math.round(Number(despesas._sum.valor ?? 0) * 100) - Math.round(Number(pagamentos._sum.valorPago ?? 0) * 100)) / 100;
}
