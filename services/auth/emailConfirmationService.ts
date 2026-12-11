import { createHash, randomBytes } from "node:crypto";
import { userRepository } from "@/repositories/userRepository";
import { emailConfirmationTokenRepository } from "@/repositories/emailConfirmationTokenRepository";
import { ValidationError } from "@/lib/errors";
import { logger } from "@/lib/logger";

// Link de confirmação válido por 24 horas, uso único.
export const DURACAO_TOKEN_CONFIRMACAO_MS = 24 * 60 * 60 * 1000;

export function hashTokenConfirmacao(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

async function enviarEmail(to: string, name: string, confirmUrl: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    // Mesmo comportamento da recuperação de senha: avisa no log, não quebra
    // o fluxo e não revela se o e-mail existe.
    logger.warn("confirmacao_email_nao_configurado");
    return false;
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(10_000),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: "Confirme seu e-mail no FinanceOps",
      html: `<p>Olá, ${escapeHtml(name)}.</p><p>Confirme seu e-mail para ativar sua conta FinanceOps.</p><p><a href="${escapeHtml(confirmUrl)}">Confirmar e-mail</a></p><p>O link expira em 24 horas e só pode ser usado uma vez. Se você não criou esta conta, ignore esta mensagem.</p>`,
      text: `Olá, ${name}. Para confirmar seu e-mail no FinanceOps, acesse: ${confirmUrl}\n\nO link expira em 24 horas e só pode ser usado uma vez. Se você não criou esta conta, ignore esta mensagem.`,
    }),
  });

  if (!response.ok) {
    logger.warn({ status: response.status }, "confirmacao_email_falhou");
    return false;
  }
  return true;
}

async function emitirEEnviar(user: { id: string; email: string; name: string }, baseUrl: string): Promise<boolean> {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashTokenConfirmacao(token);
  await emailConfirmationTokenRepository.createForUser({
    userId: user.id,
    tokenHash,
    expiresAt: new Date(Date.now() + DURACAO_TOKEN_CONFIRMACAO_MS),
  });
  const confirmUrl = new URL(`/confirmar-email?token=${encodeURIComponent(token)}`, baseUrl).toString();
  try {
    const enviado = await enviarEmail(user.email, user.name, confirmUrl);
    if (!enviado) await emailConfirmationTokenRepository.deleteByHash(tokenHash);
    return enviado;
  } catch (error) {
    await emailConfirmationTokenRepository.deleteByHash(tokenHash);
    logger.warn({ err: error }, "confirmacao_email_falhou");
    return false;
  }
}

export const emailConfirmationService = {
  configurado(): boolean {
    return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
  },
  /** Envia (ou reenvia) a confirmação para um usuário recém-criado. */
  async solicitarParaUsuario(
    user: { id: string; email: string; name: string },
    baseUrl: string,
  ): Promise<boolean> {
    if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
      logger.warn("confirmacao_email_nao_configurado");
      return false;
    }
    return emitirEEnviar(user, baseUrl);
  },

  /**
   * Reenvio público. Retorna false apenas quando o envio por e-mail não está
   * configurado (como na recuperação de senha); nos demais casos retorna
   * true sem revelar se o e-mail existe ou já foi confirmado.
   */
  async reenviar(email: string, baseUrl: string): Promise<boolean> {
    if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
      logger.warn("confirmacao_email_nao_configurado");
      return false;
    }
    const user = await userRepository.findByEmail(email.trim().toLowerCase());
    if (!user || user.emailVerifiedAt) return true;
    await emitirEEnviar(user, baseUrl);
    return true;
  },

  async confirmar(token: string, ipAddress?: string | null): Promise<void> {
    const normalizedToken = token.trim();
    if (!normalizedToken) {
      throw new ValidationError("Link inválido ou expirado. Solicite um novo link de confirmação.", "TOKEN_CONFIRMACAO_INVALIDO");
    }
    const userId = await emailConfirmationTokenRepository.confirm(hashTokenConfirmacao(normalizedToken), ipAddress);
    if (!userId) {
      throw new ValidationError("Link inválido ou expirado. Solicite um novo link de confirmação.", "TOKEN_CONFIRMACAO_INVALIDO");
    }
  },
};
