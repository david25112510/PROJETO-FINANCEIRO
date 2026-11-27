import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { normalizarNumeroWhatsapp } from "./numeroWhatsapp";

export function verificarAssinaturaOpenWA(body: string, signature: string | null, secret: string): boolean {
  if (secret.length < 32 || !signature || !/^sha256=[a-f0-9]{64}$/.test(signature)) return false;
  const expected = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
  return timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

const envelope = z.object({ event: z.string(), sessionId: z.string(), data: z.unknown() });
const mensagem = z.object({
  id: z.string().min(1).max(500), from: z.string().max(100), chatId: z.string().max(100),
  type: z.string(), body: z.string().max(4000), fromMe: z.boolean(), isGroup: z.boolean(),
  kind: z.string().optional(), isStatusBroadcast: z.boolean().optional(),
  isLidSender: z.boolean().optional(), senderPhone: z.string().nullable().optional(),
});

export type MensagemOpenWA = { chave: string; numero: string; texto: string };

export function extrairMensagemOpenWA(payload: unknown, sessionId: string): MensagemOpenWA | null {
  const event = envelope.parse(payload);
  if (event.sessionId !== sessionId) throw new Error("Sessão OpenWA não autorizada.");
  if (event.event !== "message.received") return null;
  const data = mensagem.parse(event.data);
  if (data.fromMe || data.isGroup || data.isStatusBroadcast || data.type !== "text") return null;
  if (data.kind && data.kind !== "individual") return null;
  // Só DMs. Grupos, broadcasts, canais e remetentes sem identidade resolvida são ignorados.
  if (!/^\d+@(c\.us|s\.whatsapp\.net|lid)$/.test(data.from) || data.chatId !== data.from) return null;
  const lid = data.from.endsWith("@lid") || data.isLidSender;
  const rawPhone = lid ? data.senderPhone : data.from.split("@")[0];
  if (!rawPhone) return null;
  let numero: string;
  try { numero = normalizarNumeroWhatsapp(rawPhone); } catch { return null; }
  if (!data.body.trim()) return null;
  // Identidade da mensagem, não deliveryId: reenvios e webhooks duplicados têm a mesma chave.
  const chave = createHash("sha256").update(JSON.stringify([sessionId, data.id])).digest("hex");
  return { chave, numero, texto: data.body.trim() };
}
