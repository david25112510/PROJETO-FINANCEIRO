import { obterConfigOpenWA, criarProvedorOpenWA } from "@/services/whatsapp/openwaProvider";
import { extrairMensagemOpenWA, verificarAssinaturaOpenWA } from "@/services/whatsapp/openwaWebhook";
import { processarMensagemOpenWA } from "@/services/whatsapp/openwaInboxService";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const config = obterConfigOpenWA();
  if (!config) return new Response("OpenWA não configurado", { status: 503 });
  // Limite real do stream, mesmo quando Content-Length estiver ausente/incorreto.
  const reader = req.body?.getReader();
  if (!reader) return new Response("Corpo ausente", { status: 400 });
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 64 * 1024) { await reader.cancel(); return new Response("Payload muito grande", { status: 413 }); }
    chunks.push(value);
  }
  const body = Buffer.concat(chunks).toString("utf8");
  if (!verificarAssinaturaOpenWA(body, req.headers.get("x-openwa-signature"), config.webhookSecret)) return new Response("Forbidden", { status: 403 });
  let mensagem;
  try { mensagem = extrairMensagemOpenWA(JSON.parse(body), config.sessionId); }
  catch { return new Response("Evento inválido", { status: 400 }); }
  if (!mensagem) return new Response("Ignorado", { status: 200 });
  try {
    await processarMensagemOpenWA(mensagem, criarProvedorOpenWA(config));
    return new Response("OK", { status: 200 });
  } catch {
    // Não registrar texto, número ou credenciais em logs de infraestrutura.
    logger.error({ evento: mensagem.chave }, "openwa_processamento_ou_resposta_falhou");
    return new Response("Falha temporária", { status: 503 });
  }
}
