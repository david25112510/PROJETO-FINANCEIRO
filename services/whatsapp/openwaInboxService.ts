import { prisma } from "@/lib/prisma";
import { cache } from "@/lib/cache";
import { executarComandoOpenWA } from "./openwaCommandService";
import type { MensagemOpenWA } from "./openwaWebhook";
import type { ProvedorWhatsApp } from "./whatsappProviderInterface";
import { variantesNumeroWhatsapp } from "./numeroWhatsapp";

export async function processarMensagemOpenWA(mensagem: MensagemOpenWA, provedor: ProvedorWhatsApp | null, db = prisma) {
  let evento;
  try {
    const resultado = await db.$transaction(async (tx) => {
      await tx.eventoOpenWA.create({ data: { chave: mensagem.chave, numero: mensagem.numero } });
      const comando = await executarComandoOpenWA(tx, mensagem);
      const recibo = await tx.eventoOpenWA.update({ where: { chave: mensagem.chave }, data: { resposta: comando.resposta, userId: comando.userId } });
      return { recibo, userId: comando.userId };
    }, { timeout: 15_000 });
    evento = resultado.recibo;
    if (resultado.userId) cache.invalidatePrefix(`dashboard:${resultado.userId}`);
  } catch (error) {
    // A restrição única serializa entregas concorrentes. Erros de negócio/banco continuam sendo erros.
    if (!(error && typeof error === "object" && "code" in error && error.code === "P2002")) throw error;
    evento = await db.eventoOpenWA.findUnique({ where: { chave: mensagem.chave } });
    if (!evento) throw error;
  }
  if (!provedor || !evento.resposta || evento.respostaEnviadaEm) return;
  const vinculos = await db.telefoneWhatsapp.findMany({ where: { numero: { in: variantesNumeroWhatsapp(evento.numero) }, ativo: true } });
  if (vinculos.length !== 1 || vinculos[0].userId !== evento.userId) return;
  // A resposta fica persistida antes do HTTP externo; falhas podem ser reenviadas sem repetir o lançamento.
  await provedor.enviarMensagem(evento.numero, evento.resposta);
  await db.eventoOpenWA.update({ where: { chave: evento.chave }, data: { respostaEnviadaEm: new Date() } });
}
