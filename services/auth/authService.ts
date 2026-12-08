import type { User } from "@prisma/client";
import { userRepository } from "@/repositories/userRepository";
import { sessionRepository } from "@/repositories/sessionRepository";
import { authTransactionRepository } from "@/repositories/authTransactionRepository";
import { auditLogRepository } from "@/repositories/auditLogRepository";
import { passwordService } from "@/services/auth/passwordService";
import { sessionTokenService } from "@/services/auth/sessionTokenService";
import { UnauthorizedError } from "@/lib/errors";

export type SafeUser = Omit<User, "passwordHash" | "totpSecret" | "codigosBackup" | "ultimoTotpStep">;

export type RequestMeta = {
  userAgent?: string | null;
  ipAddress?: string | null;
};

export type ResultadoLogin =
  | { requerTotp: false; user: SafeUser; token: string; expiresAt: Date }
  | { requerTotp: true; loginPendenteId: string };

const MAX_FALHAS_LOGIN = 5;
const DURACAO_BLOQUEIO_MS = 15 * 60 * 1000;

export function toSafeUser(user: User): SafeUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl,
    theme: user.theme,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    falhasLoginConsecutivas: user.falhasLoginConsecutivas,
    bloqueadoAte: user.bloqueadoAte,
    totpAtivado: user.totpAtivado,
  };
}

async function registrarFalhaLogin(user: User, meta: RequestMeta) {
  const atualizado = await userRepository.incrementarFalhasLogin(user.id);

  if (atualizado.falhasLoginConsecutivas >= MAX_FALHAS_LOGIN) {
    await userRepository.bloquearAte(user.id, new Date(Date.now() + DURACAO_BLOQUEIO_MS));
    await auditLogRepository.create({
      userId: user.id,
      action: "CONTA_BLOQUEADA",
      entity: "User",
      entityId: user.id,
      metadata: { falhas: atualizado.falhasLoginConsecutivas },
      ipAddress: meta.ipAddress,
    });
  }

  await auditLogRepository.create({
    userId: user.id,
    action: "LOGIN_FALHOU",
    entity: "User",
    entityId: user.id,
    ipAddress: meta.ipAddress,
  });
}

export const authService = {
  async login(email: string, password: string, meta: RequestMeta): Promise<ResultadoLogin> {
    const user = await userRepository.findByEmail(email.trim().toLowerCase());

    // Mensagem genérica de propósito: não revelar se o e-mail existe ou não.
    if (!user) {
      throw new UnauthorizedError("E-mail ou senha inválidos.");
    }

    if (user.bloqueadoAte && user.bloqueadoAte > new Date()) {
      throw new UnauthorizedError(
        "Conta temporariamente bloqueada por excesso de tentativas. Tente novamente mais tarde.",
        "CONTA_BLOQUEADA",
      );
    }

    const senhaValida = await passwordService.verify(password, user.passwordHash);
    if (!senhaValida) {
      await registrarFalhaLogin(user, meta);
      throw new UnauthorizedError("E-mail ou senha inválidos.");
    }

    await userRepository.resetarFalhasLogin(user.id);

    const resultado = await authTransactionRepository.iniciar(user, meta);
    if (resultado.requerTotp) return resultado;
    return { ...resultado, user: toSafeUser(resultado.user) };
  },

  async verificarTotpLogin(loginPendenteId: string, codigo: string, meta: RequestMeta) {
    const resultado = await authTransactionRepository.concluir(loginPendenteId, codigo, meta);
    if (!resultado) throw new UnauthorizedError("Código inválido ou já utilizado.", "TOTP_INVALIDO");
    return { ...resultado, user: toSafeUser(resultado.user) };
  },

  async logout(token: string, meta: RequestMeta) {
    const tokenHash = sessionTokenService.hash(token);
    const session = await sessionRepository.findActiveByTokenHash(tokenHash);

    await sessionRepository.revokeByTokenHash(tokenHash);

    if (session) {
      await auditLogRepository.create({
        userId: session.userId,
        action: "LOGOUT",
        entity: "User",
        entityId: session.userId,
        ipAddress: meta.ipAddress,
      });
    }
  },

  async validateSession(token: string): Promise<SafeUser | null> {
    const tokenHash = sessionTokenService.hash(token);
    const session = await sessionRepository.findActiveByTokenHashWithUser(tokenHash);
    if (!session) return null;
    return toSafeUser(session.user);
  },
};
