import type { Prisma } from "@prisma/client";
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
  parcelasPagasAntes: z.number().int().min(0).max(60).optional(),
  primeiraFatura: z.string().regex(/^(20\d{2})-(0[1-9]|1[0-2])$/).optional(),
}).refine(d => Math.round(d.valor * 100) >= (d.totalParcelas ?? 1), { message: "Cada parcela deve ter pelo menos um centavo.", path: ["valor"] }).refine(d => (d.parcelasPagasAntes ?? 0) <= (d.totalParcelas ?? 1), { message: "Parcelas pagas não podem superar o total.", path: ["parcelasPagasAntes"] }).refine(d => !d.parcelasPagasAntes || Boolean(d.primeiraFatura), { message: "Informe o mês da próxima fatura.", path: ["primeiraFatura"] });
export type CriarCompraDto = z.infer<typeof criarCompraSchema>;

export async function gravarCompra(tx: Prisma.TransactionClient, userId: string, dados: CriarCompraDto) {
      await tx.$queryRaw`SELECT id FROM cartoes WHERE id = ${dados.cartaoId} AND "userId" = ${userId} FOR UPDATE`;
      const cartao = await tx.cartao.findFirst({ where: { id: dados.cartaoId, userId } });
      if (!cartao) throw new NotFoundError("Cartão não encontrado.");
      if (!cartao.ativo) throw new ValidationError("Este cartão está inativo.");
      if (dados.categoriaId && !await tx.categoria.findFirst({ where: { id: dados.categoriaId, userId, tipo: "DESPESA" } })) throw new ValidationError("Categoria inválida.");
      const primeiro = determinarCiclo(dados.primeiraFatura ? new Date(dados.primeiraFatura + "-01T00:00:00Z") : dados.data, cartao.diaFechamento, cartao.diaVencimento);
      const quantidade = dados.totalParcelas ?? 1;
      const centavos = Math.round(dados.valor * 100);
      const pagas = dados.parcelasPagasAntes ?? 0;
      const base = Math.floor(centavos / quantidade);
      const grupo = quantidade > 1 ? randomUUID() : null;
      const compras = [];
      for (let i = Math.min(pagas, quantidade - 1); i < quantidade; i++) {
        // Ciclos consecutivos a partir da primeira fatura, inclusive em fevereiro.
        const ciclo = determinarCiclo(new Date(Date.UTC(primeiro.anoReferencia, primeiro.mesReferencia - 1 + i - Math.min(pagas, quantidade - 1), 1)), cartao.diaFechamento, cartao.diaVencimento);
        const fatura = await tx.fatura.upsert({
          where: { cartaoId_mesReferencia_anoReferencia: { cartaoId: cartao.id, mesReferencia: ciclo.mesReferencia, anoReferencia: ciclo.anoReferencia } },
          create: { cartaoId: cartao.id, ...ciclo }, update: {},
        });
        const mes = dados.data.getUTCMonth() + i;
        const data = dados.primeiraFatura ? ciclo.dataFechamento : new Date(Date.UTC(dados.data.getUTCFullYear(), mes, Math.min(dados.data.getUTCDate(), new Date(Date.UTC(dados.data.getUTCFullYear(), mes + 1, 0)).getUTCDate())));
        const valor = pagas === quantidade ? 0 : (i === quantidade - 1 ? centavos - base * (quantidade - 1) : base) / 100;
        compras.push(await tx.compra.create({ data: {
          userId, cartaoId: cartao.id, faturaId: fatura.id, categoriaId: dados.categoriaId ?? null,
          valorOriginalCompra: dados.valor, dataCompra: dados.data, parcelasPagasAntes: pagas,
          descricao: dados.descricao, valor, data, observacoes: dados.observacoes ?? null,
          parcelaAtual: quantidade > 1 ? i + 1 : null, totalParcelas: quantidade > 1 ? quantidade : null, grupoParcelamentoId: grupo,
        } }));
        // Mantém também faturas antigas fechadas consistentes após inclusão.
        const soma = await tx.compra.aggregate({ where: { faturaId: fatura.id }, _sum: { valor: true } });
        await tx.fatura.update({ where: { id: fatura.id }, data: { valorTotal: soma._sum.valor ?? 0, ...(fatura.status === "PAGA" ? { status: fatura.valorPago.gt(0) ? "PAGA_PARCIAL" : "FECHADA" } : {}) } });
      }
      await tx.auditLog.create({ data: { userId, action: "CREATE", entity: "Compra", entityId: compras[0].id, metadata: { cartaoId: cartao.id, quantidadeLancamentos: compras.length } } });
      return compras;
}

