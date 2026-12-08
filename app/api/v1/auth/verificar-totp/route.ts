import { loginPendenteRepository } from "@/repositories/loginPendenteRepository";
import { z } from "zod";
import { authService } from "@/services/auth/authService";
import { SESSION_COOKIE_NAME } from "@/lib/constants";
import { createApiHandler } from "@/lib/api-handler";
import { ok, fail } from "@/lib/api-response";
import { getRequestMeta } from "@/lib/session";
import { distributedRateLimiter as rateLimiter } from "@/lib/distributedRateLimit";

const verificarTotpSchema = z.object({
  loginPendenteId: z.string().regex(/^[a-z0-9]{20,40}$/),
  codigo: z.string().trim().min(6).max(32),
});

const LIMITE_TENTATIVAS = 10;
const JANELA_RATE_LIMIT_MS = 15 * 60 * 1000;

export const POST = createApiHandler(async (req) => {
  const body = await req.json();
  const { loginPendenteId, codigo } = verificarTotpSchema.parse(body);
  const meta = await getRequestMeta();
  if (!(await rateLimiter.tentar(`totp-ip:${meta.ipAddress ?? "unknown"}`, 30, JANELA_RATE_LIMIT_MS)).permitido) {
    return fail("MUITAS_TENTATIVAS", "Muitas tentativas. Aguarde antes de tentar novamente.", 429);
  }

  const pendente = await loginPendenteRepository.findValidoComUsuario(loginPendenteId);
  if (!pendente) return fail("LOGIN_EXPIRADO", "Faça login novamente.", 401);
  const chave = `totp-user:${pendente.userId}`;
  const limite = await rateLimiter.tentar(chave, LIMITE_TENTATIVAS, JANELA_RATE_LIMIT_MS);
  if (!limite.permitido) {
    return fail("MUITAS_TENTATIVAS", "Muitas tentativas. Faça login novamente.", 429);
  }

  const { user, token, expiresAt } = await authService.verificarTotpLogin(loginPendenteId, codigo, meta);

  const response = ok(user);
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });

  return response;
});
