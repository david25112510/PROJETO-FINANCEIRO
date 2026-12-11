import { z } from "zod";
import { apiTokenRepository } from "@/repositories/apiTokenRepository";
import { auditLogRepository } from "@/repositories/auditLogRepository";
import { toSafeUser, type SafeUser } from "@/services/auth/authService";
import {
  apiTokenConfere,
  formatoApiTokenValido,
  gerarApiToken,
  hashApiToken,
  prefixoApiToken,
} from "@/services/auth/apiTokenCrypto";
import { NotFoundError } from "@/lib/errors";

/**
 * Token pessoal de API para o agente lançar despesas/receitas em nome do
 * usuário. Escopo propositalmente limitado: o token só é aceito nas rotas
 * de lançamento/consulta (despesas, receitas, categorias, cartões) — nunca
 * em rotas de conta, senha, 2FA ou gestão de tokens, que exigem sessão.
 */
export const criarApiTokenSchema = z.object({
  nome: z.string().trim().min(2, "Informe um nome para o token.").max(60),
});

export const apiTokenService = {
  async criar(userId: string, input: unknown) {
    const dados = criarApiTokenSchema.parse(input);
    const token = gerarApiToken();
    const registro = await apiTokenRepository.create({
      userId,
      nome: dados.nome,
      tokenHash: hashApiToken(token),
      prefixo: prefixoApiToken(token),
    });
    await auditLogRepository.create({
      userId,
      action: "API_TOKEN_CRIADO",
      entity: "ApiToken",
      entityId: registro.id,
      metadata: { nome: dados.nome, prefixo: registro.prefixo },
    });
    // Único momento em que o texto puro sai do servidor.
    return {
      id: registro.id,
      nome: registro.nome,
      prefixo: registro.prefixo,
      createdAt: registro.createdAt,
      token,
    };
  },

  async listar(userId: string) {
    return apiTokenRepository.listForUser(userId);
  },

  async revogar(id: string, userId: string) {
    const revogado = await apiTokenRepository.revokeById(id, userId);
    if (!revogado) throw new NotFoundError("Token não encontrado.");
    await auditLogRepository.create({
      userId,
      action: "API_TOKEN_REVOGADO",
      entity: "ApiToken",
      entityId: id,
    });
  },

  /**
   * Autentica um token Bearer e devolve o usuário. Retorna null para token
   * inexistente, revogado ou malformado — sem revelar qual dos casos foi.
   */
  async autenticar(token: string): Promise<SafeUser | null> {
    if (!formatoApiTokenValido(token)) return null;
    const registro = await apiTokenRepository.findByHash(hashApiToken(token));
    if (!apiTokenConfere(token, registro) || !registro) return null;

    // Registro de último uso é best-effort: nunca bloqueia o lançamento.
    apiTokenRepository.touchUltimoUso(registro.id).catch(() => undefined);

    return toSafeUser(registro.user);
  },
};
