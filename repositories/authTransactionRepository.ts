import type { Prisma, User } from "@prisma/client";
import { verify } from "otplib";
import { prisma } from "@/lib/prisma";
import { UnauthorizedError } from "@/lib/errors";
import { decryptMfa, hashBackup } from "@/services/auth/mfaCrypto";
import { sessionTokenService } from "@/services/auth/sessionTokenService";
import type { RequestMeta } from "@/services/auth/authService";

async function emitir(tx: Prisma.TransactionClient, user: User, meta: RequestMeta) {
  const token = sessionTokenService.generate(), expiresAt = sessionTokenService.newExpiryDate();
  await tx.session.create({ data: { userId: user.id, tokenHash: sessionTokenService.hash(token), expiresAt, ...meta } });
  await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await tx.auditLog.create({ data: { userId: user.id, action: "LOGIN", entity: "User", entityId: user.id, ipAddress: meta.ipAddress } });
  return { user, token, expiresAt };
}
export const authTransactionRepository = {
  async iniciar(user: User, meta: RequestMeta) {
    return prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`;
      const atual = await tx.user.findUnique({ where: { id: user.id } });
      if (!atual || atual.passwordHash !== user.passwordHash) throw new UnauthorizedError();
      if (atual.totpAtivado) {
        const p = await tx.loginPendente.create({ data: { userId: user.id, expiresAt: new Date(Date.now() + 300000), ...meta } });
        return { requerTotp: true as const, loginPendenteId: p.id };
      }
      return { requerTotp: false as const, ...await emitir(tx, atual, meta) };
    });
  },
  async concluir(id: string, codigo: string, meta: RequestMeta) {
    return prisma.$transaction(async tx => {
      const p = await tx.loginPendente.findUnique({ where: { id } });
      if (!p) throw new UnauthorizedError("Login expirado. Faça login novamente.");
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${p.userId} FOR UPDATE`;
      const pendente = await tx.loginPendente.findFirst({ where: { id, expiresAt: { gt: new Date() } } });
      const user = await tx.user.findUnique({ where: { id: p.userId } });
      if (!pendente || !user?.totpAtivado || !user.totpSecret) throw new UnauthorizedError("Login expirado. Faça login novamente.");
      const result = /^\d{6}$/.test(codigo.trim())
        ? await verify({ secret: decryptMfa(user.totpSecret), token: codigo.trim(), afterTimeStep: user.ultimoTotpStep ?? undefined })
        : { valid: false as const };
      const hash = hashBackup(user.id, codigo);
      const backup = !result.valid && user.codigosBackup.includes(hash);
      if (!result.valid && !backup) {
        await tx.auditLog.create({ data: { userId: user.id, action: "TOTP_FALHOU", entity: "User", entityId: user.id, ipAddress: meta.ipAddress } });
        return null;
      }
      const consumed = await tx.loginPendente.deleteMany({ where: { id, expiresAt: { gt: new Date() } } });
      if (consumed.count !== 1) throw new UnauthorizedError();
      await tx.user.update({ where: { id: user.id }, data: result.valid && "timeStep" in result
        ? { ultimoTotpStep: result.timeStep }
        : { codigosBackup: user.codigosBackup.filter(c => c !== hash) } });
      if (backup) await tx.auditLog.create({ data: { userId: user.id, action: "TOTP_CODIGO_BACKUP_USADO", entity: "User", entityId: user.id } });
      return emitir(tx, user, meta);
    });
  },
};
