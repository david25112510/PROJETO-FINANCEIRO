import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { determinarCiclo } from "./faturaCicloService";
import { serializarValor } from "@/lib/serialize";
import { cache } from "@/lib/cache";
import { NotFoundError, ValidationError } from "@/lib/errors";

export const criarCompraSchema = z.object({
  cartaoId: z.string().min(1),
  categoriaId: z.string().min(1).nullable().optional(),
  descricao: z.string().trim().min(2).max(120),
  valor: z.number().finite().positive().max(9999999999.99).multipleOf(0.01),
  data: z.coerce.date(),
  observacoes: z.string().trim().max(500).optional(),
  totalParcelas: z.number().int().min(2).max(60).optional(),
  primeiraFatura: z.string().regex(/^(20\d{2})-(0[1-9]|1[0-2])$/).optional(),
}).refine(d => Math.round(d.valor * 100) >= (d.totalParcelas ?? 1), { message: "Cada parcela deve ter pelo menos um centavo.", path: ["valor"] });
export type CriarCompraDto = z.infer<typeof criarCompraSchema>;

export const compraService = {
  async criar(userId: string, input: CriarCompraDto) {
    const dados = criarCompraSchema.parse(input);
    const criadas = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM cartoes WHERE id = ${dados.cartaoId} AND "userId" = ${userId} FOR UPDATE`;
      const cartao = await tx.cartao.findFirst({ where: { id: dados.cartaoId, userId } });
      if (!cartao) throw new NotFoundError("Cartão não encontrado.");
      if (!cartao.ativo) throw new ValidationError("Este cartão está inativo.");
      if (dados.categoriaId && !await tx.categoria.findFirst({ where: { id: dados.categoriaId, userId, tipo: "DESPESA" } })) throw new ValidationError("Categoria inválida.");
      const primeiro = determinarCiclo(dados.primeiraFatura ? new Date(dados.primeiraFatura + "-01T00:00:00Z") : dados.data, cartao.diaFechamento, cartao.diaVencimento);
      const quantidade = dados.totalParcelas ?? 1;
      const centavos = Math.round(dados.valor * 100);
      const base = Math.floor(centavos / quantidade);
      const grupo = quantidade > 1 ? randomUUID() : null;
      const compras = [];
      for (let i = 0; i < quantidade; i++) {
        // Ciclos consecutivos a partir da primeira fatura, inclusive em fevereiro.
        const ciclo = determinarCiclo(new Date(Date.UTC(primeiro.anoReferencia, primeiro.mesReferencia - 1 + i, 1)), cartao.diaFechamento, cartao.diaVencimento);
        const fatura = await tx.fatura.upsert({
          where: { cartaoId_mesReferencia_anoReferencia: { cartaoId: cartao.id, mesReferencia: ciclo.mesReferencia, anoReferencia: ciclo.anoReferencia } },
          create: { cartaoId: cartao.id, ...ciclo }, update: {},
        });
        const mes = dados.data.getUTCMonth() + i;
        const data = dados.primeiraFatura ? ciclo.dataFechamento : new Date(Date.UTC(dados.data.getUTCFullYear(), mes, Math.min(dados.data.getUTCDate(), new Date(Date.UTC(dados.data.getUTCFullYear(), mes + 1, 0)).getUTCDate())));
        const valor = (i === quantidade - 1 ? centavos - base * (quantidade - 1) : base) / 100;
        compras.push(await tx.compra.create({ data: {
          userId, cartaoId: cartao.id, faturaId: fatura.id, categoriaId: dados.categoriaId ?? null,
          descricao: dados.descricao, valor, data, observacoes: dados.observacoes ?? null,
          parcelaAtual: quantidade > 1 ? i + 1 : null, totalParcelas: quantidade > 1 ? quantidade : null, grupoParcelamentoId: grupo,
        } }));
        // Mantém também faturas antigas fechadas consistentes após inclusão.
        const soma = await tx.compra.aggregate({ where: { faturaId: fatura.id }, _sum: { valor: true } });
        await tx.fatura.update({ where: { id: fatura.id }, data: { valorTotal: soma._sum.valor ?? 0, ...(fatura.status === "PAGA" ? { status: fatura.valorPago.gt(0) ? "PAGA_PARCIAL" : "FECHADA" } : {}) } });
      }
      await tx.auditLog.create({ data: { userId, action: "CREATE", entity: "Compra", entityId: compras[0].id, metadata: { cartaoId: cartao.id, quantidadeLancamentos: compras.length } } });
      return compras;
    }, { timeout: 20000 });
    cache.invalidatePrefix(`dashboard:${userId}`);
    return criadas.map(serializarValor);
  },
  async excluir(id: string, userId: string) {
    await prisma.$transaction(async tx => {
      const ref = await tx.compra.findFirst({ where: { id, userId } });
      if (!ref) throw new NotFoundError("Compra não encontrada.");
      await tx.$queryRaw`SELECT id FROM cartoes WHERE id = ${ref.cartaoId} FOR UPDATE`;
      const compra = await tx.compra.findFirst({ where: { id, userId }, include: { fatura: true } });
      if (!compra) throw new NotFoundError("Compra não encontrada.");
      if (compra.fatura.valorPago.gt(0)) throw new ValidationError("Não é possível excluir compras de uma fatura com pagamentos.");
      await tx.compra.delete({ where: { id } });
      const soma = await tx.compra.aggregate({ where: { faturaId: compra.faturaId }, _sum: { valor: true } });
      await tx.fatura.update({ where: { id: compra.faturaId }, data: { valorTotal: soma._sum.valor ?? 0 } });
      await tx.auditLog.create({ data: { userId, action: "DELETE", entity: "Compra", entityId: id } });
    });
    cache.invalidatePrefix(`dashboard:${userId}`);
  },
};
