import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { cache } from "@/lib/cache";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { calcularSaldoAtual, dataHojeBrasil } from "@/services/financeiro/saldoService";
import { calcularTabelaAmortizacao } from "./amortizacaoService";

import { calcularEncargosFinanciamento, dataPagamentoSchema } from "./encargosFinanciamento";
import { dadosContratoSchema } from "./contratoFinanciamentoService";

const numeroSchema = z.number().int().min(1).max(600);
export const pagarFinanciamentoSchema = z.object({
  numero: numeroSchema,
  valor: z.number().finite().positive().max(9999999999.99).multipleOf(0.01),
  data: dataPagamentoSchema,
  usarValorCalculado: z.boolean().optional(),
  formaPagamento: z.enum(["PIX", "DEBITO", "DINHEIRO"]),
});

export const pagamentoFinanciamentoService = {
  async previa(id: string, userId: string, numero: number, data: string) {
    numeroSchema.parse(numero); dataPagamentoSchema.parse(data);
    const f = await prisma.financiamento.findFirst({ where: { id, userId } });
    if (!f) throw new NotFoundError("Financiamento não encontrado.");
    if (numero > f.numeroParcelas || numero <= f.parcelasPagasAntes) throw new ValidationError("Selecione uma parcela pendente válida.");
    if (new Date(data) < f.dataContratacao) throw new ValidationError("Data anterior à contratação.");
    if (new Date(data) > dataHojeBrasil()) throw new ValidationError("A data do pagamento não pode estar no futuro.");
    const contratada = await prisma.parcelaContratoFinanciamento.findUnique({ where: { financiamentoId_numero: { financiamentoId: id, numero } } });
    const base = Number(contratada?.valor ?? f.valorParcelaContratada ?? calcularTabelaAmortizacao(f.sistemaAmortizacao, Number(f.valorTotal), Number(f.taxaJurosMensal), f.numeroParcelas)[numero - 1].valorParcela);
    const regra = dadosContratoSchema.safeParse(f.dadosContrato).data?.encargosAtraso ?? null;
    return calcularEncargosFinanciamento(base, contratada?.vencimento.toISOString().slice(0, 10) ?? null, data, regra);
  },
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
      const base = Number(contratada?.valor ?? f.valorParcelaContratada ?? parcela.valorParcela);
      const regra = dadosContratoSchema.safeParse(f.dadosContrato).data?.encargosAtraso ?? null;
      const calculo = calcularEncargosFinanciamento(base, contratada?.vencimento.toISOString().slice(0, 10) ?? null, d.data, regra);
      if (d.usarValorCalculado && !calculo.configurado) throw new ValidationError("Não há regra de atraso e vencimento cadastrados. Informe o valor do boleto.");
      if (d.usarValorCalculado && Math.round(d.valor * 100) !== Math.round(calculo.total * 100)) throw new ConflictError("O valor calculado mudou. Atualize a prévia antes de confirmar.");
      const valorPago = d.usarValorCalculado ? calculo.total : d.valor;
      const despesa = await tx.despesa.create({ data: { userId, descricao: `Financiamento — ${f.descricao} (${d.numero}/${f.numeroParcelas})`, valor: valorPago, data, formaPagamento: d.formaPagamento, observacoes: d.usarValorCalculado ? `Parcela: R$ ${base.toFixed(2)}; atraso: ${calculo.diasAtraso} dias; multa: R$ ${calculo.multa.toFixed(2)}; juros: R$ ${calculo.juros.toFixed(2)}. Estimativa conforme carnê.` : "Pagamento integral de parcela de financiamento. Valor informado conforme boleto." } });
      await tx.pagamentoFinanciamento.create({ data: { financiamentoId: id, numero: d.numero, valorPrevisto: contratada?.valor ?? f.valorParcelaContratada ?? parcela.valorParcela, despesaId: despesa.id } });
      const pagos = f.parcelasPagasAntes + await tx.pagamentoFinanciamento.count({ where: { financiamentoId: id, numero: { gt: f.parcelasPagasAntes } } });
      if (pagos === f.numeroParcelas) await tx.financiamento.update({ where: { id }, data: { status: "QUITADO" } });
      await tx.auditLog.create({ data: { userId, action: "PAGAMENTO", entity: "Financiamento", entityId: id, metadata: { numero: d.numero, valor: valorPago, despesaId: despesa.id, usarValorCalculado: d.usarValorCalculado ?? false, calculoAtraso: calculo } } });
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
