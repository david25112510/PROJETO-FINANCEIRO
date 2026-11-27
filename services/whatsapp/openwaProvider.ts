import { normalizarNumeroWhatsapp } from "./numeroWhatsapp";
import type { ProvedorWhatsApp } from "./whatsappProviderInterface";

export function obterConfigOpenWA() {
  if (process.env.WHATSAPP_PROVIDER !== "openwa") return null;
  const { OPENWA_BASE_URL, OPENWA_API_KEY, OPENWA_SESSION_ID, OPENWA_WEBHOOK_SECRET } = process.env;
  if (!OPENWA_BASE_URL || !OPENWA_API_KEY || !OPENWA_SESSION_ID || !OPENWA_WEBHOOK_SECRET || OPENWA_WEBHOOK_SECRET.length < 32) return null;
  try {
    const url = new URL(OPENWA_BASE_URL);
    if (url.username || url.password || url.search || url.hash) return null;
    const local = process.env.NODE_ENV !== "production" && ["localhost", "127.0.0.1"].includes(url.hostname);
    if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
    return { baseUrl: url.toString().replace(/\/$/, ""), apiKey: OPENWA_API_KEY, sessionId: OPENWA_SESSION_ID, webhookSecret: OPENWA_WEBHOOK_SECRET };
  } catch { return null; }
}

export function criarProvedorOpenWA(config: NonNullable<ReturnType<typeof obterConfigOpenWA>>, request = fetch): ProvedorWhatsApp {
  return {
    nome: "OpenWA",
    async enviarMensagem(numero, texto) {
      const response = await request(`${config.baseUrl}/sessions/${encodeURIComponent(config.sessionId)}/messages/send-text`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-API-Key": config.apiKey },
        body: JSON.stringify({ chatId: `${normalizarNumeroWhatsapp(numero)}@c.us`, text: texto }),
        signal: AbortSignal.timeout(8_000),
        redirect: "error",
      });
      if (!response.ok) throw new Error(`OpenWA respondeu HTTP ${response.status}.`);
    },
  };
}
