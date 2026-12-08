import type { NextRequest } from "next/server";
import { logger } from "@/lib/logger";
import { verificarAssinaturaWebhook } from "@/services/whatsapp/webhookSecurity";
import { createHash } from "node:crypto";
import { processarMensagemOpenWA } from "@/services/whatsapp/openwaInboxService";
import { normalizarNumeroWhatsapp } from "@/services/whatsapp/numeroWhatsapp";
import { boundedBody } from "@/lib/boundedBody";

/**
 * Webhook do provedor WhatsApp (formato Meta Cloud API). Endpoint público —
 * chamado pelos servidores do provedor, não por um usuário logado — então
 * não usa createApiHandler/sessão; a autenticidade vem da verificação de
 * assinatura HMAC, não de cookies.
 */

// Verificação do webhook (handshake exigido pela Meta ao configurar a URL).
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const mode = params.get("hub.mode");
  const token = params.get("hub.verify_token");
  const challenge = params.get("hub.challenge");

  const tokenEsperado = process.env.WHATSAPP_VERIFY_TOKEN;
  if (tokenEsperado && mode === "subscribe" && token === tokenEsperado && challenge) {
    return new Response(challenge, { status: 200 });
  }

  return new Response("Forbidden", { status: 403 });
}

type MensagemMeta = {
  id?: string;
  from?: string;
  type?: string;
  text?: { body?: string };
};

export async function POST(req: NextRequest) {
  if (process.env.WHATSAPP_PROVIDER === "openwa") return new Response("Use o webhook OpenWA", { status: 404 });
  let payloadBruto: string;
  try { payloadBruto = new TextDecoder().decode(await boundedBody(req, 256 * 1024)); }
  catch { return new Response("Payload too large", { status: 413 }); }

  if (!verificarAssinaturaWebhook(payloadBruto, req.headers.get("x-hub-signature-256"))) {
    logger.warn({ route: "/api/v1/whatsapp/webhook" }, "assinatura_invalida_ou_provedor_nao_configurado");
    return new Response("Forbidden", { status: 403 });
  }

  try {
    const payload = JSON.parse(payloadBruto);
    const mensagens: MensagemMeta[] =
      payload?.entry?.flatMap((entrada: unknown) =>
        (entrada as { changes?: { value?: { messages?: MensagemMeta[] } }[] })?.changes?.flatMap(
          (mudanca) => mudanca?.value?.messages ?? [],
        ),
      ) ?? [];

    for (const mensagem of mensagens) {
      if (mensagem.type !== "text" || !mensagem.from || !mensagem.text?.body) continue;
      if (!mensagem.id || mensagem.id.length > 500 || mensagem.text.body.length > 4000) return new Response("Invalid message", { status: 400 });
      const chave = createHash("sha256").update(JSON.stringify(["meta", mensagem.from, mensagem.id])).digest("hex");
      // O adaptador Meta não possui envio configurado; persiste comando e recibo atomicamente.
      await processarMensagemOpenWA({ chave, numero: normalizarNumeroWhatsapp(mensagem.from), texto: mensagem.text.body }, null);
    }
  } catch (error) {
    logger.error({ route: "/api/v1/whatsapp/webhook", err: error }, "erro_processando_webhook");
    return new Response("Processing failed", { status: 500 });
  }

  // Falhas retornam 5xx para retry seguro; eventos já confirmados não repetem lançamentos.
  return new Response("OK", { status: 200 });
}
