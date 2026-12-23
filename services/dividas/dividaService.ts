import { valorPositivoSchema } from "@/lib/money";
import { z } from "zod";
import { dividaRepository } from "@/repositories/dividaRepository";
import { simularQuitacaoAntecipada } from "@/services/dividas/simulacaoQuitacaoService";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { cache } from "@/lib/cache";
import type { Divida, HistoricoDivida, Prisma } from "@prisma/client";

const dinheiro = z.number().finite().nonnegative().max(9999999999.99).multipleOf(0.01);

export const criarDividaSchema = z.object({
  descricao: z.string().trim().min(2, "Descrição deve ter ao menos 2 caracteres.").max(120),
  credor: z.string().trim().max(80).optional(),
  valorOriginal: dinheiro.positive("Valor original deve ser maior que zero."),
  valorAtual: dinheiro,
  taxaJurosMensal: z.number().nonnegative("Taxa de juros não pode ser negativa.").max(100),
  parcelasRestantes: z.number().int().positive().optional(),
  valorParcela: valorPositivoSchema.optional(),
  dataContratacao: z.coerce.date(),
  observacoes: z.string().trim().max(500).optional(),
});

export type CriarDividaDto = z.infer<typeof criarDividaSchema>;

export const atualizarDividaSchema = z.object({
  descricao: z.string().trim().min(2).max(120).optional(),
  credor: z.string().trim().max(80).optional(),
  valorAtual: dinheiro.optional(),
  saldoEsperado: dinheiro.optional(),
  motivoAtualizacao: z.string().trim().max(500).optional(),
  taxaJurosMensal: z.number().nonnegative().max(100).optional(),
  parcelasRestantes: z.number().int().positive().optional(),
  valorParcela: valorPositivoSchema.optional(),
  observacoes: z.string().trim().max(500).optional(),
});

export type AtualizarDividaDto = z.infer<typeof atualizarDividaSchema>;

export const quitarDividaSchema = z.object({
  valor: dinheiro.positive("Valor deve ser maior que zero.").optional(),
});

export type QuitarDividaDto = z.infer<typeof quitarDividaSchema>;

function serializarDivida(divida: Divida & { historico?: HistoricoDivida[] }) {
  return {
    ...divida,
    valorOriginal: Number(divida.valorOriginal),
    valorAtual: Number(divida.valorAtual),
    taxaJurosMensal: Number(divida.taxaJurosMensal),
    valorParcela: divida.valorParcela !== null ? Number(divida.valorParcela) : null,
    historico: (divida.historico ?? []).map((item) => ({ ...item, saldoAnterior: item.saldoAnterior === null ? null : Number(item.saldoAnterior), saldoAtual: Number(item.saldoAtual) })),
  };
}

