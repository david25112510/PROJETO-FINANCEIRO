import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { cache } from "@/lib/cache";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { calcularSaldoAtual, dataHojeBrasil } from "@/services/financeiro/saldoService";
import { calcularTabelaAmortizacao } from "./amortizacaoService";

const numeroSchema = z.number().int().min(1).max(600);
export const pagarFinanciamentoSchema = z.object({
  numero: numeroSchema,
  valor: z.number().finite().positive().max(9999999999.99).multipleOf(0.01),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v, "Data inválida."),
  formaPagamento: z.enum(["PIX", "DEBITO", "DINHEIRO"]),
});

export const pagamentoFinanciamentoService = {
  async listar(id: string, userId: string) {
    const f = await prisma.financiamento.findFirst({ where: { id, userId }, include: { pagamentos: { include: { despesa: true }, orderBy: { numero: "asc" } } } });
    if (!f) throw new NotFoundError("Financiamento não encontrado.");
    const pagos = f.parcelasPagasAntes + f.pagamentos.filter(p => p.numero > f.parcelasPagasAntes).length;
    return {
      historicoPago: f.parcelasPagasAntes,
      saldoAtual: await calcularSaldoAtual(userId),
      pagos,
      restantes: f.numeroParcelas - pagos,
      totalPago: f.pagamentos.reduce((s, p) => s + Math.round(Number(p.despesa.valor) * 100), 0) / 100,
      pagamentos: f.pagamentos.map(p => ({ numero: p.numero, valor: Number(p.despesa.valor), valorPrevisto: Number(p.valorPrevisto), data: p.despesa.data.toISOString().slice(0, 10), formaPagamento: p.despesa.formaPagamento })),
    };
  },
  async pagar(id: string, userId: string, input: z.infer<typeof pagarFinanciamentoSchema>) {
    const d = pagarFinanciamentoSchema.parse(input);
    const data = new Date(d.data + "T00:00:00Z");
    if (data > dataHojeBrasil()) throw new ValidationError("O pagamento não pode ter data futura.");
    const resultado = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM financiamentos WHERE id = ${id} AND "userId" = ${userId} FOR UPDATE`;
      const f = await tx.financiamento.findFirst({ where: { id, userId } });
      if (!f) throw new NotFoundError("Financiamento não encontrado.");
      if (d.numero <= f.parcelasPagasAntes) throw new ConflictError("Esta parcela já consta como paga no histórico importado. Não será descontada novamente.");
      const anterior = await tx.pagamentoFinanciamento.findUnique({ where: { financiamentoId_numero: { financiamentoId: id, numero: d.numero } }, include: { despesa: true } });
      if (anterior) {
        if (!anterior.despesa.valor.equals(d.valor) || anterior.despesa.data.getTime() !== data.getTime() || anterior.despesa.formaPagamento !== d.formaPagamento) throw new ConflictError("Parcela já paga. Estorne o pagamento antes de corrigir.");
        return { jaPago: true };
      }
      if (f.status === "QUITADO") throw new ValidationError("Este financiamento já está quitado.");
      if (d.numero > f.numeroParcelas) throw new ValidationError("Parcela não existe neste financiamento.");
      if (data < f.dataContratacao) throw new ValidationError("O pagamento não pode ser anterior à contratação.");
      const contratada = await tx.parcelaContratoFinanciamento.findUnique({ where: { financiamentoId_numero: { financiamentoId: id, numero: d.numero } } });
      const parcela = calcularTabelaAmortizacao(f.sistemaAmortizacao, Number(f.valorTotal), Number(f.taxaJurosMensal), f.numeroParcelas)[d.numero - 1];
      const despesa = await tx.despesa.create({ data: { userId, descricao: `Financiamento — ${f.descricao} (${d.numero}/${f.numeroParcelas})`, valor: d.valor, data, formaPagamento: d.formaPagamento, observacoes: "Pagamento integral de parcela de financiamento." } });
      await tx.pagamentoFinanciamento.create({ data: { financiamentoId: id, numero: d.numero, valorPrevisto: contratada?.valor ?? f.valorParcelaContratada ?? parcela.valorParcela, despesaId: despesa.id } });
      const pagos = f.parcelasPagasAntes + await tx.pagamentoFinanciamento.count({ where: { financiamentoId: id, numero: { gt: f.parcelasPagasAntes } } });
      if (pagos === f.numeroParcelas) await tx.financiamento.update({ where: { id }, data: { status: "QUITADO" } });
      await tx.auditLog.create({ data: { userId, action: "PAGAMENTO", entity: "Financiamento", entityId: id, metadata: { numero: d.numero, valor: d.valor, despesaId: despesa.id } } });
      return { jaPago: false };
    });
    cache.invalidatePrefix(`dashboard:${userId}`);
    return resultado;
  },
  async estornar(id: string, userId: string, numero: number) {
    numeroSchema.parse(numero);
    await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM financiamentos WHERE id = ${id} AND "userId" = ${userId} FOR UPDATE`;
      const f = await tx.financiamento.findFirst({ where: { id, userId } });
      if (!f) throw new NotFoundError("Financiamento não encontrado.");
      const p = await tx.pagamentoFinanciamento.findUnique({ where: { financiamentoId_numero: { financiamentoId: id, numero } }, include: { despesa: true } });
      if (!p) throw new NotFoundError("Pagamento não encontrado.");
      await tx.pagamentoFinanciamento.delete({ where: { id: p.id } });
      await tx.despesa.delete({ where: { id: p.despesaId } });
      const pagos = f.parcelasPagasAntes + await tx.pagamentoFinanciamento.count({ where: { financiamentoId: id, numero: { gt: f.parcelasPagasAntes } } });
      await tx.financiamento.update({ where: { id }, data: { status: pagos === f.numeroParcelas ? "QUITADO" : "ATIVO" } });
      await tx.auditLog.create({ data: { userId, action: "ESTORNO", entity: "Financiamento", entityId: id, metadata: { numero, valor: Number(p.despesa.valor) } } });
    });
    cache.invalidatePrefix(`dashboard:${userId}`);
  },
};
