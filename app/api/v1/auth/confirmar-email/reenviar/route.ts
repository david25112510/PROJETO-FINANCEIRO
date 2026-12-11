import { z } from "zod";
import { createApiHandler } from "@/lib/api-handler";
import { ok, fail } from "@/lib/api-response";
import { getRequestMeta } from "@/lib/session";
import { distributedRateLimiter as rateLimiter } from "@/lib/distributedRateLimit";
import { emailConfirmationService } from "@/services/auth/emailConfirmationService";

const schema = z.object({ email: z.email("E-mail inválido.").trim().toLowerCase() });
const LIMITE_POR_IP = 5;
const LIMITE_POR_EMAIL = 3;
const JANELA_RATE_LIMIT_MS = 15 * 60 * 1000;
const MENSAGEM_GENERICA =
  "Solicitação recebida. Se sua conta aguarda confirmação, confira sua caixa de entrada e o spam. Se o link não chegar, tente novamente mais tarde. Links anteriores continuam válidos até expirar ou confirmar.";

export const POST = createApiHandler(async (req) => {
  const meta = await getRequestMeta();
  const { email } = schema.parse(await req.json());

  const limiteIp = await rateLimiter.tentar(
    `confirmar-email-reenviar:${meta.ipAddress ?? "desconhecido"}`,
    LIMITE_POR_IP,
    JANELA_RATE_LIMIT_MS,
  );
  const limiteEmail = await rateLimiter.tentar(
    `confirmar-email-reenviar-email:${email}`,
    LIMITE_POR_EMAIL,
    JANELA_RATE_LIMIT_MS,
  );
  if (!limiteIp.permitido || !limiteEmail.permitido) {
    return fail("MUITAS_TENTATIVAS", "Muitas solicitações. Tente novamente mais tarde.", 429);
  }

  const baseUrl = process.env.APP_BASE_URL || new URL(req.url).origin;
  const configurado = await emailConfirmationService.reenviar(email, baseUrl);
  if (!configurado) {
    return fail(
      "CONFIRMACAO_NAO_CONFIGURADA",
      "A confirmação por e-mail ainda não está configurada. Entre em contato com o administrador.",
      503,
    );
  }

  return ok({ message: MENSAGEM_GENERICA });
});
