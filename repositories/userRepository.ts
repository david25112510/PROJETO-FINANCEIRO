import { prisma } from "@/lib/prisma";
import type { Theme, User } from "@prisma/client";
import { encryptMfa, hashBackup } from "@/services/auth/mfaCrypto";
import { ValidationError } from "@/lib/errors";

export type CreateUserInput = {
  name: string;
  email: string;
  passwordHash: string;
};

/**
 * Único ponto de acesso ao Prisma para a entidade User.
 * Nenhuma outra camada (services, api routes) deve importar `prisma` para operar em usuários.
 */
export const userRepository = {
  async findByEmail(email: string): Promise<User | null> {
    return prisma.user.findUnique({ where: { email } });
  },

  async findById(id: string): Promise<User | null> {
    return prisma.user.findUnique({ where: { id } });
  },

  async create(data: CreateUserInput): Promise<User> {
    return prisma.user.create({ data });
  },

  async updateLastLogin(id: string): Promise<User> {
    return prisma.user.update({
      where: { id },
      data: { lastLoginAt: new Date() },
    });
  },

  async updateTheme(id: string, theme: Theme): Promise<User> {
    return prisma.user.update({
      where: { id },
      data: { theme },
    });
  },

  async atualizarSenha(id: string, passwordHash: string, expectedHash: string, tokenHashAtual?: string): Promise<User> {
    return prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${id} FOR UPDATE`;
      const atual = await tx.user.findUnique({ where: { id } });
      if (!atual || atual.passwordHash !== expectedHash) throw new ValidationError("Credenciais alteradas. Faça login novamente.");
      const user = await tx.user.update({ where: { id }, data: { passwordHash } });
      await tx.loginPendente.deleteMany({ where: { userId: id } });
      await tx.session.updateMany({ where: { userId: id, revokedAt: null, ...(tokenHashAtual ? { tokenHash: { not: tokenHashAtual } } : {}) }, data: { revokedAt: new Date() } });
      await tx.passwordResetToken.deleteMany({ where: { userId: id } });
      await tx.auditLog.create({ data: { userId: id, action: "SENHA_ALTERADA", entity: "User", entityId: id } });
      return user;
    });
  },

  async registrarFalhaLogin(id: string, maxFalhas: number, duracaoBloqueioMs: number, ipAddress?: string | null): Promise<void> {
    await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${id} FOR UPDATE`;
      const atualizado = await tx.user.update({
        where: { id },
        data: { falhasLoginConsecutivas: { increment: 1 } },
      });
      if (atualizado.falhasLoginConsecutivas >= maxFalhas) {
        await tx.user.update({ where: { id }, data: { bloqueadoAte: new Date(Date.now() + duracaoBloqueioMs) } });
        await tx.auditLog.create({
          data: { userId: id, action: "CONTA_BLOQUEADA", entity: "User", entityId: id, metadata: { falhas: atualizado.falhasLoginConsecutivas }, ipAddress },
        });
      }
      await tx.auditLog.create({
        data: { userId: id, action: "LOGIN_FALHOU", entity: "User", entityId: id, ipAddress },
      });
    });
  },

  async count(): Promise<number> {
    return prisma.user.count();
  },

  async incrementarFalhasLogin(id: string): Promise<User> {
    return prisma.user.update({
      where: { id },
      data: { falhasLoginConsecutivas: { increment: 1 } },
    });
  },

  async resetarFalhasLogin(id: string): Promise<User> {
    return prisma.user.update({
      where: { id },
      data: { falhasLoginConsecutivas: 0, bloqueadoAte: null },
    });
  },

  async bloquearAte(id: string, ate: Date): Promise<User> {
    return prisma.user.update({
      where: { id },
      data: { bloqueadoAte: ate },
    });
  },

  async salvarSegredoTotpPendente(id: string, totpSecret: string): Promise<User> {
    return prisma.$transaction(async tx => {
      const changed = await tx.user.updateMany({ where: { id, totpAtivado: false }, data: { totpSecret: encryptMfa(totpSecret), ultimoTotpStep: null } });
      if (changed.count !== 1) throw new ValidationError("A autenticação em duas etapas já está ativada.");
      return tx.user.findUniqueOrThrow({ where: { id } });
    });
  },

  async ativarTotp(id: string, totpSecret: string, codigosBackup: string[]): Promise<User> {
    return prisma.$transaction(async tx => {
      const changed = await tx.user.updateMany({ where: { id, totpAtivado: false, totpSecret }, data: { totpAtivado: true, codigosBackup: codigosBackup.map(c => hashBackup(id, c)) } });
      if (changed.count !== 1) throw new ValidationError("A configuração de 2FA mudou. Inicie novamente.");
      await tx.loginPendente.deleteMany({ where: { userId: id } });
      await tx.auditLog.create({ data: { userId: id, action: "TOTP_ATIVADO", entity: "User", entityId: id } });
      return tx.user.findUniqueOrThrow({ where: { id } });
    });
  },

  async desativarTotp(id: string, expectedHash: string): Promise<User> {
    return prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${id} FOR UPDATE`;
      const atual = await tx.user.findUnique({ where: { id } });
      if (!atual || atual.passwordHash !== expectedHash) throw new ValidationError("Credenciais alteradas. Faça login novamente.");
      const user = await tx.user.update({ where: { id }, data: { totpSecret: null, totpAtivado: false, codigosBackup: [], ultimoTotpStep: null } });
      await tx.loginPendente.deleteMany({ where: { userId: id } });
      await tx.auditLog.create({ data: { userId: id, action: "TOTP_DESATIVADO", entity: "User", entityId: id } });
      return user;
    });
  },

};
