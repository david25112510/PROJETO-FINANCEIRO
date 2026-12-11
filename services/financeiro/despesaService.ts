import { compraService } from "@/services/cartoes/compraService";
import { prisma } from "@/lib/prisma";
import { randomUUID } from "crypto";
import { z } from "zod";
import { despesaRepository } from "@/repositories/despesaRepository";
import { categoriaRepository } from "@/repositories/categoriaRepository";
import type { LancamentoFiltro, Paginacao } from "@/repositories/types";
import { cache } from "@/lib/cache";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { serializarValor } from "@/lib/serialize";
import { gerarDatasRecorrencia } from "@/services/financeiro/recorrenciaService";
import { dividirEmParcelas } from "@/services/financeiro/parcelamentoService";

const FREQUENCIAS = ["SEMANAL", "MENSAL", "BIMESTRAL", "TRIMESTRAL", "SEMESTRAL", "ANUAL"] as const;

export const criarDespesaSchema = z
  .object({
    formaPagamento: z.enum(["NAO_INFORMADO", "DEBITO", "DINHEIRO", "PIX", "CREDITO"]).optional(),
    cartaoId: z.string().min(1).optional(),
    categoriaId: z.string().min(1).nullable().optional(),
    descricao: z.string().trim().min(2, "Descrição deve ter ao menos 2 caracteres.").max(120),
    valor: z.number().positive("Valor deve ser maior que zero."),
    data: z.coerce.date(),
    observacoes: z.string().trim().max(500).optional(),
    recorrente: z.boolean().optional().default(false),
    frequenciaRecorrencia: z.enum(FREQUENCIAS).optional(),
    totalParcelas: z.number().int().min(2).max(60).optional(),
  })
  .refine((d) => !(d.recorrente && d.totalParcelas), {
    message: "Um lançamento não pode ser recorrente e parcelado ao mesmo tempo.",
    path: ["recorrente"],
  })
  .refine((d) => !d.recorrente || Boolean(d.frequenciaRecorrencia), {
    message: "Informe a frequência de recorrência.",
    path: ["frequenciaRecorrencia"],
  });

export type CriarDespesaDto = z.infer<typeof criarDespesaSchema>;

export const atualizarDespesaSchema = z.object({
  formaPagamento: z.enum(["NAO_INFORMADO", "DEBITO", "DINHEIRO", "PIX"]).optional(),
  categoriaId: z.string().min(1).nullable().optional(),
  descricao: z.string().trim().min(2, "Descrição deve ter ao menos 2 caracteres.").max(120).optional(),
  valor: z.number().positive("Valor deve ser maior que zero.").optional(),
  data: z.coerce.date().optional(),
  observacoes: z.string().trim().max(500).optional(),
});

export type AtualizarDespesaDto = z.infer<typeof atualizarDespesaSchema>;

async function validarCategoria(userId: string, categoriaId: string | null | undefined) {
  if (!categoriaId) return;
  const categoria = await categoriaRepository.findById(categoriaId, userId);
  if (!categoria) throw new ValidationError("Categoria inválida.");
  if (categoria.tipo !== "DESPESA") {
    throw new ValidationError("A categoria selecionada é de receita, não de despesa.");
  }
}

function invalidarCacheDashboard(userId: string) {
  cache.invalidatePrefix(`dashboard:${userId}`);
}

