import { cookies } from "next/headers";
import { createApiHandler } from "@/lib/api-handler";
import { ok, fail } from "@/lib/api-response";
import { distributedRateLimiter as rateLimiter } from "@/lib/distributedRateLimit";
import { getCurrentUser } from "@/lib/session";
import { UnauthorizedError } from "@/lib/errors";
import { SESSION_COOKIE_NAME } from "@/lib/constants";
import { sessionTokenService } from "@/services/auth/sessionTokenService";
import { userService } from "@/services/auth/userService";

const LIMITE_TENTATIVAS_POR_USUARIO = 10;
const JANELA_RATE_LIMIT_MS = 15 * 60 * 1000;

export const POST = createApiHandler(async (req) => {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();

  const limite = await rateLimiter.tentar(
    `trocar-senha:${user.id}`,
    LIMITE_TENTATIVAS_POR_USUARIO,
    JANELA_RATE_LIMIT_MS,
  );
  if (!limite.permitido) {
    return fail("MUITAS_TENTATIVAS", "Muitas tentativas. Aguarde antes de tentar novamente.", 429);
  }

  const body = await req.json();

  // Revoga as demais sessões (outros dispositivos), mantendo a sessão atual válida.
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value ?? "";
  await userService.trocarSenha(user.id, body, sessionTokenService.hash(token));

  return ok(null);
});
