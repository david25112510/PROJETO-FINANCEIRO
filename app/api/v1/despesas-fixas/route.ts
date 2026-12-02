import { createApiHandler } from "@/lib/api-handler";
import { ok } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/session";
import { UnauthorizedError } from "@/lib/errors";
import { despesaFixaService } from "@/services/despesasFixas/despesaFixaService";
import { dataHojeBrasil } from "@/services/financeiro/saldoService";

export const GET = createApiHandler(async req => {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  return ok(await despesaFixaService.listar(user.id, new URL(req.url).searchParams.get("mes") ?? dataHojeBrasil().toISOString().slice(0, 7)));
});
export const POST = createApiHandler(async req => {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  return ok(await despesaFixaService.criar(user.id, await req.json()), 201);
});
