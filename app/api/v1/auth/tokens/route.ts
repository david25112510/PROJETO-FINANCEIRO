import { createApiHandler } from "@/lib/api-handler";
import { ok } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/session";
import { UnauthorizedError } from "@/lib/errors";
import { apiTokenService } from "@/services/auth/apiTokenService";

// Gestão de tokens exige sessão do navegador — um token de API não pode
// criar, listar nem revogar tokens.
export const GET = createApiHandler(async () => {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();

  const tokens = await apiTokenService.listar(user.id);
  return ok(tokens);
});

export const POST = createApiHandler(async (req) => {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();

  const body = await req.json();
  const criado = await apiTokenService.criar(user.id, body);
  // `token` (texto puro) só aparece nesta resposta, uma única vez.
  return ok(criado, 201);
});
