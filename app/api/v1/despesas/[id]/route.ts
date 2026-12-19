import { createApiHandler } from "@/lib/api-handler";
import { ok } from "@/lib/api-response";
import { getCurrentUser, getCurrentUserOrApiToken } from "@/lib/session";
import { UnauthorizedError } from "@/lib/errors";
import { despesaService } from "@/services/financeiro/despesaService";

export const GET = createApiHandler(async (_req, { params }) => {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();

  const { id } = await params;
  const despesa = await despesaService.buscarPorId(id, user.id);
  return ok(despesa);
});

export const PATCH = createApiHandler(async (req, { params }) => {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();

  const { id } = await params;
  const body = await req.json();
  const despesa = await despesaService.atualizar(id, user.id, body);
  return ok(despesa);
});

// DELETE aceita sessão ou token pessoal do agente (mesmo mecanismo de
// criar despesa/categoria), para o agente corrigir um lançamento próprio
// excluindo e relançando. O serviço restringe ao dono (findById com
// userId) e grava audit log. GET/PATCH continuam só com sessão.
export const DELETE = createApiHandler(async (req, { params }) => {
  const user = await getCurrentUserOrApiToken();
  if (!user) throw new UnauthorizedError();

  const { id } = await params;
  const serieCompleta = new URL(req.url).searchParams.get("serieCompleta") === "true";
  await despesaService.excluir(id, user.id, { serieCompleta });
  return ok(null);
});
