import { createApiHandler } from "@/lib/api-handler";
import { ok } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/session";
import { UnauthorizedError } from "@/lib/errors";
import { dataHojeBrasil } from "@/services/financeiro/saldoService";
import { organizacaoService } from "@/services/organizacao/organizacaoService";

export const GET = createApiHandler(async req => {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  return ok(await organizacaoService.painel(user.id, new URL(req.url).searchParams.get("mes") ?? dataHojeBrasil().toISOString().slice(0, 7)));
});
export const PATCH = createApiHandler(async req => {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  await organizacaoService.classificar(user.id, await req.json());
  return ok(null);
});
