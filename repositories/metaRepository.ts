import { prisma } from "@/lib/prisma";
import type { Meta, StatusMeta } from "@prisma/client";
import { NotFoundError, ValidationError } from "@/lib/errors";

export type CreateMetaInput = {
  userId: string;
  nome: string;
  descricao?: string | null;
  valorAlvo: number;
  valorAtual?: number;
  dataAlvo: Date;
  categoriaId?: string | null;
};

export type UpdateMetaInput = Partial<Omit<CreateMetaInput, "userId">> & {
  status?: StatusMeta;
  dataConclusao?: Date | null;
};

export const metaRepository = {
  async aportar(id: string, userId: string, valor: number) {
    return prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM metas WHERE id = ${id} AND "userId" = ${userId} FOR UPDATE`;
      const meta = await tx.meta.findFirst({ where: { id, userId } });
      if (!meta) throw new NotFoundError("Meta não encontrada.");
      if (meta.status === "CONCLUIDA") throw new ValidationError("Esta meta já foi concluída.");
      const novo = meta.valorAtual.add(valor);
      if (novo.gt("9999999999.99")) throw new ValidationError("Valor acumulado ultrapassa o limite.");
      const concluida = novo.gte(meta.valorAlvo);
      const atualizada = await tx.meta.update({ where: { id }, data: { valorAtual: novo, status: concluida ? "CONCLUIDA" : "EM_ANDAMENTO", dataConclusao: concluida ? new Date() : null } });
      await tx.auditLog.create({ data: { userId, action: "APORTE", entity: "Meta", entityId: id, metadata: { valor, concluida } } });
      return atualizada;
    });
  },
  async findAllForUser(userId: string): Promise<Meta[]> {
    return prisma.meta.findMany({
      where: { userId },
      include: { categoria: true },
      orderBy: { dataAlvo: "asc" },
    });
  },

  async findById(id: string, userId: string) {
    return prisma.meta.findFirst({ where: { id, userId }, include: { categoria: true } });
  },

  async create(data: CreateMetaInput): Promise<Meta> {
    return prisma.meta.create({ data });
  },

  async update(id: string, userId: string, data: UpdateMetaInput): Promise<Meta> {
    const existente = await prisma.meta.findFirst({ where: { id, userId }, select: { id: true } });
    if (!existente) {
      throw new Error("Meta não encontrada para este usuário.");
    }
    return prisma.meta.update({ where: { id: existente.id }, data });
  },

  async delete(id: string, userId: string): Promise<void> {
    const existente = await prisma.meta.findFirst({ where: { id, userId }, select: { id: true } });
    if (!existente) return;
    await prisma.meta.delete({ where: { id: existente.id } });
  },
};
