import { createApiHandler } from "@/lib/api-handler";
import { ok } from "@/lib/api-response";
import { getCurrentUserOrApiToken } from "@/lib/session";
import { UnauthorizedError } from "@/lib/errors";
import { projecaoService } from "@/services/projecao/projecaoService";

/**
 * Projeção de fluxo de caixa "Posso gastar?" (somente leitura).
 * Aceita sessão ou o token do agente, para alertas e consultas por voz.
 * GET /api/v1/projecao
 */
export const GET = createApiHandler(async () => {
  const user = await getCurrentUserOrApiToken();
  if (!user) throw new UnauthorizedError();
  return ok(await projecaoService.projetar(user.id));
});
