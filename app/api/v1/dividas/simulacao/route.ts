import { createApiHandler } from "@/lib/api-handler";
import { ok } from "@/lib/api-response";
import { getCurrentUserOrApiToken } from "@/lib/session";
import { UnauthorizedError, ValidationError } from "@/lib/errors";
import { simuladorService } from "@/services/dividas/simuladorService";

/**
 * Simulador de quitação de dívidas (somente leitura).
 * Aceita sessão ou o token do agente, para o agente poder projetar cenários.
 * GET /api/v1/dividas/simulacao?extra=1200
 * `extra` é o valor mensal em reais disponível além das parcelas mínimas
 * (padrão: 1000). Compara avalanche, bola de neve e só o mínimo.
 */
export const GET = createApiHandler(async (req) => {
  const user = await getCurrentUserOrApiToken();
  if (!user) throw new UnauthorizedError();

  const bruto = new URL(req.url).searchParams.get("extra");
  const extra = bruto === null ? 1000 : Number(bruto);
  if (!Number.isFinite(extra) || extra < 0 || extra > 1_000_000) {
    throw new ValidationError("Informe um valor extra mensal válido (maior ou igual a zero).");
  }

  return ok(await simuladorService.simular(user.id, extra));
});
