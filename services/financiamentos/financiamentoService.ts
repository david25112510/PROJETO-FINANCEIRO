import { valorPositivoSchema } from "@/lib/money";
import { z } from "zod";
import { financiamentoRepository } from "@/repositories/financiamentoRepository";
import {
  calcularTabelaAmortizacao,
  compararSistemasAmortizacao,
  resumirTabela,
} from "@/services/financiamentos/amortizacaoService";
import { dadosContratoSchema } from "./contratoFinanciamentoService";
import { prisma } from "@/lib/prisma";
import { NotFoundError, ValidationError } from "@/lib/errors";
import type { Financiamento } from "@prisma/client";

export const criarFinanciamentoSchema = z.object({
  descricao: z.string().trim().min(2, "Descrição deve ter ao menos 2 caracteres.").max(120),
  valorTotal: valorPositivoSchema,
  taxaJurosMensal: z.number().nonnegative("Taxa de juros não pode ser negativa.").max(100),
  numeroParcelas: z.number().int().min(1).max(600),
  sistemaAmortizacao: z.enum(["PRICE", "SAC"]),
  dataContratacao: z.coerce.date(),
  observacoes: z.string().trim().max(500).optional(),
});

export type CriarFinanciamentoDto = z.infer<typeof criarFinanciamentoSchema>;

export const atualizarFinanciamentoSchema = z.object({
  descricao: z.string().trim().min(2).max(120).optional(),
  observacoes: z.string().trim().max(500).optional(),
  status: z.enum(["ATIVO", "QUITADO"]).optional(),
});

export type AtualizarFinanciamentoDto = z.infer<typeof atualizarFinanciamentoSchema>;

function serializarFinanciamento(financiamento: Financiamento) {
  return {
    ...financiamento,
    valorParcelaContratada: financiamento.valorParcelaContratada ? Number(financiamento.valorParcelaContratada) : null,
    dadosContrato: dadosContratoSchema.safeParse(financiamento.dadosContrato).data ?? null,
    valorTotal: Number(financiamento.valorTotal),
    taxaJurosMensal: Number(financiamento.taxaJurosMensal),
  };
}

export const financiamentoService = {
  async listar(userId: string) {
    const financiamentos = await financiamentoRepository.findAllForUser(userId);
    return financiamentos.map(serializarFinanciamento);
  },

  async buscarPorId(id: string, userId: string) {
    const financiamento = await financiamentoRepository.findById(id, userId);
    if (!financiamento) throw new NotFoundError("Financiamento não encontrado.");
    return serializarFinanciamento(financiamento);
  },

  async criar(userId: string, input: CriarFinanciamentoDto) {
    const dados = criarFinanciamentoSchema.parse(input);
    const financiamento = await prisma.$transaction(async tx => {
      const criado = await tx.financiamento.create({ data: { userId, ...dados } });
      await tx.auditLog.create({ data: { userId, action: "CREATE", entity: "Financiamento", entityId: criado.id } });
      return criado;
    });
    return serializarFinanciamento(financiamento);
  },

  async atualizar(id: string, userId: string, input: AtualizarFinanciamentoDto) {
    const dados = atualizarFinanciamentoSchema.parse(input);
    const atualizado = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM financiamentos WHERE id = ${id} AND "userId" = ${userId} FOR UPDATE`;
      const f = await tx.financiamento.findFirst({ where: { id, userId } });
      if (!f) throw new NotFoundError("Financiamento não encontrado.");
      if (dados.status && dados.status !== f.status && (f.parcelasPagasAntes > 0 || await tx.pagamentoFinanciamento.count({ where: { financiamentoId: id } }))) throw new ValidationError("O status deste financiamento é atualizado pelos pagamentos. Use pagar ou estornar parcelas.");
      const atualizado = await tx.financiamento.update({ where: { id }, data: dados });
      await tx.auditLog.create({ data: { userId, action: "UPDATE", entity: "Financiamento", entityId: id } });
      return atualizado;
    });
    return serializarFinanciamento(atualizado);
  },

  async excluir(id: string, userId: string) {
    await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM financiamentos WHERE id = ${id} AND "userId" = ${userId} FOR UPDATE`;
      if (!await tx.financiamento.findFirst({ where: { id, userId } })) throw new NotFoundError("Financiamento não encontrado.");
      if (await tx.pagamentoFinanciamento.count({ where: { financiamentoId: id } })) throw new ValidationError("Este financiamento tem pagamentos. Preserve o histórico ou estorne os pagamentos antes de excluir.");
      await tx.financiamento.delete({ where: { id } });
      await tx.auditLog.create({ data: { userId, action: "DELETE", entity: "Financiamento", entityId: id } });
    });
  },

  /** Tabela de amortização do sistema contratado + comparador Price × SAC. */
  async amortizacao(id: string, userId: string) {
    const financiamento = await financiamentoRepository.findById(id, userId);
    if (!financiamento) throw new NotFoundError("Financiamento não encontrado.");

    if (financiamento.valorParcelaContratada) {
      const cronograma = await prisma.parcelaContratoFinanciamento.findMany({ where: { financiamentoId: id }, orderBy: { numero: "asc" } });
      const pagos = await prisma.pagamentoFinanciamento.findMany({ where: { financiamentoId: id }, select: { numero: true } });
      const parcelas = Array.from({ length: financiamento.numeroParcelas }, (_, i) => {
        const numero = i + 1;
        const p = cronograma.find(p => p.numero === numero);
        return { numero, valorParcela: Number(p?.valor ?? financiamento.valorParcelaContratada), juros: null, amortizacao: null, saldoDevedor: null, vencimento: p?.vencimento.toISOString().slice(0, 10) ?? null, paga: numero <= financiamento.parcelasPagasAntes || pagos.some(p => p.numero === numero) };
      });
      const pendentes = parcelas.filter(p => !p.paga);
      return { contratual: true, sistemaAmortizacao: financiamento.sistemaAmortizacao, parcelas, resumo: null, comparador: null,
        totalRestanteNominal: pendentes.reduce((s, p) => s + Math.round(p.valorParcela * 100), 0) / 100 };
    }
    const valorTotal = Number(financiamento.valorTotal);
    const taxaJurosMensal = Number(financiamento.taxaJurosMensal);

    const parcelas = calcularTabelaAmortizacao(
      financiamento.sistemaAmortizacao,
      valorTotal,
      taxaJurosMensal,
      financiamento.numeroParcelas,
    );

    return {
      contratual: false,
      totalRestanteNominal: null,
      sistemaAmortizacao: financiamento.sistemaAmortizacao,
      parcelas,
      resumo: resumirTabela(parcelas),
      comparador: compararSistemasAmortizacao(valorTotal, taxaJurosMensal, financiamento.numeroParcelas),
    };
  },
};
