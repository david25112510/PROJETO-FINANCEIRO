import { randomUUID } from "node:crypto";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { cache } from "@/lib/cache";
import { faturaRepository } from "@/repositories/faturaRepository";
import { cartaoRepository } from "@/repositories/cartaoRepository";
import { faturaCicloService } from "./faturaCicloService";
import { serializarValor } from "@/lib/serialize";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { dataHojeBrasil } from "@/services/financeiro/saldoService";

export const pagarFaturaSchema = z.object({
  valor: z.number().finite().positive().max(9999999999.99).multipleOf(0.01),
  chave: z.string().uuid().optional(),
});
export type PagarFaturaDto = z.infer<typeof pagarFaturaSchema>;

export const faturaService = {
  async listarPorCartao(cartaoId: string, userId: string) {
    if (!await cartaoRepository.findById(cartaoId, userId)) throw new NotFoundError("Cartão não encontrado.");
    await faturaCicloService.fecharFaturasVencidas(userId);
    const faturas = await faturaRepository.findAllForCartao(cartaoId);
    return Promise.all(faturas.map(async f => ({ ...f, valorTotal: await faturaRepository.somaCompras(f.id), valorPago: Number(f.valorPago) })));
  },
  async buscarComCompras(id: string, userId: string) {
    await faturaCicloService.fecharFaturasVencidas(userId);
    const f = await faturaRepository.findByIdComCompras(id);
    if (!f || f.cartao.userId !== userId) throw new NotFoundError("Fatura não encontrada.");
    const todas = await prisma.compra.findMany({ where: { cartaoId: f.cartaoId, userId }, include: { fatura: true } });
    const totais = new Map<string, number>();
    for (const c of todas) totais.set(c.faturaId, (totais.get(c.faturaId) ?? 0) + Math.round(Number(c.valor) * 100));
    const resumo = (c: typeof todas[number]) => {
      const grupo = todas.filter(g => c.grupoParcelamentoId ? g.grupoParcelamentoId === c.grupoParcelamentoId : g.id === c.id);
      const restantes = grupo.filter(g => Math.round(Number(g.fatura.valorPago) * 100) < (totais.get(g.faturaId) ?? 0) && Number(g.valor) > 0).length;
      return { parcelasRestantes: restantes, parcelasPagas: Math.min(c.totalParcelas ?? 1, c.parcelasPagasAntes + grupo.length - restantes),
        valorOriginalCompra: c.valorOriginalCompra === null ? null : Number(c.valorOriginalCompra) };
    };
    return { ...f, valorTotal: await faturaRepository.somaCompras(id), valorPago: Number(f.valorPago),
      compras: f.compras.map(c => ({ ...serializarValor(c), ...resumo(todas.find(t => t.id === c.id)!) })), pagamentos: f.pagamentos.map(serializarValor) };
  },
  async pagar(id: string, userId: string, input: PagarFaturaDto) {
    const dados = pagarFaturaSchema.parse(input);
    const chave = dados.chave ?? randomUUID();
    const atualizada = await prisma.$transaction(async tx => {
      const ref = await tx.fatura.findFirst({ where: { id, cartao: { userId } } });
      if (!ref) throw new NotFoundError("Fatura não encontrada.");
      await tx.$queryRaw`SELECT id FROM cartoes WHERE id = ${ref.cartaoId} FOR UPDATE`;
      const fatura = await tx.fatura.findUniqueOrThrow({ where: { id } });
      const anterior = await tx.pagamentoFatura.findUnique({ where: { chave } });
      if (anterior) {
        if (anterior.faturaId !== id || !anterior.valor.equals(dados.valor)) throw new ValidationError("Identificador de pagamento já utilizado.");
        return fatura;
      }
      const soma = await tx.compra.aggregate({ where: { faturaId: id }, _sum: { valor: true } });
      const total = soma._sum.valor ?? new Prisma.Decimal(0);
      const restante = total.minus(fatura.valorPago);
      if (restante.lte(0)) throw new ValidationError("Esta fatura já está paga.");
      if (restante.lt(dados.valor)) throw new ValidationError("Valor maior que o saldo devedor.");
      const valorPago = fatura.valorPago.plus(dados.valor);
      const status = fatura.dataFechamento >= dataHojeBrasil() ? "ABERTA" : valorPago.equals(total) ? "PAGA" : "PAGA_PARCIAL";
      await tx.pagamentoFatura.create({ data: { faturaId: id, chave, valor: dados.valor } });
      const resultado = await tx.fatura.update({ where: { id }, data: { valorPago, valorTotal: total, status } });
      await tx.auditLog.create({ data: { userId, action: "PAGAMENTO", entity: "Fatura", entityId: id, metadata: { valor: dados.valor, chave, status } } });
      return resultado;
    });
    cache.invalidatePrefix(`dashboard:${userId}`);
    return { ...atualizada, valorTotal: Number(atualizada.valorTotal), valorPago: Number(atualizada.valorPago) };
  },
};
