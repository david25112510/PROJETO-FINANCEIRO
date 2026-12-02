import { createApiHandler } from "@/lib/api-handler";
import { ok } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/session";
import { UnauthorizedError } from "@/lib/errors";
import { pagamentoFinanciamentoService } from "@/services/financiamentos/pagamentoFinanciamentoService";

export const GET = createApiHandler(async (req, { params }) => {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  const search = new URL(req.url).searchParams;
  return ok(await pagamentoFinanciamentoService.previa((await params).id, user.id, Number(search.get("numero")), search.get("data") ?? ""));
});
