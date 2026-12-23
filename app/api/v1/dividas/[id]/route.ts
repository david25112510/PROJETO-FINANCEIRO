import { createApiHandler } from "@/lib/api-handler";
import { ok } from "@/lib/api-response";
import { getCurrentUser, getCurrentUserOrApiToken } from "@/lib/session";
import { UnauthorizedError } from "@/lib/errors";
import { dividaService } from "@/services/dividas/dividaService";

export const GET = createApiHandler(async (_req, { params }) => {
  const user = await getCurrentUserOrApiToken();
  if (!user) throw new UnauthorizedError();

  const { id } = await params;
  const divida = await dividaService.buscarPorId(id, user.id);
  return ok(divida);
});

export const PATCH = createApiHandler(async (req, { params }) => {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();

  const { id } = await params;
  const body = await req.json();
  const divida = await dividaService.atualizar(id, user.id, body);
  return ok(divida);
});

export const DELETE = createApiHandler(async (_req, { params }) => {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();

  const { id } = await params;
  await dividaService.excluir(id, user.id);
  return ok(null);
});
