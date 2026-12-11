import { userService } from "@/services/auth/userService";
import { emailConfirmationService } from "@/services/auth/emailConfirmationService";
import { createApiHandler } from "@/lib/api-handler";
import { ok, fail } from "@/lib/api-response";
import { getRequestMeta } from "@/lib/session";
import { distributedRateLimiter as rateLimiter } from "@/lib/distributedRateLimit";

const LIMITE_CADASTROS_POR_IP = 5;
const JANELA_RATE_LIMIT_MS = 15 * 60 * 1000;

export const POST = createApiHandler(async (req) => {
  const meta = await getRequestMeta();
  const chaveIp = `cadastro:${meta.ipAddress ?? "desconhecido"}`;
  const limite = await rateLimiter.tentar(chaveIp, LIMITE_CADASTROS_POR_IP, JANELA_RATE_LIMIT_MS);
  if (!limite.permitido) {
    return fail("MUITAS_TENTATIVAS", "Muitas tentativas de cadastro. Tente novamente mais tarde.", 429);
  }

  const body = await req.json();
  const user = await userService.createUser(body, null);

  // Sem login automático: a conta só entra após confirmar o e-mail (link de
  // 24h). Se o Resend não estiver configurado, o serviço apenas registra um
  // aviso no log — o cadastro não quebra e o reenvio fica disponível.
  const baseUrl = process.env.APP_BASE_URL || new URL(req.url).origin;
  await emailConfirmationService.solicitarParaUsuario(user, baseUrl);

  return ok({
    user,
    requerConfirmacaoEmail: true,
    message: "Conta criada. Enviamos um link de confirmação para o seu e-mail; ele expira em 24 horas.",
  });
});
