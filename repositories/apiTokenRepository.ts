import { prisma } from "@/lib/prisma";

/**
 * Único ponto de acesso ao Prisma para a entidade ApiToken.
 * O token em texto puro nunca é persistido — só o hash SHA-256.
 */
export const apiTokenRepository = {
  async create(data: { userId: string; nome: string; tokenHash: string; prefixo: string }) {
    return prisma.apiToken.create({ data });
  },

  async findByHash(tokenHash: string) {
    return prisma.apiToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
  },

  async listForUser(userId: string) {
    return prisma.apiToken.findMany({
      where: { userId, revogadoEm: null },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        nome: true,
        prefixo: true,
        ultimoUsoEm: true,
        createdAt: true,
      },
    });
  },

  async revokeById(id: string, userId: string): Promise<boolean> {
    const resultado = await prisma.apiToken.updateMany({
      where: { id, userId, revogadoEm: null },
      data: { revogadoEm: new Date() },
    });
    return resultado.count === 1;
  },

  async touchUltimoUso(id: string): Promise<void> {
    await prisma.apiToken.update({
      where: { id },
      data: { ultimoUsoEm: new Date() },
    });
  },
};
