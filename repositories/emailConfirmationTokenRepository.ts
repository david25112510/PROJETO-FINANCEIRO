import { prisma } from "@/lib/prisma";

export const emailConfirmationTokenRepository = {
  /** Preserva links válidos: uma falha no novo envio não pode invalidá-los. */
  async createForUser(data: { userId: string; tokenHash: string; expiresAt: Date }): Promise<void> {
    await prisma.$transaction(async tx => {
      await tx.emailConfirmationToken.deleteMany({ where: { userId: data.userId, expiresAt: { lte: new Date() } } });
      await tx.emailConfirmationToken.create({ data });
    });
  },

  async deleteByHash(tokenHash: string): Promise<void> {
    await prisma.emailConfirmationToken.deleteMany({ where: { tokenHash } });
  },

  /**
   * Consome o token (uso único, atômico), marca o e-mail como verificado e
   * grava a auditoria na mesma transação. Retorna o userId ou null se o
   * token for inválido/expirado/já usado.
   */
  async confirm(tokenHash: string, ipAddress?: string | null): Promise<string | null> {
    return prisma.$transaction(async tx => {
      const now = new Date();
      const token = await tx.emailConfirmationToken.findFirst({
        where: { tokenHash, expiresAt: { gt: now } },
      });
      if (!token) return null;
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${token.userId} FOR UPDATE`;

      const consumed = await tx.emailConfirmationToken.deleteMany({
        where: { id: token.id, tokenHash, expiresAt: { gt: now } },
      });
      if (consumed.count !== 1) return null;

      await tx.emailConfirmationToken.deleteMany({ where: { userId: token.userId } });
      const user = await tx.user.findUnique({ where: { id: token.userId } });
      if (!user) return null;
      if (!user.emailVerifiedAt) {
        await tx.user.update({ where: { id: token.userId }, data: { emailVerifiedAt: now } });
        await tx.auditLog.create({
          data: { userId: token.userId, action: "EMAIL_CONFIRMADO", entity: "User", entityId: token.userId, ipAddress },
        });
      }
      return token.userId;
    });
  },
};
