import { z } from "zod";
import { createApiHandler } from "@/lib/api-handler";
import { ok, fail } from "@/lib/api-response";
import { getRequestMeta } from "@/lib/session";
import { distributedRateLimiter as rateLimiter } from "@/lib/distributedRateLimit";
import { emailConfirmationService } from "@/services/auth/emailConfirmationService";

const schema = z.object({ token: z.string().trim().min(1, "Link inválido ou expirado.") });
const LIMITE_POR_IP = 10;
const JANELA_RATE_LIMIT_MS = 15 * 60 * 1000;

export const POST = createApiHandler(async (req) => {
  const meta = await getRequestMeta();
  const chaveIp = `confirmar-email:${meta.ipAddress ?? "desconhecido"}`;
  const limite = await rateLimiter.tentar(chaveIp, LIMITE_POR_IP, JANELA_RATE_LIMIT_MS);
  if (!limite.permitido) {
    return fail("MUITAS_TENTATIVAS", "Muitas tentativas. Tente novamente mais tarde.", 429);
  }

  const { token } = schema.parse(await req.json());
  await emailConfirmationService.confirmar(token, meta.ipAddress);
  return ok({ message: "E-mail confirmado. Você já pode entrar." });
});
