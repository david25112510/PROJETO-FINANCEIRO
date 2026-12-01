import { faturaRepository } from "@/repositories/faturaRepository";
import { prisma } from "@/lib/prisma";
import { dataHojeBrasil } from "@/services/financeiro/saldoService";
const criarDataComDiaLimitado = (ano: number, mes: number, dia: number) => new Date(Date.UTC(ano, mes, Math.min(dia, new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate())));

export type Ciclo = {
  mesReferencia: number;
  anoReferencia: number;
  dataFechamento: Date;
  dataVencimento: Date;
};

/**
 * Determina a qual ciclo de fatura uma compra pertence, a partir do dia de
 * fechamento do cartão. Se a compra ocorre após o fechamento do mês, ela cai
 * na fatura que fecha no mês seguinte. `mesReferencia` é sempre o mês em que
 * a fatura fecha (1-12).
 */
export function determinarCiclo(dataCompra: Date, diaFechamento: number, diaVencimento: number): Ciclo {
  let mes = dataCompra.getUTCMonth();
  let ano = dataCompra.getUTCFullYear();

  if (dataCompra.getUTCDate() > diaFechamento) {
    mes += 1;
    if (mes > 11) {
      mes = 0;
      ano += 1;
    }
  }

  const dataFechamento = criarDataComDiaLimitado(ano, mes, diaFechamento);

  let mesVencimento = mes;
  let anoVencimento = ano;
  if (diaVencimento <= diaFechamento) {
    mesVencimento += 1;
    if (mesVencimento > 11) {
      mesVencimento = 0;
      anoVencimento += 1;
    }
  }
  const dataVencimento = criarDataComDiaLimitado(anoVencimento, mesVencimento, diaVencimento);

  return { mesReferencia: mes + 1, anoReferencia: ano, dataFechamento, dataVencimento };
}

export const faturaCicloService = {
  determinarCiclo,

  async obterOuCriarFatura(cartaoId: string, dataCompra: Date, diaFechamento: number, diaVencimento: number) {
    const ciclo = determinarCiclo(dataCompra, diaFechamento, diaVencimento);
    const existente = await faturaRepository.findByCartaoECiclo(cartaoId, ciclo.mesReferencia, ciclo.anoReferencia);
    if (existente) return existente;

    return faturaRepository.create({
      cartaoId,
      mesReferencia: ciclo.mesReferencia,
      anoReferencia: ciclo.anoReferencia,
      dataFechamento: ciclo.dataFechamento,
      dataVencimento: ciclo.dataVencimento,
    });
  },

  /** Fecha automaticamente toda fatura ABERTA cuja data de fechamento já passou. */
  async fecharFaturasVencidas(userId?: string): Promise<void> {
    const vencidas = await prisma.fatura.findMany({ where: { status: "ABERTA", dataFechamento: { lt: dataHojeBrasil() }, ...(userId ? { cartao: { userId } } : {}) } });
    for (const f of vencidas) {
      await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM cartoes WHERE id = ${f.cartaoId} FOR UPDATE`;
        const atual = await tx.fatura.findUnique({ where: { id: f.id } });
        if (!atual || atual.status !== "ABERTA") return;
        const soma = await tx.compra.aggregate({ where: { faturaId: f.id }, _sum: { valor: true } });
        const total = soma._sum.valor ?? atual.valorTotal;
        const status = atual.valorPago.gte(total) ? "PAGA" : atual.valorPago.gt(0) ? "PAGA_PARCIAL" : "FECHADA";
        await tx.fatura.update({ where: { id: f.id }, data: { valorTotal: total, status } });
      });
    }
  },
};