export const compraService = {
  async listarPorCartao(cartaoId: string, userId: string) {
    if (!await prisma.cartao.findFirst({ where: { id: cartaoId, userId } })) throw new NotFoundError("Cartão não encontrado.");
    const todas = await prisma.compra.findMany({ where: { cartaoId, userId }, include: { fatura: true }, orderBy: [{ data: "asc" }, { parcelaAtual: "asc" }] });
    const totais = new Map<string, number>();
    for (const c of todas) totais.set(c.faturaId, (totais.get(c.faturaId) ?? 0) + Math.round(Number(c.valor) * 100));
    const grupos = new Map<string, typeof todas>();
    for (const c of todas) {
      const chave = c.grupoParcelamentoId ?? c.id;
      grupos.set(chave, [...(grupos.get(chave) ?? []), c]);
    }
    return [...grupos.values()].map(grupo => {
      const c = grupo[0];
      const restantes = grupo.filter(p => Number(p.valor) > 0 && Math.round(Number(p.fatura.valorPago) * 100) < (totais.get(p.faturaId) ?? 0)).length;
      return { id: c.id, descricao: c.descricao, data: c.dataCompra ?? c.data,
        valorOriginal: c.valorOriginalCompra ? Number(c.valorOriginalCompra) : grupo.reduce((s, p) => s + Math.round(Number(p.valor) * 100), 0) / 100,
        totalParcelas: c.totalParcelas ?? 1, parcelasRestantes: restantes,
        parcelasPagasAntes: c.parcelasPagasAntes };
    });
  },
  async criar(userId: string, input: CriarCompraDto) {
    const dados = criarCompraSchema.parse(input);
    const criadas = await prisma.$transaction(async tx => {
      return gravarCompra(tx, userId, dados);
    }, { timeout: 20000 });
    cache.invalidatePrefix(`dashboard:${userId}`);
    return criadas.map(serializarValor);
  },
  async buscarEdicao(id: string, userId: string) {
    const ref = await prisma.compra.findFirst({ where: { id, userId } });
    if (!ref) throw new NotFoundError("Compra não encontrada.");
    const grupo = await prisma.compra.findMany({ where: { userId, ...(ref.grupoParcelamentoId ? { grupoParcelamentoId: ref.grupoParcelamentoId } : { id }) }, include: { fatura: true }, orderBy: { parcelaAtual: "asc" } });
    const primeira = grupo[0];
    return { id, descricao: ref.descricao, categoriaId: ref.categoriaId, observacoes: ref.observacoes ?? "",
      valor: ref.valorOriginalCompra ? Number(ref.valorOriginalCompra) : grupo.reduce((a, c) => a + Math.round(Number(c.valor) * 100), 0) / 100,
      data: (ref.dataCompra ?? primeira.data).toISOString().slice(0, 10), totalParcelas: ref.totalParcelas ?? undefined,
      parcelasPagasAntes: ref.parcelasPagasAntes,
      primeiraFatura: `${primeira.fatura.anoReferencia}-${String(primeira.fatura.mesReferencia).padStart(2, "0")}`,
      possuiPagamentos: grupo.some(c => c.fatura.valorPago.gt(0)),
    };
  },
  async atualizar(id: string, userId: string, input: CriarCompraDto) {
    const dados = criarCompraSchema.parse(input);
    const resultado = await prisma.$transaction(async tx => {
      const ref = await tx.compra.findFirst({ where: { id, userId } });
      if (!ref) throw new NotFoundError("Compra não encontrada. Atualize a página.");
      if (await tx.pagamentoDespesaFixa.findUnique({ where: { compraId: id } })) throw new ValidationError("Use Estornar em Despesas fixas para corrigir esta compra.");
      if (dados.cartaoId !== ref.cartaoId) throw new ValidationError("Não é possível mudar o cartão desta compra.");
      await tx.$queryRaw`SELECT id FROM cartoes WHERE id = ${ref.cartaoId} FOR UPDATE`;
      const grupo = await tx.compra.findMany({ where: { userId, ...(ref.grupoParcelamentoId ? { grupoParcelamentoId: ref.grupoParcelamentoId } : { id }) }, include: { fatura: true } });
      if (!grupo.length) throw new ValidationError("Esta compra mudou. Atualize a página.");
      if (grupo.some(c => c.fatura.valorPago.gt(0))) {
        // Dados descritivos podem ser corrigidos sem alterar pagamentos existentes.
        const original = ref.valorOriginalCompra ? Number(ref.valorOriginalCompra) : grupo.reduce((a, c) => a + Math.round(Number(c.valor) * 100), 0) / 100;
        const primeira = [...grupo].sort((a, b) => a.data.getTime() - b.data.getTime())[0];
        const mes = `${primeira.fatura.anoReferencia}-${String(primeira.fatura.mesReferencia).padStart(2, "0")}`;
        if (dados.valor !== original || (dados.totalParcelas ?? 1) !== (ref.totalParcelas ?? 1) || (dados.parcelasPagasAntes ?? 0) !== ref.parcelasPagasAntes || dados.primeiraFatura !== mes || dados.data.getTime() !== (ref.dataCompra ?? primeira.data).getTime()) throw new ValidationError("Há pagamentos registrados. Valor, datas e parcelas ficam preservados; descrição, categoria e observações podem ser editadas.");
        if (dados.categoriaId && !await tx.categoria.findFirst({ where: { id: dados.categoriaId, userId, tipo: "DESPESA" } })) throw new ValidationError("Categoria inválida.");
        await tx.compra.updateMany({ where: { id: { in: grupo.map(c => c.id) } }, data: { descricao: dados.descricao, categoriaId: dados.categoriaId ?? null, observacoes: dados.observacoes ?? null } });
      } else {
        await tx.compra.deleteMany({ where: { id: { in: grupo.map(c => c.id) } } });
        for (const faturaId of new Set(grupo.map(c => c.faturaId))) {
          const soma = await tx.compra.aggregate({ where: { faturaId }, _sum: { valor: true } });
          await tx.fatura.update({ where: { id: faturaId }, data: { valorTotal: soma._sum.valor ?? 0 } });
        }
        await gravarCompra(tx, userId, dados);
      }
      await tx.auditLog.create({ data: { userId, action: "UPDATE", entity: "Compra", entityId: id, metadata: { parcelasRecalculadas: !grupo.some(c => c.fatura.valorPago.gt(0)) } } });
      return { atualizado: true };
    }, { timeout: 20000 });
    cache.invalidatePrefix(`dashboard:${userId}`);
    return resultado;
  },
  async excluir(id: string, userId: string) {
    await prisma.$transaction(async tx => {
      const ref = await tx.compra.findFirst({ where: { id, userId } });
      if (!ref) throw new NotFoundError("Compra não encontrada.");
      await tx.$queryRaw`SELECT id FROM cartoes WHERE id = ${ref.cartaoId} FOR UPDATE`;
      const compra = await tx.compra.findFirst({ where: { id, userId }, include: { fatura: true } });
      if (!compra) throw new NotFoundError("Compra não encontrada.");
      if (await tx.pagamentoDespesaFixa.findUnique({ where: { compraId: id } })) throw new ValidationError("Use Estornar em Despesas fixas para excluir esta compra.");
      if (compra.fatura.valorPago.gt(0)) throw new ValidationError("Não é possível excluir compras de uma fatura com pagamentos.");
      await tx.compra.delete({ where: { id } });
      const soma = await tx.compra.aggregate({ where: { faturaId: compra.faturaId }, _sum: { valor: true } });
      await tx.fatura.update({ where: { id: compra.faturaId }, data: { valorTotal: soma._sum.valor ?? 0 } });
      await tx.auditLog.create({ data: { userId, action: "DELETE", entity: "Compra", entityId: id } });
    });
    cache.invalidatePrefix(`dashboard:${userId}`);
  },
};
