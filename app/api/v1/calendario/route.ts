import { createApiHandler } from "@/lib/api-handler";
import { ok } from "@/lib/api-response";
import { getCurrentUserOrApiToken } from "@/lib/session";
import { UnauthorizedError } from "@/lib/errors";
import { calendarioService } from "@/services/calendario/calendarioService";

/**
 * Calendário de vencimentos (somente leitura).
 * Aceita sessão ou o token do agente, para os alertas diários.
 * GET /api/v1/calendario?mes=YYYY-MM (padrão: mês atual em America/Sao_Paulo)
 */
export const GET = createApiHandler(async (req) => {
  const user = await getCurrentUserOrApiToken();
  if (!user) throw new UnauthorizedError();
  const mes = new URL(req.url).searchParams.get("mes") ?? undefined;
  return ok(await calendarioService.mes(user.id, mes));
});
