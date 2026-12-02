import { createApiHandler } from "@/lib/api-handler";
import { ok } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/session";
import { UnauthorizedError } from "@/lib/errors";
import { pagamentoFinanciamentoService as service } from "@/services/financiamentos/pagamentoFinanciamentoService";

export const GET = createApiHandler(async (_req, { params }) => {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  return ok(await service.listar((await params).id, user.id));
});
export const POST = createApiHandler(async (req, { params }) => {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  return ok(await service.pagar((await params).id, user.id, await req.json()));
});
export const DELETE = createApiHandler(async (req, { params }) => {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  await service.estornar((await params).id, user.id, Number(new URL(req.url).searchParams.get("numero")));
  return ok(null);
});