export const despesaService = {
  async listar(userId: string, filtro: LancamentoFiltro, paginacao: Paginacao) {
    const where = { userId, ...(filtro.categoriaId ? { categoriaId: filtro.categoriaId } : {}),
      ...(filtro.busca ? { descricao: { contains: filtro.busca, mode: "insensitive" as const } } : {}),
      ...((filtro.dataInicio || filtro.dataFim) ? { data: { ...(filtro.dataInicio ? { gte: filtro.dataInicio } : {}), ...(filtro.dataFim ? { lte: filtro.dataFim } : {}) } } : {}) };
    const take = paginacao.page * paginacao.pageSize;
    const buscaPagamento = filtro.busca?.toLocaleLowerCase("pt-BR");
    const wherePagamento = {
      fatura: { cartao: { userId, ...(buscaPagamento && !"pagamento de cartão".includes(buscaPagamento) ? { nome: { contains: filtro.busca, mode: "insensitive" as const } } : {}) } },
      ...(filtro.categoriaId ? { id: "__sem_categoria_de_pagamento__" } : {}),
      ...((filtro.dataInicio || filtro.dataFim) ? { createdAt: { ...(filtro.dataInicio ? { gte: filtro.dataInicio } : {}), ...(filtro.dataFim ? { lte: filtro.dataFim } : {}) } } : {}),
    };
    const [diretas, compras, totalDiretas, totalCompras, pagamentos, totalPagamentos] = await Promise.all([
      prisma.despesa.findMany({ where, include: { categoria: true, pagamentoFixo: { select: { id: true } }, pagamentoFinanciamento: { select: { financiamentoId: true } } }, orderBy: [{ data: "desc" }, { id: "asc" }], take }),
      prisma.compra.findMany({ where, include: { categoria: true, cartao: { select: { nome: true } } }, orderBy: [{ data: "desc" }, { id: "asc" }], take }),
      prisma.despesa.count({ where }), prisma.compra.count({ where }),
      prisma.pagamentoFatura.findMany({ where: wherePagamento, include: { fatura: { include: { cartao: true } } }, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take }),
      prisma.pagamentoFatura.count({ where: wherePagamento }),
    ]);
    const itens = [...diretas.map(d => ({ ...serializarValor(d), financiamentoId: d.pagamentoFinanciamento?.financiamentoId ?? null, despesaFixa: Boolean(d.pagamentoFixo), cartaoId: null, pagamentoFatura: false })),
      ...compras.map(c => ({ ...serializarValor(c), formaPagamento: "CREDITO", recorrente: false, frequenciaRecorrencia: null, grupoRecorrenciaId: null, pagamentoFatura: false })),
      ...pagamentos.map(p => ({ id: p.id, descricao: `Pagamento de cartão — ${p.fatura.cartao.nome}`, valor: Number(p.valor), data: p.createdAt, categoriaId: null, categoria: null, cartaoId: p.fatura.cartaoId, formaPagamento: "PAGAMENTO_CARTAO", recorrente: false, frequenciaRecorrencia: null, grupoRecorrenciaId: null, grupoParcelamentoId: null, parcelaAtual: null, totalParcelas: null, observacoes: "Saída de caixa; já considerada no saldo disponível. Não soma novamente no consumo.", pagamentoFatura: true }))]
      .sort((a, b) => b.data.getTime() - a.data.getTime() || a.id.localeCompare(b.id))
      .slice((paginacao.page - 1) * paginacao.pageSize, take);
    return { itens, total: totalDiretas + totalCompras + totalPagamentos, ...paginacao };
  },

  async buscarPorId(id: string, userId: string) {
    const despesa = await despesaRepository.findById(id, userId);
    if (!despesa) throw new NotFoundError("Despesa não encontrada.");
    return serializarValor(despesa);
  },

  async criar(userId: string, input: CriarDespesaDto) {
    const dados = criarDespesaSchema.parse(input);
    await validarCategoria(userId, dados.categoriaId);
    if (dados.formaPagamento === "CREDITO") {
      if (!dados.cartaoId) throw new ValidationError("Selecione o cartão de crédito.");
      if (dados.recorrente) throw new ValidationError("Selecione compra única ou parcelada para crédito.");
      return compraService.criar(userId, { ...dados, cartaoId: dados.cartaoId });
    }

    let itens;

    if (dados.recorrente && dados.frequenciaRecorrencia) {
      const grupoRecorrenciaId = randomUUID();
      const datas = gerarDatasRecorrencia(dados.data, dados.frequenciaRecorrencia);
      itens = datas.map((data) => ({
          userId,
          categoriaId: dados.categoriaId ?? null,
          formaPagamento: dados.formaPagamento ?? "NAO_INFORMADO",
          descricao: dados.descricao,
          valor: dados.valor,
          data,
          recorrente: true,
          frequenciaRecorrencia: dados.frequenciaRecorrencia,
          grupoRecorrenciaId,
          observacoes: dados.observacoes ?? null,
        }));
    } else if (dados.totalParcelas && dados.totalParcelas > 1) {
      const grupoParcelamentoId = randomUUID();
      const parcelas = dividirEmParcelas(dados.valor, dados.totalParcelas, dados.data);
      itens = parcelas.map((parcela) => ({
          userId,
          categoriaId: dados.categoriaId ?? null,
          formaPagamento: dados.formaPagamento ?? "NAO_INFORMADO",
          descricao: dados.descricao,
          valor: parcela.valor,
          data: parcela.data,
          parcelaAtual: parcela.parcelaAtual,
          totalParcelas: parcela.totalParcelas,
          grupoParcelamentoId,
          observacoes: dados.observacoes ?? null,
        }));
    } else {
      itens = [{
            userId,
            categoriaId: dados.categoriaId ?? null,
            formaPagamento: dados.formaPagamento ?? "NAO_INFORMADO",
            descricao: dados.descricao,
            valor: dados.valor,
            data: dados.data,
            observacoes: dados.observacoes ?? null,
      }];
    }

    // Mutação e auditoria na mesma transação (item 5 dos críticos).
    const criadas = await prisma.$transaction(async (tx) => {
      const registros = [];
      for (const item of itens) registros.push(await tx.despesa.create({ data: item }));
      await tx.auditLog.create({
        data: { userId, action: "CREATE", entity: "Despesa", entityId: registros[0].id, metadata: { quantidadeLancamentos: registros.length } },
      });
      return registros;
    });

    invalidarCacheDashboard(userId);
    return criadas.map(serializarValor);
  },

  async atualizar(id: string, userId: string, input: AtualizarDespesaDto) {
    if (await prisma.pagamentoFinanciamento.findFirst({ where: { despesaId: id, despesa: { userId } } })) throw new ValidationError("Use Estornar no financiamento para corrigir este pagamento.");
    if (await prisma.pagamentoDespesaFixa.findFirst({ where: { despesaId: id, despesa: { userId } } })) throw new ValidationError("Este lançamento é um pagamento de despesa fixa. Use o módulo Despesas fixas para estornar e corrigir.");
    const dados = atualizarDespesaSchema.parse(input);
    await validarCategoria(userId, dados.categoriaId);

    const existente = await despesaRepository.findById(id, userId);
    if (!existente) throw new NotFoundError("Despesa não encontrada.");

    const atualizada = await prisma.$transaction(async (tx) => {
      const registro = await tx.despesa.update({ where: { id }, data: dados });
      await tx.auditLog.create({ data: { userId, action: "UPDATE", entity: "Despesa", entityId: id } });
      return registro;
    });

    invalidarCacheDashboard(userId);
    return serializarValor(atualizada);
  },

  async excluir(id: string, userId: string, opts?: { serieCompleta?: boolean }) {
    if (await prisma.pagamentoFinanciamento.findFirst({ where: { despesaId: id, despesa: { userId } } })) throw new ValidationError("Use Estornar no financiamento para corrigir este pagamento.");
    if (await prisma.pagamentoDespesaFixa.findFirst({ where: { despesaId: id, despesa: { userId } } })) throw new ValidationError("Use Estornar no módulo Despesas fixas para desfazer este pagamento e atualizar a previsão.");
    const despesa = await despesaRepository.findById(id, userId);
    if (!despesa) throw new NotFoundError("Despesa não encontrada.");

    await prisma.$transaction(async (tx) => {
      const { count } = opts?.serieCompleta && despesa.grupoRecorrenciaId
        ? await tx.despesa.deleteMany({ where: { grupoRecorrenciaId: despesa.grupoRecorrenciaId, userId, data: { gte: despesa.data } } })
        : await tx.despesa.deleteMany({ where: { id, userId } });
      if (count > 0) {
        await tx.auditLog.create({ data: { userId, action: "DELETE", entity: "Despesa", entityId: id } });
      }
    });

    invalidarCacheDashboard(userId);
  },
};