async function alterarSaldo(id: string, userId: string, tipo: string, calcular: (atual: Divida) => { data: Prisma.DividaUpdateInput; observacao?: string }) {
  const resultado = await prisma.$transaction(async (tx) => {
    // Serialize updates and payments on this user's debt; history and audit commit together.
    const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM dividas WHERE id = ${id} AND "userId" = ${userId} FOR UPDATE`;
    if (!rows.length) throw new NotFoundError("Dívida não encontrada.");
    const atual = await tx.divida.findUniqueOrThrow({ where: { id } });
    const { data, observacao } = calcular(atual);
    const atualizada = await tx.divida.update({ where: { id }, data });
    if (!atual.valorAtual.equals(atualizada.valorAtual)) {
      await tx.historicoDivida.create({ data: { dividaId: id, saldoAnterior: atual.valorAtual, saldoAtual: atualizada.valorAtual, tipo, observacao, createdAt: new Date() } });
    }
    await tx.auditLog.create({ data: { userId, action: tipo, entity: "Divida", entityId: id, metadata: { saldoAnterior: Number(atual.valorAtual), saldoAtual: Number(atualizada.valorAtual) } } });
    return tx.divida.findUniqueOrThrow({ where: { id }, include: { historico: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 10 } } });
  });
  cache.invalidatePrefix(`dashboard:${userId}:`);
  return serializarDivida(resultado);
}

export const dividaService = {
  async listar(userId: string) {
    const dividas = await dividaRepository.findAllForUser(userId);
    return dividas.map(serializarDivida);
  },

  async buscarPorId(id: string, userId: string) {
    const divida = await dividaRepository.findById(id, userId);
    if (!divida) throw new NotFoundError("Dívida não encontrada.");
    return serializarDivida(divida);
  },

  async criar(userId: string, input: CriarDividaDto) {
    const dados = criarDividaSchema.parse(input);
    const divida = await prisma.$transaction(async (tx) => {
      const criada = await tx.divida.create({ data: { userId, ...dados, status: dados.valorAtual === 0 ? "QUITADA" : "ATIVA", historico: { create: { saldoAtual: dados.valorAtual, tipo: "INICIAL" } } }, include: { historico: true } });
      await tx.auditLog.create({ data: { userId, action: "CREATE", entity: "Divida", entityId: criada.id } });
      return criada;
    });
    cache.invalidatePrefix(`dashboard:${userId}:`);
    return serializarDivida(divida);
  },

  async atualizar(id: string, userId: string, input: AtualizarDividaDto) {
    const { saldoEsperado, motivoAtualizacao, ...dados } = atualizarDividaSchema.parse(input);
    return alterarSaldo(id, userId, "UPDATE", (atual) => {
      if (saldoEsperado !== undefined && !atual.valorAtual.equals(saldoEsperado)) throw new ConflictError("O saldo mudou em outra atualização. Feche e reabra a dívida para conferir o valor atual.");
      return { data: { ...dados, ...(dados.valorAtual !== undefined ? { status: dados.valorAtual === 0 ? "QUITADA" : "ATIVA", dataQuitacao: dados.valorAtual === 0 ? atual.dataQuitacao ?? new Date() : null } : {}) }, observacao: motivoAtualizacao };
    });
  },

  async excluir(id: string, userId: string) {
    await prisma.$transaction(async tx => {
      const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM dividas WHERE id = ${id} AND "userId" = ${userId} FOR UPDATE`;
      if (!rows.length) throw new NotFoundError("Dívida não encontrada.");
      await tx.divida.delete({ where: { id } });
      await tx.auditLog.create({ data: { userId, action: "DELETE", entity: "Divida", entityId: id } });
    });
    cache.invalidatePrefix(`dashboard:${userId}:`);
  },

  async simularQuitacao(id: string, userId: string) {
    const divida = await dividaRepository.findById(id, userId);
    if (!divida) throw new NotFoundError("Dívida não encontrada.");
    if (!divida.parcelasRestantes || !divida.valorParcela) {
      throw new ValidationError(
        "Informe parcelas restantes e valor da parcela nesta dívida para simular a quitação.",
        "DADOS_INSUFICIENTES_SIMULACAO",
      );
    }

    return simularQuitacaoAntecipada(
      Number(divida.valorAtual),
      divida.parcelasRestantes,
      Number(divida.valorParcela),
    );
  },

  async quitar(id: string, userId: string, input: QuitarDividaDto) {
    const dados = quitarDividaSchema.parse(input);
    return alterarSaldo(id, userId, "QUITACAO", (divida) => {
      if (divida.status === "QUITADA") throw new ValidationError("Esta dívida já está quitada.");
      const valor = dados.valor ?? Number(divida.valorAtual);
      if (divida.valorAtual.lessThan(valor)) throw new ValidationError("Valor maior que o saldo devedor.", "VALOR_ACIMA_DO_SALDO");
      const saldo = divida.valorAtual.minus(valor);
      return { data: { valorAtual: saldo, status: saldo.isZero() ? "QUITADA" : "ATIVA", dataQuitacao: saldo.isZero() ? new Date() : null } };
    });
  },
};
