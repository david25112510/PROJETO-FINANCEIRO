import { exigeConfirmacaoEmail } from "@/lib/email-confirmation-policy";
import { authService } from "@/services/auth/authService";
import { SESSION_COOKIE_NAME } from "@/lib/constants";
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

  if (exigeConfirmacaoEmail() && !emailConfirmationService.configurado()) {
    return fail("CONFIRMACAO_NAO_CONFIGURADA", "Cadastro temporariamente indisponível. Tente novamente mais tarde.", 503);
  }
  const body = await req.json();
  const user = await userService.createUser(body, null);

  if (!exigeConfirmacaoEmail()) {
    const resultado = await authService.login(body.email, body.password, meta);
    if (resultado.requerTotp) {
      return fail("CADASTRO_INCOMPLETO", "Não foi possível concluir o cadastro. Tente entrar novamente.", 500);
    }
    const response = ok({ user, requerConfirmacaoEmail: false });
    response.cookies.set(SESSION_COOKIE_NAME, resultado.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: resultado.expiresAt,
    });
    return response;
  }

  const baseUrl = process.env.APP_BASE_URL || new URL(req.url).origin;
  const emailEnviado = await emailConfirmationService.solicitarParaUsuario(user, baseUrl);

  return ok({
    user,
    requerConfirmacaoEmail: true,
    emailEnviado,
    message: emailEnviado
      ? "Conta criada. Enviamos um link de confirmação para o seu e-mail; ele expira em 24 horas."
      : "Conta criada, mas não foi possível enviar a confirmação. Solicite um novo link em instantes. Confirme o e-mail antes de entrar.",
  });
});
