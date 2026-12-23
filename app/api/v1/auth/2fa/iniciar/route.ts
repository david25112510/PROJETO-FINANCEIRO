import { createApiHandler } from "@/lib/api-handler";
import { ok, fail } from "@/lib/api-response";
import { distributedRateLimiter as rateLimiter } from "@/lib/distributedRateLimit";
import { getCurrentUser } from "@/lib/session";
import { UnauthorizedError } from "@/lib/errors";
import { segurancaService } from "@/services/auth/segurancaService";

const LIMITE_TENTATIVAS_POR_USUARIO = 10;
const JANELA_RATE_LIMIT_MS = 15 * 60 * 1000;

export const POST = createApiHandler(async () => {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();

  const limite = await rateLimiter.tentar(
    `2fa-iniciar:${user.id}`,
    LIMITE_TENTATIVAS_POR_USUARIO,
    JANELA_RATE_LIMIT_MS,
  );
  if (!limite.permitido) {
    return fail("MUITAS_TENTATIVAS", "Muitas tentativas. Aguarde antes de tentar novamente.", 429);
  }

  const resultado = await segurancaService.iniciarAtivacaoTotp(user.id);
  return ok(resultado);
});
