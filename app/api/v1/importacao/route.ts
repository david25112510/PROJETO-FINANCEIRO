import { createApiHandler } from "@/lib/api-handler";
import { ok } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/session";
import { UnauthorizedError, ValidationError } from "@/lib/errors";
import { importacaoService } from "@/services/importacao/importacaoService";
import { boundedBody } from "@/lib/boundedBody";
import { MAX_IMPORT_BYTES } from "@/services/importacao/validacao";

export const GET = createApiHandler(async () => {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();

  const historico = await importacaoService.historico(user.id);
  return ok(historico);
});

export const POST = createApiHandler(async (req) => {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();

  const bytes = await boundedBody(req, MAX_IMPORT_BYTES + 65536);
  const formData = await new Response(bytes, { headers: { "content-type": req.headers.get("content-type") ?? "" } }).formData();
  const arquivo = formData.get("arquivo");

  if (!(arquivo instanceof File)) {
    throw new ValidationError('Envie o arquivo no campo "arquivo".', "ARQUIVO_AUSENTE");
  }
  if (arquivo.size > MAX_IMPORT_BYTES) throw new ValidationError("Arquivo muito grande (máximo 2MB).");
  if (!/\.(csv|ofx)$/i.test(arquivo.name)) throw new ValidationError("Envie um arquivo CSV ou OFX.");

  const conteudo = await arquivo.text();
  const relatorio = await importacaoService.importar(user.id, arquivo.name, conteudo);
  return ok(relatorio, 201);
});
