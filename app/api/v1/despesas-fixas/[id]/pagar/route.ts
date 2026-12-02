import { createApiHandler } from "@/lib/api-handler";
import { ok } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/session";
import { UnauthorizedError } from "@/lib/errors";
import { despesaFixaService } from "@/services/despesasFixas/despesaFixaService";
export const POST = createApiHandler(async (req, { params }) => {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  const { id } = await params;
  return ok(await despesaFixaService.pagar(id, user.id, await req.json()));
});
export const DELETE = createApiHandler(async (req, { params }) => {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  const { id } = await params;
  await despesaFixaService.estornar(id, user.id, new URL(req.url).searchParams.get("mes") ?? "");
  return ok(null);
});
